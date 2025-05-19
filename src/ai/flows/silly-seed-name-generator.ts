
'use server';
/**
 * @fileOverview Generates a unique, silly, or esoteric name for a seed profile.
 *
 * - generateSillySeedName - A function that returns a single seed name.
 * - GenerateSillySeedNameOutput - The return type for the generateSillySeedName function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateSillySeedNameOutputSchema = z.object({
  seedName: z.string().min(3).max(50).describe('A short, quirky, silly, or esoteric name for a seed profile. Should be 2-5 words max.'),
});
export type GenerateSillySeedNameOutput = z.infer<typeof GenerateSillySeedNameOutputSchema>;

/**
 * Generates a silly or esoteric name for a seed profile.
 * @returns An object containing the generated seed name.
 */
export async function generateSillySeedName(): Promise<GenerateSillySeedNameOutput> {
  return generateSillySeedNameFlow();
}

const sillySeedNamePrompt = ai.definePrompt({
  name: 'sillySeedNamePrompt',
  output: {schema: GenerateSillySeedNameOutputSchema},
  prompt: `Generate a single, short (2-5 words maximum), and unique name for a cryptographic seed profile.
  The name should be silly, esoteric, playful, or strange.
  It should NOT be a generic name like "Default Seed" or "My Seed".
  Think of names that are memorable because they are unusual.

  Examples of the style:
  - "Quantum Pickle"
  - "Ephemeral Dragonfly"
  - "Whispering Paradox"
  - "Cosmic Teapot"
  - "Forgotten Constellation"
  - "The Schrödinger's Quokka"
  - "Nebula Noodle"
  - "Singularity Scone"

  Provide exactly one such name.
  `,
});

const generateSillySeedNameFlow = ai.defineFlow(
  {
    name: 'generateSillySeedNameFlow',
    outputSchema: GenerateSillySeedNameOutputSchema,
  },
  async () => {
    const {output} = await sillySeedNamePrompt({});
    if (output && output.seedName) {
      return output;
    }
    // Fallback if AI fails
    const fallbacks = ["Mystic Algorithm", "Cybernetic Fern", "Galactic Giggles", "Time-Traveling Toaster", "Zero-Point Zucchini", "Quantum Quip", "Astral Abacus"];
    return { seedName: fallbacks[Math.floor(Math.random() * fallbacks.length)] };
  }
);
