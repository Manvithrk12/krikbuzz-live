import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AiProviderClient } from '../src/services/aiProvider.service.js';
import type { MatchService } from '../src/services/match.service.js';
import type { MatchSimulatorService } from '../src/services/matchSimulator.service.js';
import { SystemStatusService } from '../src/services/systemStatus.service.js';
import type { MatchScoreboard } from '../src/types/match.js';
import { signAuthToken } from '../src/utils/jwt.js';

const mockScoreboard: MatchScoreboard = {
  id: 'demo',
  title: 'India vs Australia – Live T20',
  format: 'T20',
  venue: 'M. Chinnaswamy Stadium, Bengaluru',
  oversPerInnings: 20,
  status: 'LIVE',
  lastSeq: 42,
  currentCycleNumber: 3,
  matchCycleId: 'cycle-3',
  cycleStatus: 'IN_PROGRESS',
  resultText: null,
  winnerTeamId: null,
  teamA: { id: 'ind', name: 'India', shortName: 'IND', code: 'IND' },
  teamB: { id: 'aus', name: 'Australia', shortName: 'AUS', code: 'AUS' },
  currentInningsNumber: 1,
  currentOverNumber: 7,
  targetRuns: null,
  innings: [],
  striker: null,
  nonStriker: null,
  currentBowler: null,
  recentDeliveries: [],
  simulatorRunning: true,
  updatedAt: '2026-12-26T06:00:00.000Z',
};

describe('Admin System Status API', () => {
  let app: ReturnType<typeof createApp>;

  const fanToken = signAuthToken({
    id: 'fan-1',
    email: 'fan@example.com',
    name: 'Cricket Fan',
    role: 'FAN',
    createdAt: new Date(),
  });

  const adminToken = signAuthToken({
    id: 'admin-1',
    email: 'admin@krikbuzz.live',
    name: 'Admin User',
    role: 'ADMIN',
    createdAt: new Date(),
  });

  beforeEach(() => {
    const mockDb = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaClient;

    const mockMatchService = {
      getMatchScoreboard: vi.fn().mockResolvedValue(mockScoreboard),
    } as unknown as MatchService;

    const mockSimulator = {
      isRunning: vi.fn().mockReturnValue(true),
    } as unknown as MatchSimulatorService;

    const mockAiClient: AiProviderClient = {
      isConfigured: true,
      providerName: 'multi',
      generateText: vi.fn(),
      getDiagnostics: () => [
        {
          key: 'gemini:gemini-3.5-flash-lite',
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          usedRpm: 2,
          maxRpm: 15,
          lowUsedRpm: 1,
          lowMaxRpm: 8,
          usedTpm: 450,
          maxTpm: 250000,
          remainingRpd: 490,
          limitRpd: 500,
          cooldownMs: 0,
          disabledPermanent: false,
          requestsOk: 10,
          requestsFailed: 0,
          requests429: 0,
          totalTokensUsed: 3200,
          avgLatencyMs: 810,
        },
      ],
    };

    const systemStatusService = new SystemStatusService({
      db: mockDb,
      matchService: mockMatchService,
      simulatorService: mockSimulator,
      aiClient: mockAiClient,
      getWsConnections: (matchId) => (matchId === 'demo' ? 4 : 5),
      getCommentaryDiagnostics: () => ({
        queueLength: 2,
        batchesAttempted: 5,
        batchesSucceeded: 5,
        aiGeneratedCount: 28,
        fallbackCount: 1,
        droppedOverflowCount: 0,
        lastError: null,
      }),
      getModerationDiagnostics: () => ({
        checked: 8,
        allowed: 7,
        blockedLocal: 0,
        blockedAi: 1,
        failedClosed: 0,
      }),
    });

    app = createApp({
      matchService: mockMatchService,
      simulatorService: mockSimulator,
      systemStatusService,
    });
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/admin/system-status');
    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated FAN users', async () => {
    const res = await request(app)
      .get('/api/admin/system-status')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(res.status).toBe(403);
  });

  it('returns 200 with safe diagnostics and zero secrets for ADMIN users', async () => {
    const res = await request(app)
      .get('/api/admin/system-status')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toEqual({
      connected: true,
      latencyMs: expect.any(Number),
      error: null,
    });
    expect(res.body.websocket).toEqual({
      totalConnections: 5,
      demoMatchConnections: 4,
    });
    expect(res.body.simulator).toMatchObject({
      matchId: 'demo',
      running: true,
      lastSeq: 42,
      currentCycleNumber: 3,
      cycleStatus: 'IN_PROGRESS',
    });
    expect(res.body.ai.configured).toBe(true);
    expect(res.body.ai.quotas).toHaveLength(1);
    expect(res.body.commentaryQueue.aiGeneratedCount).toBe(28);
    expect(res.body.moderation.blockedAi).toBe(1);

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('DATABASE_URL');
    expect(raw).not.toContain('JWT_SECRET');
    expect(raw).not.toContain('GEMINI_API_KEY');
    expect(raw).not.toContain('GROQ_API_KEY');
    expect(raw).not.toContain('AI_API_KEY');
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('gsk_');
    expect(raw).not.toContain('AIza');
  });

  it('reports degraded status cleanly without leaking DB error details', async () => {
    const failingDb = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('postgres://secret:pass@db.internal:5432')),
    } as unknown as PrismaClient;

    const degradedApp = createApp({
      systemStatusService: new SystemStatusService({
        db: failingDb,
        matchService: { getMatchScoreboard: vi.fn() } as unknown as MatchService,
        simulatorService: { isRunning: () => false } as unknown as MatchSimulatorService,
        aiClient: { isConfigured: false, providerName: 'none', generateText: vi.fn() },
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
        getModerationDiagnostics: () => ({
          checked: 0,
          allowed: 0,
          blockedLocal: 0,
          blockedAi: 0,
          failedClosed: 0,
        }),
      }),
    });

    const res = await request(degradedApp)
      .get('/api/admin/system-status')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.database.connected).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('secret:pass');
  });
});
