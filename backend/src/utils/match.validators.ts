import { z } from 'zod';

export const ballsQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
});

export const simulateBodySchema = z
  .object({
    action: z.enum(['step', 'start', 'stop', 'reset']).default('step'),
    count: z.coerce.number().int().min(1).max(10).default(1),
  })
  .default({ action: 'step', count: 1 });

export type SimulateInput = z.infer<typeof simulateBodySchema>;
