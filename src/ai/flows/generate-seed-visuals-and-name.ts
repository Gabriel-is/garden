
'use server';
/**
 * @fileOverview Generates a unique seed name, a hex color, and a relevant emoji.
 *
 * - generateSeedVisualsAndName - A function that returns a name, color, and emoji.
 * - GenerateSeedVisualsAndNameInput - Input type for the function.
 * - GenerateSeedVisualsAndNameOutput - Output type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateSeedVisualsAndNameInputSchema = z.object({
  inspirationText: z.string().optional().describe('Optional text to inspire the generation, like concatenated answers or a theme.'),
});
export type GenerateSeedVisualsAndNameInput = z.infer<typeof GenerateSeedVisualsAndNameInputSchema>;

const GenerateSeedVisualsAndNameOutputSchema = z.object({
  seedName: z.string().min(3).max(50).describe('A unique, memorable, and esoteric name.'),
  hexColor: z.string().regex(/^#[0-9A-F]{6}$/i).describe('A random hexadecimal color code (e.g., #RRGGBB).'),
  emoji: z.string().min(1).describe('A single emoji character inspired by the seed name.'),
});
export type GenerateSeedVisualsAndNameOutput = z.infer<typeof GenerateSeedVisualsAndNameOutputSchema>;

/**
 * Generates a seed name, hex color, and an emoji.
 * @param input Optional input containing inspiration text.
 * @returns An object containing the seed name, hex color, and emoji.
 */
export async function generateSeedVisualsAndName(input?: GenerateSeedVisualsAndNameInput): Promise<GenerateSeedVisualsAndNameOutput> {
  return generateSeedVisualsAndNameFlow(input || {});
}

const generateSeedVisualsAndNameFlow = ai.defineFlow(
  {
    name: 'generateSeedVisualsAndNameFlow',
    inputSchema: GenerateSeedVisualsAndNameInputSchema,
    outputSchema: GenerateSeedVisualsAndNameOutputSchema,
  },
  async (input) => {
    const textPrompt = ai.definePrompt({
        name: 'seedNameColorAndEmojiPrompt',
        input: { schema: GenerateSeedVisualsAndNameInputSchema },
        output: { schema: GenerateSeedVisualsAndNameOutputSchema },
        prompt: `Generate one unique, memorable, and esoteric name. The name should sound intriguing and somewhat random, avoiding common patterns or easily recognizable roots. Aim for a name that feels like it could belong to a fictional character, a strange star, or a peculiar concept.
Alongside the name, generate a completely random hexadecimal color code (e.g., #RRGGBB).
Finally, select a single, appropriate emoji character that is directly and simply inspired by the generated esoteric name. Provide only the emoji character itself.
{{#if inspirationText}}Consider this text for thematic inspiration if appropriate, but prioritize uniqueness and the esoteric style: {{{inspirationText}}}{{/if}}
Provide only the name, the hex color, and the emoji.`,
    });

    try {
        const { output } = await textPrompt(input);

        if (!output || !output.seedName || !output.hexColor || !output.emoji) {
            throw new Error("AI did not return expected name, color, and emoji.");
        }
        
        return { 
            seedName: output.seedName, 
            hexColor: output.hexColor,
            emoji: output.emoji,
        };

    } catch (error) {
      console.error("Name, color, and emoji generation failed:", error);
      const fallbackName = "Astral Echo";
      const fallbackColor = `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`;
      const fallbackEmoji = "✨";
      return { 
          seedName: fallbackName, 
          hexColor: fallbackColor, 
          emoji: fallbackEmoji 
      };
    }
  }
);
