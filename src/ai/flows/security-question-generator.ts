'use server';

/**
 * @fileOverview Generates random security questions for user account setup.
 *
 * - generateSecurityQuestions - A function that returns an array of 7 security questions.
 * - GenerateSecurityQuestionsOutput - The return type for the generateSecurityQuestions function.
 */

import { pickN, SECURITY_QUESTIONS } from '@/ai/word-lists';

export type GenerateSecurityQuestionsOutput = {
  questions: string[];
};

/**
 * Generates 7 unique security questions.
 */
export async function generateSecurityQuestions(): Promise<GenerateSecurityQuestionsOutput> {
  return { questions: pickN(SECURITY_QUESTIONS, 7) };
}
