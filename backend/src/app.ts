import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { PrismaUserRepository } from './repositories/user.repository.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { AuthService } from './services/auth.service.js';

export interface AppDependencies {
  authService?: AuthService;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no Origin header (e.g., curl, Postman, server-to-server)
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

  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter(authService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
