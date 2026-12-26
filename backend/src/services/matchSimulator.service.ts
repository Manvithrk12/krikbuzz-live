import type { PrismaClient } from '@prisma/client';
import {
  applyDelivery,
  reconstructInningsState,
  sampleDeliveryOutcome,
} from '../engine/cricketEngine.js';
import type { DeliveryOutcome, MatchScoreboard, SerializedBall } from '../types/match.js';
import { HttpError } from '../utils/errors.js';
import { buildPlayerNameMap, MatchService, serializeBall } from './match.service.js';

export interface CommittedBallEvent {
  matchId: string;
  ball: SerializedBall;
  scoreboard: MatchScoreboard;
  overCompleted: boolean;
  inningsCompleted: boolean;
  matchCompleted: boolean;
}

export type BallCommittedListener = (event: CommittedBallEvent) => void | Promise<void>;

export interface SimulatorOptions {
  matchId?: string;
  intervalMs?: number;
  rng?: () => number;
}

export class MatchSimulatorService {
  private readonly matchId: string;
  private readonly intervalMs: number;
  private readonly rng: () => number;
  private readonly listeners = new Set<BallCommittedListener>();
  private readonly matchService: MatchService;

  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private inFlight: Promise<unknown> | null = null;

  constructor(
    private readonly db: PrismaClient,
    options: SimulatorOptions = {},
  ) {
    this.matchId = options.matchId ?? 'demo';
    this.intervalMs = Math.max(250, options.intervalMs ?? 2500);
    this.rng = options.rng ?? Math.random;
    this.matchService = new MatchService(this.db, () => this.running);
  }

  onBallCommitted(listener: BallCommittedListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  isRunning(matchId: string = this.matchId): boolean {
    return matchId === this.matchId && this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;

    this.timer = setInterval(() => {
      void this.tick().catch((err) => {
        console.error(`[simulator:${this.matchId}] tick failed:`, err);
      });
    }, this.intervalMs);

    // Do not prevent clean exit if tests forget to stop the interval
    this.timer.unref?.();
    console.log(
      `[simulator:${this.matchId}] started continuous simulation every ${this.intervalMs}ms`,
    );
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    console.log(`[simulator:${this.matchId}] stopped`);
  }

  /**
   * Serializes concurrent calls (timer ticks + admin simulate API) via an in-process lock
   * so sequence numbers and crease transitions never interleave.
   */
  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const previous = this.inFlight ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(task);
    this.inFlight = next;
    return next.finally(() => {
      if (this.inFlight === next) {
        this.inFlight = null;
      }
    });
  }

  async tick(matchId: string = this.matchId): Promise<CommittedBallEvent | null> {
    return this.runExclusive(async () => {
      const committed = await this.commitNextBall(matchId);
      if (!committed) return null;

      const scoreboard = await this.matchService.getMatchScoreboard(matchId);
      const event: CommittedBallEvent = {
        ...committed,
        scoreboard,
      };

      // Emit only AFTER the PostgreSQL transaction has committed.
      for (const listener of this.listeners) {
        try {
          await listener(event);
        } catch (err) {
          console.error(`[simulator:${matchId}] listener error:`, err);
        }
      }

      return event;
    });
  }

  async step(matchId: string, count: number): Promise<CommittedBallEvent[]> {
    const events: CommittedBallEvent[] = [];
    for (let i = 0; i < count; i += 1) {
      const event = await this.tick(matchId);
      if (event) events.push(event);
    }
    return events;
  }

  async resetCycle(matchId: string = this.matchId): Promise<MatchScoreboard> {
    return this.runExclusive(async () => {
      await this.db.$transaction(async (tx) => {
        const match = await tx.match.update({
          where: { id: matchId },
          data: { updatedAt: new Date() },
          include: { teamA: true, teamB: true },
        });

        const latestCycle = await tx.matchCycle.findFirst({
          where: { matchId: match.id },
          orderBy: { cycleNumber: 'desc' },
        });

        if (latestCycle && latestCycle.status === 'IN_PROGRESS') {
          await tx.matchCycle.update({
            where: { id: latestCycle.id },
            data: {
              status: 'COMPLETED',
              resultText: 'Reset by admin — starting a new match cycle.',
              endedAt: new Date(),
            },
          });
        }

        const nextCycleNumber = (latestCycle?.cycleNumber ?? match.currentCycleNumber) + 1;
        const battingFirstTeamId =
          latestCycle?.battingFirstTeamId === match.teamA.id ? match.teamB.id : match.teamA.id;
        const bowlingFirstTeamId =
          battingFirstTeamId === match.teamA.id ? match.teamB.id : match.teamA.id;

        const newCycle = await tx.matchCycle.create({
          data: {
            matchId: match.id,
            cycleNumber: nextCycleNumber,
            status: 'IN_PROGRESS',
            battingFirstTeamId,
          },
        });

        await tx.innings.create({
          data: {
            matchCycleId: newCycle.id,
            inningsNumber: 1,
            battingTeamId: battingFirstTeamId,
            bowlingTeamId: bowlingFirstTeamId,
          },
        });

        await tx.match.update({
          where: { id: match.id },
          data: {
            currentCycleNumber: nextCycleNumber,
            status: 'LIVE',
          },
        });
      });

      return this.matchService.getMatchScoreboard(matchId);
    });
  }

  private async commitNextBall(
    matchId: string,
    forcedOutcome?: DeliveryOutcome,
  ): Promise<Omit<CommittedBallEvent, 'scoreboard'> | null> {
    const result = await this.db.$transaction(async (tx) => {
      // Updating updatedAt acquires a PostgreSQL row-level lock on this Match row,
      // keeping sequence increments and innings state transitions safe across instances.
      const existing = await tx.match.findUnique({ where: { id: matchId }, select: { id: true } });
      if (!existing) {
        throw new HttpError(404, `Match "${matchId}" not found.`);
      }

      const match = await tx.match.update({
        where: { id: matchId },
        data: { updatedAt: new Date() },
        include: {
          teamA: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
          teamB: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
        },
      });

      const teamsById = new Map([
        [match.teamA.id, match.teamA],
        [match.teamB.id, match.teamB],
      ]);

      let cycle = await tx.matchCycle.findFirst({
        where: { matchId: match.id },
        orderBy: { cycleNumber: 'desc' },
        include: {
          innings: {
            orderBy: { inningsNumber: 'asc' },
            include: { balls: { orderBy: { seq: 'asc' } } },
          },
        },
      });

      // Automatically start a new cycle on the tick after a match finishes (loops forever).
      if (!cycle || cycle.status === 'COMPLETED') {
        const nextCycleNumber = (cycle?.cycleNumber ?? match.currentCycleNumber) + (cycle ? 1 : 0);
        const battingFirstTeamId =
          cycle?.battingFirstTeamId === match.teamA.id ? match.teamB.id : match.teamA.id;
        const bowlingFirstTeamId =
          battingFirstTeamId === match.teamA.id ? match.teamB.id : match.teamA.id;

        const createdCycle = await tx.matchCycle.create({
          data: {
            matchId: match.id,
            cycleNumber: nextCycleNumber,
            status: 'IN_PROGRESS',
            battingFirstTeamId,
          },
        });

        const firstInnings = await tx.innings.create({
          data: {
            matchCycleId: createdCycle.id,
            inningsNumber: 1,
            battingTeamId: battingFirstTeamId,
            bowlingTeamId: bowlingFirstTeamId,
          },
        });

        await tx.match.update({
          where: { id: match.id },
          data: {
            currentCycleNumber: nextCycleNumber,
            status: 'LIVE',
          },
        });

        cycle = {
          ...createdCycle,
          innings: [{ ...firstInnings, balls: [] }],
        };
      }

      let activeInnings = cycle.innings.find((inn) => !inn.isCompleted);

      if (!activeInnings) {
        // Safety recovery: if innings 1 is completed but innings 2 wasn't created yet
        const firstInnings = cycle.innings.find((inn) => inn.inningsNumber === 1);
        if (firstInnings && cycle.innings.length === 1) {
          const second = await tx.innings.create({
            data: {
              matchCycleId: cycle.id,
              inningsNumber: 2,
              battingTeamId: firstInnings.bowlingTeamId,
              bowlingTeamId: firstInnings.battingTeamId,
              targetRuns: firstInnings.runs + 1,
            },
          });
          activeInnings = { ...second, balls: [] };
        } else {
          return null;
        }
      }

      const battingTeam = teamsById.get(activeInnings.battingTeamId);
      const bowlingTeam = teamsById.get(activeInnings.bowlingTeamId);
      if (!battingTeam || !bowlingTeam) {
        throw new Error(`Missing team roster for innings ${activeInnings.id}`);
      }

      const state = reconstructInningsState({
        inningsNumber: activeInnings.inningsNumber,
        battingTeamId: activeInnings.battingTeamId,
        bowlingTeamId: activeInnings.bowlingTeamId,
        battingOrder: battingTeam.players,
        bowlingOrder: bowlingTeam.players,
        balls: activeInnings.balls,
        targetRuns: activeInnings.targetRuns,
        isCompleted: activeInnings.isCompleted,
      });

      const outcome = forcedOutcome ?? sampleDeliveryOutcome(this.rng);
      const plan = applyDelivery({
        state,
        outcome,
        oversPerInnings: match.oversPerInnings,
        battingTeamName: battingTeam.name,
        bowlingTeamName: bowlingTeam.name,
      });

      // Atomically advance global sequence number for this match (never resets across cycles).
      const seqUpdated = await tx.match.update({
        where: { id: match.id },
        data: { lastSeq: { increment: 1 } },
        select: { lastSeq: true },
      });

      const createdBall = await tx.ball.create({
        data: {
          matchId: match.id,
          matchCycleId: cycle.id,
          inningsId: activeInnings.id,
          inningsNumber: activeInnings.inningsNumber,
          seq: seqUpdated.lastSeq,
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
        },
      });

      await tx.innings.update({
        where: { id: activeInnings.id },
        data: {
          runs: plan.nextRuns,
          wickets: plan.nextWickets,
          legalBalls: plan.nextLegalBalls,
          extras: plan.nextExtras,
          wides: plan.nextWides,
          noBalls: plan.nextNoBalls,
          isCompleted: plan.inningsCompleted,
        },
      });

      if (plan.inningsCompleted && activeInnings.inningsNumber === 1) {
        const targetRuns = plan.nextRuns + 1;
        await tx.matchCycle.update({
          where: { id: cycle.id },
          data: { targetRuns },
        });
        await tx.innings.create({
          data: {
            matchCycleId: cycle.id,
            inningsNumber: 2,
            battingTeamId: bowlingTeam.id,
            bowlingTeamId: battingTeam.id,
            targetRuns,
          },
        });
      }

      if (plan.matchCompleted) {
        const winnerTeamId =
          plan.winnerSide === 'BATTING'
            ? battingTeam.id
            : plan.winnerSide === 'BOWLING'
              ? bowlingTeam.id
              : null;
        await tx.matchCycle.update({
          where: { id: cycle.id },
          data: {
            status: 'COMPLETED',
            winnerTeamId,
            resultText: plan.resultSummary,
            endedAt: new Date(),
          },
        });
      }

      const playerNames = buildPlayerNameMap([...match.teamA.players, ...match.teamB.players]);
      return {
        matchId: match.id,
        ball: serializeBall(createdBall, playerNames),
        overCompleted: plan.overCompleted,
        inningsCompleted: plan.inningsCompleted,
        matchCompleted: plan.matchCompleted,
      };
    });

    return result;
  }
}
