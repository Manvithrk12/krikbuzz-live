import type { PrismaClient } from '@prisma/client';
import { BALLS_PER_OVER } from '../engine/cricketEngine.js';
import { HttpError } from '../utils/errors.js';
import type { CreatePredictionInput } from '../utils/prediction.validators.js';
import {
  calculateAccuracyPercent,
  calculatePredictionPoints,
  evaluateOverLockStatus,
  runsToBucket,
  toApiBucket,
  toDbBucket,
  type ApiPredictionBucket,
  type DbPredictionBucket,
} from '../utils/predictionScoring.js';

export interface PredictionView {
  id: string;
  matchId: string;
  matchCycleId: string;
  cycleNumber: number;
  innings: number;
  over: number;
  bucket: ApiPredictionBucket;
  status: 'PENDING' | 'SCORED';
  actualOverRuns: number | null;
  actualBucket: ApiPredictionBucket | null;
  pointsAwarded: number | null;
  createdAt: string;
  scoredAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  totalPredictions: number;
  scoredPredictions: number;
  exactHits: number;
  adjacentHits: number;
  missed: number;
  accuracy: number;
}

export interface UserPredictionSummary {
  totalPoints: number;
  totalPredictions: number;
  scoredPredictions: number;
  pendingPredictions: number;
  exactHits: number;
  adjacentHits: number;
  accuracy: number;
  currentCycleId: string | null;
  currentCycleNumber: number | null;
  predictions: PredictionView[];
}

export class PredictionService {
  constructor(private readonly db: PrismaClient) {}

  async submitPrediction(
    userId: string,
    matchId: string,
    input: CreatePredictionInput,
  ): Promise<PredictionView> {
    return this.db.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        select: { id: true, oversPerInnings: true },
      });

      if (!match) {
        throw new HttpError(404, `Match "${matchId}" not found.`);
      }

      if (input.over > match.oversPerInnings) {
        throw new HttpError(
          400,
          `Over must be between 1 and ${match.oversPerInnings} for this match.`,
        );
      }

      const cycle = await tx.matchCycle.findFirst({
        where: { matchId: match.id },
        orderBy: { cycleNumber: 'desc' },
        include: {
          innings: {
            orderBy: { inningsNumber: 'asc' },
            select: {
              inningsNumber: true,
              legalBalls: true,
              isCompleted: true,
            },
          },
        },
      });

      if (!cycle) {
        throw new HttpError(404, `No active match cycle found for "${matchId}".`);
      }

      const activeInnings =
        cycle.innings.find((inn) => !inn.isCompleted) ??
        cycle.innings[cycle.innings.length - 1] ??
        null;

      const currentInningsNumber = activeInnings?.inningsNumber ?? 1;
      const currentOverNumber = activeInnings
        ? Math.floor(activeInnings.legalBalls / BALLS_PER_OVER) + 1
        : 1;

      const targetInningsRecord = cycle.innings.find(
        (inn) => inn.inningsNumber === input.innings,
      );

      const ballsInTargetOver = await tx.ball.count({
        where: {
          matchCycleId: cycle.id,
          inningsNumber: input.innings,
          overNumber: input.over,
        },
      });

      const lockCheck = evaluateOverLockStatus({
        cycleStatus: cycle.status,
        currentInningsNumber,
        currentOverNumber,
        ballsInTargetOver,
        targetInningsCompleted: targetInningsRecord?.isCompleted ?? false,
        targetInnings: input.innings,
        targetOver: input.over,
      });

      if (lockCheck.isLocked) {
        throw new HttpError(409, lockCheck.reason ?? 'Predictions are locked for this over.');
      }

      let created;
      try {
        created = await tx.prediction.create({
          data: {
            userId,
            matchId: match.id,
            matchCycleId: cycle.id,
            inningsNumber: input.innings,
            overNumber: input.over,
            bucket: toDbBucket(input.bucket),
            status: 'PENDING',
          },
        });
      } catch (error) {
        // Unique constraint (userId, matchCycleId, inningsNumber, overNumber)
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          (error as { code?: unknown }).code === 'P2002'
        ) {
          throw new HttpError(
            409,
            `You have already submitted a prediction for innings ${input.innings} over ${input.over}.`,
          );
        }
        throw error;
      }

      return {
        id: created.id,
        matchId: created.matchId,
        matchCycleId: created.matchCycleId,
        cycleNumber: cycle.cycleNumber,
        innings: created.inningsNumber,
        over: created.overNumber,
        bucket: toApiBucket(created.bucket as DbPredictionBucket),
        status: created.status,
        actualOverRuns: created.actualOverRuns,
        actualBucket: null,
        pointsAwarded: created.pointsAwarded,
        createdAt: created.createdAt.toISOString(),
        scoredAt: null,
      };
    });
  }

  /**
   * Scores every PENDING prediction for a completed over exactly once.
   * Uses a conditional updateMany (where status = 'PENDING') inside a DB transaction
   * to prevent duplicate scoring under concurrency or retries.
   */
  async scoreCompletedOver(params: {
    matchId: string;
    matchCycleId: string;
    inningsNumber: number;
    overNumber: number;
  }): Promise<{ scoredCount: number; actualOverRuns: number }> {
    return this.db.$transaction(async (tx) => {
      const pending = await tx.prediction.findMany({
        where: {
          matchId: params.matchId,
          matchCycleId: params.matchCycleId,
          inningsNumber: params.inningsNumber,
          overNumber: params.overNumber,
          status: 'PENDING',
        },
      });

      if (pending.length === 0) {
        return { scoredCount: 0, actualOverRuns: 0 };
      }

      const aggregate = await tx.ball.aggregate({
        where: {
          matchCycleId: params.matchCycleId,
          inningsNumber: params.inningsNumber,
          overNumber: params.overNumber,
        },
        _sum: { totalRuns: true },
      });

      const actualOverRuns = aggregate._sum.totalRuns ?? 0;
      const now = new Date();
      let scoredCount = 0;

      for (const prediction of pending) {
        const predictedBucket = toApiBucket(prediction.bucket as DbPredictionBucket);
        const { points } = calculatePredictionPoints(predictedBucket, actualOverRuns);

        const updated = await tx.prediction.updateMany({
          where: {
            id: prediction.id,
            status: 'PENDING',
          },
          data: {
            status: 'SCORED',
            actualOverRuns,
            pointsAwarded: points,
            scoredAt: now,
          },
        });
        scoredCount += updated.count;
      }

      return { scoredCount, actualOverRuns };
    });
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const match = await this.db.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found.`);
    }

    const predictions = await this.db.prediction.findMany({
      where: { matchId },
      select: {
        userId: true,
        status: true,
        pointsAwarded: true,
        user: { select: { name: true } },
      },
    });

    const statsByUser = new Map<
      string,
      {
        userId: string;
        name: string;
        totalPoints: number;
        totalPredictions: number;
        scoredPredictions: number;
        exactHits: number;
        adjacentHits: number;
        missed: number;
      }
    >();

    for (const p of predictions) {
      let entry = statsByUser.get(p.userId);
      if (!entry) {
        entry = {
          userId: p.userId,
          name: p.user.name,
          totalPoints: 0,
          totalPredictions: 0,
          scoredPredictions: 0,
          exactHits: 0,
          adjacentHits: 0,
          missed: 0,
        };
        statsByUser.set(p.userId, entry);
      }

      entry.totalPredictions += 1;
      if (p.status === 'SCORED') {
        entry.scoredPredictions += 1;
        const pts = p.pointsAwarded ?? 0;
        entry.totalPoints += pts;
        if (pts === 10) entry.exactHits += 1;
        else if (pts === 3) entry.adjacentHits += 1;
        else entry.missed += 1;
      }
    }

    const sorted = Array.from(statsByUser.values()).sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.exactHits !== a.exactHits) return b.exactHits - a.exactHits;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
      accuracy: calculateAccuracyPercent(entry.exactHits, entry.scoredPredictions),
    }));
  }

  async getUserPredictions(userId: string, matchId: string): Promise<UserPredictionSummary> {
    const match = await this.db.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found.`);
    }

    const currentCycle = await this.db.matchCycle.findFirst({
      where: { matchId },
      orderBy: { cycleNumber: 'desc' },
      select: { id: true, cycleNumber: true },
    });

    const rows = await this.db.prediction.findMany({
      where: { userId, matchId },
      orderBy: { createdAt: 'desc' },
      include: { matchCycle: { select: { cycleNumber: true } } },
    });

    let totalPoints = 0;
    let scoredPredictions = 0;
    let pendingPredictions = 0;
    let exactHits = 0;
    let adjacentHits = 0;

    const predictions: PredictionView[] = rows.map((row) => {
      if (row.status === 'SCORED') {
        scoredPredictions += 1;
        const pts = row.pointsAwarded ?? 0;
        totalPoints += pts;
        if (pts === 10) exactHits += 1;
        else if (pts === 3) adjacentHits += 1;
      } else {
        pendingPredictions += 1;
      }

      return {
        id: row.id,
        matchId: row.matchId,
        matchCycleId: row.matchCycleId,
        cycleNumber: row.matchCycle.cycleNumber,
        innings: row.inningsNumber,
        over: row.overNumber,
        bucket: toApiBucket(row.bucket as DbPredictionBucket),
        status: row.status,
        actualOverRuns: row.actualOverRuns,
        actualBucket: row.actualOverRuns !== null ? runsToBucket(row.actualOverRuns) : null,
        pointsAwarded: row.pointsAwarded,
        createdAt: row.createdAt.toISOString(),
        scoredAt: row.scoredAt ? row.scoredAt.toISOString() : null,
      };
    });

    return {
      totalPoints,
      totalPredictions: rows.length,
      scoredPredictions,
      pendingPredictions,
      exactHits,
      adjacentHits,
      accuracy: calculateAccuracyPercent(exactHits, scoredPredictions),
      currentCycleId: currentCycle?.id ?? null,
      currentCycleNumber: currentCycle?.cycleNumber ?? null,
      predictions,
    };
  }
}
