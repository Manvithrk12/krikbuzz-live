import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { createAiProviderClient } from './services/aiProvider.service.js';
import { AskMatchService } from './services/askMatch.service.js';
import { ChatService } from './services/chat.service.js';
import { ChatModerationService } from './services/chatModeration.service.js';
import { CommentaryService } from './services/commentary.service.js';
import { InningsSummaryService } from './services/inningsSummary.service.js';
import { MatchService } from './services/match.service.js';
import { MatchSimulatorService } from './services/matchSimulator.service.js';
import { PredictionService } from './services/prediction.service.js';
import { SystemStatusService } from './services/systemStatus.service.js';
import { RollingWindowRateLimiter } from './utils/chatRateLimiter.js';
import { WsHub } from './ws/wsHub.js';

const simulatorService = new MatchSimulatorService(prisma, {
  matchId: 'demo',
  intervalMs: env.SIMULATOR_INTERVAL_MS,
});
const matchService = new MatchService(prisma, (matchId) => simulatorService.isRunning(matchId));
const predictionService = new PredictionService(prisma);
const aiClient = createAiProviderClient();
const moderationService = new ChatModerationService(aiClient);
const chatRateLimiter = new RollingWindowRateLimiter(
  env.CHAT_RATE_LIMIT_MAX,
  env.CHAT_RATE_LIMIT_WINDOW_MS,
);
const askMatchService = new AskMatchService(prisma, matchService, aiClient);

let wsHub: WsHub;

const chatService = new ChatService(prisma, moderationService, (message) => {
  wsHub.broadcastEvent(message.matchId, { type: 'chat', message });
});

const commentaryService = new CommentaryService(
  prisma,
  aiClient,
  (payload) => {
    wsHub.broadcastEvent(payload.matchId, {
      type: 'commentary',
      seq: payload.seq,
      commentaryText: payload.commentaryText,
      commentarySource: payload.commentarySource,
    });
  },
  {
    batchSize: env.AI_COMMENTARY_BATCH_SIZE,
    batchWaitMs: env.AI_COMMENTARY_BATCH_WAIT_MS,
    maxQueueSize: env.AI_COMMENTARY_MAX_QUEUE,
    maxRetries: 1,
  },
);

const inningsSummaryService = new InningsSummaryService(
  prisma,
  aiClient,
  (matchId, summary) => {
    wsHub.broadcastEvent(matchId, { type: 'innings_summary', summary });
  },
);

const systemStatusService = new SystemStatusService({
  db: prisma,
  matchService,
  simulatorService,
  aiClient,
  getWsConnections: (matchId) => (wsHub ? wsHub.getConnectedCount(matchId) : 0),
  getCommentaryDiagnostics: () => commentaryService.getDiagnostics(),
  getModerationDiagnostics: () => moderationService.getDiagnostics(),
});

const app = createApp({
  matchService,
  simulatorService,
  predictionService,
  chatService,
  chatRateLimiter,
  askMatchService,
  inningsSummaryService,
  systemStatusService,
});
const server = http.createServer(app);
wsHub = new WsHub(server, matchService, { path: '/ws' });

simulatorService.onBallCommitted((event) => {
  // 1) Broadcast the committed ball FIRST so AI latency NEVER blocks live updates.
  wsHub.broadcastBall(event);

  // 2) Queue delivery for batched AI commentary (up to 6 balls per single AI call).
  commentaryService.enqueue(event.ball, event.scoreboard);

  // 3) Score completed over/innings predictions once and push leaderboard updates.
  if (event.overCompleted || event.inningsCompleted) {
    void predictionService
      .scoreCompletedOver({
        matchId: event.matchId,
        matchCycleId: event.ball.matchCycleId,
        inningsNumber: event.ball.inningsNumber,
        overNumber: event.ball.overNumber,
      })
      .then(async ({ scoredCount }) => {
        if (scoredCount > 0) {
          const leaderboard = await predictionService.getLeaderboard(event.matchId);
          wsHub.broadcastEvent(event.matchId, { type: 'leaderboard', leaderboard });
        }
      })
      .catch((err) => {
        console.error(`[predictions:${event.matchId}] scoring failed:`, err);
      });
  }

  // 4) Generate 3 factual highlights when an innings concludes.
  if (event.inningsCompleted) {
    void inningsSummaryService
      .generateAndSave(event.scoreboard, event.ball.inningsNumber)
      .catch((err) => {
        console.error(`[summary:${event.matchId}] innings summary failed:`, err);
      });
  }
});

// Safe periodic diagnostic log (NO API keys or credentials ever printed).
const diagTimer = setInterval(() => {
  if (!aiClient.isConfigured) return;
  const comm = commentaryService.getDiagnostics();
  const mod = moderationService.getDiagnostics();
  const quotas = aiClient.getDiagnostics?.() ?? [];
  const quotaSummary = quotas
    .map(
      (q) =>
        `${q.provider}:${q.model}[ok=${q.requestsOk},err=${q.requestsFailed},429=${q.requests429},tok=${q.totalTokensUsed},avg=${q.avgLatencyMs}ms,rpd=${q.remainingRpd ?? '?'}/${q.limitRpd ?? '?'}]`,
    )
    .join(' ');
  console.log(
    `[ai-diag] queue=${comm.queueLength} batches=${comm.batchesSucceeded}/${comm.batchesAttempted} aiBalls=${comm.aiGeneratedCount} fallback=${comm.fallbackCount} overflow=${comm.droppedOverflowCount} mod(ok=${mod.allowed},blkL=${mod.blockedLocal},blkAI=${mod.blockedAi},fail=${mod.failedClosed}) ${quotaSummary}`,
  );
}, 60_000);
diagTimer.unref?.();

server.listen(env.PORT, () => {
  console.log(`Krikbuzz Live backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  console.log(`WebSocket endpoint ready at ws://localhost:${env.PORT}/ws?matchId=demo&since=0`);
  if (aiClient.isConfigured) {
    console.log(
      `[ai] Mode=${aiClient.providerName} batch=${env.AI_COMMENTARY_BATCH_SIZE} wait=${env.AI_COMMENTARY_BATCH_WAIT_MS}ms | geminiConfigured=${Boolean(env.GEMINI_API_KEY)} groqConfigured=${Boolean(env.GROQ_API_KEY)}`,
    );
    // Recover recent balls lacking AI commentary after restarts.
    void (async () => {
      try {
        const scoreboard = await matchService.getMatchScoreboard('demo');
        const since = Math.max(0, scoreboard.lastSeq - 12);
        const recent = await matchService.getBallsSince('demo', since);
        const count = commentaryService.recoverPending(recent, scoreboard);
        if (count > 0) {
          console.log(`[commentary] Recovered ${count} pending ball(s) for AI commentary batch.`);
        }
      } catch {
        // Ignore recovery errors if DB isn't seeded yet
      }
    })();
  } else {
    console.log('[ai] No AI_PROVIDER configured — using deterministic fallback commentary and verified facts.');
  }
  if (env.SIMULATOR_AUTO_START) {
    simulatorService.start();
  }
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  clearInterval(diagTimer);
  commentaryService.stop();
  simulatorService.stop();
  await wsHub.close();
  server.close(async (err) => {
    try {
      await prisma.$disconnect();
    } catch (dbErr) {
      console.error('Error disconnecting Prisma:', dbErr);
    }

    if (err) {
      console.error('Error closing HTTP server:', err);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
