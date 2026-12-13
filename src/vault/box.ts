/**
 * Sealed boxes: Argon2id + AES-256-GCM, with the header bound as associated data so nobody can
 * swap parameters or ciphertexts between files. The same format is used for the vault, for locked
 * seed groups and for backup exports.
 */
import { utf8, wipe } from '../core/bytes';
import { fromB64, toB64 } from './b64';
import { checkCost, DEFAULT_COST, stretch, type KdfParams } from './kdf';
import type { Fingerprint } from '../core/fingerprint';

export const BOX_FORMAT = 'walled-garden-box';
export const BOX_VERSION = 1;

export type BoxKind = 'vault' | 'locked';

export interface BoxHeader {
  format: typeof BOX_FORMAT;
  v: typeof BOX_VERSION;
  kind: BoxKind;
  kdf: KdfParams;
  cipher: { alg: 'AES-256-GCM'; iv: string };
}

export interface Box extends BoxHeader {
  ct: string;
}

export class BoxError extends Error {
  override name = 'BoxError';
}

const subtle = () => globalThis.crypto.subtle;

/** Canonical bytes of the header (fixed key order), used as AES-GCM associated data. */
export function headerAad(h: BoxHeader): Uint8Array {
  return utf8(
    JSON.stringify([h.format, h.v, h.kind, h.kdf.alg, h.kdf.m, h.kdf.t, h.kdf.p, h.kdf.salt, h.cipher.alg, h.cipher.iv]),
  );
}

/** An unlocked box key, held as a non-extractable CryptoKey so the raw bytes don't linger. */
export interface BoxKey {
  key: CryptoKey;
  kdf: KdfParams;
  kind: BoxKind;
  fingerprint: Fingerprint;
}

async function importKek(kek: Uint8Array): Promise<CryptoKey> {
  try {
    return await subtle().importKey('raw', kek as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } finally {
    wipe(kek);
  }
}

export interface DeriveOptions {
  cost?: Pick<KdfParams, 'm' | 't' | 'p'>;
  /** Tests only: fixed salt. */
  salt?: Uint8Array;
}

/** Stretch a passphrase into a fresh box key with a new random salt. */
export async function newBoxKey(passphrase: string, kind: BoxKind, opts: DeriveOptions = {}): Promise<BoxKey> {
  const cost = opts.cost ?? DEFAULT_COST;
  const salt = opts.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const s = stretch(passphrase, salt, cost);
  const kdf: KdfParams = { alg: 'argon2id', m: cost.m, t: cost.t, p: cost.p, salt: toB64(salt) };
  return { key: await importKek(s.kek), kdf, kind, fingerprint: s.fingerprint };
}

export function parseBox(input: unknown): Box {
  const b = input as Box;
  const bad = () => new BoxError('not a Walled Garden file, or it is damaged');
  if (typeof b !== 'object' || b === null || b.format !== BOX_FORMAT) throw bad();
  if (b.v !== BOX_VERSION) throw new BoxError(`unsupported file version ${String(b.v)}`);
  if (b.kind !== 'vault' && b.kind !== 'locked') throw bad();
  if (typeof b.kdf !== 'object' || b.kdf === null || b.kdf.alg !== 'argon2id' || typeof b.kdf.salt !== 'string') throw bad();
  if (typeof b.cipher !== 'object' || b.cipher === null || b.cipher.alg !== 'AES-256-GCM' || typeof b.cipher.iv !== 'string') throw bad();
  if (typeof b.ct !== 'string') throw bad();
  try {
    if (fromB64(b.kdf.salt).length !== 16 || fromB64(b.cipher.iv).length !== 12) throw bad();
    fromB64(b.ct);
  } catch {
    throw bad();
  }
  checkCost(b.kdf);
  return {
    format: BOX_FORMAT,
    v: BOX_VERSION,
    kind: b.kind,
    kdf: { alg: 'argon2id', m: b.kdf.m, t: b.kdf.t, p: b.kdf.p, salt: b.kdf.salt },
    cipher: { alg: 'AES-256-GCM', iv: b.cipher.iv },
    ct: b.ct,
  };
}

/** Re-derive the key for an existing box from its passphrase. */
export async function boxKeyFor(box: Box, passphrase: string): Promise<BoxKey> {
  const b = parseBox(box);
  const s = stretch(passphrase, fromB64(b.kdf.salt), b.kdf);
  return { key: await importKek(s.kek), kdf: b.kdf, kind: b.kind, fingerprint: s.fingerprint };
}

/** Encrypt bytes under a box key. A fresh random IV every time. */
export async function seal(k: BoxKey, plaintext: Uint8Array, iv?: Uint8Array): Promise<Box> {
  const nonce = iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const header: BoxHeader = { format: BOX_FORMAT, v: BOX_VERSION, kind: k.kind, kdf: k.kdf, cipher: { alg: 'AES-256-GCM', iv: toB64(nonce) } };
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: nonce as Uint8Array<ArrayBuffer>, additionalData: headerAad(header) as Uint8Array<ArrayBuffer> },
    k.key,
    plaintext as Uint8Array<ArrayBuffer>,
  );
  return { ...header, ct: toB64(new Uint8Array(ct)) };
}

/** Decrypt. A wrong passphrase and a tampered file look the same, on purpose. */
export async function open(k: BoxKey, box: Box): Promise<Uint8Array> {
  const b = parseBox(box);
  if (b.kind !== k.kind || b.kdf.salt !== k.kdf.salt) throw new BoxError('this key belongs to a different file');
  try {
    const pt = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromB64(b.cipher.iv) as Uint8Array<ArrayBuffer>, additionalData: headerAad(b) as Uint8Array<ArrayBuffer> },
      k.key,
      fromB64(b.ct) as Uint8Array<ArrayBuffer>,
    );
    return new Uint8Array(pt);
  } catch {
    throw new BoxError('wrong passphrase, or the file has been changed');
  }
}
