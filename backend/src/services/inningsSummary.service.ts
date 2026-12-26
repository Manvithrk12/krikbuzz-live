import type { PrismaClient } from '@prisma/client';
import type { InningsSummaryView, MatchScoreboard } from '../types/match.js';
import { areNumericClaimsGrounded } from '../utils/aiGrounding.js';
import type { AiProviderClient } from './aiProvider.service.js';

export interface InningsSummaryRecord {
  id: string;
  matchCycleId: string;
  inningsNumber: number;
  teamName: string;
  highlights: string[];
  source: 'AI' | 'FALLBACK';
  createdAt: string;
}

export function buildDeterministicHighlights(inn: InningsSummaryView): string[] {
  const topBatter = [...inn.battingStats].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inn.bowlingStats].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  )[0];

  const h1 = `${inn.battingTeam.name} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs (CRR ${inn.currentRunRate.toFixed(2)}, Extras: ${inn.extras}).`;
  const h2 = topBatter
    ? `Top batter: ${topBatter.name} scored ${topBatter.runs} (${topBatter.balls} balls, ${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    : 'No individual batting highlights were recorded.';
  const h3 = topBowler
    ? `Top bowler: ${topBowler.name} finished with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`
    : 'No individual bowling highlights were recorded.';

  return [h1, h2, h3];
}

export class InningsSummaryService {
  constructor(
    private readonly db: PrismaClient,
    private readonly aiClient: AiProviderClient,
    private readonly onSummaryReady?: (matchId: string, summary: InningsSummaryRecord) => void,
    private readonly model?: string,
  ) {}

  async generateAndSave(
    scoreboard: MatchScoreboard,
    inningsNumber: number,
  ): Promise<InningsSummaryRecord | null> {
    const inn = scoreboard.innings.find((i) => i.inningsNumber === inningsNumber);
    if (!inn) return null;

    const inningsRow = await this.db.innings.findUnique({
      where: {
        matchCycleId_inningsNumber: {
          matchCycleId: scoreboard.matchCycleId,
          inningsNumber,
        },
      },
      select: { id: true },
    });
    if (!inningsRow) return null;

    const existing = await this.db.inningsSummary.findUnique({
      where: { inningsId: inningsRow.id },
    });
    if (existing) {
      return {
        id: existing.id,
        matchCycleId: existing.matchCycleId,
        inningsNumber,
        teamName: inn.battingTeam.name,
        highlights: Array.isArray(existing.highlights) ? (existing.highlights as string[]) : [],
        source: existing.source,
        createdAt: existing.createdAt.toISOString(),
      };
    }

    const fallbackHighlights = buildDeterministicHighlights(inn);
    let highlights = fallbackHighlights;
    let source: 'AI' | 'FALLBACK' = 'FALLBACK';

    if (this.aiClient.isConfigured) {
      const factsText = fallbackHighlights.join(' ');
      try {
        const raw = await this.aiClient.generateText({
          systemPrompt:
            'Rewrite these verified cricket innings facts into exactly 3 concise bullet highlights as a JSON array of 3 strings. Never invent numbers or names.',
          userPrompt: `<facts>${factsText}</facts>`,
          temperature: 0.2,
          maxTokens: 380,
          priority: 'low',
          model: this.model,
          workload: 'summary',
        });
        const match = raw.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]) as unknown;
          if (
            Array.isArray(parsed) &&
            parsed.length === 3 &&
            parsed.every((item) => typeof item === 'string' && areNumericClaimsGrounded(item, factsText))
          ) {
            highlights = parsed as string[];
            source = 'AI';
          }
        }
      } catch {
        // Use deterministic verified highlights
      }
    }

    const saved = await this.db.inningsSummary.create({
      data: {
        matchCycleId: scoreboard.matchCycleId,
        inningsId: inningsRow.id,
        highlights,
        source,
      },
    });

    const record: InningsSummaryRecord = {
      id: saved.id,
      matchCycleId: saved.matchCycleId,
      inningsNumber,
      teamName: inn.battingTeam.name,
      highlights,
      source: saved.source,
      createdAt: saved.createdAt.toISOString(),
    };

    this.onSummaryReady?.(scoreboard.id, record);
    return record;
  }

  async listSummaries(matchId: string): Promise<InningsSummaryRecord[]> {
    const cycle = await this.db.matchCycle.findFirst({
      where: { matchId },
      orderBy: { cycleNumber: 'desc' },
      select: { id: true },
    });
    if (!cycle) return [];

    const rows = await this.db.inningsSummary.findMany({
      where: { matchCycleId: cycle.id },
      orderBy: { createdAt: 'asc' },
      include: {
        innings: {
          include: { battingTeam: { select: { name: true } } },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      matchCycleId: row.matchCycleId,
      inningsNumber: row.innings.inningsNumber,
      teamName: row.innings.battingTeam.name,
      highlights: Array.isArray(row.highlights) ? (row.highlights as string[]) : [],
      source: row.source,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
