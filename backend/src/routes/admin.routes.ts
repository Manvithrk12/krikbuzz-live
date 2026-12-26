import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import type { SystemStatusService } from '../services/systemStatus.service.js';

export function createAdminRouter(systemStatusService: SystemStatusService): Router {
  const router = Router();

  router.get('/system-status', authenticate, requireRole('ADMIN'), async (_req, res, next) => {
    try {
      const report = await systemStatusService.getReport();
      res.status(200).json(report);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
