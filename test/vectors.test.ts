import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chainKey, derivePassword, fingerprint, fromHex, normalizePhrase, toHex } from '../src/core';

interface Vectors {
  seeds: Record<string, string>;
  normalize: { name: string; input: string; expected: string }[];
  chain: { name: string; seeds: string[]; expected: string }[];
  password: { name: string; seeds: string[]; phrase: string; counter?: number; policy?: object; expected: string }[];
  fingerprint: { name: string; seed: string; expected: object }[];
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
  it('covers enough ground', () => {
    expect(v.password.length).toBeGreaterThanOrEqual(20);
  });
});
