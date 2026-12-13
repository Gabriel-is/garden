import { argon2id } from '@noble/hashes/argon2.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { derivePassword, fromHex, toHex } from '../src/core';
import {
  BoxError,
  LockedError,
  MIN_COST,
  MnemonicError,
  mnemonicToSeed,
  parseBox,
  PassphraseError,
  seedToMnemonic,
  Vault,
  VaultError,
  type Box,
} from '../src/vault';
import { newBoxKey, open, seal } from '../src/vault/box';

const cost = MIN_COST; // keep tests quick; the default is twice the memory and more iterations
const PASS = 'correct horse battery staple';
const flower = { name: 'Quantum Fern', color: '#4f9d69', emoji: '🌿' };
const fixture = JSON.parse(readFileSync(new URL('./vectors/vault-v1.json', import.meta.url), 'utf8'));

describe('primitives are pinned', () => {
  it('Argon2id matches RFC 9106 §5.3', () => {
    const tag = argon2id(new Uint8Array(32).fill(1), new Uint8Array(16).fill(2), {
      t: 3,
      m: 32,
      p: 4,
      dkLen: 32,
      key: new Uint8Array(8).fill(3),
      personalization: new Uint8Array(12).fill(4),
    });
    expect(toHex(tag)).toBe('0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659');
  });

  it('BIP39 entropy encoding matches the reference vectors', () => {
    expect(seedToMnemonic(new Uint8Array(32)).join(' ')).toBe(`${'abandon '.repeat(23)}art`);
    expect(seedToMnemonic(new Uint8Array(32).fill(0x7f)).join(' ')).toBe(
      'legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth title',
    );
    expect(seedToMnemonic(new Uint8Array(32).fill(0xff)).join(' ')).toBe(`${'zoo '.repeat(23)}vote`);
  });
});

describe('mnemonic', () => {
  it('round-trips and tolerates case and spacing', () => {
    const seed = fromHex('68a79eaca2324873eacc50cb9c6eca8cc68ea5d936f98787c60c7ebc74e6ce7c');
    const words = seedToMnemonic(seed);
    expect(words).toHaveLength(24);
    expect(mnemonicToSeed(`  ${words.join('   ').toUpperCase()}\n`)).toEqual(seed);
  });

  it('rejects wrong count, unknown words and bad checksums', () => {
    const words = seedToMnemonic(new Uint8Array(32).fill(9));
    expect(() => mnemonicToSeed(words.slice(0, 23))).toThrow(MnemonicError);
    expect(() => mnemonicToSeed([...words.slice(0, 23), 'notaword'])).toThrow(/not in the word list/);
    const swapped = [...words];
    [swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!];
    if (swapped.join() !== words.join()) expect(() => mnemonicToSeed(swapped)).toThrow(/checksum/);
  });
});

describe('box format', () => {
  it('is stable: fixed salt and IV give the committed ciphertext', async () => {
    const k = await newBoxKey(PASS, 'vault', { cost, salt: new Uint8Array(16).fill(1) });
    const box = await seal(k, new TextEncoder().encode('hello garden'), new Uint8Array(12).fill(2));
    expect(box).toEqual(fixture.box);
    expect(new TextDecoder().decode(await open(k, box))).toBe('hello garden');
    expect(k.fingerprint).toEqual(fixture.boxFingerprint);
  });

  it('detects tampering with ciphertext, IV, parameters and kind', async () => {
    const k = await newBoxKey(PASS, 'vault', { cost, salt: new Uint8Array(16).fill(1) });
    const box: Box = fixture.box;
    const ct = Uint8Array.from(atob(box.ct), (c) => c.charCodeAt(0));
    ct[0]! ^= 1;
    await expect(open(k, { ...box, ct: btoa(String.fromCharCode(...ct)) })).rejects.toThrow(BoxError);
    await expect(open(k, { ...box, cipher: { alg: 'AES-256-GCM', iv: btoa('\x00'.repeat(12)) } })).rejects.toThrow(BoxError);
    await expect(open(k, { ...box, kdf: { ...box.kdf, t: 3 } })).rejects.toThrow(BoxError);
    await expect(open(k, { ...box, kind: 'locked' })).rejects.toThrow(BoxError);
  });

  it('refuses weak, absurd or malformed parameters', () => {
    const box: Box = fixture.box;
    expect(() => parseBox({ ...box, kdf: { ...box.kdf, m: 1024 } })).toThrow(PassphraseError);
    expect(() => parseBox({ ...box, kdf: { ...box.kdf, m: 2 ** 31 } })).toThrow(PassphraseError);
    expect(() => parseBox({ ...box, v: 2 })).toThrow(/unsupported/);
    expect(() => parseBox({ ...box, ct: '!!' })).toThrow(BoxError);
    expect(() => parseBox({ ...box, cipher: { alg: 'AES-256-CBC', iv: box.cipher.iv } })).toThrow(BoxError);
    expect(() => parseBox(null)).toThrow(BoxError);
  });
});

describe('vault', () => {
  it('opens the committed fixture vault and derives the same passwords', async () => {
    const v = await Vault.unlock(JSON.stringify(fixture.vault), fixture.passphrase);
    expect(v.seeds().map((s) => s.name)).toEqual(['Quantum Fern', 'Velvet Moss']);
    for (const [phrase, pw] of Object.entries(fixture.passwords as Record<string, string>)) {
      const site = v.sites().find((s) => s.phrase === phrase)!;
      expect(v.password(site.id)).toBe(pw);
    }
    const [group] = v.lockedGroups();
    expect(group!.seeds.map((s) => s.name)).toEqual(['Night Orchid']);
    const lockedSite = v.sites().find((s) => s.phrase === 'bank')!;
    expect(() => v.password(lockedSite.id)).toThrow(LockedError);
    await v.unlockGroup(group!.id, fixture.lockPassphrase);
    expect(v.password(lockedSite.id)).toBe(fixture.lockedPassword);
  });

  it('round-trips through seal/unlock, and the backup is the same format', async () => {
    const v = await Vault.create(PASS, { cost });
    const seed = v.addSeed(flower);
    const site = v.addSite({ phrase: '  Gmail ', chain: [seed.id] });
    const pw = v.password(site.id);
    const backup = await v.exportBackup();
    expect(v.seeds()[0]!.backedUpAt).toBeTypeOf('number');
    const w = await Vault.unlock(backup, PASS);
    expect(w.password(site.id)).toBe(pw);
    expect(w.sites()[0]!.phrase).toBe('gmail');
    expect(w.fingerprint).toEqual(v.fingerprint);
  });

  it('a wrong passphrase fails without revealing why', async () => {
    const v = await Vault.create(PASS, { cost });
    const box = await v.seal();
    await expect(Vault.unlock(box, PASS + '!')).rejects.toThrow(/wrong passphrase/);
  });

  it('passphrases keep case and spaces but ignore Unicode compatibility differences', async () => {
    const v = await Vault.create('Ｃｏｒｒｅｃｔ horse battery', { cost });
    const box = await v.seal();
    await expect(Vault.unlock(box, 'Correct horse battery')).resolves.toBeInstanceOf(Vault);
    await expect(Vault.unlock(box, 'correct horse battery')).rejects.toThrow(BoxError);
    await expect(Vault.unlock(box, 'Correct horse battery ')).rejects.toThrow(BoxError);
  });

  it('refuses short passphrases', async () => {
    await expect(Vault.create('short', { cost })).rejects.toThrow(PassphraseError);
  });

  it('changing the master passphrase keeps every password', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    const site = v.addSite({ phrase: 'github', chain: [s.id] });
    const before = v.password(site.id);
    const oldBox = await v.seal();
    await v.changePassphrase('a whole new passphrase', { cost });
    const box = await v.seal();
    expect(box.kdf.salt).not.toBe(oldBox.kdf.salt);
    const w = await Vault.unlock(box, 'a whole new passphrase');
    expect(w.password(site.id)).toBe(before);
    await expect(Vault.unlock(box, PASS)).rejects.toThrow(BoxError);
  });

  it('a site password equals the core derivation with the same inputs', async () => {
    const v = await Vault.create(PASS, { cost });
    const a = v.addSeed(flower);
    const b = v.addSeed({ ...flower, name: 'Velvet Moss' });
    const site = v.addSite({ phrase: 'bank', chain: [a.id, b.id], counter: 3, policy: { length: 20, symbols: 'off' } });
    const keyA = mnemonicToSeed(v.mnemonic(a.id));
    const keyB = mnemonicToSeed(v.mnemonic(b.id));
    expect(v.password(site.id)).toBe(derivePassword({ seeds: [keyA, keyB], phrase: 'bank', counter: 3, policy: { length: 20, symbols: 'off' } }));
  });

  it('rotation changes one site only', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    const x = v.addSite({ phrase: 'x', chain: [s.id] });
    const y = v.addSite({ phrase: 'y', chain: [s.id] });
    const [px, py] = [v.password(x.id), v.password(y.id)];
    expect(v.rotate(x.id).counter).toBe(2);
    expect(v.password(x.id)).not.toBe(px);
    expect(v.password(y.id)).toBe(py);
  });

  it('a seed restored from its mnemonic gives the same passwords', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    const site = v.addSite({ phrase: 'gmail', chain: [s.id] });
    const words = v.mnemonic(s.id);
    const w = await Vault.create(PASS, { cost });
    const r = w.importSeed(words, flower);
    expect(w.derive({ phrase: 'gmail', chain: [r.id] })).toBe(v.password(site.id));
    expect(() => w.importSeed(words, flower)).toThrow(/already in the garden/);
  });

  it('locked seeds need their own passphrase, survive sealing, and relock wipes them', async () => {
    const v = await Vault.create(PASS, { cost });
    const open1 = v.addSeed(flower);
    const secret = v.addSeed({ ...flower, name: 'Night Orchid' });
    const site = v.addSite({ phrase: 'bank', chain: [open1.id, secret.id] });
    const pw = v.password(site.id);
    const group = await v.lockSeeds('Night garden', [secret.id], 'second passphrase here', { cost });
    expect(v.seeds().map((s) => s.id)).toEqual([open1.id]);
    expect(() => v.password(site.id)).toThrow(LockedError);

    const w = await Vault.unlock(await v.seal(), PASS);
    expect(() => w.password(site.id)).toThrow(LockedError);
    expect(() => w.mnemonic(secret.id)).toThrow(LockedError);
    await expect(w.unlockGroup(group.id, PASS)).rejects.toThrow(BoxError);
    await w.unlockGroup(group.id, 'second passphrase here');
    expect(w.password(site.id)).toBe(pw);
    expect(w.lockedGroups()[0]!.unlocked).toBe(true);
    w.relockAll();
    expect(() => w.password(site.id)).toThrow(LockedError);
  });

  it('cosmetic edits to locked seeds persist after resealGroup', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    const g = await v.lockSeeds('g', [s.id], 'second passphrase here', { cost });
    await v.unlockGroup(g.id, 'second passphrase here');
    v.updateSeed(s.id, { emoji: '🌸' });
    await v.resealGroup(g.id);
    const w = await Vault.unlock(await v.seal(), PASS);
    expect(w.lockedGroups()[0]!.seeds[0]!.emoji).toBe('🌸');
  });

  it('guards against losing passwords and bad input', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    v.addSite({ phrase: 'gmail', chain: [s.id] });
    expect(() => v.removeSeed(s.id)).toThrow(/still used/);
    expect(() => v.addSite({ phrase: 'GMAIL', chain: [s.id] })).toThrow(/already exists/);
    expect(() => v.addSite({ phrase: 'x', chain: ['nope'] })).toThrow(VaultError);
    expect(() => v.addSite({ phrase: 'x', chain: [] })).toThrow(VaultError);
    expect(() => v.addSeed({ ...flower, image: 'javascript:alert(1)' })).toThrow(VaultError);
  });

  it('lock() wipes keys and makes the session unusable', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    v.lock();
    expect(v.isLocked).toBe(true);
    expect(() => v.mnemonic(s.id)).toThrow(/locked/);
    await expect(v.seal()).rejects.toThrow(/locked/);
  });

  it('rejects files that are not vaults', async () => {
    await expect(Vault.unlock('not json', PASS)).rejects.toThrow(VaultError);
    await expect(Vault.unlock('{"format":"other"}', PASS)).rejects.toThrow(BoxError);
  });
});

describe('seed cosmetics', () => {
  it('updateSeed can add and remove an image, and keeps backedUpAt', async () => {
    const v = await Vault.create(PASS, { cost });
    const s = v.addSeed(flower);
    v.markBackedUp(s.id);
    const img = 'data:image/png;base64,AAAA';
    expect(v.updateSeed(s.id, { image: img }).image).toBe(img);
    const after = v.updateSeed(s.id, { image: null, name: 'Renamed' });
    expect(after.image).toBeUndefined();
    expect(after.name).toBe('Renamed');
    expect(after.backedUpAt).toBeTypeOf('number');
    const again = await Vault.unlock(await v.seal(), PASS);
    expect(again.seeds()[0]!.image).toBeUndefined();
    expect(() => v.updateSeed(s.id, { image: 'javascript:alert(1)' })).toThrow(VaultError);
  });
});
