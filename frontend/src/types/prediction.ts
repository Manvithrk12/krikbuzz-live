export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionView {
  id: string;
  matchId: string;
  matchCycleId: string;
  cycleNumber: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  status: 'PENDING' | 'SCORED';
  actualOverRuns: number | null;
  actualBucket: PredictionBucket | null;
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
