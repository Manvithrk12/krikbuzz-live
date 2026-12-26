export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL';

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
