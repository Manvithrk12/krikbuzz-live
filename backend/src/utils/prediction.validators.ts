import { z } from 'zod';

export const predictionBuckets = ['0-5', '6-10', '11+'] as const;

export const createPredictionSchema = z
  .object({
    innings: z.coerce.number().int().min(1).max(2),
    over: z.coerce.number().int().min(1).max(20),
    bucket: z.enum(predictionBuckets, {
      errorMap: () => ({ message: 'Bucket must be one of: "0-5", "6-10", or "11+".' }),
    }),
  })
  .strip();

export type CreatePredictionInput = z.infer<typeof createPredictionSchema>;
