import type { MatchScoreboard, SerializedBall } from './match.js';

export interface WsBallMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  ball: SerializedBall;
  scoreboard?: MatchScoreboard;
  replayed?: boolean;
  emittedAt: string;
}

export interface WsSnapshotMessage {
  type: 'snapshot';
  matchId: string;
  scoreboard: MatchScoreboard;
}

export interface WsReplayCompleteMessage {
  type: 'replay_complete';
  matchId: string;
  lastSeq: number;
  replayedCount: number;
}

export interface WsErrorMessage {
  type: 'error';
  message: string;
}

export interface WsGenericEventMessage {
  type: string;
  matchId: string;
  [key: string]: unknown;
}

export type WsOutgoingMessage =
  | WsBallMessage
  | WsSnapshotMessage
  | WsReplayCompleteMessage
  | WsErrorMessage
  | WsGenericEventMessage;
