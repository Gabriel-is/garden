/** Per-site password policy, docs/DERIVATION.md §4. */

export type ClassRule = 'off' | 'on' | 'required';

export interface Policy {
  length: number;
  lower: ClassRule;
  upper: ClassRule;
  digits: ClassRule;
  symbols: ClassRule;
  /** Subset of ASCII punctuation. Order and duplicates don't matter. */
  symbolSet: string;
}

export const LOWER = 'abcdefghijklmnopqrstuvwxyz';
export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const DIGITS = '0123456789';
/** All 32 printable ASCII punctuation characters, in code-point order. */
export const ALL_SYMBOLS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

export const MIN_LENGTH = 4;
export const MAX_LENGTH = 128;

export const DEFAULT_POLICY: Readonly<Policy> = Object.freeze({
  length: 32,
  lower: 'required',
  upper: 'required',
  digits: 'required',
  symbols: 'required',
  symbolSet: ALL_SYMBOLS,
});

export const RULE_CODE: Record<ClassRule, number> = { off: 0, on: 1, required: 2 };

export class PolicyError extends Error {
  override name = 'PolicyError';
}

const CLASSES = ['lower', 'upper', 'digits', 'symbols'] as const;
type ClassName = (typeof CLASSES)[number];

/** Validate and canonicalize. Throws PolicyError on anything invalid. */
export function canonicalPolicy(input: Partial<Policy> = {}): Policy {
  const p: Policy = { ...DEFAULT_POLICY, ...input };

  if (!Number.isInteger(p.length) || p.length < MIN_LENGTH || p.length > MAX_LENGTH) {
    throw new PolicyError(`length must be an integer from ${MIN_LENGTH} to ${MAX_LENGTH}`);
  }
  for (const c of CLASSES) {
    if (typeof p[c] !== 'string' || !Object.hasOwn(RULE_CODE, p[c])) {
      throw new PolicyError(`${c} must be off, on or required`);
    }
  }
  if (typeof p.symbolSet !== 'string') throw new PolicyError('symbolSet must be a string');

  if (p.symbols === 'off') {
    p.symbolSet = '';
  } else {
    for (const ch of p.symbolSet) {
      if (!ALL_SYMBOLS.includes(ch)) throw new PolicyError(`not an allowed symbol: ${JSON.stringify(ch)}`);
    }
    p.symbolSet = [...new Set(p.symbolSet)].sort().join('');
    if (p.symbolSet.length === 0) throw new PolicyError('symbols are enabled but the symbol set is empty');
  }

  const enabled = CLASSES.filter((c) => p[c] !== 'off');
  if (enabled.length === 0) throw new PolicyError('at least one character class must be enabled');
  const required = CLASSES.filter((c) => p[c] === 'required');
  if (required.length > p.length) throw new PolicyError('more required classes than characters');

  return p;
}

export function classChars(p: Policy, c: ClassName): string {
  if (p[c] === 'off') return '';
  switch (c) {
    case 'lower':
      return LOWER;
    case 'upper':
      return UPPER;
    case 'digits':
      return DIGITS;
    case 'symbols':
      return p.symbolSet;
  }
}

/** Alphabet in the fixed order lower, upper, digits, symbols. Expects a canonical policy. */
export function alphabet(p: Policy): string {
  return CLASSES.map((c) => classChars(p, c)).join('');
}

/** Character sets that must each appear at least once. Expects a canonical policy. */
export function requiredSets(p: Policy): string[] {
  return CLASSES.filter((c) => p[c] === 'required').map((c) => classChars(p, c));
}

/** Bits of entropy of a password drawn uniformly under this policy (upper bound, ignores required-class filtering). */
export function entropyBits(p: Policy): number {
  return p.length * Math.log2(alphabet(p).length);
}
