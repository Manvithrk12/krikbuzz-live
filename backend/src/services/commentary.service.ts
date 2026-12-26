import type { PrismaClient } from '@prisma/client';
import type { MatchScoreboard, SerializedBall } from '../types/match.js';
import { areNumericClaimsGrounded } from '../utils/aiGrounding.js';
import { AiQuotaError, type AiProviderClient } from './aiProvider.service.js';

export interface CommentaryEventPayload {
  matchId: string;
  seq: number;
  commentaryText: string;
  commentarySource: 'AI' | 'FALLBACK';
}

export interface CommentaryDiagnostics {
  queueLength: number;
  batchesAttempted: number;
  batchesSucceeded: number;
  aiGeneratedCount: number;
  fallbackCount: number;
  droppedOverflowCount: number;
  lastError: string | null;
}

export function isDeliveryConsistent(
  commentary: string,
  ball: SerializedBall,
): boolean {
  const lower = commentary.toLowerCase();

  // Reject contradictory extra types (e.g., "oversteps, wide" on a WIDE ball)
  if (ball.extraType === 'WIDE' && /\b(no[-\s]?ball|overstep|oversteps|overstepped)\b/.test(lower)) {
    return false;
  }
  if (ball.extraType === 'NO_BALL' && /\bwide\b/.test(lower)) {
    return false;
  }
  // Reject claiming a wicket on a non-wicket delivery
  if (!ball.isWicket && /\b(wicket|bowled him|trapped lbw|caught out|stumped|dismissed|run out)\b/.test(lower)) {
    return false;
  }
  // Reject claiming a boundary 6/4 when total runs don't support it
  if (ball.runsBat < 6 && /\b(hits a six|smashes a six|maximum|over the ropes for six|six runs)\b/.test(lower)) {
    return false;
  }
  if (ball.runsBat < 4 && /\b(boundary four|hits a four|for four runs|cracks a four)\b/.test(lower)) {
    return false;
  }
  return true;
}

export function buildFallbackCommentary(ball: SerializedBall): string {
  if (ball.isWicket) {
    const outName = ball.dismissedPlayerName ?? ball.strikerName;
    const typeLabel = ball.wicketType ? ball.wicketType.replace('_', ' ') : 'out';
    return `${ball.overDisplay} WICKET! ${outName} is dismissed (${typeLabel}) by ${ball.bowlerName}.`;
  }
  if (ball.extraType === 'WIDE') {
    return `${ball.overDisplay} Wide ball from ${ball.bowlerName} — ${ball.totalRuns} extra run added.`;
  }
  if (ball.extraType === 'NO_BALL') {
    return ball.runsBat > 0
      ? `${ball.overDisplay} No-ball from ${ball.bowlerName}, ${ball.strikerName} picks up ${ball.runsBat} off the bat (${ball.totalRuns} total).`
      : `${ball.overDisplay} No-ball bowled by ${ball.bowlerName} — 1 extra run awarded.`;
  }
  if (ball.totalRuns === 0) {
    return `${ball.overDisplay} Dot ball — ${ball.bowlerName} keeps ${ball.strikerName} quiet.`;
  }
  if (ball.totalRuns === 4) {
    return `${ball.overDisplay} FOUR! ${ball.strikerName} drives ${ball.bowlerName} to the boundary.`;
  }
  if (ball.totalRuns === 6) {
    return `${ball.overDisplay} SIX! ${ball.strikerName} sends ${ball.bowlerName} over the ropes!`;
  }
  return `${ball.overDisplay} ${ball.strikerName} takes ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} off ${ball.bowlerName}.`;
}

function buildBallFacts(ball: SerializedBall, scoreboard?: MatchScoreboard): string {
  const activeInnings = scoreboard?.innings.find(
    (inn) => inn.inningsNumber === ball.inningsNumber,
  );
  return [
    `seq=${ball.seq}`,
    `over=${ball.overDisplay}`,
    `bowler=${ball.bowlerName}`,
    `striker=${ball.strikerName}`,
    `runsBat=${ball.runsBat}`,
    `runsExtra=${ball.runsExtra}`,
    `totalRuns=${ball.totalRuns}`,
    `extra=${ball.extraType}`,
    ball.isWicket
      ? `wicket=${ball.wicketType ?? 'out'} (${ball.dismissedPlayerName ?? ball.strikerName})`
      : 'wicket=no',
    activeInnings
      ? `score=${activeInnings.battingTeam.shortName} ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs})`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function extractJsonArray(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start !== -1 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

interface QueuedCommentaryItem {
  ball: SerializedBall;
  facts: string;
}

export interface CommentaryServiceOptions {
  model?: string;
  batchSize?: number;
  batchWaitMs?: number;
  maxQueueSize?: number;
  maxConcurrency?: number;
  maxRetries?: number;
}

/**
 * Asynchronous batched AI commentary service:
 * - Never blocks live ball broadcasting.
 * - Immediately writes temporary FALLBACK commentary if none exists so UI stays rich,
 *   then replaces it seamlessly with verified AI commentary when the batch completes.
 * - Sends up to `batchSize` (default 6) deliveries in ONE structured JSON AI request.
 * - Strictly verifies every seq appears once and validates numeric claims per ball.
 */
export class CommentaryService {
  private readonly queue: QueuedCommentaryItem[] = [];
  private readonly queuedSeqs = new Set<string>();
  private flushTimer: NodeJS.Timeout | null = null;
  private isFlushing = false;

  private readonly stats: Omit<CommentaryDiagnostics, 'queueLength'> = {
    batchesAttempted: 0,
    batchesSucceeded: 0,
    aiGeneratedCount: 0,
    fallbackCount: 0,
    droppedOverflowCount: 0,
    lastError: null,
  };

  constructor(
    private readonly db: PrismaClient,
    private readonly aiClient: AiProviderClient,
    private readonly onCommentaryReady?: (payload: CommentaryEventPayload) => void,
    private readonly options: CommentaryServiceOptions = {},
  ) {}

  private get batchSize(): number {
    return Math.max(1, Math.min(this.options.batchSize ?? 6, 6));
  }

  private get batchWaitMs(): number {
    return this.options.batchWaitMs ?? 12_000;
  }

  private get maxQueueSize(): number {
    return this.options.maxQueueSize ?? 60;
  }

  private get maxRetries(): number {
    return this.options.maxRetries ?? 1;
  }

  getDiagnostics(): CommentaryDiagnostics {
    return {
      queueLength: this.queue.length,
      ...this.stats,
    };
  }

  /**
   * Fire-and-forget enqueue: NEVER blocks ball broadcasting.
   */
  enqueue(ball: SerializedBall, scoreboard: MatchScoreboard): void {
    const key = `${ball.matchId}:${ball.seq}`;
    if (this.queuedSeqs.has(key)) return;

    // Immediately provide honest temporary fallback commentary if the ball has none yet.
    // This will be cleanly upgraded to source='AI' when the batch finishes.
    if (!ball.commentaryText) {
      const tempFallback = buildFallbackCommentary(ball);
      // Only count as a permanent fallback when no AI provider is configured;
      // otherwise this is a temporary pending label replaced when the batch finishes.
      void this.persistAndEmit(
        ball.matchId,
        ball.seq,
        tempFallback,
        'FALLBACK',
        !this.aiClient.isConfigured,
      );
    }

    if (!this.aiClient.isConfigured) {
      return;
    }

    // Prevent unbounded queue growth during sustained provider outages.
    if (this.queue.length >= this.maxQueueSize) {
      const dropped = this.queue.shift();
      if (dropped) {
        this.queuedSeqs.delete(`${dropped.ball.matchId}:${dropped.ball.seq}`);
        this.stats.droppedOverflowCount += 1;
      }
    }

    this.queuedSeqs.add(key);
    this.queue.push({
      ball,
      facts: buildBallFacts(ball, scoreboard),
    });

    if (this.queue.length >= this.batchSize) {
      this.clearFlushTimer();
      void this.flushNextBatch();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        void this.flushNextBatch();
      }, this.batchWaitMs);
      this.flushTimer.unref?.();
    }
  }

  /**
   * Recovers recent balls still lacking AI commentary after a server restart.
   */
  recoverPending(balls: SerializedBall[], scoreboard: MatchScoreboard): number {
    if (!this.aiClient.isConfigured) return 0;
    let recovered = 0;
    for (const ball of balls.slice(-Math.min(18, this.maxQueueSize))) {
      if (ball.commentarySource !== 'AI') {
        this.enqueue(ball, scoreboard);
        recovered += 1;
      }
    }
    return recovered;
  }

  stop(): void {
    this.clearFlushTimer();
  }

  private clearFlushTimer(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  /**
   * Processes one batch of up to `batchSize` queued balls in a single AI request.
   */
  async flushNextBatch(): Promise<void> {
    if (this.isFlushing || this.queue.length === 0) return;
    this.isFlushing = true;

    const batch = this.queue.splice(0, this.batchSize);
    for (const item of batch) {
      this.queuedSeqs.delete(`${item.ball.matchId}:${item.ball.seq}`);
    }

    try {
      const results = await this.generateForBatch(batch);

      for (const item of batch) {
        const aiText = results.get(item.ball.seq);
        if (aiText) {
          await this.persistAndEmit(item.ball.matchId, item.ball.seq, aiText, 'AI', true);
        } else {
          // Keep/write honest FALLBACK if this specific ball wasn't returned validly
          const fallback = buildFallbackCommentary(item.ball);
          await this.persistAndEmit(item.ball.matchId, item.ball.seq, fallback, 'FALLBACK', true);
        }
      }
    } finally {
      this.isFlushing = false;
      if (this.queue.length >= this.batchSize) {
        void this.flushNextBatch();
      } else if (this.queue.length > 0 && !this.flushTimer) {
        this.flushTimer = setTimeout(() => {
          this.flushTimer = null;
          void this.flushNextBatch();
        }, this.batchWaitMs);
        this.flushTimer.unref?.();
      }
    }
  }

  /**
   * Calls the AI provider ONCE for a batch of deliveries and validates:
   * - valid JSON array
   * - every requested seq appears at most once
   * - commentary length & numeric grounding match that exact ball's facts
   */
  async generateForBatch(batch: QueuedCommentaryItem[]): Promise<Map<number, string>> {
    const valid = new Map<number, string>();
    if (!this.aiClient.isConfigured || batch.length === 0) {
      return valid;
    }

    const requestedBySeq = new Map(batch.map((item) => [item.ball.seq, item]));
    const ballListText = batch.map((item) => `- ${item.facts}`).join('\n');

    const systemPrompt = [
      'You are an energetic cricket commentator.',
      `Write ONE unique, concise commentary line (8-18 words) for EACH of the ${batch.length} deliveries listed below.`,
      'Use ONLY the player names and numbers supplied for each ball. NEVER invent stats, shot types not implied, or extra numbers.',
      'Return ONLY a raw JSON array where every object has exact keys "seq" (integer) and "commentary" (string), matching every input seq exactly once.',
      'Example: [{"seq":101,"commentary":"Bumrah keeps it tight, Head defends for no run."}]',
    ].join(' ');

    const userPrompt = `<deliveries>\n${ballListText}\n</deliveries>`;
    this.stats.batchesAttempted += 1;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const raw = await this.aiClient.generateText({
          systemPrompt,
          userPrompt,
          temperature: 0.35,
          maxTokens: Math.min(1100, 140 * batch.length + 180),
          priority: 'low',
          model: this.options.model,
          workload: 'commentary',
        });

        const parsed = JSON.parse(extractJsonArray(raw)) as unknown;
        if (!Array.isArray(parsed)) {
          throw new Error('Batch commentary response was not a JSON array.');
        }

        const seenSeqs = new Set<number>();
        const duplicateSeqs = new Set<number>();
        const temp = new Map<number, string>();

        for (const entry of parsed) {
          if (typeof entry !== 'object' || entry === null) continue;
          const seq = (entry as { seq?: unknown }).seq;
          const commentary = (entry as { commentary?: unknown }).commentary;
          if (typeof seq !== 'number' || !Number.isInteger(seq) || typeof commentary !== 'string') {
            continue;
          }
          if (!requestedBySeq.has(seq)) continue;
          if (seenSeqs.has(seq)) {
            duplicateSeqs.add(seq);
            continue;
          }
          seenSeqs.add(seq);

          const cleaned = commentary.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
          const item = requestedBySeq.get(seq)!;

          if (
            cleaned.length >= 6 &&
            cleaned.length <= 220 &&
            areNumericClaimsGrounded(cleaned, item.facts) &&
            isDeliveryConsistent(cleaned, item.ball)
          ) {
            temp.set(seq, cleaned);
          }
        }

        // Reject any seq that appeared more than once (violates exact-once requirement).
        for (const dupSeq of duplicateSeqs) {
          temp.delete(dupSeq);
        }

        if (temp.size > 0) {
          this.stats.batchesSucceeded += 1;
          this.stats.lastError = null;
          return temp;
        }

        throw new Error('No valid grounded commentary items found in AI batch JSON.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.stats.lastError = msg;
        if (err instanceof AiQuotaError) {
          // Do not retry on 429 or reserved quota — protect interactive chat & Ask capacity.
          return valid;
        }
        if (attempt === this.maxRetries) {
          console.warn(
            `[commentary] Batch failed for ${batch.length} balls (seqs ${batch.map((b) => b.ball.seq).join(',')}): ${msg}`,
          );
        } else {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        }
      }
    }

    return valid;
  }

  /**
   * Single-ball convenience helper (wraps batch of 1) kept compatible with tests.
   */
  async generateForBall(
    ball: SerializedBall,
    scoreboard: MatchScoreboard,
  ): Promise<{ text: string; source: 'AI' | 'FALLBACK' }> {
    const batchResult = await this.generateForBatch([
      { ball, facts: buildBallFacts(ball, scoreboard) },
    ]);
    const aiText = batchResult.get(ball.seq);
    if (aiText) {
      return { text: aiText, source: 'AI' };
    }
    return { text: buildFallbackCommentary(ball), source: 'FALLBACK' };
  }

  private async persistAndEmit(
    matchId: string,
    seq: number,
    text: string,
    source: 'AI' | 'FALLBACK',
    countStats: boolean,
  ): Promise<void> {
    try {
      await this.db.ball.update({
        where: { matchId_seq: { matchId, seq } },
        data: {
          commentaryText: text,
          commentarySource: source,
          commentaryUpdatedAt: new Date(),
        },
      });

      if (countStats) {
        if (source === 'AI') this.stats.aiGeneratedCount += 1;
        else this.stats.fallbackCount += 1;
      }

      this.onCommentaryReady?.({
        matchId,
        seq,
        commentaryText: text,
        commentarySource: source,
      });
    } catch (err) {
      console.error(`[commentary] Failed to persist ${source} commentary for seq ${seq}:`, err);
    }
  }
}
