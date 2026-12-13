import { describe, expect, it } from 'vitest';
import {
  canonicalPolicy,
  chainKey,
  DerivationError,
  derivePassword,
  entropyBits,
  generateSeed,
  normalizePhrase,
  PhraseError,
  PolicyError,
} from '../src/core';

const s = new Uint8Array(32).fill(1);

describe('input validation', () => {
  it('rejects bad seeds and empty chains', () => {
    expect(() => chainKey([])).toThrow(DerivationError);
    expect(() => chainKey([new Uint8Array(31)])).toThrow(DerivationError);
    expect(() => derivePassword({ seeds: [new Uint8Array(33)], phrase: 'x' })).toThrow(DerivationError);
  });

  it('rejects bad counters', () => {
    for (const counter of [0, -1, 1.5, 2 ** 32, NaN]) {
      expect(() => derivePassword({ seeds: [s], phrase: 'x', counter })).toThrow(DerivationError);
    }
  });

  it('rejects empty and oversized phrases', () => {
    expect(() => normalizePhrase('')).toThrow(PhraseError);
    expect(() => normalizePhrase(' \t　﻿ ')).toThrow(PhraseError);
    expect(() => normalizePhrase('a'.repeat(1025))).toThrow(PhraseError);
    expect(normalizePhrase('a'.repeat(1024))).toHaveLength(1024);
  });

  it('rejects bad policies', () => {
    expect(() => canonicalPolicy({ length: 3 })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ length: 129 })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ length: 10.5 })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ lower: 'off', upper: 'off', digits: 'off', symbols: 'off' })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: 'a' })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: ' ' })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: '' })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: '€' })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ lower: 'yes' as never })).toThrow(PolicyError);
  });

  it('canonicalizes symbols and ignores the set when symbols are off', () => {
    expect(canonicalPolicy({ symbolSet: '$#@!!' }).symbolSet).toBe('!#$@');
    expect(canonicalPolicy({ symbols: 'off', symbolSet: '!' }).symbolSet).toBe('');
  });

  it('default policy is strong', () => {
    expect(entropyBits(canonicalPolicy())).toBeGreaterThan(200);
  });

  it('chain does not mutate or alias its inputs', () => {
    const a = generateSeed();
    const copy = a.slice();
    const k = chainKey([a]);
    k.fill(0);
    expect(a).toEqual(copy);
  });

  it('generateSeed gives fresh 32-byte values', () => {
    const a = generateSeed();
    const b = generateSeed();
    expect(a).toHaveLength(32);
    expect(a).not.toEqual(b);
  });
});
