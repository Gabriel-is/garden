import { expand } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ALL_SYMBOLS, canonicalPolicy, derivePassword, normalizePhrase, type ClassRule, type Policy } from '../src/core';
import { alphabet, DIGITS, LOWER, UPPER } from '../src/core/policy';
import { bytesOf, sample } from '../src/core/derive';

const seedArb = fc.uint8Array({ minLength: 32, maxLength: 32 });
const phraseArb = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => {
  try {
    normalizePhrase(s);
    return true;
  } catch {
    return false;
  }
});
const ruleArb = fc.constantFrom<ClassRule>('off', 'on', 'required');
const policyArb = fc
  .record({
    length: fc.integer({ min: 4, max: 128 }),
    lower: ruleArb,
    upper: ruleArb,
    digits: ruleArb,
    symbols: ruleArb,
    symbolSet: fc.subarray([...ALL_SYMBOLS], { minLength: 1 }).map((a) => a.join('')),
  })
  .filter((p) => [p.lower, p.upper, p.digits, p.symbols].some((r) => r !== 'off'));

function complies(pw: string, p: Policy): boolean {
  const sets: [ClassRule, string][] = [
    [p.lower, LOWER],
    [p.upper, UPPER],
    [p.digits, DIGITS],
    [p.symbols, p.symbolSet],
  ];
  const allowed = alphabet(p);
  return (
    [...pw].length === p.length &&
    [...pw].every((c) => allowed.includes(c)) &&
    sets.every(([rule, set]) => rule !== 'required' || [...pw].some((c) => set.includes(c)))
  );
}

describe('properties', () => {
  it('is deterministic', () => {
    fc.assert(
      fc.property(seedArb, phraseArb, fc.integer({ min: 1, max: 1000 }), (s, phrase, counter) => {
        const a = derivePassword({ seeds: [s], phrase, counter });
        const b = derivePassword({ seeds: [s.slice()], phrase, counter });
        expect(a).toBe(b);
      }),
      { numRuns: 200 },
    );
  });

  it('always complies with the policy', () => {
    fc.assert(
      fc.property(seedArb, phraseArb, policyArb, (s, phrase, policy) => {
        const pw = derivePassword({ seeds: [s], phrase, policy });
        expect(complies(pw, canonicalPolicy(policy))).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it('normalization is idempotent', () => {
    fc.assert(
      fc.property(phraseArb, (p) => {
        const once = normalizePhrase(p);
        expect(normalizePhrase(once)).toBe(once);
      }),
      { numRuns: 1000 },
    );
  });

  it('phrases equal after normalization give equal passwords', () => {
    fc.assert(
      fc.property(seedArb, fc.stringMatching(/^[a-z0-9]{1,12}$/), (s, p) => {
        const plain = derivePassword({ seeds: [s], phrase: p });
        expect(derivePassword({ seeds: [s], phrase: `  ${p.toUpperCase()}\t` })).toBe(plain);
      }),
      { numRuns: 100 },
    );
  });

  it('counter, phrase, seed, chain order and policy each change the output', () => {
    fc.assert(
      fc.property(seedArb, seedArb, phraseArb, (a, b, phrase) => {
        fc.pre(a.some((x, i) => x !== b[i]));
        const base = derivePassword({ seeds: [a], phrase });
        expect(derivePassword({ seeds: [a], phrase, counter: 2 })).not.toBe(base);
        expect(derivePassword({ seeds: [b], phrase })).not.toBe(base);
        expect(derivePassword({ seeds: [a], phrase: phrase + 'x' })).not.toBe(base);
        expect(derivePassword({ seeds: [a, b], phrase })).not.toBe(derivePassword({ seeds: [b, a], phrase }));
        // Changing length gives an unrelated password, not a prefix.
        const longer = derivePassword({ seeds: [a], phrase, policy: { length: 33 } });
        expect(longer.startsWith(base)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe('no modulo bias', () => {
  // Chi-square goodness of fit for uniform output. 94-symbol alphabet, 94 bins, df = 93.
  // Critical value at p = 0.0001 is about 152.6 (we use 155). A biased `byte % 94` mapping scores in
  // the hundreds even on the small 8160-byte control sample below.
  const CRIT_93 = 155;

  function chiSquare(counts: Map<string, number>, bins: number, total: number): number {
    const e = total / bins;
    let x = 0;
    for (const c of counts.values()) x += (c - e) ** 2 / e;
    x += (bins - counts.size) * e; // empty bins
    return x;
  }

  it('sample() is uniform over the alphabet given uniform bytes', () => {
    const p = canonicalPolicy({ length: 128, lower: 'on', upper: 'on', digits: 'on', symbols: 'on' });
    const counts = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < 400; i++) {
      // Deterministic "uniform" bytes so CI can't flake: HKDF output under a fixed test key.
      const stream = expand(sha256, new Uint8Array(32).fill(9), Uint8Array.of(i >> 8, i & 0xff), 8160);
      for (const ch of sample(bytesOf(stream), p)) {
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
        total++;
      }
    }
    expect(chiSquare(counts, 94, total)).toBeLessThan(CRIT_93);
  });

  it('a naive modulo mapping fails the same test (the test has teeth)', () => {
    const chars = alphabet(canonicalPolicy());
    const counts = new Map<string, number>();
    const total = 8160;
    const bytes = expand(sha256, new Uint8Array(32).fill(9), Uint8Array.of(0xff), total);
    for (const b of bytes) {
      const ch = chars[b % 94]!;
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    expect(chiSquare(counts, 94, total)).toBeGreaterThan(CRIT_93);
  });

  it('derived passwords are uniform across many sites', () => {
    const s = new Uint8Array(32).fill(7);
    const counts = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < 400; i++) {
      const pw = derivePassword({ seeds: [s], phrase: `site-${i}`, policy: { length: 128, lower: 'on', upper: 'on', digits: 'on', symbols: 'on' } });
      for (const ch of pw) {
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
        total++;
      }
    }
    expect(chiSquare(counts, 94, total)).toBeLessThan(CRIT_93);
  });
});
