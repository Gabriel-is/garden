'use server';

/**
 * @fileOverview Generates a single unique, esoteric, philosophical, or quirky question.
 *
 * - generateEsotericQuestion - A function that returns a single esoteric question.
 * - GenerateEsotericQuestionInput - The input type for the generateEsotericQuestion function.
 * - GenerateEsotericQuestionOutput - The return type for the generateEsotericQuestion function.
 */

import { generateQuestion } from '@/ai/word-lists';

export type GenerateEsotericQuestionInput = {
  previouslyAsked?: string[];
};

export type GenerateEsotericQuestionOutput = {
  question: string;
};

/**
 * Generates a single, unique, esoteric, philosophical, or quirky question.
 */
export async function generateEsotericQuestion(input?: GenerateEsotericQuestionInput): Promise<GenerateEsotericQuestionOutput> {
  const question = generateQuestion(input?.previouslyAsked ?? []);
  return { question };
}
