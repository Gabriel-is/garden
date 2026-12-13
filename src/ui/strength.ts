/**
 * Passphrase strength, estimated without a big dependency like zxcvbn. It's a deliberately
 * pessimistic heuristic: it guesses how an attacker would model the passphrase (characters, or
 * dictionary words) and takes the cheaper model. It also suggests passphrases made of random
 * BIP39 words (11 bits each), which is what we recommend.
 */
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { randomInt } from '../../legacy/word-lists';

const BIP39 = new Set(wordlist);

const COMMON = [
  'password', 'passw0rd', 'qwerty', 'letmein', 'iloveyou', 'admin', 'welcome', 'monkey', 'dragon',
  'football', 'baseball', 'master', 'sunshine', 'princess', 'trustno1', 'shadow', 'superman',
  'starwars', 'whatever', 'freedom', 'secret', 'login', 'walledgarden', 'garden', 'opensesame',
  '123456', '1234567890', 'abc123', '111111', 'qwertyuiop',
];

/** Guesses per second we assume a well-funded attacker manages against Argon2id at 128 MiB. */
export const ATTACKER_GUESSES_PER_SECOND = 1e4;

export interface Strength {
  bits: number;
  /** 0 very weak … 4 excellent. */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** Rough time to guess at ATTACKER_GUESSES_PER_SECOND, human readable. */
  crackTime: string;
  hint: string;
}

/** Minimum score we accept for a new master or lock passphrase. */
export const MIN_SCORE = 2;

const LABELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Excellent'] as const;

function pool(s: string): number {
  let n = 0;
  if (/[a-z]/.test(s)) n += 26;
  if (/[A-Z]/.test(s)) n += 26;
  if (/[0-9]/.test(s)) n += 10;
  if (/[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(s)) n += 33;
  if (/[^\x00-\x7f]/.test(s)) n += 100;
  return Math.max(n, 1);
}

const unleet = (s: string) =>
  s.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't');

/** Character model: length × log2(pool), discounting repeats, runs (abc, 123) and common passwords. */
export function charsetBits(s: string): number {
  const chars = [...s];
  if (chars.length === 0) return 0;
  const per = Math.log2(pool(s));
  let eff = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!.codePointAt(0)!;
    const p = i > 0 ? chars[i - 1]!.codePointAt(0)! : -10;
    if (c === p) eff += 0.2;
    else if (Math.abs(c - p) === 1) eff += 0.35;
    else eff += 1;
  }
  let bits = eff * per;
  const u = unleet(s);
  for (const w of COMMON) {
    if (u.includes(w)) bits -= Math.max(0, w.length * per - 10);
  }
  return Math.max(0, bits);
}

/** Word model: split on separators, ~11 bits for a BIP39 word, ~17 for any other dictionary-looking word. */
export function wordBits(s: string): number {
  const tokens = s.split(/[\s\-_.,;:+/]+/).filter(Boolean);
  let bits = 0;
  for (const t of tokens) {
    const lower = t.toLowerCase();
    if (BIP39.has(lower)) bits += 11;
    else if (/^[a-z]+$/i.test(t)) bits += Math.min(charsetBits(lower), 17);
    else bits += charsetBits(t);
    if (/^[A-Z]/.test(t) && t !== t.toUpperCase()) bits += 1;
  }
  return bits;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds > 1.4e10 * 3.15e7) return 'longer than the universe has existed';
  const units: [number, string][] = [
    [3.15e7 * 1e9, 'billion years'],
    [3.15e7 * 1e6, 'million years'],
    [3.15e7 * 1e3, 'thousand years'],
    [3.15e7, 'years'],
    [2.6e6, 'months'],
    [86400, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
  ];
  for (const [n, name] of units) {
    if (seconds >= n) {
      const v = seconds / n;
      return `${v >= 10 ? Math.round(v).toLocaleString('en') : v.toFixed(1)} ${name}`;
    }
  }
  return 'seconds';
}

export function estimate(passphrase: string): Strength {
  const p = passphrase.normalize('NFKC');
  const tokens = p.split(/[\s\-_.,;:+/]+/).filter(Boolean);
  let bits = charsetBits(p);
  if (tokens.length > 1) bits = Math.min(bits, wordBits(p));
  bits = Math.round(bits);
  const score = (bits < 30 ? 0 : bits < 40 ? 1 : bits < 50 ? 2 : bits < 65 ? 3 : 4) as Strength['score'];
  // Half the space on average.
  const crackTime = formatDuration(2 ** Math.max(0, bits - 1) / ATTACKER_GUESSES_PER_SECOND);
  const hint =
    [...p].length < 10
      ? 'Use at least 10 characters. A few random words work best.'
      : score < 2
        ? 'Too easy to guess. Add another random word or two.'
        : score < 4
          ? 'Good. One more random word makes it excellent.'
          : '';
  return { bits, score, label: LABELS[score], crackTime, hint };
}

/** A passphrase of `words` random BIP39 words (11 bits each; 6 words ≈ 66 bits). */
export function suggestPassphrase(words = 6): string {
  return Array.from({ length: words }, () => wordlist[randomInt(wordlist.length)]!).join('-');
}
