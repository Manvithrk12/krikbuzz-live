import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEV_JWT_FALLBACK = 'dev-only-change-this-secret-before-production-32chars';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    FRONTEND_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    DATABASE_URL: z.string().optional(),
    JWT_SECRET: z.string().optional(),
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.DATABASE_URL || !data.DATABASE_URL.startsWith('postgres')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL must be a valid PostgreSQL connection string in production.',
        });
      }
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters long in production.',
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const resolvedJwtSecret = parsed.data.JWT_SECRET?.trim() || DEV_JWT_FALLBACK;

if (parsed.data.NODE_ENV === 'development' && !parsed.data.JWT_SECRET) {
  console.warn('[env] JWT_SECRET is not set; using a development-only fallback secret.');
}

export const env = {
  NODE_ENV: parsed.data.NODE_ENV,
  PORT: parsed.data.PORT,
  FRONTEND_ORIGIN: parsed.data.FRONTEND_ORIGIN,
  DATABASE_URL: parsed.data.DATABASE_URL ?? '',
  JWT_SECRET: resolvedJwtSecret,
  JWT_EXPIRES_IN: parsed.data.JWT_EXPIRES_IN,
  BCRYPT_ROUNDS: parsed.data.NODE_ENV === 'test' ? 4 : parsed.data.BCRYPT_ROUNDS,
  allowedOrigins: parsed.data.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
