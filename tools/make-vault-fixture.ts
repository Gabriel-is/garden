// Regenerates test/vectors/vault-v1.json. Run once per format version, never to "fix" a failing test:
//   node tools/run-ts.mjs tools/make-vault-fixture.ts
import { writeFileSync } from 'node:fs';
import { MIN_COST, Vault } from '../src/vault';
import { newBoxKey, seal } from '../src/vault/box';

const cost = MIN_COST;
const PASS = 'correct horse battery staple';
const k = await newBoxKey(PASS, 'vault', { cost, salt: new Uint8Array(16).fill(1) });
const box = await seal(k, new TextEncoder().encode('hello garden'), new Uint8Array(12).fill(2));

const v = await Vault.create('fixture passphrase 1', { cost, now: () => 1765584000000 });
const a = v.addSeed({ name: 'Quantum Fern', color: '#4f9d69', emoji: '🌿' });
const b = v.addSeed({ name: 'Velvet Moss', color: '#7a5cff', emoji: '🍀' });
const c = v.addSeed({ name: 'Night Orchid', color: '#2b2d42', emoji: '🌺' });
const passwords: Record<string, string> = {};
for (const [phrase, chain, policy] of [
  ['gmail', [a.id], undefined],
  ['github', [a.id, b.id], undefined],
  ['legacy bank', [b.id], { length: 16, symbols: 'off' as const }],
] as const) {
  const s = v.addSite({ phrase, chain: [...chain], ...(policy ? { policy } : {}) });
  passwords[phrase] = v.password(s.id);
}
const locked = v.addSite({ phrase: 'bank', chain: [a.id, c.id] });
const lockedPassword = v.password(locked.id);
await v.lockSeeds('Night garden', [c.id], 'fixture lock phrase 2', { cost });

writeFileSync(
  new URL('../test/vectors/vault-v1.json', import.meta.url),
  JSON.stringify(
    {
      note: 'Format fixtures. Must keep opening forever; a new format gets a new file.',
      box,
      boxFingerprint: k.fingerprint,
      passphrase: 'fixture passphrase 1',
      lockPassphrase: 'fixture lock phrase 2',
      passwords,
      lockedPassword,
      vault: await v.seal(),
    },
    null,
    2,
  ) + '\n',
);
console.log('wrote test/vectors/vault-v1.json');
