'use server';

/**
 * @fileOverview Generates a unique, silly, or esoteric name for a seed profile.
 *
 * - generateSillySeedName - A function that returns a single seed name.
 * - GenerateSillySeedNameOutput - The return type for the generateSillySeedName function.
 */

import { generateName } from '@/ai/word-lists';

export type GenerateSillySeedNameOutput = {
  seedName: string;
};

/**
 * Generates a silly or esoteric name for a seed profile.
 */
export async function generateSillySeedName(): Promise<GenerateSillySeedNameOutput> {
  const { name } = generateName();
  return { seedName: name };
}
