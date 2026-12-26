import { env } from '../config/env.js';

export type AiPriority = 'high' | 'low';
export type AiProviderKind = 'gemini' | 'groq';
export type AiWorkload = 'commentary' | 'moderation' | 'ask' | 'summary';

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  priority?: AiPriority;
  model?: string;
  workload?: AiWorkload;
}

export interface AiCompletionMeta {
  text: string;
  provider: AiProviderKind;
  model: string;
  latencyMs: number;
  totalTokens: number;
}

export class AiQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiQuotaError';
  }
}

export class AiPermanentConfigError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AiPermanentConfigError';
    this.statusCode = statusCode;
  }
}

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

export interface AiProviderClient {
  readonly isConfigured: boolean;
  readonly providerName: 'none' | 'gemini' | 'groq' | 'multi';
  generateText(req: AiCompletionRequest): Promise<string>;
  generateDetailed?(req: AiCompletionRequest): Promise<AiCompletionMeta>;
  getDiagnostics?(): ModelQuotaSnapshot[];
}

export interface ProviderQuotaLimits {
  maxRpm: number;
  lowMaxRpm: number;
  maxTpm: number;
  maxRpd?: number;
}

export function stripThinkingTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export function parseDurationMs(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return Math.ceil(Number(trimmed) * 1000);
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i);
  if (!match || (!match[1] && !match[2] && !match[3])) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return Math.ceil((hours * 3600 + minutes * 60 + seconds) * 1000);
}

interface ModelBucket {
  provider: string;
  model: string;
  limits: ProviderQuotaLimits;
  timestamps: number[];
  lowTimestamps: number[];
  tokenEvents: Array<{ ts: number; tokens: number }>;
  cooldownUntil: number;
  disabledPermanent: boolean;
  remainingRpd: number | null;
  limitRpd: number | null;
  resetRpdAt: number;
  requestsOk: number;
  requestsFailed: number;
  requests429: number;
  totalTokensUsed: number;
  totalLatencyMs: number;
}

/**
 * Independent per-(provider, model) RPM, TPM, and RPD quota manager.
 * Reserving headroom for high-priority interactive requests prevents background
 * commentary from exhausting chat moderation or Ask the Match capacity.
 */
export class AiQuotaManager {
  private readonly buckets = new Map<string, ModelBucket>();

  constructor(
    private readonly defaultLimits: ProviderQuotaLimits,
    private readonly nowFn: () => number = () => Date.now(),
  ) {}

  private bucketKey(model: string, provider = 'default'): string {
    return `${provider}:${model}`;
  }

  private getBucket(model: string, provider = 'default', limits?: ProviderQuotaLimits): ModelBucket {
    const key = this.bucketKey(model, provider);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        provider,
        model,
        limits: limits ?? this.defaultLimits,
        timestamps: [],
        lowTimestamps: [],
        tokenEvents: [],
        cooldownUntil: 0,
        disabledPermanent: false,
        remainingRpd: limits?.maxRpd ?? this.defaultLimits.maxRpd ?? null,
        limitRpd: limits?.maxRpd ?? this.defaultLimits.maxRpd ?? null,
        resetRpdAt: 0,
        requestsOk: 0,
        requestsFailed: 0,
        requests429: 0,
        totalTokensUsed: 0,
        totalLatencyMs: 0,
      };
      this.buckets.set(key, bucket);
    } else if (limits) {
      bucket.limits = limits;
    }
    return bucket;
  }

  private prune(bucket: ModelBucket, now: number): void {
    const cutoff = now - 60_000;
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    bucket.lowTimestamps = bucket.lowTimestamps.filter((t) => t > cutoff);
    bucket.tokenEvents = bucket.tokenEvents.filter((e) => e.ts > cutoff);
    if (bucket.resetRpdAt > 0 && now >= bucket.resetRpdAt) {
      bucket.remainingRpd = bucket.limitRpd;
      bucket.resetRpdAt = 0;
    }
  }

  tryAcquire(
    priority: AiPriority,
    model = 'default',
    provider = 'default',
    estimatedTokens = 0,
    limits?: ProviderQuotaLimits,
  ): boolean {
    const now = this.nowFn();
    const bucket = this.getBucket(model, provider, limits);
    this.prune(bucket, now);

    if (bucket.disabledPermanent) return false;
    if (now < bucket.cooldownUntil) return false;
    if (bucket.remainingRpd !== null && bucket.remainingRpd <= 0) return false;
    if (priority === 'low' && bucket.remainingRpd !== null && bucket.remainingRpd <= 2) {
      return false;
    }

    if (bucket.timestamps.length >= bucket.limits.maxRpm) return false;
    if (priority === 'low' && bucket.lowTimestamps.length >= bucket.limits.lowMaxRpm) {
      return false;
    }

    const usedTpm = bucket.tokenEvents.reduce((sum, e) => sum + e.tokens, 0);
    if (estimatedTokens > 0 && usedTpm + estimatedTokens > bucket.limits.maxTpm) {
      return false;
    }

    bucket.timestamps.push(now);
    if (priority === 'low') {
      bucket.lowTimestamps.push(now);
    }
    return true;
  }

  updateFromHeaders(model: string, headers: Headers, provider = 'default'): void {
    const bucket = this.getBucket(model, provider);
    const limitReq = headers.get('x-ratelimit-limit-requests');
    const remReq = headers.get('x-ratelimit-remaining-requests');
    const resetReq = parseDurationMs(headers.get('x-ratelimit-reset-requests'));

    if (limitReq && Number.isFinite(Number(limitReq))) {
      bucket.limitRpd = Number(limitReq);
    }
    if (remReq && Number.isFinite(Number(remReq))) {
      bucket.remainingRpd = Number(remReq);
    }
    if (resetReq && resetReq > 0) {
      bucket.resetRpdAt = this.nowFn() + resetReq;
    }
  }

  recordSuccess(model: string, provider = 'default', totalTokens = 0, latencyMs = 0): void {
    const bucket = this.getBucket(model, provider);
    bucket.requestsOk += 1;
    bucket.totalLatencyMs += latencyMs;
    if (totalTokens > 0) {
      bucket.totalTokensUsed += totalTokens;
      bucket.tokenEvents.push({ ts: this.nowFn(), tokens: totalTokens });
    }
    // Decrement locally tracked RPD when provider doesn't send x-ratelimit headers (e.g., Google AI)
    if (bucket.remainingRpd !== null && bucket.remainingRpd > 0 && bucket.resetRpdAt === 0) {
      bucket.remainingRpd -= 1;
    }
  }

  recordFailure(model: string, provider = 'default'): void {
    this.getBucket(model, provider).requestsFailed += 1;
  }

  recordRateLimit(retryAfterMs: number, model = 'default', provider = 'default'): void {
    const bucket = this.getBucket(model, provider);
    bucket.requests429 += 1;
    const clampedMs = Math.max(2_000, Math.min(retryAfterMs, 15 * 60_000));
    bucket.cooldownUntil = Math.max(bucket.cooldownUntil, this.nowFn() + clampedMs);
  }

  disablePermanently(model: string, provider = 'default'): void {
    const bucket = this.getBucket(model, provider);
    bucket.disabledPermanent = true;
    bucket.requestsFailed += 1;
  }

  getUsage(model = 'default', provider = 'default'): ModelQuotaSnapshot {
    const now = this.nowFn();
    const bucket = this.getBucket(model, provider);
    this.prune(bucket, now);
    const usedTpm = bucket.tokenEvents.reduce((sum, e) => sum + e.tokens, 0);
    return {
      key: this.bucketKey(model, provider),
      provider: bucket.provider,
      model: bucket.model,
      usedRpm: bucket.timestamps.length,
      maxRpm: bucket.limits.maxRpm,
      lowUsedRpm: bucket.lowTimestamps.length,
      lowMaxRpm: bucket.limits.lowMaxRpm,
      usedTpm,
      maxTpm: bucket.limits.maxTpm,
      remainingRpd: bucket.remainingRpd,
      limitRpd: bucket.limitRpd,
      cooldownMs: Math.max(0, bucket.cooldownUntil - now),
      disabledPermanent: bucket.disabledPermanent,
      requestsOk: bucket.requestsOk,
      requestsFailed: bucket.requestsFailed,
      requests429: bucket.requests429,
      totalTokensUsed: bucket.totalTokensUsed,
      avgLatencyMs:
        bucket.requestsOk > 0 ? Math.round(bucket.totalLatencyMs / bucket.requestsOk) : 0,
    };
  }

  getAllSnapshots(): ModelQuotaSnapshot[] {
    return Array.from(this.buckets.values()).map((b) => this.getUsage(b.model, b.provider));
  }
}

export interface ProviderTarget {
  provider: AiProviderKind;
  model: string;
  apiKey: string;
  limits: ProviderQuotaLimits;
}

function parseRetryAfterMs(response: Response): number {
  const retryMs = parseDurationMs(response.headers.get('retry-after'));
  if (retryMs && retryMs > 0) return retryMs;
  const resetReqMs = parseDurationMs(response.headers.get('x-ratelimit-reset-requests'));
  if (resetReqMs && resetReqMs > 0) return resetReqMs;
  return 10_000;
}

function defaultGeminiLimits(model: string): ProviderQuotaLimits {
  if (/gemma/i.test(model)) {
    return { maxRpm: 28, lowMaxRpm: 20, maxTpm: 15_000, maxRpd: 14_400 };
  }
  if (/flash.*lite/i.test(model)) {
    return { maxRpm: 14, lowMaxRpm: 6, maxTpm: 240_000, maxRpd: 500 };
  }
  return { maxRpm: 5, lowMaxRpm: 2, maxTpm: 240_000, maxRpd: 20 };
}

function defaultGroqLimits(model: string): ProviderQuotaLimits {
  if (/safeguard/i.test(model)) {
    return { maxRpm: 10, lowMaxRpm: 0, maxTpm: 2_000, maxRpd: 100 };
  }
  return { maxRpm: 10, lowMaxRpm: 5, maxTpm: 8_000, maxRpd: 100 };
}

export function resolveTargetsForWorkload(workload: AiWorkload, explicitModel?: string): ProviderTarget[] {
  const targets: ProviderTarget[] = [];

  const allowGemini =
    Boolean(env.GEMINI_API_KEY) &&
    (env.AI_PROVIDER === 'auto' || env.AI_PROVIDER === 'gemini');
  const allowGroq =
    Boolean(env.GROQ_API_KEY) &&
    (env.AI_PROVIDER === 'auto' || env.AI_PROVIDER === 'groq');

  // Primary + secondary Google AI (Gemini / Gemma) when configured
  if (allowGemini) {
    const primaryModel =
      explicitModel?.trim() ||
      (workload === 'commentary' || workload === 'summary'
        ? env.GEMINI_COMMENTARY_MODEL
        : workload === 'moderation'
          ? env.GEMINI_MODERATION_MODEL
          : env.GEMINI_ASK_MODEL);

    const fallbackModel =
      workload === 'commentary' || workload === 'summary'
        ? env.GEMINI_COMMENTARY_FALLBACK_MODEL
        : workload === 'moderation'
          ? env.GEMINI_MODERATION_FALLBACK_MODEL
          : env.GEMINI_ASK_FALLBACK_MODEL;

    if (primaryModel) {
      targets.push({
        provider: 'gemini',
        model: primaryModel,
        apiKey: env.GEMINI_API_KEY,
        limits: defaultGeminiLimits(primaryModel),
      });
    }
    if (fallbackModel && fallbackModel !== primaryModel) {
      targets.push({
        provider: 'gemini',
        model: fallbackModel,
        apiKey: env.GEMINI_API_KEY,
        limits: defaultGeminiLimits(fallbackModel),
      });
    }
  }

  // Secondary backup: Groq when configured
  if (allowGroq) {
    const model =
      (workload === 'commentary' || workload === 'summary'
        ? env.GROQ_COMMENTARY_MODEL
        : workload === 'moderation'
          ? env.GROQ_MODERATION_MODEL
          : env.GROQ_ASK_MODEL) ||
      explicitModel?.trim() ||
      'openai/gpt-oss-120b';

    targets.push({
      provider: 'groq',
      model,
      apiKey: env.GROQ_API_KEY,
      limits: defaultGroqLimits(model),
    });
  }

  return targets;
}

async function callGemini(
  target: ProviderTarget,
  req: AiCompletionRequest,
  timeoutMs: number,
  quota: AiQuotaManager,
): Promise<AiCompletionMeta> {
  const start = Date.now();
  const isGemma = /^gemma/i.test(target.model);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(target.model)}:generateContent?key=${encodeURIComponent(target.apiKey)}`;

  // Some Gemma endpoints reject systemInstruction and use high reasoning overhead by default.
  // Fold system instructions into the user turn and use minimal thinking level on Gemma 4.
  const maxOut = isGemma
    ? Math.max(req.maxTokens ?? 700, 1600)
    : (req.maxTokens ?? 500);
  const generationConfig: Record<string, unknown> = {
    temperature: req.temperature ?? 0.2,
    maxOutputTokens: maxOut,
  };
  if (/^gemma-4/i.test(target.model)) {
    generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
  }

  const body = isGemma
    ? {
        contents: [
          {
            role: 'user',
            parts: [{ text: `${req.systemPrompt}\n\n${req.userPrompt}` }],
          },
        ],
        generationConfig,
      }
    : {
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
        generationConfig,
      };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(body),
  });

  quota.updateFromHeaders(target.model, response.headers, 'gemini');

  if (response.status === 429) {
    const retryMs = parseRetryAfterMs(response);
    quota.recordRateLimit(retryMs, target.model, 'gemini');
    throw new AiQuotaError(`Google AI rate limit (429) on ${target.model}`);
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    quota.disablePermanently(target.model, 'gemini');
    throw new AiPermanentConfigError(
      response.status,
      `Google AI config error (${response.status}) on ${target.model}`,
    );
  }
  if (!response.ok) {
    quota.recordFailure(target.model, 'gemini');
    throw new Error(`Google AI HTTP ${response.status} on ${target.model}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
    usageMetadata?: { totalTokenCount?: number };
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const rawText = parts
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  const text = stripThinkingTags(rawText);
  if (!text) {
    quota.recordFailure(target.model, 'gemini');
    throw new Error(`Google AI returned empty response on ${target.model}`);
  }

  const latencyMs = Date.now() - start;
  const totalTokens = data.usageMetadata?.totalTokenCount ?? 0;
  quota.recordSuccess(target.model, 'gemini', totalTokens, latencyMs);
  return { text, provider: 'gemini', model: target.model, latencyMs, totalTokens };
}

async function callGroq(
  target: ProviderTarget,
  req: AiCompletionRequest,
  timeoutMs: number,
  quota: AiQuotaManager,
): Promise<AiCompletionMeta> {
  const start = Date.now();
  const payload: Record<string, unknown> = {
    model: target.model,
    temperature: req.temperature ?? 0.2,
    max_tokens: req.maxTokens ?? 450,
    messages: [
      { role: 'system', content: req.systemPrompt },
      { role: 'user', content: req.userPrompt },
    ],
  };
  if (target.model.startsWith('openai/gpt-oss')) {
    payload.reasoning_effort = 'low';
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${target.apiKey}`,
    },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(payload),
  });

  quota.updateFromHeaders(target.model, response.headers, 'groq');

  if (response.status === 429) {
    const retryMs = parseRetryAfterMs(response);
    quota.recordRateLimit(retryMs, target.model, 'groq');
    throw new AiQuotaError(`Groq rate limit (429) on ${target.model}`);
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    quota.disablePermanently(target.model, 'groq');
    throw new AiPermanentConfigError(
      response.status,
      `Groq config error (${response.status}) on ${target.model}`,
    );
  }
  if (!response.ok) {
    quota.recordFailure(target.model, 'groq');
    throw new Error(`Groq HTTP ${response.status} on ${target.model}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = stripThinkingTags(data.choices?.[0]?.message?.content ?? '');
  if (!text) {
    quota.recordFailure(target.model, 'groq');
    throw new Error(`Groq returned empty response on ${target.model}`);
  }

  const latencyMs = Date.now() - start;
  const totalTokens = data.usage?.total_tokens ?? 0;
  quota.recordSuccess(target.model, 'groq', totalTokens, latencyMs);
  return { text, provider: 'groq', model: target.model, latencyMs, totalTokens };
}

export function createMultiProviderAiClient(options?: {
  resolveTargets?: (workload: AiWorkload, explicitModel?: string) => ProviderTarget[];
  timeoutMs?: number;
  quota?: AiQuotaManager;
  caller?: (target: ProviderTarget, req: AiCompletionRequest, timeoutMs: number, quota: AiQuotaManager) => Promise<AiCompletionMeta>;
}): AiProviderClient {
  const resolveTargets = options?.resolveTargets ?? resolveTargetsForWorkload;
  const timeoutMs = options?.timeoutMs ?? env.AI_TIMEOUT_MS;
  const quota =
    options?.quota ??
    new AiQuotaManager({
      maxRpm: env.AI_RPM_LIMIT,
      lowMaxRpm: env.AI_COMMENTARY_RPM_LIMIT,
      maxTpm: env.AI_TPM_LIMIT,
    });

  const invokeTarget =
    options?.caller ??
    ((target, req, tMs, q) =>
      target.provider === 'gemini'
        ? callGemini(target, req, tMs, q)
        : callGroq(target, req, tMs, q));

  const hasGemini = Boolean(env.GEMINI_API_KEY) && (env.AI_PROVIDER === 'auto' || env.AI_PROVIDER === 'gemini');
  const hasGroq = Boolean(env.GROQ_API_KEY) && (env.AI_PROVIDER === 'auto' || env.AI_PROVIDER === 'groq');
  const isConfigured = Boolean(options?.resolveTargets) || hasGemini || hasGroq;
  const providerName = !isConfigured
    ? 'none'
    : hasGemini && hasGroq
      ? 'multi'
      : hasGemini
        ? 'gemini'
        : 'groq';

  async function generateDetailed(req: AiCompletionRequest): Promise<AiCompletionMeta> {
    const workload: AiWorkload = req.workload ?? 'ask';
    const targets = resolveTargets(workload, req.model);
    if (targets.length === 0) {
      throw new AiPermanentConfigError(503, `No AI provider/model configured for workload "${workload}".`);
    }

    const priority: AiPriority = req.priority ?? 'high';
    const estimatedTokens = Math.ceil((req.systemPrompt.length + req.userPrompt.length) / 4) + 120;
    let lastError: Error | null = null;

    for (const target of targets) {
      if (!quota.tryAcquire(priority, target.model, target.provider, estimatedTokens, target.limits)) {
        lastError = new AiQuotaError(
          `Quota reserved/cooling down for ${target.provider}:${target.model}`,
        );
        continue;
      }

      try {
        return await invokeTarget(target, req, timeoutMs, quota);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // Continue to backup provider on 429, timeout, 5xx, OR disabled config error
        console.warn(
          `[ai-failover] ${target.provider}:${target.model} failed (${workload}): ${lastError.message}`,
        );
      }
    }

    throw lastError ?? new AiQuotaError(`All AI providers exhausted for workload "${workload}".`);
  }

  return {
    isConfigured,
    providerName,
    generateDetailed,
    async generateText(req: AiCompletionRequest): Promise<string> {
      const result = await generateDetailed(req);
      return result.text;
    },
    getDiagnostics() {
      return quota.getAllSnapshots();
    },
  };
}

/**
 * Backward-compatible alias used across the backend.
 */
export const createAiProviderClient = (): AiProviderClient => createMultiProviderAiClient();
