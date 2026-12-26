import type { NextFunction, Request, Response } from 'express';
import type { ChatService } from '../services/chat.service.js';
import { createChatMessageSchema } from '../utils/chat.validators.js';
import type { RollingWindowRateLimiter } from '../utils/chatRateLimiter.js';
import { HttpError } from '../utils/errors.js';

export function createChatController(
  chatService: ChatService,
  rateLimiter: RollingWindowRateLimiter,
) {
  return {
    listMessages: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const messages = await chatService.listRecentMessages(req.params.id, 50);
        res.status(200).json({ messages });
      } catch (error) {
        next(error);
      }
    },

    postMessage: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.user) {
          throw new HttpError(401, 'Authentication required.');
        }

        const parsed = createChatMessageSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const limit = rateLimiter.consume(req.user.id);
        if (!limit.allowed) {
          res.setHeader('Retry-After', String(limit.retryAfterSeconds));
          res.status(429).json({
            error: `Rate limit exceeded. Maximum 5 messages per 10 seconds. Try again in ${limit.retryAfterSeconds}s.`,
          });
          return;
        }

        const message = await chatService.postMessage({
          matchId: req.params.id,
          userId: req.user.id,
          text: parsed.data.text,
        });

        res.status(201).json({ message });
      } catch (error) {
        next(error);
      }
    },
  };
}
