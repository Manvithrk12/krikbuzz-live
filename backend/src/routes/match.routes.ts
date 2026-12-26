import { Router } from 'express';
import { createMatchController } from '../controllers/match.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import type { MatchService } from '../services/match.service.js';
import type { MatchSimulatorService } from '../services/matchSimulator.service.js';

export function createMatchRouter(
  matchService: MatchService,
  simulatorService: MatchSimulatorService,
): Router {
  const router = Router();
  const controller = createMatchController(matchService, simulatorService);

  router.get('/', controller.listMatches);
  router.get('/:id', controller.getMatchById);
  router.get('/:id/balls', controller.getBalls);
  router.post('/:id/simulate', authenticate, requireRole('ADMIN'), controller.simulate);

  return router;
}
