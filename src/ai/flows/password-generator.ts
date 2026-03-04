'use server';

/**
 * @fileOverview Generates a unique, complex password from a phrase, incorporating user-specific data.
 * The password length (24-36 characters) is derived from the input phrase's length.
 *
 * - generatePassword - A function that handles the password generation process.
 * - GeneratePasswordInput - The input type for the generatePassword function.
 * - GeneratePasswordOutput - The return type for the generatePassword function.
 */

import crypto from 'crypto';

export type GeneratePasswordInput = {
  phrase: string;
  userSalt: string;
};

export type GeneratePasswordOutput = {
  password: string;
};

/**
 * Generates a unique password from a phrase using a user-specific salt.
 * Password length is determined by the phrase length, within 24-36 characters.
 */
export async function generatePassword(input: GeneratePasswordInput): Promise<GeneratePasswordOutput> {
  const combinedString = input.phrase + input.userSalt;
  const hash = crypto.createHash('sha256').update(combinedString).digest();

  const upperCaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowerCaseChars = 'abcdefghijklmnopqrstuvwxyz';
  const numberChars = '0123456789';
  const symbolChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
  const allAllowedChars = upperCaseChars + lowerCaseChars + numberChars + symbolChars;

  const minLen = 24;
  const maxLen = 36;
  const rangeSize = maxLen - minLen + 1;
  const passwordLength = (input.phrase.length % rangeSize) + minLen;

  let password = '';
  for (let i = 0; i < passwordLength; i++) {
    password += allAllowedChars[hash[i % hash.length] % allAllowedChars.length];
  }

  return { password };
}
