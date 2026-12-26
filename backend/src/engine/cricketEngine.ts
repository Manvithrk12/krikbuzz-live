import type {
  BatterStat,
  BowlerStat,
  ComputedBallPlan,
  DeliveryOutcome,
  EngineBallRecord,
  EnginePlayer,
  InningsStateSnapshot,
  RecentDelivery,
  WicketType,
} from '../types/match.js';

export const BALLS_PER_OVER = 6;
export const MAX_WICKETS = 10;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / BALLS_PER_OVER);
  const ballsInOver = legalBalls % BALLS_PER_OVER;
  return `${completedOvers}.${ballsInOver}`;
}

export function formatBallOverDisplay(
  overNumber: number,
  legalBallNumber: number | null,
  extraType: 'NONE' | 'WIDE' | 'NO_BALL',
): string {
  const overPrefix = Math.max(0, overNumber - 1);
  if (legalBallNumber !== null) {
    return `${overPrefix}.${legalBallNumber}`;
  }
  const suffix = extraType === 'WIDE' ? 'wd' : extraType === 'NO_BALL' ? 'nb' : 'ex';
  return `${overPrefix}.(${suffix})`;
}

export function formatDeliveryLabel(ball: {
  extraType: 'NONE' | 'WIDE' | 'NO_BALL';
  isWicket: boolean;
  totalRuns: number;
  runsBat: number;
}): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'WIDE') return ball.totalRuns > 1 ? `WD+${ball.totalRuns - 1}` : 'WD';
  if (ball.extraType === 'NO_BALL') return ball.runsBat > 0 ? `NB+${ball.runsBat}` : 'NB';
  return String(ball.totalRuns);
}

export function calculateCurrentRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs / legalBalls) * BALLS_PER_OVER);
}

export function calculateRequiredRunRate(
  runs: number,
  legalBalls: number,
  targetRuns: number | null,
  oversPerInnings: number,
): number | null {
  if (targetRuns === null) return null;
  const runsRemaining = Math.max(0, targetRuns - runs);
  if (runsRemaining === 0) return 0;
  const ballsRemaining = Math.max(0, oversPerInnings * BALLS_PER_OVER - legalBalls);
  if (ballsRemaining === 0) return null;
  return round2((runsRemaining / ballsRemaining) * BALLS_PER_OVER);
}

export function pickBowlers(players: EnginePlayer[]): EnginePlayer[] {
  const bowlers = players.filter(
    (p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER',
  );
  if (bowlers.length >= 2) {
    return bowlers.sort((a, b) => b.battingOrder - a.battingOrder);
  }
  return [...players].sort((a, b) => b.battingOrder - a.battingOrder);
}

/**
 * Generates a realistic T20 delivery outcome using a weighted probability table.
 * Accepts an injectable RNG for deterministic unit testing.
 */
export function sampleDeliveryOutcome(rng: () => number = Math.random): DeliveryOutcome {
  const roll = rng();

  if (roll < 0.30) {
    return { runsBat: 0, runsExtra: 0, totalRuns: 0, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.58) {
    return { runsBat: 1, runsExtra: 0, totalRuns: 1, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.69) {
    return { runsBat: 2, runsExtra: 0, totalRuns: 2, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.71) {
    return { runsBat: 3, runsExtra: 0, totalRuns: 3, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.82) {
    return { runsBat: 4, runsExtra: 0, totalRuns: 4, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.88) {
    return { runsBat: 6, runsExtra: 0, totalRuns: 6, extraType: 'NONE', isLegal: true, isWicket: false, wicketType: null };
  }
  if (roll < 0.93) {
    const wicketRoll = rng();
    const wicketType: WicketType =
      wicketRoll < 0.30
        ? 'bowled'
        : wicketRoll < 0.72
          ? 'caught'
          : wicketRoll < 0.86
            ? 'lbw'
            : wicketRoll < 0.94
              ? 'run_out'
              : 'stumped';
    return { runsBat: 0, runsExtra: 0, totalRuns: 0, extraType: 'NONE', isLegal: true, isWicket: true, wicketType };
  }
  if (roll < 0.97) {
    return { runsBat: 0, runsExtra: 1, totalRuns: 1, extraType: 'WIDE', isLegal: false, isWicket: false, wicketType: null };
  }
  // No-ball: 1 extra run plus occasional bat run (0, 1, or 4)
  const nbRoll = rng();
  const runsBat = nbRoll < 0.55 ? 0 : nbRoll < 0.85 ? 1 : 4;
  return {
    runsBat,
    runsExtra: 1,
    totalRuns: 1 + runsBat,
    extraType: 'NO_BALL',
    isLegal: false,
    isWicket: false,
    wicketType: null,
  };
}

/**
 * Reconstructs the live crease state (striker, non-striker, bowler, over counters)
 * solely from persisted Ball rows so server restarts never lose match state.
 */
export function reconstructInningsState(params: {
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  battingOrder: EnginePlayer[];
  bowlingOrder: EnginePlayer[];
  balls: EngineBallRecord[];
  targetRuns: number | null;
  isCompleted: boolean;
}): InningsStateSnapshot {
  const orderedBatters = [...params.battingOrder].sort((a, b) => a.battingOrder - b.battingOrder);
  const bowlers = pickBowlers(params.bowlingOrder);

  if (orderedBatters.length < 2 || bowlers.length < 2) {
    throw new Error('Each team requires at least 2 active players to run the match engine.');
  }

  let strikerId = orderedBatters[0].id;
  let nonStrikerId = orderedBatters[1].id;
  let nextBatterIndex = 2;
  let bowlerIndex = 0;
  let bowlerId = bowlers[0].id;
  let previousBowlerId: string | null = null;

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let wides = 0;
  let noBalls = 0;

  let ballsInCurrentOver = 0;
  let legalBallsInCurrentOver = 0;

  for (const ball of params.balls) {
    // Use persisted crease assignment when available
    strikerId = ball.strikerId;
    nonStrikerId = ball.nonStrikerId;
    bowlerId = ball.bowlerId;

    runs += ball.totalRuns;
    extras += ball.runsExtra;
    if (ball.extraType === 'WIDE') wides += 1;
    if (ball.extraType === 'NO_BALL') noBalls += 1;
    if (ball.isWicket) wickets += 1;
    if (ball.isLegal) {
      legalBalls += 1;
      legalBallsInCurrentOver += 1;
    }
    ballsInCurrentOver += 1;

    // Strike rotation on odd runs off the bat
    if (ball.runsBat % 2 === 1) {
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
    }

    // New batter replaces dismissed striker
    if (ball.isWicket && wickets < MAX_WICKETS && nextBatterIndex < orderedBatters.length) {
      const dismissedId = ball.dismissedPlayerId ?? ball.strikerId;
      if (strikerId === dismissedId) {
        strikerId = orderedBatters[nextBatterIndex].id;
      } else {
        nonStrikerId = orderedBatters[nextBatterIndex].id;
      }
      nextBatterIndex += 1;
    }

    // End of over: swap strike and change bowler
    if (ball.isLegal && legalBallsInCurrentOver === BALLS_PER_OVER) {
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
      previousBowlerId = bowlerId;
      bowlerIndex = (bowlerIndex + 1) % bowlers.length;
      if (bowlers[bowlerIndex].id === previousBowlerId) {
        bowlerIndex = (bowlerIndex + 1) % bowlers.length;
      }
      bowlerId = bowlers[bowlerIndex].id;
      ballsInCurrentOver = 0;
      legalBallsInCurrentOver = 0;
    }
  }

  return {
    inningsNumber: params.inningsNumber,
    battingTeamId: params.battingTeamId,
    bowlingTeamId: params.bowlingTeamId,
    runs,
    wickets,
    legalBalls,
    extras,
    wides,
    noBalls,
    targetRuns: params.targetRuns,
    isCompleted: params.isCompleted,
    strikerId,
    nonStrikerId,
    bowlerId,
    previousBowlerId,
    nextBatterIndex,
    ballsInCurrentOver,
    legalBallsInCurrentOver,
    overNumber: Math.floor(legalBalls / BALLS_PER_OVER) + 1,
  };
}

/**
 * Pure transition function: given current innings state and a delivery outcome,
 * computes exact ball metadata, updated scoreboard totals, and completion status.
 */
export function applyDelivery(params: {
  state: InningsStateSnapshot;
  outcome: DeliveryOutcome;
  oversPerInnings: number;
  battingTeamName?: string;
  bowlingTeamName?: string;
}): ComputedBallPlan {
  const { state, outcome, oversPerInnings } = params;
  const maxLegalBalls = oversPerInnings * BALLS_PER_OVER;

  if (state.isCompleted) {
    throw new Error('Cannot apply a delivery to a completed innings.');
  }

  const overNumber = Math.floor(state.legalBalls / BALLS_PER_OVER) + 1;
  const ballInOver = state.ballsInCurrentOver + 1;
  const legalBallNumber = outcome.isLegal ? state.legalBallsInCurrentOver + 1 : null;

  const nextRuns = state.runs + outcome.totalRuns;
  const nextExtras = state.extras + outcome.runsExtra;
  const nextWides = state.wides + (outcome.extraType === 'WIDE' ? 1 : 0);
  const nextNoBalls = state.noBalls + (outcome.extraType === 'NO_BALL' ? 1 : 0);
  const nextWickets = state.wickets + (outcome.isWicket ? 1 : 0);
  const nextLegalBalls = state.legalBalls + (outcome.isLegal ? 1 : 0);

  const overCompleted = outcome.isLegal && legalBallNumber === BALLS_PER_OVER;
  const battingName = params.battingTeamName ?? 'Batting team';
  const bowlingName = params.bowlingTeamName ?? 'Bowling team';

  let inningsCompleted = false;
  let matchCompleted = false;
  let winnerSide: 'BATTING' | 'BOWLING' | 'TIE' | null = null;
  let resultSummary: string | null = null;

  if (state.inningsNumber === 2 && state.targetRuns !== null) {
    if (nextRuns >= state.targetRuns) {
      inningsCompleted = true;
      matchCompleted = true;
      winnerSide = 'BATTING';
      const wicketsLeft = MAX_WICKETS - nextWickets;
      resultSummary = `${battingName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}.`;
    } else if (nextWickets >= MAX_WICKETS || nextLegalBalls >= maxLegalBalls) {
      inningsCompleted = true;
      matchCompleted = true;
      const firstInningsScore = state.targetRuns - 1;
      if (nextRuns === firstInningsScore) {
        winnerSide = 'TIE';
        resultSummary = 'Match tied!';
      } else {
        const margin = firstInningsScore - nextRuns;
        winnerSide = 'BOWLING';
        resultSummary = `${bowlingName} won by ${margin} run${margin === 1 ? '' : 's'}.`;
      }
    }
  } else if (nextWickets >= MAX_WICKETS || nextLegalBalls >= maxLegalBalls) {
    inningsCompleted = true;
  }

  return {
    outcome,
    overNumber,
    ballInOver,
    legalBallNumber,
    strikerId: state.strikerId,
    nonStrikerId: state.nonStrikerId,
    bowlerId: state.bowlerId,
    dismissedPlayerId: outcome.isWicket ? state.strikerId : null,
    nextRuns,
    nextWickets,
    nextLegalBalls,
    nextExtras,
    nextWides,
    nextNoBalls,
    inningsCompleted,
    overCompleted,
    matchCompleted,
    winnerSide,
    resultSummary,
  };
}

export function computeBattingStats(
  balls: EngineBallRecord[],
  playerNames: Map<string, string>,
  activeCreaseIds: string[] = [],
): BatterStat[] {
  const stats = new Map<string, BatterStat>();

  const ensure = (playerId: string): BatterStat => {
    const existing = stats.get(playerId);
    if (existing) return existing;
    const created: BatterStat = {
      playerId,
      name: playerNames.get(playerId) ?? 'Unknown Batter',
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      isOut: false,
      dismissalType: null,
    };
    stats.set(playerId, created);
    return created;
  };

  for (const ball of balls) {
    const striker = ensure(ball.strikerId);
    ensure(ball.nonStrikerId);

    striker.runs += ball.runsBat;
    // Standard cricket rule: wides do NOT count as balls faced; legal balls and no-balls DO.
    if (ball.extraType !== 'WIDE') {
      striker.balls += 1;
    }
    if (ball.runsBat === 4) striker.fours += 1;
    if (ball.runsBat === 6) striker.sixes += 1;
    if (ball.isWicket && ball.dismissedPlayerId) {
      const dismissed = ensure(ball.dismissedPlayerId);
      dismissed.isOut = true;
      dismissed.dismissalType = ball.wicketType ?? 'out';
    }
  }

  for (const id of activeCreaseIds) {
    ensure(id);
  }

  return Array.from(stats.values()).map((batter) => ({
    ...batter,
    strikeRate: batter.balls > 0 ? round2((batter.runs / batter.balls) * 100) : 0,
  }));
}

export function computeBowlingStats(
  balls: EngineBallRecord[],
  playerNames: Map<string, string>,
  currentBowlerId?: string,
): BowlerStat[] {
  const stats = new Map<string, BowlerStat>();

  const ensure = (playerId: string): BowlerStat => {
    const existing = stats.get(playerId);
    if (existing) return existing;
    const created: BowlerStat = {
      playerId,
      name: playerNames.get(playerId) ?? 'Unknown Bowler',
      legalBalls: 0,
      overs: '0.0',
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      economy: 0,
    };
    stats.set(playerId, created);
    return created;
  };

  for (const ball of balls) {
    const bowler = ensure(ball.bowlerId);
    bowler.runsConceded += ball.totalRuns;
    if (ball.isLegal) bowler.legalBalls += 1;
    if (ball.extraType === 'WIDE') bowler.wides += 1;
    if (ball.extraType === 'NO_BALL') bowler.noBalls += 1;
    if (ball.isWicket && ball.wicketType !== 'run_out') {
      bowler.wickets += 1;
    }
  }

  if (currentBowlerId) {
    ensure(currentBowlerId);
  }

  return Array.from(stats.values()).map((bowler) => ({
    ...bowler,
    overs: formatOvers(bowler.legalBalls),
    economy: bowler.legalBalls > 0 ? round2((bowler.runsConceded / bowler.legalBalls) * 6) : 0,
  }));
}

export function toRecentDeliveries(balls: EngineBallRecord[], limit = 12): RecentDelivery[] {
  return balls.slice(-limit).map((ball) => ({
    seq: ball.seq,
    inningsNumber: ball.inningsNumber,
    overNumber: ball.overNumber,
    ballInOver: ball.ballInOver,
    legalBallNumber: ball.legalBallNumber,
    displayLabel: formatDeliveryLabel(ball),
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    isLegal: ball.isLegal,
  }));
}
