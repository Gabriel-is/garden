import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extract } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { canonicalPolicy, chainKey, derivePassword, fingerprint, fromHex, normalizePhrase, toHex } from '../src/core';
import { BLOCK_BYTES, passwordInfo, streamOf } from '../src/core/derive';
import { utf8 } from '../src/core/bytes';

interface Vectors {
  seeds: Record<string, string>;
  normalize: { name: string; input: string; expected: string }[];
  chain: { name: string; seeds: string[]; expected: string }[];
  password: { name: string; seeds: string[]; phrase: string; counter?: number; policy?: object; expected: string }[];
  fingerprint: { name: string; seed: string; expected: object }[];
  stream: { name: string; seeds: string[]; phrase: string; counter?: number; policy?: object; block: number; offset: number; bytes: number; expected: string }[];
}

const v: Vectors = JSON.parse(readFileSync(new URL('./vectors/v1.json', import.meta.url), 'utf8'));
const seed = (k: string) => fromHex(v.seeds[k]!);

describe('v1 test vectors (shared with tools/reference.py)', () => {
  it.each(v.normalize)('normalize: $name', ({ input, expected }) => {
    expect(normalizePhrase(input)).toBe(expected);
  });
  it.each(v.chain)('chain: $name', ({ seeds, expected }) => {
    expect(toHex(chainKey(seeds.map(seed)))).toBe(expected);
  });
  it.each(v.password)('password: $name', ({ seeds, phrase, counter, policy, expected }) => {
    expect(derivePassword({ seeds: seeds.map(seed), phrase, ...(counter ? { counter } : {}), ...(policy ? { policy } : {}) })).toBe(expected);
  });
  it.each(v.fingerprint)('fingerprint: $name', ({ seed: s, expected }) => {
    expect(fingerprint(seed(s))).toEqual(expected);
  });
  it.each(v.stream)('stream: $name', ({ seeds, phrase, counter, policy, block, offset, bytes, expected }) => {
    const prk = extract(sha256, chainKey(seeds.map(seed)), utf8('walled-garden/v1'));
    const info = passwordInfo(normalizePhrase(phrase), counter ?? 1, canonicalPolicy(policy as object));
    const next = streamOf(prk, info, () => {});
    const start = block * BLOCK_BYTES + offset;
    for (let i = 0; i < start; i++) next();
    const out = new Uint8Array(bytes);
    for (let i = 0; i < bytes; i++) out[i] = next()!;
    expect(toHex(out)).toBe(expected);
  });
  it('covers enough ground', () => {
    expect(v.password.length).toBeGreaterThanOrEqual(20);
  });
});
