import { Router } from 'express';
import { createPredictionController } from '../controllers/prediction.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import type { PredictionService } from '../services/prediction.service.js';

export function createPredictionRouter(predictionService: PredictionService): Router {
  const router = Router();
  const controller = createPredictionController(predictionService);

  router.post('/:id/predictions', authenticate, controller.createPrediction);
  router.get('/:id/predictions/me', authenticate, controller.getMyPredictions);
  router.get('/:id/leaderboard', controller.getLeaderboard);

  return router;
}
