import { Sparkles } from 'lucide-react';
import { DeliveryBall } from '@/components/cricket/DeliveryBall';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { SerializedBall } from '@/types/match';

function describeBallEvent(ball: SerializedBall): string {
  if (ball.commentaryText) return ball.commentaryText;
  if (ball.isWicket) {
    return `WICKET! ${ball.dismissedPlayerName ?? ball.strikerName} is ${ball.wicketType?.replace('_', ' ') ?? 'out'} off ${ball.bowlerName}.`;
  }
  if (ball.extraType === 'WIDE') {
    return `Wide ball bowled by ${ball.bowlerName}. ${ball.totalRuns} extra run.`;
  }
  if (ball.extraType === 'NO_BALL') {
    return ball.runsBat > 0
      ? `No-ball by ${ball.bowlerName}! ${ball.strikerName} scores ${ball.runsBat} off the bat.`
      : `No-ball by ${ball.bowlerName}. 1 extra run awarded.`;
  }
  if (ball.totalRuns === 0) {
    return `Dot ball — ${ball.bowlerName} keeps ${ball.strikerName} quiet.`;
  }
  if (ball.totalRuns === 4) {
    return `FOUR! ${ball.strikerName} finds the boundary off ${ball.bowlerName}.`;
  }
  if (ball.totalRuns === 6) {
    return `SIX! ${ball.strikerName} clears the ropes off ${ball.bowlerName}.`;
  }
  return `${ball.strikerName} takes ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} off ${ball.bowlerName}.`;
}

function rowAccentClass(ball: SerializedBall): string {
  if (ball.isWicket) return 'border-l-4 border-l-[#EF4444] bg-[#EF4444]/10';
  if (ball.totalRuns === 6) return 'border-l-4 border-l-[#F5C451] bg-[#F5C451]/10';
  if (ball.totalRuns === 4) return 'border-l-4 border-l-[#0EA5E9] bg-[#0EA5E9]/10';
  return 'border-l-4 border-l-transparent';
}

export function CommentaryTimeline({
  balls,
  currentCycleId,
}: {
  balls: SerializedBall[];
  currentCycleId?: string;
}) {
  const cycleBalls = currentCycleId
    ? balls.filter((b) => b.matchCycleId === currentCycleId)
    : balls;
  const ordered = [...cycleBalls].reverse().slice(0, 60);
  const latest = ordered[0] ?? null;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3 sm:px-5">
        <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
          Ball-by-Ball Commentary
        </h2>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {ordered.length} latest balls
        </span>
      </div>

      {/* Latest delivery highlight */}
      {latest && (
        <div className={`flex min-w-0 items-start gap-3 border-b border-border px-3.5 py-3 sm:items-center sm:px-5 ${rowAccentClass(latest)}`}>
          <DeliveryBall
            label={latest.displayLabel}
            isWicket={latest.isWicket}
            totalRuns={latest.totalRuns}
            extraType={latest.extraType}
            size="lg"
            animate
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-gold">
                Latest Ball • {latest.overDisplay}
              </span>
              {latest.commentarySource === 'AI' && (
                <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  AI
                </Badge>
              )}
              {latest.commentarySource === 'FALLBACK' && (
                <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                  Auto
                </Badge>
              )}
            </div>
            <p className="mt-0.5 break-words text-sm font-semibold text-white">{describeBallEvent(latest)}</p>
          </div>
        </div>
      )}

      {ordered.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">
          No deliveries recorded yet. Live balls will appear here automatically.
        </p>
      ) : (
        <ul className="divide-y divide-border/70">
          {ordered.slice(1).map((ball) => (
            <li
              key={ball.seq}
              className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface/40 sm:px-5 ${rowAccentClass(ball)}`}
            >
              <div className="flex w-12 shrink-0 flex-col items-center gap-1 pt-0.5">
                <span className="font-score text-sm font-bold text-slate-300">
                  {ball.overDisplay}
                </span>
                <DeliveryBall
                  label={ball.displayLabel}
                  isWicket={ball.isWicket}
                  totalRuns={ball.totalRuns}
                  extraType={ball.extraType}
                  size="sm"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-xs font-semibold text-slate-300">
                    {ball.bowlerName} <span className="text-muted-foreground">to</span> {ball.strikerName}
                  </p>
                  <time className="shrink-0 whitespace-nowrap text-[10px] text-muted-foreground tabular-nums">
                    {new Date(ball.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>

                <p className="break-words text-sm leading-snug text-foreground">{describeBallEvent(ball)}</p>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span>Innings {ball.inningsNumber} • Over {ball.overNumber}</span>
                  {ball.commentarySource === 'AI' && (
                    <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      AI Commentary
                    </Badge>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
