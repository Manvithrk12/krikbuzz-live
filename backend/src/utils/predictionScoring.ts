export type ApiPredictionBucket = '0-5' | '6-10' | '11+';
export type DbPredictionBucket = 'ZERO_TO_FIVE' | 'SIX_TO_TEN' | 'ELEVEN_PLUS';

const API_TO_DB: Record<ApiPredictionBucket, DbPredictionBucket> = {
  '0-5': 'ZERO_TO_FIVE',
  '6-10': 'SIX_TO_TEN',
  '11+': 'ELEVEN_PLUS',
};

const DB_TO_API: Record<DbPredictionBucket, ApiPredictionBucket> = {
  ZERO_TO_FIVE: '0-5',
  SIX_TO_TEN: '6-10',
  ELEVEN_PLUS: '11+',
};

const BUCKET_INDEX: Record<ApiPredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function toDbBucket(bucket: ApiPredictionBucket): DbPredictionBucket {
  return API_TO_DB[bucket];
}

export function toApiBucket(bucket: DbPredictionBucket): ApiPredictionBucket {
  return DB_TO_API[bucket];
}

export function runsToBucket(totalOverRuns: number): ApiPredictionBucket {
  if (totalOverRuns <= 5) return '0-5';
  if (totalOverRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a prediction against actual total runs in the over (including extras):
 * - Exact bucket match: 10 points
 * - Adjacent bucket match: 3 points
 * - Non-adjacent mismatch: 0 points
 */
export function calculatePredictionPoints(
  predictedBucket: ApiPredictionBucket,
  actualOverRuns: number,
): { actualBucket: ApiPredictionBucket; points: 10 | 3 | 0 } {
  const actualBucket = runsToBucket(actualOverRuns);
  const distance = Math.abs(BUCKET_INDEX[predictedBucket] - BUCKET_INDEX[actualBucket]);

  if (distance === 0) return { actualBucket, points: 10 };
  if (distance === 1) return { actualBucket, points: 3 };
  return { actualBucket, points: 0 };
}

/**
 * Determines whether predictions for (targetInnings, targetOver) are locked on the server.
 * An over locks the instant its first delivery (legal OR wide/no-ball) is recorded.
 */
export function evaluateOverLockStatus(params: {
  cycleStatus: 'IN_PROGRESS' | 'COMPLETED';
  currentInningsNumber: number;
  currentOverNumber: number;
  ballsInTargetOver: number;
  targetInningsCompleted: boolean;
  targetInnings: number;
  targetOver: number;
}): { isLocked: boolean; reason: string | null } {
  if (params.cycleStatus === 'COMPLETED') {
    return {
      isLocked: true,
      reason: 'The current match cycle has finished. Wait for the next match cycle to start.',
    };
  }

  if (params.targetInnings < params.currentInningsNumber || params.targetInningsCompleted) {
    return {
      isLocked: true,
      reason: `Innings ${params.targetInnings} has already completed.`,
    };
  }

  if (params.targetInnings === params.currentInningsNumber) {
    if (params.targetOver < params.currentOverNumber) {
      return {
        isLocked: true,
        reason: `Over ${params.targetOver} of innings ${params.targetInnings} has already finished.`,
      };
    }
    if (params.targetOver === params.currentOverNumber && params.ballsInTargetOver > 0) {
      return {
        isLocked: true,
        reason: `Predictions for innings ${params.targetInnings} over ${params.targetOver} are locked because the over has already started.`,
      };
    }
  }

  return { isLocked: false, reason: null };
}

export function calculateAccuracyPercent(exactHits: number, scoredCount: number): number {
  if (scoredCount <= 0) return 0;
  return Math.round((exactHits / scoredCount) * 1000) / 10;
}
