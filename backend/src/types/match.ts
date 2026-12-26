export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL';

export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped';

export interface EnginePlayer {
  id: string;
  name: string;
  role: 'BATSMAN' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';
  battingOrder: number;
}

export interface EngineBallRecord {
  id: string;
  matchId: string;
  matchCycleId: string;
  inningsId: string;
  inningsNumber: number;
  seq: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  dismissedPlayerId: string | null;
  runsBat: number;
  runsExtra: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  commentaryText: string | null;
  commentarySource: 'AI' | 'FALLBACK' | null;
  createdAt: Date;
}

export interface InningsStateSnapshot {
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
  wides: number;
  noBalls: number;
  targetRuns: number | null;
  isCompleted: boolean;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  previousBowlerId: string | null;
  nextBatterIndex: number;
  ballsInCurrentOver: number;
  legalBallsInCurrentOver: number;
  overNumber: number;
}

export interface DeliveryOutcome {
  runsBat: number;
  runsExtra: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
}

export interface ComputedBallPlan {
  outcome: DeliveryOutcome;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  dismissedPlayerId: string | null;
  nextRuns: number;
  nextWickets: number;
  nextLegalBalls: number;
  nextExtras: number;
  nextWides: number;
  nextNoBalls: number;
  inningsCompleted: boolean;
  overCompleted: boolean;
  matchCompleted: boolean;
  winnerSide: 'BATTING' | 'BOWLING' | 'TIE' | null;
  resultSummary: string | null;
}

export interface BatterStat {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalType: string | null;
}

export interface BowlerStat {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface RecentDelivery {
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
  displayLabel: string;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  isLegal: boolean;
}

export interface SerializedBall {
  id: string;
  matchId: string;
  matchCycleId: string;
  inningsId: string;
  inningsNumber: number;
  seq: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
  overDisplay: string;
  strikerId: string;
  strikerName: string;
  nonStrikerId: string;
  nonStrikerName: string;
  bowlerId: string;
  bowlerName: string;
  dismissedPlayerId: string | null;
  dismissedPlayerName: string | null;
  runsBat: number;
  runsExtra: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  displayLabel: string;
  commentaryText: string | null;
  commentarySource: 'AI' | 'FALLBACK' | null;
  createdAt: string;
}

export interface MatchTeamSummary {
  id: string;
  name: string;
  shortName: string;
  code: string;
}

export interface InningsSummaryView {
  inningsNumber: number;
  battingTeam: MatchTeamSummary;
  bowlingTeam: MatchTeamSummary;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  extras: number;
  wides: number;
  noBalls: number;
  currentRunRate: number;
  requiredRunRate: number | null;
  targetRuns: number | null;
  runsRequired: number | null;
  ballsRemaining: number | null;
  isCompleted: boolean;
  battingStats: BatterStat[];
  bowlingStats: BowlerStat[];
}

export interface MatchScoreboard {
  id: string;
  title: string;
  format: string;
  venue: string;
  oversPerInnings: number;
  status: 'SCHEDULED' | 'LIVE' | 'COMPLETED';
  lastSeq: number;
  currentCycleNumber: number;
  matchCycleId: string;
  cycleStatus: 'IN_PROGRESS' | 'COMPLETED';
  resultText: string | null;
  winnerTeamId: string | null;
  teamA: MatchTeamSummary;
  teamB: MatchTeamSummary;
  currentInningsNumber: number;
  currentOverNumber: number;
  targetRuns: number | null;
  innings: InningsSummaryView[];
  striker: BatterStat | null;
  nonStriker: BatterStat | null;
  currentBowler: BowlerStat | null;
  recentDeliveries: RecentDelivery[];
  simulatorRunning: boolean;
  updatedAt: string;
}
