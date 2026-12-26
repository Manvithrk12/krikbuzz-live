import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { MatchService } from '../src/services/match.service.js';
import type { MatchSimulatorService } from '../src/services/matchSimulator.service.js';
import type { MatchScoreboard, SerializedBall } from '../src/types/match.js';
import { signAuthToken } from '../src/utils/jwt.js';

const sampleScoreboard: MatchScoreboard = {
  id: 'demo',
  title: 'India vs Australia – Live T20',
  format: 'T20',
  venue: 'M. Chinnaswamy Stadium, Bengaluru',
  oversPerInnings: 20,
  status: 'LIVE',
  lastSeq: 3,
  currentCycleNumber: 1,
  matchCycleId: 'cycle-1',
  cycleStatus: 'IN_PROGRESS',
  resultText: null,
  winnerTeamId: null,
  teamA: { id: 'ind', name: 'India', shortName: 'IND', code: 'IND' },
  teamB: { id: 'aus', name: 'Australia', shortName: 'AUS', code: 'AUS' },
  currentInningsNumber: 1,
  currentOverNumber: 1,
  targetRuns: null,
  innings: [],
  striker: null,
  nonStriker: null,
  currentBowler: null,
  recentDeliveries: [],
  simulatorRunning: true,
  updatedAt: '2026-12-22T09:00:00.000Z',
};

const sampleBalls: SerializedBall[] = [1, 2, 3].map((seq) => ({
  id: `ball-${seq}`,
  matchId: 'demo',
  matchCycleId: 'cycle-1',
  inningsId: 'inn-1',
  inningsNumber: 1,
  seq,
  overNumber: 1,
  ballInOver: seq,
  legalBallNumber: seq,
  overDisplay: `0.${seq}`,
  strikerId: 'ind-1',
  strikerName: 'Rohit Sharma',
  nonStrikerId: 'ind-2',
  nonStrikerName: 'Yashasvi Jaiswal',
  bowlerId: 'aus-11',
  bowlerName: 'Josh Hazlewood',
  dismissedPlayerId: null,
  dismissedPlayerName: null,
  runsBat: seq,
  runsExtra: 0,
  totalRuns: seq,
  extraType: 'NONE',
  isLegal: true,
  isWicket: false,
  wicketType: null,
  displayLabel: String(seq),
  commentaryText: null,
  commentarySource: null,
  createdAt: '2026-12-22T09:00:00.000Z',
}));

describe('Matches, Balls Replay & Admin Simulate API (M2)', () => {
  let app: ReturnType<typeof createApp>;
  let mockSimulator: {
    isRunning: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    step: ReturnType<typeof vi.fn>;
    resetCycle: ReturnType<typeof vi.fn>;
  };

  const fanToken = signAuthToken({
    id: 'fan-1',
    email: 'fan@example.com',
    name: 'Fan User',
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
    const mockMatchService = {
      listMatches: vi.fn().mockResolvedValue([sampleScoreboard]),
      getMatchScoreboard: vi.fn().mockResolvedValue(sampleScoreboard),
      getBallsSince: vi.fn().mockImplementation(async (_id: string, since: number) =>
        sampleBalls.filter((b) => b.seq > since),
      ),
    } as unknown as MatchService;

    mockSimulator = {
      isRunning: vi.fn().mockReturnValue(true),
      start: vi.fn(),
      stop: vi.fn(),
      step: vi.fn().mockResolvedValue([
        {
          matchId: 'demo',
          ball: sampleBalls[2],
          scoreboard: sampleScoreboard,
          overCompleted: false,
          inningsCompleted: false,
          matchCompleted: false,
        },
      ]),
      resetCycle: vi.fn().mockResolvedValue(sampleScoreboard),
    };

    app = createApp({
      matchService: mockMatchService,
      simulatorService: mockSimulator as unknown as MatchSimulatorService,
    });
  });

  it('GET /api/matches returns the live demo match', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body.matches).toHaveLength(1);
    expect(res.body.matches[0].id).toBe('demo');
  });

  it('GET /api/matches/demo/balls returns every ball after since in ascending seq order', async () => {
    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(allRes.body.balls.map((b: SerializedBall) => b.seq)).toEqual([1, 2, 3]);

    const replayRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.balls.map((b: SerializedBall) => b.seq)).toEqual([2, 3]);
  });

  it('GET /api/matches/demo/balls validates negative since query param', async () => {
    const res = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('POST /api/matches/demo/simulate enforces ADMIN role strictly', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate');
    expect(unauth.status).toBe(401);

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);
    expect(mockSimulator.step).not.toHaveBeenCalled();

    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(mockSimulator.step).toHaveBeenCalledWith('demo', 1);
    expect(adminRes.body.generatedBalls).toHaveLength(1);
    expect(adminRes.body.generatedBalls[0].seq).toBe(3);
  });

  it('POST /api/matches/demo/simulate supports start, stop, reset actions for admin', async () => {
    const stopRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'stop' });
    expect(stopRes.status).toBe(200);
    expect(mockSimulator.stop).toHaveBeenCalledTimes(1);

    const startRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'start' });
    expect(startRes.status).toBe(200);
    expect(mockSimulator.start).toHaveBeenCalledTimes(1);

    const resetRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'reset' });
    expect(resetRes.status).toBe(200);
    expect(mockSimulator.resetCycle).toHaveBeenCalledWith('demo');
  });
});
