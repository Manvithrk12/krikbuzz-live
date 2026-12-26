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
    SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(250).max(3000).default(2500),
    SIMULATOR_AUTO_START: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => (val === undefined ? undefined : val === 'true')),
    AI_PROVIDER: z.enum(['none', 'gemini', 'groq', 'auto']).default('auto'),
    AI_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    GROQ_API_KEY: z.string().optional(),
    AI_MODEL: z.string().optional(),
    AI_COMMENTARY_MODEL: z.string().optional(),
    AI_MODERATION_MODEL: z.string().optional(),
    AI_ASK_MODEL: z.string().optional(),
    // Google AI (Gemini / Gemma) per-workload models (verified via live model discovery)
    GEMINI_COMMENTARY_MODEL: z.string().optional(),
    GEMINI_MODERATION_MODEL: z.string().optional(),
    GEMINI_ASK_MODEL: z.string().optional(),
    GEMINI_COMMENTARY_FALLBACK_MODEL: z.string().optional(),
    GEMINI_MODERATION_FALLBACK_MODEL: z.string().optional(),
    GEMINI_ASK_FALLBACK_MODEL: z.string().optional(),
    // Groq backup per-workload models
    GROQ_COMMENTARY_MODEL: z.string().optional(),
    GROQ_MODERATION_MODEL: z.string().optional(),
    GROQ_ASK_MODEL: z.string().optional(),
    AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(12000),
    AI_RPM_LIMIT: z.coerce.number().int().min(1).max(600).default(10),
    AI_COMMENTARY_RPM_LIMIT: z.coerce.number().int().min(0).max(600).default(5),
    AI_RPD_LIMIT: z.coerce.number().int().min(1).max(100000).default(100),
    AI_TPM_LIMIT: z.coerce.number().int().min(500).max(1000000).default(8000),
    AI_COMMENTARY_BATCH_SIZE: z.coerce.number().int().min(1).max(6).default(6),
    AI_COMMENTARY_BATCH_WAIT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
    AI_COMMENTARY_MAX_QUEUE: z.coerce.number().int().min(6).max(300).default(60),
    CHAT_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(20).default(5),
    CHAT_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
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

// Keep full backward compatibility with legacy AI_API_KEY + AI_PROVIDER=groq/gemini
const legacyKey = parsed.data.AI_API_KEY?.trim() || '';
const geminiApiKey =
  parsed.data.GEMINI_API_KEY?.trim() ||
  (parsed.data.AI_PROVIDER === 'gemini' ? legacyKey : '') ||
  '';
const groqApiKey =
  parsed.data.GROQ_API_KEY?.trim() ||
  (parsed.data.AI_PROVIDER === 'groq' ? legacyKey : '') ||
  '';

const baseModel = parsed.data.AI_MODEL?.trim() || '';

export const env = {
  NODE_ENV: parsed.data.NODE_ENV,
  PORT: parsed.data.PORT,
  FRONTEND_ORIGIN: parsed.data.FRONTEND_ORIGIN,
  DATABASE_URL: parsed.data.DATABASE_URL ?? '',
  JWT_SECRET: resolvedJwtSecret,
  JWT_EXPIRES_IN: parsed.data.JWT_EXPIRES_IN,
  BCRYPT_ROUNDS: parsed.data.NODE_ENV === 'test' ? 4 : parsed.data.BCRYPT_ROUNDS,
  SIMULATOR_INTERVAL_MS: parsed.data.SIMULATOR_INTERVAL_MS,
  SIMULATOR_AUTO_START:
    parsed.data.SIMULATOR_AUTO_START ?? parsed.data.NODE_ENV !== 'test',
  AI_PROVIDER: parsed.data.AI_PROVIDER,
  GEMINI_API_KEY: geminiApiKey,
  GROQ_API_KEY: groqApiKey,
  AI_API_KEY: geminiApiKey || groqApiKey,
  AI_MODEL: baseModel,
  // Legacy / generic model aliases
  AI_COMMENTARY_MODEL:
    parsed.data.GEMINI_COMMENTARY_MODEL?.trim() ||
    parsed.data.AI_COMMENTARY_MODEL?.trim() ||
    baseModel,
  AI_MODERATION_MODEL:
    parsed.data.GEMINI_MODERATION_MODEL?.trim() ||
    parsed.data.AI_MODERATION_MODEL?.trim() ||
    baseModel,
  AI_ASK_MODEL:
    parsed.data.GEMINI_ASK_MODEL?.trim() ||
    parsed.data.AI_ASK_MODEL?.trim() ||
    baseModel,
  // Explicit per-provider models
  GEMINI_COMMENTARY_MODEL: parsed.data.GEMINI_COMMENTARY_MODEL?.trim() || '',
  GEMINI_MODERATION_MODEL: parsed.data.GEMINI_MODERATION_MODEL?.trim() || '',
  GEMINI_ASK_MODEL: parsed.data.GEMINI_ASK_MODEL?.trim() || '',
  GEMINI_COMMENTARY_FALLBACK_MODEL: parsed.data.GEMINI_COMMENTARY_FALLBACK_MODEL?.trim() || '',
  GEMINI_MODERATION_FALLBACK_MODEL: parsed.data.GEMINI_MODERATION_FALLBACK_MODEL?.trim() || '',
  GEMINI_ASK_FALLBACK_MODEL: parsed.data.GEMINI_ASK_FALLBACK_MODEL?.trim() || '',
  GROQ_COMMENTARY_MODEL:
    parsed.data.GROQ_COMMENTARY_MODEL?.trim() ||
    (parsed.data.AI_PROVIDER === 'groq' ? parsed.data.AI_COMMENTARY_MODEL?.trim() : '') ||
    'openai/gpt-oss-120b',
  GROQ_MODERATION_MODEL:
    parsed.data.GROQ_MODERATION_MODEL?.trim() ||
    (parsed.data.AI_PROVIDER === 'groq' ? parsed.data.AI_MODERATION_MODEL?.trim() : '') ||
    'openai/gpt-oss-safeguard-20b',
  GROQ_ASK_MODEL:
    parsed.data.GROQ_ASK_MODEL?.trim() ||
    (parsed.data.AI_PROVIDER === 'groq' ? parsed.data.AI_ASK_MODEL?.trim() : '') ||
    'openai/gpt-oss-20b',
  AI_TIMEOUT_MS: parsed.data.AI_TIMEOUT_MS,
  AI_RPM_LIMIT: parsed.data.AI_RPM_LIMIT,
  AI_COMMENTARY_RPM_LIMIT: Math.min(
    parsed.data.AI_COMMENTARY_RPM_LIMIT,
    parsed.data.AI_RPM_LIMIT,
  ),
  AI_RPD_LIMIT: parsed.data.AI_RPD_LIMIT,
  AI_TPM_LIMIT: parsed.data.AI_TPM_LIMIT,
  AI_COMMENTARY_BATCH_SIZE: parsed.data.AI_COMMENTARY_BATCH_SIZE,
  AI_COMMENTARY_BATCH_WAIT_MS: parsed.data.AI_COMMENTARY_BATCH_WAIT_MS,
  AI_COMMENTARY_MAX_QUEUE: parsed.data.AI_COMMENTARY_MAX_QUEUE,
  CHAT_RATE_LIMIT_MAX: parsed.data.CHAT_RATE_LIMIT_MAX,
  CHAT_RATE_LIMIT_WINDOW_MS: parsed.data.CHAT_RATE_LIMIT_WINDOW_MS,
  allowedOrigins: parsed.data.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
