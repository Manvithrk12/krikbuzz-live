export interface ModelQuotaSnapshot {
  key: string;
  provider: string;
  model: string;
  usedRpm: number;
  maxRpm: number;
  lowUsedRpm: number;
  lowMaxRpm: number;
  usedTpm: number;
  maxTpm: number;
  remainingRpd: number | null;
  limitRpd: number | null;
  cooldownMs: number;
  disabledPermanent: boolean;
  requestsOk: number;
  requestsFailed: number;
  requests429: number;
  totalTokensUsed: number;
  avgLatencyMs: number;
}

export interface SystemStatusReport {
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  environment: string;
  memoryRssMb: number;
  database: {
    connected: boolean;
    latencyMs: number | null;
    error: string | null;
  };
  websocket: {
    totalConnections: number;
    demoMatchConnections: number;
  };
  simulator: {
    matchId: string;
    running: boolean;
    intervalMs: number;
    lastSeq: number | null;
    currentCycleNumber: number | null;
    cycleStatus: string | null;
  };
  ai: {
    configured: boolean;
    mode: string;
    providers: {
      geminiConfigured: boolean;
      groqConfigured: boolean;
    };
    models: {
      commentary: string;
      commentaryFallback: string;
      moderation: string;
      moderationFallback: string;
      ask: string;
      askFallback: string;
    };
    quotas: ModelQuotaSnapshot[];
  };
  commentaryQueue: {
    queueLength: number;
    batchesAttempted: number;
    batchesSucceeded: number;
    aiGeneratedCount: number;
    fallbackCount: number;
    droppedOverflowCount: number;
    lastError: string | null;
  };
  moderation: {
    checked: number;
    allowed: number;
    blockedLocal: number;
    blockedAi: number;
    failedClosed: number;
  };
  recentErrors: string[];
}
