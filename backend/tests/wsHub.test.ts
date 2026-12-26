import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { CommittedBallEvent } from '../src/services/matchSimulator.service.js';
import type { MatchScoreboard, SerializedBall } from '../src/types/match.js';
import { WsHub } from '../src/ws/wsHub.js';

function makeBall(seq: number): SerializedBall {
  return {
    id: `ball-${seq}`,
    matchId: 'demo',
    matchCycleId: 'cycle-1',
    inningsId: 'inn-1',
    inningsNumber: 1,
    seq,
    overNumber: Math.floor((seq - 1) / 6) + 1,
    ballInOver: ((seq - 1) % 6) + 1,
    legalBallNumber: ((seq - 1) % 6) + 1,
    overDisplay: `${Math.floor((seq - 1) / 6)}.${((seq - 1) % 6) + 1}`,
    strikerId: 'ind-1',
    strikerName: 'Rohit Sharma',
    nonStrikerId: 'ind-2',
    nonStrikerName: 'Yashasvi Jaiswal',
    bowlerId: 'aus-11',
    bowlerName: 'Josh Hazlewood',
    dismissedPlayerId: null,
    dismissedPlayerName: null,
    runsBat: seq % 4,
    runsExtra: 0,
    totalRuns: seq % 4,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    displayLabel: String(seq % 4),
    commentaryText: null,
    commentarySource: null,
    createdAt: new Date().toISOString(),
  };
}

function makeScoreboard(lastSeq: number): MatchScoreboard {
  return {
    id: 'demo',
    title: 'India vs Australia – Live T20',
    format: 'T20',
    venue: 'Bengaluru',
    oversPerInnings: 20,
    status: 'LIVE',
    lastSeq,
    currentCycleNumber: 1,
    matchCycleId: 'cycle-1',
    cycleStatus: 'IN_PROGRESS',
    resultText: null,
    winnerTeamId: null,
    teamA: { id: 'ind', name: 'India', shortName: 'IND', code: 'IND' },
    teamB: { id: 'aus', name: 'Australia', shortName: 'AUS', code: 'AUS' },
    currentInningsNumber: 1,
    currentOverNumber: 1,
    targetRuns: null,
    innings: [],
    striker: null,
    nonStriker: null,
    currentBowler: null,
    recentDeliveries: [],
    simulatorRunning: true,
    updatedAt: new Date().toISOString(),
  };
}

function makeEvent(seq: number): CommittedBallEvent {
  return {
    matchId: 'demo',
    ball: makeBall(seq),
    scoreboard: makeScoreboard(seq),
    overCompleted: seq % 6 === 0,
    inningsCompleted: false,
    matchCompleted: false,
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function analyzeSequence(seqs: number[], expectedStart: number, expectedEnd: number) {
  let duplicates = 0;
  let outOfOrder = 0;
  let gaps = 0;
  const seen = new Set<number>();

  for (let i = 0; i < seqs.length; i += 1) {
    const seq = seqs[i];
    if (seen.has(seq)) duplicates += 1;
    seen.add(seq);
    if (i > 0 && seq <= seqs[i - 1]) outOfOrder += 1;
  }

  for (let expected = expectedStart; expected <= expectedEnd; expected += 1) {
    if (!seen.has(expected)) gaps += 1;
  }

  return { duplicates, outOfOrder, gaps };
}

function openClient(port: number, since: number) {
  return new Promise<{
    ws: WebSocket;
    seqs: number[];
    latencies: number[];
    replayDone: Promise<void>;
    waitForSeq: (target: number) => Promise<void>;
  }>((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=${since}`);
    const seqs: number[] = [];
    const latencies: number[] = [];
    let markReplayDone!: () => void;
    const replayDone = new Promise<void>((res) => {
      markReplayDone = res;
    });
    const waiters: Array<{ target: number; done: () => void }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as {
        type: string;
        seq?: number;
        emittedAt?: string;
        replayed?: boolean;
      };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        seqs.push(msg.seq);
        if (!msg.replayed && msg.emittedAt) {
          latencies.push(Math.max(0, Date.now() - Date.parse(msg.emittedAt)));
        }
        for (let i = waiters.length - 1; i >= 0; i -= 1) {
          if (msg.seq >= waiters[i].target) {
            waiters[i].done();
            waiters.splice(i, 1);
          }
        }
      } else if (msg.type === 'replay_complete') {
        markReplayDone();
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        seqs,
        latencies,
        replayDone,
        waitForSeq: (target: number) =>
          seqs.some((s) => s >= target)
            ? Promise.resolve()
            : new Promise<void>((res) => waiters.push({ target, done: res })),
      });
    });

    ws.once('error', reject);
  });
}

describe('WebSocket Hub & Replay (M3)', () => {
  let server: http.Server | null = null;
  let hub: WsHub | null = null;

  afterEach(async () => {
    if (hub) {
      await hub.close();
      hub = null;
    }
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  async function startServer(
    store: SerializedBall[],
    replayDelayMs = 0,
  ): Promise<number> {
    server = http.createServer();
    hub = new WsHub(
      server,
      {
        getBallsSince: async (_id, since) => {
          if (replayDelayMs > 0) {
            await new Promise((r) => setTimeout(r, replayDelayMs));
          }
          return store.filter((b) => b.seq > since);
        },
        getMatchScoreboard: async () => makeScoreboard(store.length),
      },
      { path: '/ws', heartbeatIntervalMs: 60_000 },
    );

    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    return typeof addr === 'object' && addr ? addr.port : 0;
  }

  it('buffers live balls during historical replay and prevents duplicates or out-of-order frames', async () => {
    const store: SerializedBall[] = [makeBall(1), makeBall(2), makeBall(3)];
    const port = await startServer(store, 80);

    // Connect asking for everything after seq 1 while DB replay is intentionally slow (80ms)
    const client = await openClient(port, 1);

    // While replay of [2, 3] is still running, commit live ball 3 (duplicate overlap!) and 4
    await new Promise((r) => setTimeout(r, 20));
    store.push(makeBall(4));
    hub!.broadcastBall(makeEvent(3));
    hub!.broadcastBall(makeEvent(4));

    await client.replayDone;

    expect(client.seqs).toEqual([2, 3, 4]);
    expect(analyzeSequence(client.seqs, 2, 4)).toEqual({
      duplicates: 0,
      outOfOrder: 0,
      gaps: 0,
    });
    client.ws.close();
  });

  it('rejects invalid since query parameter with close code 1008', async () => {
    const port = await startServer([]);
    const result = await new Promise<{ code: number; errorMsg: string }>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=-3`);
      let errorMsg = '';
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; message?: string };
        if (msg.type === 'error') errorMsg = msg.message ?? '';
      });
      ws.on('close', (code) => resolve({ code, errorMsg }));
    });

    expect(result.code).toBe(1008);
    expect(result.errorMsg).toMatch(/since/i);
  });

  it('passes 50-client simultaneous load test with zero gaps/duplicates, <1s latency, and reconnect replay', async () => {
    const store: SerializedBall[] = [];
    const port = await startServer(store, 0);

    const CLIENT_COUNT = 50;
    const clients = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, () => openClient(port, 0)),
    );
    await Promise.all(clients.map((c) => c.replayDone));

    expect(hub!.getConnectedCount('demo')).toBe(CLIENT_COUNT);

    // Phase A: Broadcast balls 1..10 to all 50 clients
    for (let seq = 1; seq <= 10; seq += 1) {
      const event = makeEvent(seq);
      store.push(event.ball);
      hub!.broadcastBall(event);
    }
    await Promise.all(clients.map((c) => c.waitForSeq(10)));

    // Phase B: Disconnect 10 clients to simulate network drop
    const droppedIndices = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45];
    for (const idx of droppedIndices) {
      clients[idx].ws.close();
    }
    await new Promise((r) => setTimeout(r, 50));

    // Broadcast balls 11..15 while those 10 clients are offline
    for (let seq = 11; seq <= 15; seq += 1) {
      const event = makeEvent(seq);
      store.push(event.ball);
      hub!.broadcastBall(event);
    }
    await Promise.all(
      clients.filter((_, idx) => !droppedIndices.includes(idx)).map((c) => c.waitForSeq(15)),
    );

    // Phase C: Reconnect the 10 dropped clients with since=10
    const reconnected = await Promise.all(
      droppedIndices.map(async (idx) => {
        const lastSeq = clients[idx].seqs[clients[idx].seqs.length - 1];
        const next = await openClient(port, lastSeq);
        await next.replayDone;
        return { idx, next };
      }),
    );

    // Broadcast balls 16..20 to everyone
    for (let seq = 16; seq <= 20; seq += 1) {
      const event = makeEvent(seq);
      store.push(event.ball);
      hub!.broadcastBall(event);
    }

    const allLatencies: number[] = [];

    // Verify all 40 continuously connected clients got exact [1..20]
    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      if (droppedIndices.includes(i)) continue;
      await clients[i].waitForSeq(20);
      expect(analyzeSequence(clients[i].seqs, 1, 20)).toEqual({
        duplicates: 0,
        outOfOrder: 0,
        gaps: 0,
      });
      allLatencies.push(...clients[i].latencies);
      clients[i].ws.close();
    }

    // Verify all 10 reconnected clients recovered exact [1..20] across disconnect
    for (const { idx, next } of reconnected) {
      await next.waitForSeq(20);
      const merged = [...clients[idx].seqs, ...next.seqs];
      expect(analyzeSequence(merged, 1, 20)).toEqual({
        duplicates: 0,
        outOfOrder: 0,
        gaps: 0,
      });
      allLatencies.push(...next.latencies);
      next.ws.close();
    }

    const p95 = percentile(allLatencies, 95);
    const max = Math.max(...allLatencies);
    expect(max).toBeLessThan(1000);
    expect(p95).toBeLessThan(500);
  }, 15_000);
});
