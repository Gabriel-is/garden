
import { config } from 'dotenv';
config();

import '@/ai/flows/password-generator.ts';
// security-question-generator is now only used for 'add new seed profile' dialog, not initial signup
// import '@/ai/flows/security-question-generator.ts'; // This was the old one.
import '@/ai/flows/esoteric-question-generator.ts';
import '@/ai/flows/silly-seed-name-generator.ts'; // Used for initial signup's simple seed.
import '@/ai/flows/generate-esoteric-questions-batch.ts'; // New: for batch questions in new seed dialog
import '@/ai/flows/generate-seed-visuals-and-name.ts'; // New: for AI name, color, image in new seed dialog
