'use server';

/**
 * @fileOverview Generates a batch of 10 unique, esoteric, philosophical, or quirky questions.
 *
 * - generateEsotericQuestionsBatch - A function that returns 10 esoteric questions.
 * - GenerateEsotericQuestionsBatchOutput - The return type for the function.
 */

import { generateQuestion } from '@/ai/word-lists';

export type GenerateEsotericQuestionsBatchOutput = {
  questions: string[];
};

/**
 * Generates a batch of 10 unique, esoteric, philosophical, or quirky questions.
 */
export async function generateEsotericQuestionsBatch(): Promise<GenerateEsotericQuestionsBatchOutput> {
  const questions: string[] = [];
  for (let i = 0; i < 10; i++) {
    questions.push(generateQuestion(questions));
  }
  return { questions };
}
