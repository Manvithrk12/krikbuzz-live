import type { NextFunction, Request, Response } from 'express';
import type { AskMatchService } from '../services/askMatch.service.js';
import type { InningsSummaryService } from '../services/inningsSummary.service.js';
import { askMatchSchema } from '../utils/ai.validators.js';

export function createAiController(
  askMatchService: AskMatchService,
  inningsSummaryService: InningsSummaryService,
) {
  return {
    ask: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = askMatchSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const result = await askMatchService.ask(req.params.id, parsed.data.question);
        // Mandatory contract: { "answer": "..." }
        res.status(200).json({ answer: result.answer, source: result.source });
      } catch (error) {
        next(error);
      }
    },

    listSummaries: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const summaries = await inningsSummaryService.listSummaries(req.params.id);
        res.status(200).json({ summaries });
      } catch (error) {
        next(error);
      }
    },
  };
}
