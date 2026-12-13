/** Friendly random names and colors for new seeds, from the prototype's word lists. */
import { ADJECTIVES, NOUNS, pick, randomInt } from '../../legacy/word-lists';

export { randomInt };

/** Curated garden palette: readable on light and dark backgrounds. */
export const PALETTE = [
  '#e85d75', '#f08a4b', '#f2b134', '#9bc53d', '#4f9d69', '#2bb3a3',
  '#3fa7d6', '#5b7cfa', '#8b6cf0', '#c264d6', '#e06bb0', '#a0765a',
];

export const EMOJI = ['🌿', '🌸', '🌻', '🌷', '🌹', '🌺', '🌼', '🍀', '🌵', '🌱', '🍄', '🪻', '🪷', '🌾', '🍁', '🌳', '🦋', '🐝', '🐞', '🌙', '⭐', '🔥', '💎', '🐉'];

export function randomSeedLook(): { name: string; emoji: string; color: string } {
  const noun = pick(NOUNS);
  return { name: `${pick(ADJECTIVES)} ${noun.word}`, emoji: noun.emoji, color: PALETTE[randomInt(PALETTE.length)]! };
}
