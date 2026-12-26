import { z } from 'zod';

/**
 * Removes ASCII control characters and collapses excessive whitespace.
 */
export function sanitizeChatText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const createChatMessageSchema = z
  .object({
    text: z
      .string()
      .transform(sanitizeChatText)
      .refine((val) => val.length >= 1, 'Message cannot be empty.')
      .refine((val) => val.length <= 300, 'Message must be at most 300 characters.'),
  })
  .strip();

export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;
