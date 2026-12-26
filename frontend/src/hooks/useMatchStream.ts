import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchChatMessages,
  fetchInningsSummaries,
  fetchLeaderboard,
  fetchMatchBalls,
  fetchMatchById,
} from '@/lib/api';
import type { InningsSummaryRecord } from '@/types/ai';
import type { ChatMessageView } from '@/types/chat';
import type { MatchScoreboard, SerializedBall } from '@/types/match';
import type { LeaderboardEntry } from '@/types/prediction';

export type StreamConnectionState =
  | 'connecting'
  | 'replaying'
  | 'live'
  | 'reconnecting'
  | 'offline';

interface WsBallMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  ball: SerializedBall;
  scoreboard?: MatchScoreboard;
  replayed?: boolean;
}

interface WsSnapshotMessage {
  type: 'snapshot';
  matchId: string;
  scoreboard: MatchScoreboard;
}

interface WsReplayCompleteMessage {
  type: 'replay_complete';
  matchId: string;
  lastSeq: number;
  replayedCount: number;
}

interface WsErrorMessage {
  type: 'error';
  message: string;
}

interface WsLeaderboardMessage {
  type: 'leaderboard';
  matchId: string;
  leaderboard: LeaderboardEntry[];
}

interface WsChatMessage {
  type: 'chat';
  matchId: string;
  message: ChatMessageView;
}

interface WsCommentaryMessage {
  type: 'commentary';
  matchId: string;
  seq: number;
  commentaryText: string;
  commentarySource: 'AI' | 'FALLBACK';
}

interface WsInningsSummaryMessage {
  type: 'innings_summary';
  matchId: string;
  summary: InningsSummaryRecord;
}

type WsIncoming =
  | WsBallMessage
  | WsSnapshotMessage
  | WsReplayCompleteMessage
  | WsErrorMessage
  | WsLeaderboardMessage
  | WsChatMessage
  | WsCommentaryMessage
  | WsInningsSummaryMessage;

const MAX_DISPLAY_BALLS = 200;
const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 15_000;

function getStorageKey(matchId: string): string {
  return `krikbuzz_last_seq_${matchId}`;
}

function readStoredSeq(matchId: string): number {
  try {
    const raw = localStorage.getItem(getStorageKey(matchId));
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredSeq(matchId: string, seq: number): void {
  try {
    localStorage.setItem(getStorageKey(matchId), String(seq));
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

function buildWsUrl(matchId: string, since: number): string {
  const configured = import.meta.env.VITE_WS_URL;
  if (configured) {
    const sep = configured.includes('?') ? '&' : '?';
    return `${configured}${sep}matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

function describeBallForAria(ball: SerializedBall): string {
  if (ball.isWicket) {
    return `Ball ${ball.overDisplay}: Wicket! ${ball.dismissedPlayerName ?? ball.strikerName} out (${ball.wicketType ?? 'out'}).`;
  }
  if (ball.extraType === 'WIDE') {
    return `Ball ${ball.overDisplay}: Wide ball, ${ball.totalRuns} extra run.`;
  }
  if (ball.extraType === 'NO_BALL') {
    return `Ball ${ball.overDisplay}: No ball, ${ball.totalRuns} runs.`;
  }
  return `Ball ${ball.overDisplay}: ${ball.strikerName} scores ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}.`;
}

export function useMatchStream(matchId: string) {
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [balls, setBalls] = useState<SerializedBall[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageView[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryRecord[]>([]);
  const [lastLiveBall, setLastLiveBall] = useState<SerializedBall | null>(null);
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('connecting');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [lastSeq, setLastSeq] = useState<number>(() => readStoredSeq(matchId));
  const [latestAnnouncement, setLatestAnnouncement] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef<number>(0);
  const lastSeqRef = useRef<number>(readStoredSeq(matchId));
  const isUnmountedRef = useRef<boolean>(false);
  const isCatchingUpRef = useRef<boolean>(false);
  const catchUpBufferRef = useRef<WsBallMessage[]>([]);

  const applyBall = useCallback(
    (ball: SerializedBall, incomingScoreboard?: MatchScoreboard, announce = true) => {
      if (ball.seq <= lastSeqRef.current) {
        return false;
      }

      lastSeqRef.current = ball.seq;
      setLastSeq(ball.seq);
      writeStoredSeq(matchId, ball.seq);

      setBalls((prev) => {
        if (prev.some((existing) => existing.seq === ball.seq)) {
          return prev;
        }
        const next = [...prev, ball].sort((a, b) => a.seq - b.seq);
        return next.length > MAX_DISPLAY_BALLS ? next.slice(-MAX_DISPLAY_BALLS) : next;
      });

      if (incomingScoreboard) {
        setScoreboard(incomingScoreboard);
      }
      if (announce) {
        setLastLiveBall(ball);
        setLatestAnnouncement(describeBallForAria(ball));
      }
      return true;
    },
    [matchId],
  );

  // Gap recovery via REST replay while buffering incoming WebSocket balls.
  const runGapCatchUp = useCallback(async () => {
    if (isCatchingUpRef.current) return;
    isCatchingUpRef.current = true;
    setConnectionState('replaying');

    try {
      const since = lastSeqRef.current;
      const [missed, freshScoreboard] = await Promise.all([
        fetchMatchBalls(matchId, since),
        fetchMatchById(matchId),
      ]);
      if (isUnmountedRef.current) return;

      for (const ball of missed) {
        applyBall(ball, undefined, false);
      }
      setScoreboard(freshScoreboard);

      while (catchUpBufferRef.current.length > 0) {
        const batch = catchUpBufferRef.current
          .splice(0, catchUpBufferRef.current.length)
          .sort((a, b) => a.seq - b.seq);
        for (const msg of batch) {
          applyBall(msg.ball, msg.scoreboard, true);
        }
      }
      setConnectionState('live');
    } catch {
      if (!isUnmountedRef.current) {
        setConnectionState('reconnecting');
      }
    } finally {
      isCatchingUpRef.current = false;
    }
  }, [applyBall, matchId]);

  const connect = useCallback(() => {
    if (isUnmountedRef.current) return;

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // If we have no in-memory balls yet (e.g. fresh page reload), start from 0 to populate
    // the ball-by-ball feed cleanly; on reconnect after network drop, resume from lastSeqRef.
    const since = lastSeqRef.current;
    const url = buildWsUrl(matchId, since);
    setConnectionState(attemptRef.current > 0 ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(url);
    wsRef.current = socket;

    socket.onopen = () => {
      if (isUnmountedRef.current) return;
      setErrorMessage('');
      setConnectionState('replaying');
      attemptRef.current = 0;
      setReconnectAttempt(0);
    };

    socket.onmessage = (event) => {
      if (isUnmountedRef.current) return;
      let data: WsIncoming;
      try {
        data = JSON.parse(String(event.data)) as WsIncoming;
      } catch {
        return;
      }

      if (data.type === 'error') {
        setErrorMessage(data.message);
        return;
      }

      if (data.type === 'snapshot') {
        setScoreboard(data.scoreboard);
        return;
      }

      if (data.type === 'leaderboard') {
        setLeaderboard(data.leaderboard);
        return;
      }

      if (data.type === 'chat') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          const next = [...prev, data.message];
          return next.length > 100 ? next.slice(-100) : next;
        });
        return;
      }

      if (data.type === 'commentary') {
        setBalls((prev) =>
          prev.map((ball) =>
            ball.seq === data.seq
              ? {
                  ...ball,
                  commentaryText: data.commentaryText,
                  commentarySource: data.commentarySource,
                }
              : ball,
          ),
        );
        return;
      }

      if (data.type === 'innings_summary') {
        setSummaries((prev) => {
          if (prev.some((s) => s.id === data.summary.id)) return prev;
          return [...prev, data.summary];
        });
        return;
      }

      if (data.type === 'replay_complete') {
        if (!isCatchingUpRef.current) {
          setConnectionState('live');
        }
        return;
      }

      if (data.type === 'ball') {
        if (isCatchingUpRef.current) {
          catchUpBufferRef.current.push(data);
          return;
        }

        // Detect sequence gap in live stream and trigger ordered REST replay.
        if (lastSeqRef.current > 0 && data.seq > lastSeqRef.current + 1 && !data.replayed) {
          catchUpBufferRef.current.push(data);
          void runGapCatchUp();
          return;
        }

        applyBall(data.ball, data.scoreboard, !data.replayed);
      }
    };

    socket.onclose = () => {
      if (isUnmountedRef.current) return;
      wsRef.current = null;

      if (attemptRef.current >= 20) {
        setConnectionState('offline');
        return;
      }

      setConnectionState('reconnecting');
      const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** attemptRef.current);
      const jitter = Math.floor(Math.random() * 250);
      attemptRef.current += 1;
      setReconnectAttempt(attemptRef.current);

      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, exp + jitter);
    };

    socket.onerror = () => {
      // onclose handles backoff reconnection.
      setErrorMessage('Live connection interrupted. Attempting to reconnect...');
    };
  }, [applyBall, matchId, runGapCatchUp]);

  // Initial load: hydrate recent ball history + scoreboard over REST once, then open WebSocket
  // starting from the latest hydrated seq so reload always shows commentary immediately.
  useEffect(() => {
    isUnmountedRef.current = false;
    lastSeqRef.current = readStoredSeq(matchId);

    const bootstrap = async () => {
      try {
        const [initialScoreboard, initialBalls, initialLeaderboard, initialChat, initialSummaries] =
          await Promise.all([
            fetchMatchById(matchId),
            fetchMatchBalls(matchId, 0),
            fetchLeaderboard(matchId).catch(() => [] as LeaderboardEntry[]),
            fetchChatMessages(matchId).catch(() => [] as ChatMessageView[]),
            fetchInningsSummaries(matchId).catch(() => [] as InningsSummaryRecord[]),
          ]);
        if (isUnmountedRef.current) return;

        setScoreboard(initialScoreboard);
        setLeaderboard(initialLeaderboard);
        setChatMessages(initialChat);
        setSummaries(initialSummaries);
        const recent = initialBalls.slice(-MAX_DISPLAY_BALLS);
        setBalls(recent);

        const maxSeq =
          recent.length > 0 ? recent[recent.length - 1].seq : initialScoreboard.lastSeq;
        lastSeqRef.current = maxSeq;
        setLastSeq(maxSeq);
        writeStoredSeq(matchId, maxSeq);
        setErrorMessage('');
      } catch (err) {
        if (!isUnmountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to load initial match data.');
        }
      } finally {
        if (!isUnmountedRef.current) {
          connect();
        }
      }
    };

    void bootstrap();

    return () => {
      isUnmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [matchId, connect]);

  const manualReconnect = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    attemptRef.current = 0;
    setReconnectAttempt(0);
    setErrorMessage('');
    connect();
  }, [connect]);

  return {
    scoreboard,
    balls,
    leaderboard,
    chatMessages,
    summaries,
    lastLiveBall,
    connectionState,
    errorMessage,
    reconnectAttempt,
    lastSeq,
    latestAnnouncement,
    manualReconnect,
  };
}
