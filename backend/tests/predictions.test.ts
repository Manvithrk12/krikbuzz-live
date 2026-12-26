import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { PredictionService } from '../src/services/prediction.service.js';
import { HttpError } from '../src/utils/errors.js';
import { signAuthToken } from '../src/utils/jwt.js';
import {
  calculateAccuracyPercent,
  calculatePredictionPoints,
  evaluateOverLockStatus,
  runsToBucket,
} from '../src/utils/predictionScoring.js';

describe('Prediction Scoring & Locking Rules (M4)', () => {
  it('maps total runs (including extras) to correct buckets and awards 10 / 3 / 0 points', () => {
    expect(runsToBucket(0)).toBe('0-5');
    expect(runsToBucket(5)).toBe('0-5');
    expect(runsToBucket(6)).toBe('6-10');
    expect(runsToBucket(10)).toBe('6-10');
    expect(runsToBucket(11)).toBe('11+');
    expect(runsToBucket(24)).toBe('11+');

    // Exact matches = 10
    expect(calculatePredictionPoints('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10 });
    expect(calculatePredictionPoints('6-10', 10)).toEqual({ actualBucket: '6-10', points: 10 });
    expect(calculatePredictionPoints('11+', 15)).toEqual({ actualBucket: '11+', points: 10 });

    // Adjacent matches = 3
    expect(calculatePredictionPoints('0-5', 8)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(calculatePredictionPoints('6-10', 3)).toEqual({ actualBucket: '0-5', points: 3 });
    expect(calculatePredictionPoints('6-10', 14)).toEqual({ actualBucket: '11+', points: 3 });
    expect(calculatePredictionPoints('11+', 7)).toEqual({ actualBucket: '6-10', points: 3 });

    // Non-adjacent mismatch = 0
    expect(calculatePredictionPoints('0-5', 11)).toEqual({ actualBucket: '11+', points: 0 });
    expect(calculatePredictionPoints('11+', 2)).toEqual({ actualBucket: '0-5', points: 0 });
  });

  it('locks predictions immediately when the target over starts (even on a wide/no-ball)', () => {
    // Over 2 before any ball of over 2 is bowled -> OPEN
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'IN_PROGRESS',
        currentInningsNumber: 1,
        currentOverNumber: 2,
        ballsInTargetOver: 0,
        targetInningsCompleted: false,
        targetInnings: 1,
        targetOver: 2,
      }).isLocked,
    ).toBe(false);

    // Over 2 once first delivery (even a wide) is bowled -> LOCKED
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'IN_PROGRESS',
        currentInningsNumber: 1,
        currentOverNumber: 2,
        ballsInTargetOver: 1,
        targetInningsCompleted: false,
        targetInnings: 1,
        targetOver: 2,
      }).isLocked,
    ).toBe(true);

    // Past over -> LOCKED
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'IN_PROGRESS',
        currentInningsNumber: 1,
        currentOverNumber: 4,
        ballsInTargetOver: 0,
        targetInningsCompleted: false,
        targetInnings: 1,
        targetOver: 3,
      }).isLocked,
    ).toBe(true);

    // Future over -> OPEN
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'IN_PROGRESS',
        currentInningsNumber: 1,
        currentOverNumber: 4,
        ballsInTargetOver: 3,
        targetInningsCompleted: false,
        targetInnings: 1,
        targetOver: 5,
      }).isLocked,
    ).toBe(false);

    // Innings 1 when match is in innings 2 -> LOCKED
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'IN_PROGRESS',
        currentInningsNumber: 2,
        currentOverNumber: 1,
        ballsInTargetOver: 0,
        targetInningsCompleted: true,
        targetInnings: 1,
        targetOver: 20,
      }).isLocked,
    ).toBe(true);

    // Completed match cycle -> LOCKED
    expect(
      evaluateOverLockStatus({
        cycleStatus: 'COMPLETED',
        currentInningsNumber: 2,
        currentOverNumber: 20,
        ballsInTargetOver: 6,
        targetInningsCompleted: true,
        targetInnings: 2,
        targetOver: 20,
      }).isLocked,
    ).toBe(true);
  });

  it('calculates accuracy percentage cleanly', () => {
    expect(calculateAccuracyPercent(0, 0)).toBe(0);
    expect(calculateAccuracyPercent(1, 3)).toBe(33.3);
    expect(calculateAccuracyPercent(2, 4)).toBe(50);
  });
});

describe('Predictions & Leaderboard API (M4)', () => {
  const fanToken = signAuthToken({
    id: 'fan-1',
    email: 'fan@example.com',
    name: 'Cricket Fan',
    role: 'FAN',
    createdAt: new Date(),
  });

  let mockPredictionService: {
    submitPrediction: ReturnType<typeof vi.fn>;
    getLeaderboard: ReturnType<typeof vi.fn>;
    getUserPredictions: ReturnType<typeof vi.fn>;
  };
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    mockPredictionService = {
      submitPrediction: vi.fn().mockResolvedValue({
        id: 'pred-1',
        matchId: 'demo',
        matchCycleId: 'cycle-1',
        cycleNumber: 1,
        innings: 1,
        over: 5,
        bucket: '6-10',
        status: 'PENDING',
        actualOverRuns: null,
        actualBucket: null,
        pointsAwarded: null,
        createdAt: '2026-12-22T09:40:00.000Z',
        scoredAt: null,
      }),
      getLeaderboard: vi.fn().mockResolvedValue([
        {
          rank: 1,
          userId: 'fan-1',
          name: 'Cricket Fan',
          totalPoints: 23,
          totalPredictions: 3,
          scoredPredictions: 3,
          exactHits: 2,
          adjacentHits: 1,
          missed: 0,
          accuracy: 66.7,
        },
      ]),
      getUserPredictions: vi.fn().mockResolvedValue({
        totalPoints: 23,
        totalPredictions: 3,
        scoredPredictions: 3,
        pendingPredictions: 0,
        exactHits: 2,
        adjacentHits: 1,
        accuracy: 66.7,
        currentCycleId: 'cycle-1',
        currentCycleNumber: 1,
        predictions: [],
      }),
    };

    app = createApp({
      predictionService: mockPredictionService as unknown as PredictionService,
    });
  });

  it('requires authentication on POST /api/matches/demo/predictions and GET /predictions/me', async () => {
    const postRes = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 5, bucket: '6-10' });
    expect(postRes.status).toBe(401);

    const histRes = await request(app).get('/api/matches/demo/predictions/me');
    expect(histRes.status).toBe(401);
  });

  it('rejects invalid buckets with 400 Bad Request', async () => {
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 5, bucket: '10-20' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(mockPredictionService.submitPrediction).not.toHaveBeenCalled();
  });

  it('creates a valid prediction and returns 201', async () => {
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 5, bucket: '6-10' });

    expect(res.status).toBe(201);
    expect(mockPredictionService.submitPrediction).toHaveBeenCalledWith('fan-1', 'demo', {
      innings: 1,
      over: 5,
      bucket: '6-10',
    });
    expect(res.body.prediction.bucket).toBe('6-10');
  });

  it('propagates 409 Conflict for duplicate or locked-over predictions', async () => {
    mockPredictionService.submitPrediction.mockRejectedValueOnce(
      new HttpError(409, 'Predictions for innings 1 over 2 are locked because the over has already started.'),
    );

    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '0-5' });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/locked/i);
  });

  it('returns public leaderboard and authenticated prediction history', async () => {
    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toHaveLength(1);
    expect(lbRes.body.leaderboard[0]).toMatchObject({ rank: 1, totalPoints: 23, accuracy: 66.7 });

    const meRes = await request(app)
      .get('/api/matches/demo/predictions/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({ totalPoints: 23, exactHits: 2 });
  });
});
