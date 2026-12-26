import { Router } from 'express';
import { createAiController } from '../controllers/ai.controller.js';
import type { AskMatchService } from '../services/askMatch.service.js';
import type { InningsSummaryService } from '../services/inningsSummary.service.js';

export function createAiRouter(
  askMatchService: AskMatchService,
  inningsSummaryService: InningsSummaryService,
): Router {
  const router = Router();
  const controller = createAiController(askMatchService, inningsSummaryService);

  router.post('/:id/ask', controller.ask);
  router.get('/:id/summaries', controller.listSummaries);

  return router;
}
