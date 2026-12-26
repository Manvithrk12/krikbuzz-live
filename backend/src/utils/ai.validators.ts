import { z } from 'zod';

export const askMatchSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(2, 'Please enter a question about the match.')
      .max(300, 'Question must be at most 300 characters.'),
  })
  .strip();

export type AskMatchInput = z.infer<typeof askMatchSchema>;
