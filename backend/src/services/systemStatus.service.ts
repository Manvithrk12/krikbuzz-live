import type { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import type { AiProviderClient, ModelQuotaSnapshot } from './aiProvider.service.js';
import type { CommentaryDiagnostics } from './commentary.service.js';
import type { MatchService } from './match.service.js';
import type { MatchSimulatorService } from './matchSimulator.service.js';

export interface ModerationDiagnostics {
  checked: number;
  allowed: number;
  blockedLocal: number;
  blockedAi: number;
  failedClosed: number;
}

export interface SystemStatusReport {
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  environment: string;
  memoryRssMb: number;
  database: {
    connected: boolean;
    latencyMs: number | null;
    error: string | null;
  };
  websocket: {
    totalConnections: number;
    demoMatchConnections: number;
  };
  simulator: {
    matchId: string;
    running: boolean;
    intervalMs: number;
    lastSeq: number | null;
    currentCycleNumber: number | null;
    cycleStatus: string | null;
  };
  ai: {
    configured: boolean;
    mode: string;
    providers: {
      geminiConfigured: boolean;
      groqConfigured: boolean;
    };
    models: {
      commentary: string;
      commentaryFallback: string;
      moderation: string;
      moderationFallback: string;
      ask: string;
      askFallback: string;
    };
    quotas: ModelQuotaSnapshot[];
  };
  commentaryQueue: CommentaryDiagnostics;
  moderation: ModerationDiagnostics;
  recentErrors: string[];
}

export interface SystemStatusDeps {
  db: PrismaClient;
  matchService: MatchService;
  simulatorService: MatchSimulatorService;
  aiClient: AiProviderClient;
  getWsConnections: (matchId?: string) => number;
  getCommentaryDiagnostics: () => CommentaryDiagnostics;
  getModerationDiagnostics: () => ModerationDiagnostics;
}

const DEFAULT_COMMENTARY_DIAG: CommentaryDiagnostics = {
  queueLength: 0,
  batchesAttempted: 0,
  batchesSucceeded: 0,
  aiGeneratedCount: 0,
  fallbackCount: 0,
  droppedOverflowCount: 0,
  lastError: null,
};

const DEFAULT_MODERATION_DIAG: ModerationDiagnostics = {
  checked: 0,
  allowed: 0,
  blockedLocal: 0,
  blockedAi: 0,
  failedClosed: 0,
};

export class SystemStatusService {
  constructor(private readonly deps: SystemStatusDeps) {}

  async getReport(): Promise<SystemStatusReport> {
    const recentErrors: string[] = [];

    // 1. Live database ping (never expose connection string on error)
    let dbConnected = false;
    let dbLatencyMs: number | null = null;
    let dbError: string | null = null;
    const pingStart = Date.now();
    try {
      await this.deps.db.$queryRaw`SELECT 1`;
      dbConnected = true;
      dbLatencyMs = Date.now() - pingStart;
    } catch {
      dbConnected = false;
      dbError = 'Database connectivity check failed.';
      recentErrors.push('Database connectivity check failed.');
    }

    // 2. Demo match telemetry
    let lastSeq: number | null = null;
    let currentCycleNumber: number | null = null;
    let cycleStatus: string | null = null;
    if (dbConnected) {
      try {
        const scoreboard = await this.deps.matchService.getMatchScoreboard('demo');
        lastSeq = scoreboard.lastSeq;
        currentCycleNumber = scoreboard.currentCycleNumber;
        cycleStatus = scoreboard.cycleStatus;
      } catch {
        recentErrors.push('Unable to read demo match scoreboard state.');
      }
    }

    // 3. Safe diagnostics from runtime services
    const commentaryQueue = this.deps.getCommentaryDiagnostics?.() ?? DEFAULT_COMMENTARY_DIAG;
    const moderation = this.deps.getModerationDiagnostics?.() ?? DEFAULT_MODERATION_DIAG;
    if (commentaryQueue.lastError) {
      recentErrors.push(`Commentary queue: ${commentaryQueue.lastError}`);
    }
    if (moderation.failedClosed > 0) {
      recentErrors.push(`Chat moderation failed closed ${moderation.failedClosed} time(s).`);
    }

    const totalConnections = this.deps.getWsConnections();
    const demoMatchConnections = this.deps.getWsConnections('demo');
    const quotas = this.deps.aiClient.getDiagnostics?.() ?? [];

    return {
      status: dbConnected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      environment: env.NODE_ENV,
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      database: {
        connected: dbConnected,
        latencyMs: dbLatencyMs,
        error: dbError,
      },
      websocket: {
        totalConnections,
        demoMatchConnections,
      },
      simulator: {
        matchId: 'demo',
        running: this.deps.simulatorService.isRunning('demo'),
        intervalMs: env.SIMULATOR_INTERVAL_MS,
        lastSeq,
        currentCycleNumber,
        cycleStatus,
      },
      ai: {
        configured: this.deps.aiClient.isConfigured,
        mode: this.deps.aiClient.providerName,
        providers: {
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
          groqConfigured: Boolean(env.GROQ_API_KEY),
        },
        models: {
          commentary: env.GEMINI_COMMENTARY_MODEL || env.AI_COMMENTARY_MODEL || env.GROQ_COMMENTARY_MODEL,
          commentaryFallback: env.GEMINI_COMMENTARY_FALLBACK_MODEL || env.GROQ_COMMENTARY_MODEL,
          moderation: env.GEMINI_MODERATION_MODEL || env.AI_MODERATION_MODEL || env.GROQ_MODERATION_MODEL,
          moderationFallback: env.GEMINI_MODERATION_FALLBACK_MODEL || env.GROQ_MODERATION_MODEL,
          ask: env.GEMINI_ASK_MODEL || env.AI_ASK_MODEL || env.GROQ_ASK_MODEL,
          askFallback: env.GEMINI_ASK_FALLBACK_MODEL || env.GROQ_ASK_MODEL,
        },
        quotas,
      },
      commentaryQueue,
      moderation,
      recentErrors,
    };
  }
}
