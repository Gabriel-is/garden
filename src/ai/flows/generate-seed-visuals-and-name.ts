'use server';

/**
 * @fileOverview Generates a unique seed name, a hex color, and a relevant emoji.
 *
 * - generateSeedVisualsAndName - A function that returns a name, color, and emoji.
 * - GenerateSeedVisualsAndNameInput - Input type for the function.
 * - GenerateSeedVisualsAndNameOutput - Output type for the function.
 */

import { generateName, generateHexColor, seededPick, ADJECTIVES, NOUNS } from '@/ai/word-lists';

export type GenerateSeedVisualsAndNameInput = {
  inspirationText?: string;
};

export type GenerateSeedVisualsAndNameOutput = {
  seedName: string;
  hexColor: string;
  emoji: string;
};

/**
 * Generates a seed name, hex color, and an emoji.
 * If inspirationText is provided, it deterministically influences the result.
 */
export async function generateSeedVisualsAndName(input?: GenerateSeedVisualsAndNameInput): Promise<GenerateSeedVisualsAndNameOutput> {
  if (input?.inspirationText) {
    const adj = seededPick(ADJECTIVES, input.inspirationText + '_adj');
    const noun = seededPick(NOUNS, input.inspirationText + '_noun');
    return {
      seedName: `${adj} ${noun.word}`,
      hexColor: generateHexColor(),
      emoji: noun.emoji,
    };
  }

  const { name, emoji } = generateName();
  return {
    seedName: name,
    hexColor: generateHexColor(),
    emoji,
  };
}
