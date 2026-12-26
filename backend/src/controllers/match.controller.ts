import type { NextFunction, Request, Response } from 'express';
import type { MatchService } from '../services/match.service.js';
import type { MatchSimulatorService } from '../services/matchSimulator.service.js';
import { ballsQuerySchema, simulateBodySchema } from '../utils/match.validators.js';

export function createMatchController(
  matchService: MatchService,
  simulatorService: MatchSimulatorService,
) {
  return {
    listMatches: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const matches = await matchService.listMatches();
        res.status(200).json({ matches });
      } catch (error) {
        next(error);
      }
    },

    getMatchById: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const match = await matchService.getMatchScoreboard(req.params.id);
        res.status(200).json({ match });
      } catch (error) {
        next(error);
      }
    },

    getBalls: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = ballsQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid query parameter: "since" must be a non-negative integer.',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const balls = await matchService.getBallsSince(req.params.id, parsed.data.since);
        res.status(200).json({ balls });
      } catch (error) {
        next(error);
      }
    },

    simulate: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = simulateBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid simulation payload.',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const matchId = req.params.id;
        const { action, count } = parsed.data;

        if (action === 'start') {
          simulatorService.start();
          const scoreboard = await matchService.getMatchScoreboard(matchId);
          res.status(200).json({
            matchId,
            action,
            generatedBalls: [],
            simulatorRunning: simulatorService.isRunning(matchId),
            scoreboard,
          });
          return;
        }

        if (action === 'stop') {
          simulatorService.stop();
          const scoreboard = await matchService.getMatchScoreboard(matchId);
          res.status(200).json({
            matchId,
            action,
            generatedBalls: [],
            simulatorRunning: simulatorService.isRunning(matchId),
            scoreboard,
          });
          return;
        }

        if (action === 'reset') {
          const scoreboard = await simulatorService.resetCycle(matchId);
          res.status(200).json({
            matchId,
            action,
            generatedBalls: [],
            simulatorRunning: simulatorService.isRunning(matchId),
            scoreboard,
          });
          return;
        }

        const events = await simulatorService.step(matchId, count);
        const scoreboard =
          events.length > 0
            ? events[events.length - 1].scoreboard
            : await matchService.getMatchScoreboard(matchId);

        res.status(200).json({
          matchId,
          action,
          generatedBalls: events.map((event) => event.ball),
          simulatorRunning: simulatorService.isRunning(matchId),
          scoreboard,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
