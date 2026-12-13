/** Passphrase stretching: Argon2id, then HKDF to separate the encryption key from the fingerprint. */
import { argon2id } from '@noble/hashes/argon2.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8, wipe } from '../core/bytes';
import { fingerprint, type Fingerprint } from '../core/fingerprint';

export interface KdfParams {
  alg: 'argon2id';
  /** Memory in KiB. */
  m: number;
  /** Iterations. */
  t: number;
  /** Parallelism. */
  p: number;
  /** 16 random bytes, base64. */
  salt: string;
}

/** About 0.4 s on an M-series Mac, about 1 s on a typical laptop. */
export const DEFAULT_COST = { m: 131072, t: 3, p: 1 } as const;
/** Floor for anything we create or open. OWASP's minimum Argon2id recommendation is 19 MiB, t=2. */
export const MIN_COST = { m: 65536, t: 2, p: 1 } as const;
/** Ceiling, so a hostile file can't make us allocate gigabytes. */
export const MAX_COST = { m: 1048576, t: 20, p: 4 } as const;
export const MIN_PASSPHRASE_CHARS = 10;

export class PassphraseError extends Error {
  override name = 'PassphraseError';
}

/**
 * Passphrases are NFKC-normalized only. Unlike site phrases they are not lowercased or trimmed:
 * case and spaces are entropy here. NFKC means the same passphrase typed on different keyboards
 * or IMEs still unlocks.
 */
export function normalizePassphrase(passphrase: string): string {
  const p = passphrase.normalize('NFKC');
  if (/\p{Cs}/u.test(p)) throw new PassphraseError('passphrase is not valid Unicode');
  return p;
}

export function checkNewPassphrase(passphrase: string): void {
  const p = normalizePassphrase(passphrase);
  if ([...p].length < MIN_PASSPHRASE_CHARS) {
    throw new PassphraseError(`use at least ${MIN_PASSPHRASE_CHARS} characters (a few random words is best)`);
  }
}

export function checkCost(k: Pick<KdfParams, 'm' | 't' | 'p'>): void {
  const ok = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!ok(k.m, MIN_COST.m, MAX_COST.m) || !ok(k.t, MIN_COST.t, MAX_COST.t) || !ok(k.p, MIN_COST.p, MAX_COST.p)) {
    throw new PassphraseError('key-stretching parameters are outside the allowed range');
  }
}

export interface Stretched {
  /** 32-byte AES-256-GCM key. Wipe after importing. */
  kek: Uint8Array;
  fingerprint: Fingerprint;
}

export function stretch(passphrase: string, salt: Uint8Array, cost: Pick<KdfParams, 'm' | 't' | 'p'>): Stretched {
  checkCost(cost);
  if (salt.length !== 16) throw new PassphraseError('salt must be 16 bytes');
  const pw = utf8(normalizePassphrase(passphrase));
  const root = argon2id(pw, salt, { m: cost.m, t: cost.t, p: cost.p, dkLen: 32 });
  try {
    return {
      kek: hkdf(sha256, root, undefined, utf8('walled-garden/v1/vault-kek'), 32),
      fingerprint: fingerprint(root),
    };
  } finally {
    wipe(root, pw);
  }
}
