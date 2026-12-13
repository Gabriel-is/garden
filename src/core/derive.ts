/** Chain keys and site passwords, docs/DERIVATION.md §3 and §5. */
import { expand, extract } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concat, lp, u32, u8, utf8, wipe } from './bytes';
import { normalizePhrase } from './normalize';
import { alphabet, canonicalPolicy, requiredSets, RULE_CODE, type Policy } from './policy';

export const DERIVATION_VERSION = 1;
export const SEED_BYTES = 32;
export const MAX_COUNTER = 0xffffffff;

const LABEL_ROOT = utf8('walled-garden/v1');
const LABEL_CHAIN = utf8('walled-garden/v1/chain');
const LABEL_PASSWORD = utf8('walled-garden/v1/password');
const STREAM_BYTES = 255 * 32;

export class DerivationError extends Error {
  override name = 'DerivationError';
}

function assertSeed(s: Uint8Array): void {
  if (!(s instanceof Uint8Array) || s.length !== SEED_BYTES) {
    throw new DerivationError(`a seed must be ${SEED_BYTES} bytes`);
  }
}

/**
 * Fold an ordered chain of seeds into one 32-byte key. A one-seed chain returns a copy of that seed.
 * The caller owns the result and should wipe() it when done.
 */
export function chainKey(seeds: readonly Uint8Array[]): Uint8Array {
  if (seeds.length === 0) throw new DerivationError('a chain needs at least one seed');
  seeds.forEach(assertSeed);
  let k = seeds[0]!.slice();
  for (const s of seeds.slice(1)) {
    const msg = concat(LABEL_CHAIN, k);
    const next = hmac(sha256, s, msg);
    wipe(k, msg);
    k = next;
  }
  return k;
}

export interface SiteRequest {
  /** One seed, or an ordered chain of seeds. */
  seeds: readonly Uint8Array[];
  /** The phrase as typed. It's normalized here. */
  phrase: string;
  /** Rotation counter, 1 to 2^32-1. Defaults to 1. */
  counter?: number;
  policy?: Partial<Policy>;
}

/** Build the HKDF info field (exported for tests and the spec cross-check). */
export function passwordInfo(normalizedPhrase: string, counter: number, p: Policy): Uint8Array {
  return concat(
    lp(LABEL_PASSWORD),
    u32(counter),
    lp(utf8(normalizedPhrase)),
    u8(p.length),
    u8(RULE_CODE[p.lower]),
    u8(RULE_CODE[p.upper]),
    u8(RULE_CODE[p.digits]),
    u8(RULE_CODE[p.symbols]),
    lp(utf8(p.symbolSet)),
  );
}

/** Map a byte stream to a policy-compliant password by rejection sampling. */
export function sample(stream: Uint8Array, p: Policy): string {
  const chars = alphabet(p);
  const n = chars.length;
  const limit = 256 - (256 % n);
  const required = requiredSets(p);
  let i = 0;
  for (;;) {
    let candidate = '';
    while (candidate.length < p.length) {
      if (i >= stream.length) throw new DerivationError('byte stream exhausted (should never happen)');
      const b = stream[i++]!;
      if (b < limit) candidate += chars[b % n];
    }
    if (required.every((set) => [...candidate].some((ch) => set.includes(ch)))) return candidate;
  }
}

/** Derive the password for one site. Deterministic: same inputs, same output, forever (for v1). */
export function derivePassword(req: SiteRequest): string {
  const counter = req.counter ?? 1;
  if (!Number.isInteger(counter) || counter < 1 || counter > MAX_COUNTER) {
    throw new DerivationError(`counter must be an integer from 1 to ${MAX_COUNTER}`);
  }
  const phrase = normalizePhrase(req.phrase);
  const policy = canonicalPolicy(req.policy);

  const key = chainKey(req.seeds);
  const prk = extract(sha256, key, LABEL_ROOT);
  const info = passwordInfo(phrase, counter, policy);
  const stream = expand(sha256, prk, info, STREAM_BYTES);
  try {
    return sample(stream, policy);
  } finally {
    wipe(key, prk, stream);
  }
}
