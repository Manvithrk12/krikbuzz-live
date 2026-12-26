import { Router } from 'express';
import { createChatController } from '../controllers/chat.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import type { ChatService } from '../services/chat.service.js';
import type { RollingWindowRateLimiter } from '../utils/chatRateLimiter.js';

export function createChatRouter(
  chatService: ChatService,
  rateLimiter: RollingWindowRateLimiter,
): Router {
  const router = Router();
  const controller = createChatController(chatService, rateLimiter);

  router.get('/:id/chat', controller.listMessages);
  router.post('/:id/chat', authenticate, controller.postMessage);

  return router;
}
