/**
 * The vault: seeds, sites and locked seed groups, encrypted at rest under the master passphrase.
 * A Vault object is an unlocked session. Call lock() to wipe it.
 */
import { toHex, wipe } from '../core/bytes';
import { derivePassword, SEED_BYTES } from '../core/derive';
import type { Fingerprint } from '../core/fingerprint';
import { normalizePhrase } from '../core/normalize';
import { canonicalPolicy, type Policy } from '../core/policy';
import { generateSeed } from '../core/seed';
import { fromB64, toB64 } from './b64';
import { boxKeyFor, newBoxKey, open, parseBox, seal, type Box, type BoxKey, type DeriveOptions } from './box';
import { checkNewPassphrase } from './kdf';
import { mnemonicToSeed, seedToMnemonic } from './mnemonic';

export const DATA_VERSION = 1;
export const MAX_IMAGE_CHARS = 96 * 1024;

export interface SeedMeta {
  id: string;
  name: string;
  /** CSS hex color, e.g. #4f9d69. */
  color: string;
  emoji: string;
  /** Optional small image as a data: URL. */
  image?: string;
  createdAt: number;
  /** When the user last confirmed a backup (mnemonic written down or file exported). */
  backedUpAt?: number;
}

export interface Site {
  id: string;
  /** Normalized phrase, the derivation input. */
  phrase: string;
  /** Ordered seed ids. One id is the common case. */
  chain: string[];
  counter: number;
  policy: Policy;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LockedGroupInfo {
  id: string;
  name: string;
  /** Cosmetic metadata so the garden can draw closed buds. Keys stay inside the box. */
  seeds: SeedMeta[];
  unlocked: boolean;
}

export class VaultError extends Error {
  override name = 'VaultError';
}
export class LockedError extends VaultError {
  override name = 'LockedError';
  constructor(readonly groupId: string) {
    super('this password uses a locked seed; unlock it first');
  }
}

interface LockedGroup {
  id: string;
  name: string;
  seeds: SeedMeta[];
  box: Box;
}

interface SeedRecord extends SeedMeta {
  key: Uint8Array;
}

// ---------- serialization and validation ----------

const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const bad = (what: string) => new VaultError(`vault data is malformed (${what})`);

function readMeta(x: unknown): SeedMeta {
  const m = x as Record<string, unknown>;
  if (typeof m !== 'object' || m === null) throw bad('seed');
  if (!isStr(m.id) || !isStr(m.name) || !isStr(m.color) || !isStr(m.emoji) || !isNum(m.createdAt)) throw bad('seed fields');
  if (m.image !== undefined && (!isStr(m.image) || !m.image.startsWith('data:image/') || m.image.length > MAX_IMAGE_CHARS)) {
    throw bad('seed image');
  }
  if (m.backedUpAt !== undefined && !isNum(m.backedUpAt)) throw bad('seed backedUpAt');
  return {
    id: m.id,
    name: m.name,
    color: m.color,
    emoji: m.emoji,
    createdAt: m.createdAt,
    ...(m.image !== undefined ? { image: m.image as string } : {}),
    ...(m.backedUpAt !== undefined ? { backedUpAt: m.backedUpAt as number } : {}),
  };
}

function readSeed(x: unknown): SeedRecord {
  const m = x as Record<string, unknown>;
  const meta = readMeta(m);
  if (!isStr(m.key)) throw bad('seed key');
  const key = fromB64(m.key);
  if (key.length !== SEED_BYTES) throw bad('seed key length');
  return { ...meta, key };
}

function writeMeta(s: SeedMeta): SeedMeta {
  return {
    id: s.id,
    name: s.name,
    color: s.color,
    emoji: s.emoji,
    createdAt: s.createdAt,
    ...(s.image !== undefined ? { image: s.image } : {}),
    ...(s.backedUpAt !== undefined ? { backedUpAt: s.backedUpAt } : {}),
  };
}

function writeSeed(s: SeedRecord): object {
  return { ...writeMeta(s), key: toB64(s.key) };
}

function readSite(x: unknown): Site {
  const s = x as Record<string, unknown>;
  if (typeof s !== 'object' || s === null) throw bad('site');
  if (!isStr(s.id) || !isStr(s.phrase) || !Array.isArray(s.chain) || !s.chain.every(isStr) || s.chain.length === 0) throw bad('site fields');
  if (!Number.isInteger(s.counter) || (s.counter as number) < 1 || !isNum(s.createdAt) || !isNum(s.updatedAt)) throw bad('site counter');
  if (s.note !== undefined && !isStr(s.note)) throw bad('site note');
  let policy: Policy;
  try {
    policy = canonicalPolicy(s.policy as Policy);
  } catch {
    throw bad('site policy');
  }
  if (normalizePhrase(s.phrase) !== s.phrase) throw bad('site phrase is not normalized');
  return {
    id: s.id,
    phrase: s.phrase,
    chain: [...(s.chain as string[])],
    counter: s.counter as number,
    policy,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    ...(s.note !== undefined ? { note: s.note as string } : {}),
  };
}

function readLocked(x: unknown): LockedGroup {
  const g = x as Record<string, unknown>;
  if (typeof g !== 'object' || g === null || !isStr(g.id) || !isStr(g.name) || !Array.isArray(g.seeds)) throw bad('locked group');
  const box = parseBox(g.box);
  if (box.kind !== 'locked') throw bad('locked group box kind');
  return { id: g.id, name: g.name, seeds: g.seeds.map(readMeta), box };
}

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

function parseJson(bytes: Uint8Array): Record<string, unknown> {
  try {
    const v = JSON.parse(dec.decode(bytes));
    if (typeof v !== 'object' || v === null) throw new Error();
    return v;
  } catch {
    throw bad('not JSON');
  } finally {
    wipe(bytes);
  }
}

function newId(): string {
  return toHex(globalThis.crypto.getRandomValues(new Uint8Array(8)));
}

// ---------- the session ----------

export interface NewSeedInput {
  name: string;
  color: string;
  emoji: string;
  image?: string;
}

export type SeedPatch = Partial<Omit<NewSeedInput, 'image'>> & { image?: string | null };

export interface NewSiteInput {
  phrase: string;
  chain: string[];
  policy?: Partial<Policy>;
  counter?: number;
  note?: string;
}

export class Vault {
  #key: BoxKey | null;
  #seeds = new Map<string, SeedRecord>();
  #sites = new Map<string, Site>();
  #locked = new Map<string, LockedGroup>();
  /** Unlocked locked groups: their key and their seeds. */
  #open = new Map<string, { key: BoxKey; seeds: Map<string, SeedRecord> }>();
  #now: () => number;

  private constructor(key: BoxKey, now: () => number) {
    this.#key = key;
    this.#now = now;
  }

  /** Create an empty vault. Runs Argon2id once. */
  static async create(passphrase: string, opts: DeriveOptions & { now?: () => number } = {}): Promise<Vault> {
    checkNewPassphrase(passphrase);
    return new Vault(await newBoxKey(passphrase, 'vault', opts), opts.now ?? Date.now);
  }

  /** Open a vault file (or a backup, which is the same format). Runs Argon2id once. */
  static async unlock(file: Box | string, passphrase: string, opts: { now?: () => number } = {}): Promise<Vault> {
    const box = parseBox(typeof file === 'string' ? safeJson(file) : file);
    if (box.kind !== 'vault') throw new VaultError('this file is not a vault');
    const key = await boxKeyFor(box, passphrase);
    const data = parseJson(await open(key, box));
    const v = new Vault(key, opts.now ?? Date.now);
    if (data.v !== DATA_VERSION) throw bad('version');
    if (!Array.isArray(data.seeds) || !Array.isArray(data.sites) || !Array.isArray(data.locked)) throw bad('top level');
    for (const s of data.seeds.map(readSeed)) v.#seeds.set(s.id, s);
    for (const s of data.sites.map(readSite)) v.#sites.set(s.id, s);
    for (const g of data.locked.map(readLocked)) v.#locked.set(g.id, g);
    return v;
  }

  get fingerprint(): Fingerprint {
    return this.#need().fingerprint;
  }

  get isLocked(): boolean {
    return this.#key === null;
  }

  #need(): BoxKey {
    if (!this.#key) throw new VaultError('the vault is locked');
    return this.#key;
  }

  /** Encrypt the current state. Store the result, or export it as a backup file. */
  async seal(): Promise<Box> {
    const key = this.#need();
    const data = {
      v: DATA_VERSION,
      seeds: [...this.#seeds.values()].map(writeSeed),
      sites: [...this.#sites.values()],
      locked: [...this.#locked.values()].map((g) => ({ id: g.id, name: g.name, seeds: g.seeds.map(writeMeta), box: g.box })),
    };
    const bytes = enc.encode(JSON.stringify(data));
    try {
      return await seal(key, bytes);
    } finally {
      wipe(bytes);
    }
  }

  /** A backup file: the sealed vault as pretty JSON. Locked groups stay sealed under their own passphrases. */
  async exportBackup(): Promise<string> {
    const box = await this.seal();
    const t = this.#now();
    for (const s of this.#seeds.values()) s.backedUpAt = t;
    return JSON.stringify(box, null, 2) + '\n';
  }

  /** New master passphrase: new salt, same seeds, so every password stays the same. */
  async changePassphrase(newPassphrase: string, opts: DeriveOptions = {}): Promise<void> {
    this.#need();
    checkNewPassphrase(newPassphrase);
    this.#key = await newBoxKey(newPassphrase, 'vault', opts);
  }

  /** Wipe every key from memory. The object is unusable afterwards. */
  lock(): void {
    for (const s of this.#seeds.values()) wipe(s.key);
    for (const g of this.#open.values()) for (const s of g.seeds.values()) wipe(s.key);
    this.#seeds.clear();
    this.#sites.clear();
    this.#locked.clear();
    this.#open.clear();
    this.#key = null;
  }

  // ----- seeds -----

  seeds(): SeedMeta[] {
    this.#need();
    return [...this.#seeds.values()].map(writeMeta);
  }

  addSeed(input: NewSeedInput): SeedMeta {
    return this.#addSeed(input, generateSeed());
  }

  /** Restore a seed from its 24 words. */
  importSeed(words: string | readonly string[], input: NewSeedInput): SeedMeta {
    const key = mnemonicToSeed(words);
    for (const s of this.#allSeeds()) {
      if (s.key.every((b, i) => b === key[i])) {
        wipe(key);
        throw new VaultError(`that seed is already in the garden as “${s.name}”`);
      }
    }
    return this.#addSeed(input, key);
  }

  #addSeed(input: NewSeedInput, key: Uint8Array): SeedMeta {
    this.#need();
    const meta = readMeta({ ...input, id: newId(), createdAt: this.#now() });
    this.#seeds.set(meta.id, { ...meta, key });
    return meta;
  }

  /** Change a seed's cosmetics. Pass `image: null` to remove its image. */
  updateSeed(id: string, patch: SeedPatch): SeedMeta {
    const s = this.#seed(id);
    const { image, ...rest } = patch;
    const base = writeMeta(s);
    if (image === null) delete base.image;
    const next = readMeta({ ...base, ...rest, ...(typeof image === 'string' ? { image } : {}) });
    if (next.image === undefined) delete s.image;
    Object.assign(s, next);
    return writeMeta(s);
  }

  /** Remove a seed. Refuses while a site still uses it, because those passwords would be lost. */
  removeSeed(id: string): void {
    this.#need();
    const s = this.#seeds.get(id);
    if (!s) throw new VaultError('no such seed (locked seeds are removed by unlocking their group)');
    const users = [...this.#sites.values()].filter((x) => x.chain.includes(id));
    if (users.length) throw new VaultError(`still used by ${users.length} site(s); remove or move them first`);
    wipe(s.key);
    this.#seeds.delete(id);
  }

  /** The seed's 24-word paper backup. Locked seeds need their group unlocked. */
  mnemonic(id: string): string[] {
    return seedToMnemonic(this.#seed(id).key);
  }

  markBackedUp(id: string): void {
    this.#seed(id).backedUpAt = this.#now();
  }

  #allSeeds(): SeedRecord[] {
    return [...this.#seeds.values(), ...[...this.#open.values()].flatMap((g) => [...g.seeds.values()])];
  }

  #seed(id: string): SeedRecord {
    this.#need();
    const s = this.#seeds.get(id);
    if (s) return s;
    for (const g of this.#open.values()) {
      const t = g.seeds.get(id);
      if (t) return t;
    }
    const group = [...this.#locked.values()].find((g) => g.seeds.some((m) => m.id === id));
    if (group) throw new LockedError(group.id);
    throw new VaultError('no such seed');
  }

  // ----- sites -----

  sites(): Site[] {
    this.#need();
    return [...this.#sites.values()].map((s) => ({ ...s, chain: [...s.chain], policy: { ...s.policy } }));
  }

  #knownSeed(id: string): boolean {
    return this.#seeds.has(id) || [...this.#locked.values()].some((g) => g.seeds.some((m) => m.id === id));
  }

  addSite(input: NewSiteInput): Site {
    this.#need();
    if (input.chain.length === 0 || !input.chain.every((id) => this.#knownSeed(id))) throw new VaultError('the chain names an unknown seed');
    const t = this.#now();
    const site = readSite({
      id: newId(),
      phrase: normalizePhrase(input.phrase),
      chain: input.chain,
      counter: input.counter ?? 1,
      policy: canonicalPolicy(input.policy),
      createdAt: t,
      updatedAt: t,
      ...(input.note !== undefined ? { note: input.note } : {}),
    });
    const dupe = [...this.#sites.values()].find((s) => s.phrase === site.phrase && s.chain.join() === site.chain.join());
    if (dupe) throw new VaultError('that phrase already exists for this seed');
    this.#sites.set(site.id, site);
    return { ...site };
  }

  updateSite(id: string, patch: Partial<Omit<NewSiteInput, 'phrase'>>): Site {
    const s = this.#site(id);
    if (patch.chain && (patch.chain.length === 0 || !patch.chain.every((c) => this.#knownSeed(c)))) {
      throw new VaultError('the chain names an unknown seed');
    }
    const next = readSite({
      ...s,
      ...(patch.chain ? { chain: patch.chain } : {}),
      ...(patch.counter !== undefined ? { counter: patch.counter } : {}),
      ...(patch.policy ? { policy: canonicalPolicy({ ...s.policy, ...patch.policy }) } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      updatedAt: this.#now(),
    });
    this.#sites.set(id, next);
    return { ...next };
  }

  /** Rotate one site's password (counter + 1). The seed and other sites are unaffected. */
  rotate(id: string): Site {
    return this.updateSite(id, { counter: this.#site(id).counter + 1 });
  }

  removeSite(id: string): void {
    this.#site(id);
    this.#sites.delete(id);
  }

  #site(id: string): Site {
    this.#need();
    const s = this.#sites.get(id);
    if (!s) throw new VaultError('no such site');
    return s;
  }

  /** Derive a site's password. Throws LockedError if its chain includes a locked seed. */
  password(id: string): string {
    const s = this.#site(id);
    return derivePassword({ seeds: s.chain.map((c) => this.#seed(c).key), phrase: s.phrase, counter: s.counter, policy: s.policy });
  }

  /** Derive without saving a site (for a quick one-off). */
  derive(input: NewSiteInput): string {
    this.#need();
    return derivePassword({
      seeds: input.chain.map((c) => this.#seed(c).key),
      phrase: input.phrase,
      counter: input.counter ?? 1,
      ...(input.policy ? { policy: input.policy } : {}),
    });
  }

  // ----- locked groups -----

  lockedGroups(): LockedGroupInfo[] {
    this.#need();
    return [...this.#locked.values()].map((g) => ({ id: g.id, name: g.name, seeds: g.seeds.map(writeMeta), unlocked: this.#open.has(g.id) }));
  }

  /**
   * Move seeds behind a second passphrase in a new locked group. Their keys leave the main vault,
   * so the master passphrase alone can no longer derive passwords that use them.
   */
  async lockSeeds(name: string, seedIds: string[], passphrase: string, opts: DeriveOptions = {}): Promise<LockedGroupInfo> {
    this.#need();
    checkNewPassphrase(passphrase);
    if (seedIds.length === 0) throw new VaultError('choose at least one seed to lock');
    const records = seedIds.map((id) => {
      const s = this.#seeds.get(id);
      if (!s) throw new VaultError('only unlocked, top-level seeds can be locked');
      return s;
    });
    const key = await newBoxKey(passphrase, 'locked', opts);
    const id = newId();
    const group: LockedGroup = { id, name, seeds: records.map(writeMeta), box: await sealGroup(key, records) };
    this.#locked.set(id, group);
    for (const s of records) {
      this.#seeds.delete(s.id);
      wipe(s.key);
    }
    return { id, name, seeds: group.seeds, unlocked: false };
  }

  /** Unlock a group for this session. Runs Argon2id once. */
  async unlockGroup(groupId: string, passphrase: string): Promise<void> {
    this.#need();
    const g = this.#locked.get(groupId);
    if (!g) throw new VaultError('no such locked group');
    if (this.#open.has(groupId)) return;
    const key = await boxKeyFor(g.box, passphrase);
    const data = parseJson(await open(key, g.box));
    if (data.v !== DATA_VERSION || !Array.isArray(data.seeds)) throw bad('locked group contents');
    const seeds = new Map(data.seeds.map(readSeed).map((s) => [s.id, s] as const));
    this.#open.set(groupId, { key, seeds });
  }

  /** Lock a group again and wipe its keys from memory. */
  relockGroup(groupId: string): void {
    const g = this.#open.get(groupId);
    if (!g) return;
    for (const s of g.seeds.values()) wipe(s.key);
    this.#open.delete(groupId);
  }

  /** Lock every group (e.g. on idle) while keeping the vault itself open. */
  relockAll(): void {
    for (const id of [...this.#open.keys()]) this.relockGroup(id);
  }

  /** Save cosmetic edits to an unlocked group's seeds back into its box. */
  async resealGroup(groupId: string): Promise<void> {
    const o = this.#open.get(groupId);
    const g = this.#locked.get(groupId);
    if (!o || !g) throw new VaultError('unlock the group first');
    g.box = await sealGroup(o.key, [...o.seeds.values()]);
    g.seeds = [...o.seeds.values()].map(writeMeta);
  }
}

async function sealGroup(key: BoxKey, seeds: SeedRecord[]): Promise<Box> {
  const bytes = enc.encode(JSON.stringify({ v: DATA_VERSION, seeds: seeds.map(writeSeed) }));
  try {
    return await seal(key, bytes);
  } finally {
    wipe(bytes);
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    throw new VaultError('not a Walled Garden file');
  }
}
