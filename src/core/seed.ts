/** Seed generation. Seeds are always CSPRNG output, never typed. */
import { SEED_BYTES } from './derive';

export function generateSeed(): Uint8Array {
  const s = new Uint8Array(SEED_BYTES);
  globalThis.crypto.getRandomValues(s);
  return s;
}
