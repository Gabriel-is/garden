/**
 * Paper backup for one seed: the seed's 32 bytes as 24 BIP39 English words (256 bits + 8-bit
 * checksum). Only BIP39's entropy encoding is used. There is no PBKDF2 "BIP39 seed" step, and these
 * words are not a cryptocurrency wallet.
 */
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { SEED_BYTES } from '../core/derive';

export class MnemonicError extends Error {
  override name = 'MnemonicError';
}

export function seedToMnemonic(seed: Uint8Array): string[] {
  if (seed.length !== SEED_BYTES) throw new MnemonicError('a seed must be 32 bytes');
  return entropyToMnemonic(seed, wordlist).split(' ');
}

/** Accepts any spacing and case. Throws on unknown words, wrong word count or a bad checksum. */
export function mnemonicToSeed(words: string | readonly string[]): Uint8Array {
  const list = (typeof words === 'string' ? words.split(/\s+/) : [...words])
    .map((w) => w.normalize('NFKD').trim().toLowerCase())
    .filter(Boolean);
  if (list.length !== 24) throw new MnemonicError(`expected 24 words, got ${list.length}`);
  const unknown = list.filter((w) => !wordlist.includes(w));
  if (unknown.length) throw new MnemonicError(`not in the word list: ${unknown.join(', ')}`);
  const phrase = list.join(' ');
  if (!validateMnemonic(phrase, wordlist)) throw new MnemonicError('checksum does not match; check the word order and spelling');
  return mnemonicToEntropy(phrase, wordlist);
}
