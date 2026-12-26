import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calculateCurrentRunRate,
  calculateRequiredRunRate,
  computeBattingStats,
  computeBowlingStats,
  formatBallOverDisplay,
  formatDeliveryLabel,
  formatOvers,
  reconstructInningsState,
} from '../src/engine/cricketEngine.js';
import type { DeliveryOutcome, EngineBallRecord, EnginePlayer } from '../src/types/match.js';

const battingTeam: EnginePlayer[] = Array.from({ length: 11 }, (_, i) => ({
  id: `ind-${i + 1}`,
  name: `India Batter ${i + 1}`,
  role: i < 4 ? 'BATSMAN' : i < 7 ? 'ALL_ROUNDER' : 'BOWLER',
  battingOrder: i + 1,
}));

const bowlingTeam: EnginePlayer[] = Array.from({ length: 11 }, (_, i) => ({
  id: `aus-${i + 1}`,
  name: `Australia Player ${i + 1}`,
  role: i < 5 ? 'BATSMAN' : i < 8 ? 'ALL_ROUNDER' : 'BOWLER',
  battingOrder: i + 1,
}));

const playerNames = new Map(
  [...battingTeam, ...bowlingTeam].map((p) => [p.id, p.name]),
);

function makeBallRecord(
  seq: number,
  plan: ReturnType<typeof applyDelivery>,
  inningsNumber = 1,
): EngineBallRecord {
  return {
    id: `ball-${seq}`,
    matchId: 'demo',
    matchCycleId: 'cycle-1',
    inningsId: `inn-${inningsNumber}`,
    inningsNumber,
    seq,
    overNumber: plan.overNumber,
    ballInOver: plan.ballInOver,
    legalBallNumber: plan.legalBallNumber,
    strikerId: plan.strikerId,
    nonStrikerId: plan.nonStrikerId,
    bowlerId: plan.bowlerId,
    dismissedPlayerId: plan.dismissedPlayerId,
    runsBat: plan.outcome.runsBat,
    runsExtra: plan.outcome.runsExtra,
    totalRuns: plan.outcome.totalRuns,
    extraType: plan.outcome.extraType,
    isLegal: plan.outcome.isLegal,
    isWicket: plan.outcome.isWicket,
    wicketType: plan.outcome.wicketType,
    commentaryText: null,
    commentarySource: null,
    createdAt: new Date('2026-12-22T09:00:00.000Z'),
  };
}

const legal = (runsBat: number): DeliveryOutcome => ({
  runsBat,
  runsExtra: 0,
  totalRuns: runsBat,
  extraType: 'NONE',
  isLegal: true,
  isWicket: false,
  wicketType: null,
});

const wicket = (wicketType: DeliveryOutcome['wicketType'] = 'caught'): DeliveryOutcome => ({
  runsBat: 0,
  runsExtra: 0,
  totalRuns: 0,
  extraType: 'NONE',
  isLegal: true,
  isWicket: true,
  wicketType,
});

const wide: DeliveryOutcome = {
  runsBat: 0,
  runsExtra: 1,
  totalRuns: 1,
  extraType: 'WIDE',
  isLegal: false,
  isWicket: false,
  wicketType: null,
};

const noBall = (runsBat = 0): DeliveryOutcome => ({
  runsBat,
  runsExtra: 1,
  totalRuns: 1 + runsBat,
  extraType: 'NO_BALL',
  isLegal: false,
  isWicket: false,
  wicketType: null,
});

describe('Cricket Match Engine (M2)', () => {
  it('formats overs, run rates, and delivery labels accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(119)).toBe('19.5');
    expect(formatOvers(120)).toBe('20.0');

    expect(calculateCurrentRunRate(0, 0)).toBe(0);
    expect(calculateCurrentRunRate(18, 12)).toBe(9);
    expect(calculateCurrentRunRate(45, 27)).toBe(10);

    expect(calculateRequiredRunRate(100, 60, null, 20)).toBeNull();
    expect(calculateRequiredRunRate(120, 90, 120, 20)).toBe(0);
    expect(calculateRequiredRunRate(100, 60, 160, 20)).toBe(6);
    expect(calculateRequiredRunRate(100, 120, 160, 20)).toBeNull();

    expect(formatBallOverDisplay(1, 3, 'NONE')).toBe('0.3');
    expect(formatBallOverDisplay(1, null, 'WIDE')).toBe('0.(wd)');
    expect(formatDeliveryLabel(wide)).toBe('WD');
    expect(formatDeliveryLabel(noBall(4))).toBe('NB+4');
    expect(formatDeliveryLabel(wicket('bowled'))).toBe('W');
  });

  it('does not advance legal ball count on wides and no-balls, and tracks extras properly', () => {
    const balls: EngineBallRecord[] = [];
    const sequence = [wide, noBall(1), legal(0), legal(4)];

    sequence.forEach((outcome, index) => {
      const state = reconstructInningsState({
        inningsNumber: 1,
        battingTeamId: 'ind',
        bowlingTeamId: 'aus',
        battingOrder: battingTeam,
        bowlingOrder: bowlingTeam,
        balls,
        targetRuns: null,
        isCompleted: false,
      });
      const plan = applyDelivery({ state, outcome, oversPerInnings: 20 });
      balls.push(makeBallRecord(index + 1, plan));
    });

    const finalState = reconstructInningsState({
      inningsNumber: 1,
      battingTeamId: 'ind',
      bowlingTeamId: 'aus',
      battingOrder: battingTeam,
      bowlingOrder: bowlingTeam,
      balls,
      targetRuns: null,
      isCompleted: false,
    });

    expect(finalState.legalBalls).toBe(2);
    expect(formatOvers(finalState.legalBalls)).toBe('0.2');
    expect(finalState.runs).toBe(7); // 1(wd) + 2(nb+1) + 0 + 4
    expect(finalState.extras).toBe(2);
    expect(finalState.wides).toBe(1);
    expect(finalState.noBalls).toBe(1);
    // Odd bat run on the no-ball rotated strike from ind-1 to ind-2
    expect(finalState.strikerId).toBe('ind-2');

    const battingStats = computeBattingStats(balls, playerNames);
    const ind1 = battingStats.find((b) => b.playerId === 'ind-1');
    const ind2 = battingStats.find((b) => b.playerId === 'ind-2');
    // Wide does NOT count as ball faced; no-ball DOES count as ball faced
    expect(ind1).toMatchObject({ runs: 1, balls: 1 });
    expect(ind2).toMatchObject({ runs: 4, balls: 2, fours: 1 });

    const bowlingStats = computeBowlingStats(balls, playerNames);
    expect(bowlingStats[0]).toMatchObject({
      legalBalls: 2,
      overs: '0.2',
      runsConceded: 7,
      wides: 1,
      noBalls: 1,
    });
  });

  it('rotates strike on odd runs, end of over, and swaps to a new bowler without consecutive overs', () => {
    const balls: EngineBallRecord[] = [];
    // Six deliveries in over 1: 1, 2, 3, 0, 4, 6
    const over1 = [legal(1), legal(2), legal(3), legal(0), legal(4), legal(6)];

    over1.forEach((outcome, idx) => {
      const state = reconstructInningsState({
        inningsNumber: 1,
        battingTeamId: 'ind',
        bowlingTeamId: 'aus',
        battingOrder: battingTeam,
        bowlingOrder: bowlingTeam,
        balls,
        targetRuns: null,
        isCompleted: false,
      });
      const plan = applyDelivery({ state, outcome, oversPerInnings: 20 });
      balls.push(makeBallRecord(idx + 1, plan));
    });

    const afterOver1 = reconstructInningsState({
      inningsNumber: 1,
      battingTeamId: 'ind',
      bowlingTeamId: 'aus',
      battingOrder: battingTeam,
      bowlingOrder: bowlingTeam,
      balls,
      targetRuns: null,
      isCompleted: false,
    });

    expect(afterOver1.legalBalls).toBe(6);
    expect(afterOver1.overNumber).toBe(2);
    // After balls: 1 (ind-2), 2 (ind-2), 3 (ind-1), 0, 4, 6 -> end-of-over swap -> ind-2
    expect(afterOver1.strikerId).toBe('ind-2');
    expect(afterOver1.nonStrikerId).toBe('ind-1');
    expect(afterOver1.bowlerId).not.toBe(balls[0].bowlerId);
    expect(afterOver1.previousBowlerId).toBe(balls[0].bowlerId);
  });

  it('brings in the next batter on a wicket and does not credit run_out to the bowler', () => {
    const balls: EngineBallRecord[] = [];
    const sequence = [wicket('caught'), wicket('run_out')];

    sequence.forEach((outcome, idx) => {
      const state = reconstructInningsState({
        inningsNumber: 1,
        battingTeamId: 'ind',
        bowlingTeamId: 'aus',
        battingOrder: battingTeam,
        bowlingOrder: bowlingTeam,
        balls,
        targetRuns: null,
        isCompleted: false,
      });
      const plan = applyDelivery({ state, outcome, oversPerInnings: 20 });
      balls.push(makeBallRecord(idx + 1, plan));
    });

    const stateAfter = reconstructInningsState({
      inningsNumber: 1,
      battingTeamId: 'ind',
      bowlingTeamId: 'aus',
      battingOrder: battingTeam,
      bowlingOrder: bowlingTeam,
      balls,
      targetRuns: null,
      isCompleted: false,
    });

    expect(stateAfter.wickets).toBe(2);
    expect(stateAfter.strikerId).toBe('ind-4');
    expect(stateAfter.nonStrikerId).toBe('ind-2');

    const bowlers = computeBowlingStats(balls, playerNames);
    expect(bowlers[0].wickets).toBe(1); // caught credited, run_out NOT credited
  });

  it('detects innings 1 completion, chase victory, defense victory, and tie', () => {
    // 1) Innings 1 completes at 10th wicket
    const inn1State = reconstructInningsState({
      inningsNumber: 1,
      battingTeamId: 'ind',
      bowlingTeamId: 'aus',
      battingOrder: battingTeam,
      bowlingOrder: bowlingTeam,
      balls: [],
      targetRuns: null,
      isCompleted: false,
    });
    inn1State.wickets = 9;
    const allOutPlan = applyDelivery({
      state: inn1State,
      outcome: wicket('bowled'),
      oversPerInnings: 20,
    });
    expect(allOutPlan.inningsCompleted).toBe(true);
    expect(allOutPlan.matchCompleted).toBe(false);

    // 2) Chasing team reaches targetRuns
    const chaseState = { ...inn1State, inningsNumber: 2, runs: 155, wickets: 3, legalBalls: 110, targetRuns: 160 };
    const winPlan = applyDelivery({
      state: chaseState,
      outcome: legal(6),
      oversPerInnings: 20,
      battingTeamName: 'Australia',
      bowlingTeamName: 'India',
    });
    expect(winPlan.matchCompleted).toBe(true);
    expect(winPlan.winnerSide).toBe('BATTING');
    expect(winPlan.resultSummary).toBe('Australia won by 7 wickets.');

    // 3) Batting-first team defends on last ball
    const defendState = { ...inn1State, inningsNumber: 2, runs: 150, wickets: 5, legalBalls: 119, targetRuns: 160 };
    const defendPlan = applyDelivery({
      state: defendState,
      outcome: legal(2),
      oversPerInnings: 20,
      battingTeamName: 'Australia',
      bowlingTeamName: 'India',
    });
    expect(defendPlan.matchCompleted).toBe(true);
    expect(defendPlan.winnerSide).toBe('BOWLING');
    expect(defendPlan.resultSummary).toBe('India won by 7 runs.');

    // 4) Match tied on last ball
    const tieState = { ...inn1State, inningsNumber: 2, runs: 155, wickets: 8, legalBalls: 119, targetRuns: 160 };
    const tiePlan = applyDelivery({
      state: tieState,
      outcome: legal(4),
      oversPerInnings: 20,
      battingTeamName: 'Australia',
      bowlingTeamName: 'India',
    });
    expect(tiePlan.matchCompleted).toBe(true);
    expect(tiePlan.winnerSide).toBe('TIE');
    expect(tiePlan.resultSummary).toBe('Match tied!');
  });
});
