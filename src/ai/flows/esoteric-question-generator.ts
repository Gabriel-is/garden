
'use server';
/**
 * @fileOverview Generates a single unique, esoteric, philosophical, or quirky question.
 *
 * - generateEsotericQuestion - A function that returns a single esoteric question.
 * - GenerateEsotericQuestionInput - The input type for the generateEsotericQuestion function.
 * - GenerateEsotericQuestionOutput - The return type for the generateEsotericQuestion function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

// Input schema to optionally pass previously asked questions to avoid repetition
const GenerateEsotericQuestionInputSchema = z.object({
  previouslyAsked: z.array(z.string()).optional().describe('An array of questions that have already been asked in the current session, to promote novelty.'),
});
export type GenerateEsotericQuestionInput = z.infer<typeof GenerateEsotericQuestionInputSchema>;

const GenerateEsotericQuestionOutputSchema = z.object({
  question: z.string().min(10).describe('A single, unique, esoteric, philosophical, or quirky question. Should not be answerable with simple personal info.'),
});
export type GenerateEsotericQuestionOutput = z.infer<typeof GenerateEsotericQuestionOutputSchema>;

/**
 * Generates a single, unique, esoteric, philosophical, or quirky question.
 * @param input Optional input containing previously asked questions to avoid repetition.
 * @returns An object containing the generated question.
 */
export async function generateEsotericQuestion(input?: GenerateEsotericQuestionInput): Promise<GenerateEsotericQuestionOutput> {
  return generateEsotericQuestionFlow(input || { previouslyAsked: [] });
}

const esotericQuestionPrompt = ai.definePrompt({
  name: 'esotericQuestionPrompt',
  input: {schema: GenerateEsotericQuestionInputSchema},
  output: {schema: GenerateEsotericQuestionOutputSchema},
  prompt: `Generate a single, unique, and thought-provoking question.
  The question should be esoteric, playful, strange, or touch on philosophical concepts, strange math problems, or opinions on obscure/quirky subjects.
  It MUST NOT be a question that can be answered with simple personal information (e.g., "What is your mother's maiden name?", "What was your first pet's name?").
  It should encourage a sentence or two of original thought, not a one-word answer.

  Example styles:
  - "What percentage full are the median North American gray squirrel's cheeks in the months of May and October?"
  - "If a tree falls in the forest and no one is around to hear it, but a squirrel with a tiny microphone records it, does it make a sound?"
  - "What do you think squids call their ink when they're feeling poetic?"
  - "Is a rock capable of waiting, or does it merely exist through time?"
  - "Do bodies of water 'sit' or 'lay' on the sea floor?"
  - "If time is a human construct, what do ancient trees perceive?"
  - "Do stars exhibit any form of bias in their light distribution, metaphorically speaking?"
  - "Can a perfect circle truly exist in the physical universe, or only as a concept?"
  - "If you could ask the universe one question and get a comprehensible answer, what would it be, assuming the answer must fit on a postcard?"
  - "Describe the color of regret without using the names of any colors."

  {{#if previouslyAsked.length}}
  The following questions have already been asked in this session. Please generate a question that is different from these:
  {{#each previouslyAsked}}
  - "{{this}}"
  {{/each}}
  {{/if}}

  Provide exactly one such question.
  `,
});

const generateEsotericQuestionFlow = ai.defineFlow(
  {
    name: 'generateEsotericQuestionFlow',
    inputSchema: GenerateEsotericQuestionInputSchema,
    outputSchema: GenerateEsotericQuestionOutputSchema,
  },
  async (input) => {
    const {output} = await esotericQuestionPrompt(input);
    if (output && output.question) {
      return output;
    }
    // Fallback if AI fails or returns empty
    const fallbacks = [
        "If animals could talk, which species would be the rudest?",
        "What unspoken rule of society do you find the most peculiar?",
        "If you could invent a new flavor, what would it be and what would it taste like?",
        "What would be the absolute worst name you could give your child?",
        "Is a hotdog a sandwich? Why or why not?",
        "If colors had sounds, what would purple sound like?",
        "What is the optimal number of rubber ducks to own?"
    ];
    // Simple attempt to not repeat fallbacks if previously asked were also fallbacks
    const availableFallbacks = fallbacks.filter(f => !(input.previouslyAsked || []).includes(f));
    const chosenFallback = availableFallbacks.length > 0 
        ? availableFallbacks[Math.floor(Math.random() * availableFallbacks.length)]
        : "Describe the sound of silence using only verbs."; // Ultimate fallback

    return { question: chosenFallback };
  }
);
