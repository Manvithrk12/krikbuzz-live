import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { MatchService } from '../services/match.service.js';
import type { CommittedBallEvent } from '../services/matchSimulator.service.js';
import type { WsBallMessage, WsOutgoingMessage } from '../types/ws.js';

export interface WsHubOptions {
  path?: string;
  heartbeatIntervalMs?: number;
  maxBufferedBytes?: number;
}

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  state: 'replaying' | 'live';
  lastSentSeq: number;
  liveBuffer: WsBallMessage[];
  pendingEvents: string[];
}

const DEFAULT_MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure limit
const DEFAULT_HEARTBEAT_MS = 30_000;

export class WsHub {
  private readonly wss: WebSocketServer;
  private readonly clientsByMatch = new Map<string, Set<ClientSession>>();
  private readonly heartbeatIntervalMs: number;
  private readonly maxBufferedBytes: number;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(
    server: HttpServer,
    private readonly matchService: Pick<MatchService, 'getBallsSince' | 'getMatchScoreboard'>,
    options: WsHubOptions = {},
  ) {
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS;
    this.maxBufferedBytes = options.maxBufferedBytes ?? DEFAULT_MAX_BUFFERED_BYTES;

    this.wss = new WebSocketServer({
      server,
      path: options.path ?? '/ws',
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.startHeartbeat();
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.clientsByMatch.get(matchId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.clientsByMatch.values()) {
      total += set.size;
    }
    return total;
  }

  /**
   * Broadcasts a committed ball event to every client subscribed to event.matchId.
   * Clients still replaying missed history buffer the live ball instead of receiving it
   * out of order; once replay completes, the buffer is drained and deduplicated.
   */
  broadcastBall(event: CommittedBallEvent): void {
    const clients = this.clientsByMatch.get(event.matchId);
    if (!clients || clients.size === 0) return;

    const message: WsBallMessage = {
      type: 'ball',
      seq: event.ball.seq,
      matchId: event.matchId,
      ball: event.ball,
      scoreboard: event.scoreboard,
      replayed: false,
      emittedAt: new Date().toISOString(),
    };
    const serialized = JSON.stringify(message);

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.state === 'replaying') {
        client.liveBuffer.push(message);
        continue;
      }

      this.sendBallIfNew(client, message, serialized);
    }
  }

  /**
   * Broadcasts auxiliary real-time events (e.g., commentary, chat, leaderboard updates)
   * added in Phases 4–6.
   */
  broadcastEvent(matchId: string, payload: Record<string, unknown> & { type: string }): void {
    const clients = this.clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify({ ...payload, matchId });
    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.state === 'replaying') {
        client.pendingEvents.push(serialized);
        continue;
      }
      this.safeSendRaw(client, serialized);
    }
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? '/ws', `http://${req.headers.host ?? 'localhost'}`);
    const matchId = (url.searchParams.get('matchId') ?? 'demo').trim();
    const rawSince = url.searchParams.get('since') ?? '0';

    if (!matchId) {
      this.sendErrorAndClose(ws, 'Query parameter "matchId" is required.');
      return;
    }

    if (!/^\d+$/.test(rawSince)) {
      this.sendErrorAndClose(ws, 'Query parameter "since" must be a non-negative integer.');
      return;
    }

    const since = Number(rawSince);
    const client: ClientSession = {
      ws,
      matchId,
      isAlive: true,
      state: 'replaying',
      lastSentSeq: since,
      liveBuffer: [],
      pendingEvents: [],
    };

    // Register BEFORE awaiting DB queries so no live ball committed mid-replay is missed.
    this.registerClient(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as { type?: string };
        if (parsed.type === 'ping' && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed client control messages safely.
      }
    });

    ws.on('close', () => {
      this.unregisterClient(client);
    });

    ws.on('error', () => {
      this.unregisterClient(client);
    });

    try {
      const [scoreboard, missedBalls] = await Promise.all([
        this.matchService.getMatchScoreboard(matchId),
        this.matchService.getBallsSince(matchId, since),
      ]);

      if (ws.readyState !== WebSocket.OPEN) {
        this.unregisterClient(client);
        return;
      }

      // 1) Send authoritative match snapshot so late joiners have full scoreboard state.
      this.safeSend(client, {
        type: 'snapshot',
        matchId,
        scoreboard,
      });

      // 2) Replay every missed ball in strictly ascending sequence order.
      let replayedCount = 0;
      const sortedMissed = [...missedBalls].sort((a, b) => a.seq - b.seq);
      for (const ball of sortedMissed) {
        const replayMessage: WsBallMessage = {
          type: 'ball',
          seq: ball.seq,
          matchId,
          ball,
          replayed: true,
          emittedAt: new Date().toISOString(),
        };
        if (this.sendBallIfNew(client, replayMessage)) {
          replayedCount += 1;
        }
      }

      // 3) Drain live balls buffered while DB replay was in flight (deduplicated & ordered).
      while (client.liveBuffer.length > 0 && ws.readyState === WebSocket.OPEN) {
        const batch = client.liveBuffer.splice(0, client.liveBuffer.length);
        batch.sort((a, b) => a.seq - b.seq);
        for (const bufferedBall of batch) {
          this.sendBallIfNew(client, bufferedBall);
        }
      }

      // 4) Switch atomically to live mode and flush any auxiliary events.
      client.state = 'live';
      while (client.pendingEvents.length > 0 && ws.readyState === WebSocket.OPEN) {
        const rawEvent = client.pendingEvents.shift();
        if (rawEvent) this.safeSendRaw(client, rawEvent);
      }

      this.safeSend(client, {
        type: 'replay_complete',
        matchId,
        lastSeq: client.lastSentSeq,
        replayedCount,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to initialize match stream.';
      this.unregisterClient(client);
      this.sendErrorAndClose(ws, message);
    }
  }

  private registerClient(client: ClientSession): void {
    let group = this.clientsByMatch.get(client.matchId);
    if (!group) {
      group = new Set();
      this.clientsByMatch.set(client.matchId, group);
    }
    group.add(client);
  }

  private unregisterClient(client: ClientSession): void {
    const group = this.clientsByMatch.get(client.matchId);
    if (!group) return;
    group.delete(client);
    if (group.size === 0) {
      this.clientsByMatch.delete(client.matchId);
    }
  }

  private sendBallIfNew(
    client: ClientSession,
    message: WsBallMessage,
    preSerialized?: string,
  ): boolean {
    if (message.seq <= client.lastSentSeq) {
      return false;
    }

    const ok = this.safeSendRaw(client, preSerialized ?? JSON.stringify(message));
    if (ok) {
      client.lastSentSeq = message.seq;
    }
    return ok;
  }

  private safeSend(client: ClientSession, message: WsOutgoingMessage): boolean {
    return this.safeSendRaw(client, JSON.stringify(message));
  }

  private safeSendRaw(client: ClientSession, payload: string): boolean {
    if (client.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    // Disconnect overly slow clients so their send buffers cannot exhaust server memory.
    // Upon reconnection, they replay all missed balls using ?since=<lastSeq>.
    if (client.ws.bufferedAmount > this.maxBufferedBytes) {
      client.ws.terminate();
      this.unregisterClient(client);
      return false;
    }

    try {
      client.ws.send(payload);
      return true;
    } catch {
      this.unregisterClient(client);
      return false;
    }
  }

  private sendErrorAndClose(ws: WebSocket, message: string): void {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'error', message }));
      } catch {
        // Ignore send errors while closing.
      }
      ws.close(1008, message.slice(0, 120));
    }
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      for (const group of this.clientsByMatch.values()) {
        for (const client of group) {
          if (!client.isAlive) {
            client.ws.terminate();
            this.unregisterClient(client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, this.heartbeatIntervalMs);

    this.heartbeatTimer.unref?.();
  }

  close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    for (const group of this.clientsByMatch.values()) {
      for (const client of group) {
        try {
          client.ws.close(1001, 'Server shutting down');
        } catch {
          client.ws.terminate();
        }
      }
    }
    this.clientsByMatch.clear();

    return new Promise((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}
