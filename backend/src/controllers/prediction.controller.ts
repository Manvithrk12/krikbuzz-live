import type { NextFunction, Request, Response } from 'express';
import type { PredictionService } from '../services/prediction.service.js';
import { HttpError } from '../utils/errors.js';
import { createPredictionSchema } from '../utils/prediction.validators.js';

export function createPredictionController(predictionService: PredictionService) {
  return {
    createPrediction: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.user) {
          throw new HttpError(401, 'Authentication required.');
        }

        const parsed = createPredictionSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const prediction = await predictionService.submitPrediction(
          req.user.id,
          req.params.id,
          parsed.data,
        );
        res.status(201).json({ prediction });
      } catch (error) {
        next(error);
      }
    },

    getLeaderboard: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const leaderboard = await predictionService.getLeaderboard(req.params.id);
        res.status(200).json({ leaderboard });
      } catch (error) {
        next(error);
      }
    },

    getMyPredictions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.user) {
          throw new HttpError(401, 'Authentication required.');
        }

        const summary = await predictionService.getUserPredictions(req.user.id, req.params.id);
        res.status(200).json(summary);
      } catch (error) {
        next(error);
      }
    },
  };
}
