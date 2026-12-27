import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { PrismaUserRepository } from './repositories/user.repository.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createAiRouter } from './routes/ai.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createChatRouter } from './routes/chat.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createMatchRouter } from './routes/match.routes.js';
import { createPredictionRouter } from './routes/prediction.routes.js';
import { createAiProviderClient } from './services/aiProvider.service.js';
import { AskMatchService } from './services/askMatch.service.js';
import { AuthService } from './services/auth.service.js';
import { ChatService } from './services/chat.service.js';
import { ChatModerationService } from './services/chatModeration.service.js';
import { InningsSummaryService } from './services/inningsSummary.service.js';
import { MatchService } from './services/match.service.js';
import { MatchSimulatorService } from './services/matchSimulator.service.js';
import { PredictionService } from './services/prediction.service.js';
import { SystemStatusService } from './services/systemStatus.service.js';
import { RollingWindowRateLimiter } from './utils/chatRateLimiter.js';

export interface AppDependencies {
  authService?: AuthService;
  matchService?: MatchService;
  simulatorService?: MatchSimulatorService;
  predictionService?: PredictionService;
  chatService?: ChatService;
  chatRateLimiter?: RollingWindowRateLimiter;
  askMatchService?: AskMatchService;
  inningsSummaryService?: InningsSummaryService;
  systemStatusService?: SystemStatusService;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();

  // Trust the single Nginx reverse proxy in production so express-rate-limit
  // reads the real client IP from X-Forwarded-For instead of 127.0.0.1.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
      frameguard: { action: 'deny' },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        const err = new Error(`Origin ${origin} is not allowed by CORS`) as Error & {
          statusCode?: number;
        };
        err.statusCode = 403;
        callback(err);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '100kb' }));

  const authService = deps.authService ?? new AuthService(new PrismaUserRepository(prisma));
  const simulatorService =
    deps.simulatorService ??
    new MatchSimulatorService(prisma, {
      matchId: 'demo',
      intervalMs: env.SIMULATOR_INTERVAL_MS,
    });
  const matchService =
    deps.matchService ??
    new MatchService(prisma, (matchId) => simulatorService.isRunning(matchId));
  const predictionService = deps.predictionService ?? new PredictionService(prisma);
  const aiClient = createAiProviderClient();
  const moderationService = new ChatModerationService(aiClient);
  const chatService = deps.chatService ?? new ChatService(prisma, moderationService);
  const chatRateLimiter =
    deps.chatRateLimiter ??
    new RollingWindowRateLimiter(env.CHAT_RATE_LIMIT_MAX, env.CHAT_RATE_LIMIT_WINDOW_MS);
  const askMatchService =
    deps.askMatchService ?? new AskMatchService(prisma, matchService, aiClient);
  const inningsSummaryService =
    deps.inningsSummaryService ?? new InningsSummaryService(prisma, aiClient);
  const systemStatusService =
    deps.systemStatusService ??
    new SystemStatusService({
      db: prisma,
      matchService,
      simulatorService,
      aiClient,
      getWsConnections: () => 0,
      getCommentaryDiagnostics: () => ({
        queueLength: 0,
        batchesAttempted: 0,
        batchesSucceeded: 0,
        aiGeneratedCount: 0,
        fallbackCount: 0,
        droppedOverflowCount: 0,
        lastError: null,
      }),
      getModerationDiagnostics: () => moderationService.getDiagnostics(),
    });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter(authService));
  app.use('/api/admin', createAdminRouter(systemStatusService));
  app.use('/api/matches', createMatchRouter(matchService, simulatorService));
  app.use('/api/matches', createPredictionRouter(predictionService));
  app.use('/api/matches', createChatRouter(chatService, chatRateLimiter));
  app.use('/api/matches', createAiRouter(askMatchService, inningsSummaryService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
