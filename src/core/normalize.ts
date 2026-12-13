/** Phrase normalization, docs/DERIVATION.md §2. */

/** The exact whitespace set from the spec (Unicode White_Space plus U+FEFF). */
const WS = '\\u0009-\\u000D\\u0020\\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF';
const WS_RUN = new RegExp(`[${WS}]+`, 'gu');
const WS_EDGES = new RegExp(`^[${WS}]+|[${WS}]+$`, 'gu');

export const MAX_PHRASE_BYTES = 1024;

export class PhraseError extends Error {
  override name = 'PhraseError';
}

/** In `u` mode only unpaired surrogates match \p{Cs}; they have no UTF-8 encoding. */
const LONE_SURROGATE = /\p{Cs}/u;

export function normalizePhrase(phrase: string): string {
  if (LONE_SURROGATE.test(phrase)) throw new PhraseError('phrase is not valid Unicode (unpaired surrogate)');
  const folded = phrase.normalize('NFKC').toLowerCase().normalize('NFKC');
  const out = folded.replace(WS_RUN, ' ').replace(WS_EDGES, '');
  if (out.length === 0) throw new PhraseError('phrase is empty after normalization');
  if (new TextEncoder().encode(out).length > MAX_PHRASE_BYTES) {
    throw new PhraseError(`phrase is longer than ${MAX_PHRASE_BYTES} bytes`);
  }
  return out;
}
