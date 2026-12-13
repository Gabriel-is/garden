/** Visual fingerprint features, docs/DERIVATION.md §7. The UI turns these into a flower. */
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8, wipe } from './bytes';

export interface Fingerprint {
  /** Flower silhouette, 0–15. */
  shape: number;
  /** Hue step, 0–23 (multiply by 15 for degrees). */
  hue: number;
  /** Petal count, 3–10. */
  petals: number;
  /** Center/accent glyph, 0–15. */
  accent: number;
}

const LABEL = utf8('walled-garden/v1/fingerprint');

export function fingerprint(key: Uint8Array): Fingerprint {
  if (key.length !== 32) throw new Error('fingerprint input must be 32 bytes');
  const f = hmac(sha256, key, LABEL);
  const out = { shape: f[0]! % 16, hue: f[1]! % 24, petals: 3 + (f[2]! % 8), accent: f[3]! % 16 };
  wipe(f);
  return out;
}
