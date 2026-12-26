import type { PrismaClient } from '@prisma/client';
import {
  BALLS_PER_OVER,
  calculateCurrentRunRate,
  calculateRequiredRunRate,
  computeBattingStats,
  computeBowlingStats,
  formatBallOverDisplay,
  formatDeliveryLabel,
  formatOvers,
  reconstructInningsState,
  toRecentDeliveries,
} from '../engine/cricketEngine.js';
import type {
  EngineBallRecord,
  EnginePlayer,
  InningsSummaryView,
  MatchScoreboard,
  MatchTeamSummary,
  SerializedBall,
} from '../types/match.js';
import { HttpError } from '../utils/errors.js';

export function buildPlayerNameMap(players: Array<{ id: string; name: string }>): Map<string, string> {
  const map = new Map<string, string>();
  for (const player of players) {
    map.set(player.id, player.name);
  }
  return map;
}

export function serializeBall(
  ball: EngineBallRecord,
  playerNames: Map<string, string>,
): SerializedBall {
  return {
    id: ball.id,
    matchId: ball.matchId,
    matchCycleId: ball.matchCycleId,
    inningsId: ball.inningsId,
    inningsNumber: ball.inningsNumber,
    seq: ball.seq,
    overNumber: ball.overNumber,
    ballInOver: ball.ballInOver,
    legalBallNumber: ball.legalBallNumber,
    overDisplay: formatBallOverDisplay(ball.overNumber, ball.legalBallNumber, ball.extraType),
    strikerId: ball.strikerId,
    strikerName: playerNames.get(ball.strikerId) ?? 'Unknown Batter',
    nonStrikerId: ball.nonStrikerId,
    nonStrikerName: playerNames.get(ball.nonStrikerId) ?? 'Unknown Batter',
    bowlerId: ball.bowlerId,
    bowlerName: playerNames.get(ball.bowlerId) ?? 'Unknown Bowler',
    dismissedPlayerId: ball.dismissedPlayerId,
    dismissedPlayerName: ball.dismissedPlayerId
      ? (playerNames.get(ball.dismissedPlayerId) ?? 'Unknown Batter')
      : null,
    runsBat: ball.runsBat,
    runsExtra: ball.runsExtra,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    displayLabel: formatDeliveryLabel(ball),
    commentaryText: ball.commentaryText,
    commentarySource: ball.commentarySource,
    createdAt: ball.createdAt.toISOString(),
  };
}

function toTeamSummary(team: { id: string; name: string; shortName: string; code: string }): MatchTeamSummary {
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    code: team.code,
  };
}

export class MatchService {
  constructor(
    private readonly db: PrismaClient,
    private readonly isSimulatorRunning: (matchId: string) => boolean = () => false,
  ) {}

  async listMatches(): Promise<MatchScoreboard[]> {
    const matches = await this.db.match.findMany({
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    const scoreboards: MatchScoreboard[] = [];
    for (const match of matches) {
      const scoreboard = await this.getMatchScoreboard(match.id);
      if (scoreboard) scoreboards.push(scoreboard);
    }
    return scoreboards;
  }

  async getMatchScoreboard(matchId: string): Promise<MatchScoreboard> {
    const match = await this.db.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: {
          include: { players: { orderBy: { battingOrder: 'asc' } } },
        },
        teamB: {
          include: { players: { orderBy: { battingOrder: 'asc' } } },
        },
      },
    });

    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found.`);
    }

    const cycle = await this.db.matchCycle.findFirst({
      where: { matchId: match.id },
      orderBy: { cycleNumber: 'desc' },
      include: {
        innings: {
          orderBy: { inningsNumber: 'asc' },
          include: {
            battingTeam: true,
            bowlingTeam: true,
            balls: { orderBy: { seq: 'asc' } },
          },
        },
      },
    });

    if (!cycle) {
      throw new HttpError(404, `No active match cycle found for "${matchId}".`);
    }

    const allPlayers: Array<EnginePlayer & { teamId: string }> = [
      ...match.teamA.players,
      ...match.teamB.players,
    ];
    const playerNames = buildPlayerNameMap(allPlayers);
    const playersByTeam = new Map<string, EnginePlayer[]>([
      [match.teamA.id, match.teamA.players],
      [match.teamB.id, match.teamB.players],
    ]);

    const inningsViews: InningsSummaryView[] = [];
    let currentInningsView: InningsSummaryView | null = null;
    let currentStriker = null;
    let currentNonStriker = null;
    let currentBowler = null;
    let currentOverNumber = 1;
    let recentDeliveries: ReturnType<typeof toRecentDeliveries> = [];

    const activeInnings =
      cycle.innings.find((inn) => !inn.isCompleted) ??
      cycle.innings[cycle.innings.length - 1] ??
      null;

    for (const inn of cycle.innings) {
      const battingPlayers = playersByTeam.get(inn.battingTeamId) ?? [];
      const bowlingPlayers = playersByTeam.get(inn.bowlingTeamId) ?? [];
      const state = reconstructInningsState({
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        battingOrder: battingPlayers,
        bowlingOrder: bowlingPlayers,
        balls: inn.balls,
        targetRuns: inn.targetRuns,
        isCompleted: inn.isCompleted,
      });

      const battingStats = computeBattingStats(inn.balls, playerNames, [
        state.strikerId,
        state.nonStrikerId,
      ]);
      const bowlingStats = computeBowlingStats(inn.balls, playerNames, state.bowlerId);
      const maxLegalBalls = match.oversPerInnings * BALLS_PER_OVER;
      const runsRequired =
        inn.inningsNumber === 2 && inn.targetRuns !== null
          ? Math.max(0, inn.targetRuns - inn.runs)
          : null;
      const ballsRemaining =
        inn.inningsNumber === 2 ? Math.max(0, maxLegalBalls - inn.legalBalls) : null;

      const view: InningsSummaryView = {
        inningsNumber: inn.inningsNumber,
        battingTeam: toTeamSummary(inn.battingTeam),
        bowlingTeam: toTeamSummary(inn.bowlingTeam),
        runs: inn.runs,
        wickets: inn.wickets,
        legalBalls: inn.legalBalls,
        overs: formatOvers(inn.legalBalls),
        extras: inn.extras,
        wides: inn.wides,
        noBalls: inn.noBalls,
        currentRunRate: calculateCurrentRunRate(inn.runs, inn.legalBalls),
        requiredRunRate: calculateRequiredRunRate(
          inn.runs,
          inn.legalBalls,
          inn.targetRuns,
          match.oversPerInnings,
        ),
        targetRuns: inn.targetRuns,
        runsRequired,
        ballsRemaining,
        isCompleted: inn.isCompleted,
        battingStats,
        bowlingStats,
      };
      inningsViews.push(view);

      if (activeInnings && inn.id === activeInnings.id) {
        currentInningsView = view;
        currentOverNumber = state.overNumber;
        currentStriker = battingStats.find((b) => b.playerId === state.strikerId) ?? null;
        currentNonStriker = battingStats.find((b) => b.playerId === state.nonStrikerId) ?? null;
        currentBowler = bowlingStats.find((b) => b.playerId === state.bowlerId) ?? null;
        recentDeliveries = toRecentDeliveries(inn.balls, 12);
      }
    }

    return {
      id: match.id,
      title: match.title,
      format: match.format,
      venue: match.venue,
      oversPerInnings: match.oversPerInnings,
      status: match.status,
      lastSeq: match.lastSeq,
      currentCycleNumber: cycle.cycleNumber,
      matchCycleId: cycle.id,
      cycleStatus: cycle.status,
      resultText: cycle.resultText,
      winnerTeamId: cycle.winnerTeamId,
      teamA: toTeamSummary(match.teamA),
      teamB: toTeamSummary(match.teamB),
      currentInningsNumber: currentInningsView?.inningsNumber ?? 1,
      currentOverNumber,
      targetRuns: cycle.targetRuns,
      innings: inningsViews,
      striker: currentStriker,
      nonStriker: currentNonStriker,
      currentBowler,
      recentDeliveries,
      simulatorRunning: this.isSimulatorRunning(match.id),
      updatedAt: match.updatedAt.toISOString(),
    };
  }

  async getBallsSince(matchId: string, since: number): Promise<SerializedBall[]> {
    const match = await this.db.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { include: { players: { select: { id: true, name: true } } } },
        teamB: { include: { players: { select: { id: true, name: true } } } },
      },
    });

    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found.`);
    }

    const playerNames = buildPlayerNameMap([...match.teamA.players, ...match.teamB.players]);

    const balls = await this.db.ball.findMany({
      where: {
        matchId: match.id,
        seq: { gt: since },
      },
      orderBy: { seq: 'asc' },
    });

    return balls.map((ball) => serializeBall(ball, playerNames));
  }
}
