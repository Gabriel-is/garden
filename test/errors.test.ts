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
import { sample } from '../src/core/derive';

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
    expect(() => normalizePhrase('gmail\uD800')).toThrow(PhraseError);
    expect(() => normalizePhrase('\uDC00gmail')).toThrow(PhraseError);
    expect(normalizePhrase('\uD83C\uDF31')).toBe('🌱');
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
    expect(() => canonicalPolicy({ lower: 'toString' as never })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ digits: 'constructor' as never })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: undefined as never })).toThrow(PolicyError);
    expect(() => canonicalPolicy({ symbolSet: 42 as never })).toThrow(PolicyError);
  });

  it('sampling continues into later blocks instead of failing', () => {
    // A source that yields only rejected bytes for the first 8160 reads, then good ones.
    let i = 0;
    const next = () => (i++ < 8160 ? 255 : 0);
    const p = canonicalPolicy({ length: 4, lower: 'on', upper: 'off', digits: 'off', symbols: 'off' });
    expect(sample(next, p)).toBe('aaaa');
    expect(() => sample(() => undefined, p)).toThrow(DerivationError);
  });

  it('the worst allowed policy still derives', () => {
    for (let k = 0; k < 50; k++) {
      expect(derivePassword({ seeds: [s], phrase: `site ${k}`, policy: { length: 4, symbolSet: '!' } })).toMatch(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*!)[a-zA-Z\d!]{4}$/,
      );
    }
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
