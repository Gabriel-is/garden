
'use server';
/**
 * @fileOverview Generates a batch of 10 unique, esoteric, philosophical, or quirky questions.
 *
 * - generateEsotericQuestionsBatch - A function that returns 10 esoteric questions.
 * - GenerateEsotericQuestionsBatchOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateEsotericQuestionsBatchOutputSchema = z.object({
  questions: z.array(z.string()).length(10).describe('An array of 10 distinct esoteric, philosophical, or quirky questions.'),
});
export type GenerateEsotericQuestionsBatchOutput = z.infer<typeof GenerateEsotericQuestionsBatchOutputSchema>;

/**
 * Generates a batch of 10 unique, esoteric, philosophical, or quirky questions.
 * @returns An object containing an array of 10 questions.
 */
export async function generateEsotericQuestionsBatch(): Promise<GenerateEsotericQuestionsBatchOutput> {
  return generateEsotericQuestionsBatchFlow();
}

const esotericQuestionsBatchPrompt = ai.definePrompt({
  name: 'esotericQuestionsBatchPrompt',
  output: {schema: GenerateEsotericQuestionsBatchOutputSchema},
  prompt: `Generate 10 distinct questions that blend philosophical pondering with a touch of the absurd and occasionally incorporate a seemingly straightforward technical or scientific concept applied in an unusual or metaphorical way. The questions should evoke curiosity and a sense of playful inquiry, similar in style to the following examples:

what percent full are the median north western black squirrels cheeks in the months of may and october?
what do you think squids call their ink?
is a rock capable of waiting?
do bodies of water, sit, or lay on the sea floor?
do stars have gender bias?
write an algorithm to solve the traveling salesman problem using the least amount of code possible.

Ensure each question is distinct and explores a different whimsical or thought-provoking angle. Provide exactly 10 questions.
  `,
});

const generateEsotericQuestionsBatchFlow = ai.defineFlow(
  {
    name: 'generateEsotericQuestionsBatchFlow',
    outputSchema: GenerateEsotericQuestionsBatchOutputSchema,
  },
  async () => {
    const {output} = await esotericQuestionsBatchPrompt({});
    if (output && output.questions && output.questions.length === 10) {
      return output;
    }
    // Fallback if AI fails or returns an incorrect number of questions
    const fallbacks = [
        "If animals could write poetry, which species would win the Nobel Prize for Literature?",
        "What is the philosophical significance of a sock losing its partner in the laundry?",
        "If time had a flavor, what would it taste like during a Monday morning vs. a Friday evening?",
        "Describe the color of a forgotten memory.",
        "Do algorithms dream of electric sheep, or just more optimized data structures?",
        "If a tree falls in a virtual forest and no one is logged in, does it make a sound render call?",
        "What is the optimal strategy for a game of rock-paper-scissors against a psychic opponent?",
        "If numbers had personalities, what kind of number would 'i' (the imaginary unit) be?",
        "What advice would a mountain give to a cloud?",
        "If you had to explain the internet to a medieval peasant using only interpretive dance, how would you begin?"
    ];
    return { questions: fallbacks };
  }
);
