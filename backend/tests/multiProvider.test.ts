import { describe, expect, it, vi } from 'vitest';
import {
  AiPermanentConfigError,
  AiQuotaError,
  AiQuotaManager,
  createMultiProviderAiClient,
  parseDurationMs,
  type ProviderTarget,
} from '../src/services/aiProvider.service.js';
import { isDeliveryConsistent } from '../src/services/commentary.service.js';
import type { SerializedBall } from '../src/types/match.js';

const baseBall: SerializedBall = {
  id: 'b-1',
  matchId: 'demo',
  matchCycleId: 'c-1',
  inningsId: 'i-1',
  inningsNumber: 1,
  seq: 1,
  overNumber: 1,
  ballInOver: 1,
  legalBallNumber: 1,
  overDisplay: '0.1',
  strikerId: 'ind-1',
  strikerName: 'Rohit Sharma',
  nonStrikerId: 'ind-2',
  nonStrikerName: 'Yashasvi Jaiswal',
  bowlerId: 'aus-9',
  bowlerName: 'Mitchell Starc',
  dismissedPlayerId: null,
  dismissedPlayerName: null,
  runsBat: 0,
  runsExtra: 1,
  totalRuns: 1,
  extraType: 'WIDE',
  isLegal: false,
  isWicket: false,
  wicketType: null,
  displayLabel: 'WD',
  commentaryText: null,
  commentarySource: null,
  createdAt: '2026-12-25T05:00:00.000Z',
};

describe('Phase 8.1 Multi-Provider Failover & Grounding', () => {
  it('parses provider reset durations accurately', () => {
    expect(parseDurationMs('14m24s')).toBe(864_000);
    expect(parseDurationMs('8.58s')).toBe(8_580);
    expect(parseDurationMs('1h2m3s')).toBe(3_723_000);
    expect(parseDurationMs('42')).toBe(42_000);
    expect(parseDurationMs(null)).toBeNull();
  });

  it('tracks independent RPM, TPM, and RPD per (provider, model)', () => {
    let now = 1_000_000;
    const quota = new AiQuotaManager({ maxRpm: 10, lowMaxRpm: 5, maxTpm: 1_000, maxRpd: 100 }, () => now);

    // Exhaust TPM on provider A model
    expect(quota.tryAcquire('high', 'gemma-test', 'gemini', 600, { maxRpm: 30, lowMaxRpm: 20, maxTpm: 1_000, maxRpd: 14_400 })).toBe(true);
    quota.recordSuccess('gemma-test', 'gemini', 600, 120);
    expect(quota.tryAcquire('high', 'gemma-test', 'gemini', 500, { maxRpm: 30, lowMaxRpm: 20, maxTpm: 1_000, maxRpd: 14_400 })).toBe(false);

    // Backup provider B model still has independent full TPM/RPD!
    expect(quota.tryAcquire('high', 'openai/gpt-oss-20b', 'groq', 500, { maxRpm: 10, lowMaxRpm: 5, maxTpm: 8_000, maxRpd: 100 })).toBe(true);

    // After 61 seconds, TPM window resets on provider A
    now += 61_000;
    expect(quota.tryAcquire('high', 'gemma-test', 'gemini', 500, { maxRpm: 30, lowMaxRpm: 20, maxTpm: 1_000, maxRpd: 14_400 })).toBe(true);
  });

  it('automatically fails over from primary Google AI to backup Groq on 429 and does not retry permanent 404 errors', async () => {
    const quota = new AiQuotaManager({ maxRpm: 10, lowMaxRpm: 5, maxTpm: 8_000 });
    const targets: ProviderTarget[] = [
      {
        provider: 'gemini',
        model: 'gemini-primary-test',
        apiKey: 'fake',
        limits: { maxRpm: 15, lowMaxRpm: 6, maxTpm: 250_000, maxRpd: 500 },
      },
      {
        provider: 'groq',
        model: 'openai/gpt-oss-20b',
        apiKey: 'fake',
        limits: { maxRpm: 10, lowMaxRpm: 5, maxTpm: 8_000, maxRpd: 100 },
      },
    ];

    const calls: string[] = [];
    const client = createMultiProviderAiClient({
      resolveTargets: () => targets,
      quota,
      caller: async (target) => {
        calls.push(`${target.provider}:${target.model}`);
        if (target.provider === 'gemini') {
          quota.recordRateLimit(10_000, target.model, 'gemini');
          throw new AiQuotaError('429 rate limit');
        }
        return {
          text: 'Backup Groq answer',
          provider: 'groq',
          model: target.model,
          latencyMs: 90,
          totalTokens: 120,
        };
      },
    });

    const first = await client.generateDetailed!({
      systemPrompt: 'sys',
      userPrompt: 'who is top scorer?',
      workload: 'ask',
    });
    expect(first.provider).toBe('groq');
    expect(first.text).toBe('Backup Groq answer');
    expect(calls).toEqual(['gemini:gemini-primary-test', 'groq:openai/gpt-oss-20b']);

    // Second call skips cooling-down Gemini directly to Groq
    calls.length = 0;
    const second = await client.generateText({
      systemPrompt: 'sys',
      userPrompt: 'crr?',
      workload: 'ask',
    });
    expect(second).toBe('Backup Groq answer');
    expect(calls).toEqual(['groq:openai/gpt-oss-20b']);

    // Permanent 404 disables model permanently without retrying
    const permQuota = new AiQuotaManager({ maxRpm: 10, lowMaxRpm: 5, maxTpm: 8_000 });
    const permCalls: string[] = [];
    const permClient = createMultiProviderAiClient({
      resolveTargets: () => targets.slice(0, 1),
      quota: permQuota,
      caller: async (target) => {
        permCalls.push(target.model);
        permQuota.disablePermanently(target.model, target.provider);
        throw new AiPermanentConfigError(404, 'Model not found');
      },
    });
    await expect(
      permClient.generateText({ systemPrompt: 's', userPrompt: 'u', workload: 'ask' }),
    ).rejects.toThrow(/404|not found/i);
    await expect(
      permClient.generateText({ systemPrompt: 's', userPrompt: 'u', workload: 'ask' }),
    ).rejects.toThrow(/Quota reserved|cooling down/i);
    expect(permCalls).toHaveLength(1);
  });

  it('rejects delivery-type contradictions in commentary (e.g. oversteps on a wide, wicket on dot)', () => {
    // Wide ball must NOT say overstep / no-ball
    expect(isDeliveryConsistent('Arshdeep Singh oversteps, wide adds one.', baseBall)).toBe(false);
    expect(isDeliveryConsistent('Wide ball from Mitchell Starc, 1 extra run.', baseBall)).toBe(true);

    // Non-wicket ball must NOT claim a wicket
    const dotBall: SerializedBall = { ...baseBall, extraType: 'NONE', totalRuns: 0, isLegal: true };
    expect(isDeliveryConsistent('WICKET! Bowled him off Mitchell Starc!', dotBall)).toBe(false);
    expect(isDeliveryConsistent('Dot ball — Starc keeps Rohit quiet.', dotBall)).toBe(true);
    expect(isDeliveryConsistent('Rohit smashes a six over the ropes!', dotBall)).toBe(false);
  });
});
