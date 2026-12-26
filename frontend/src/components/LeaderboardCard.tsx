import { Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PlayerAvatar } from '@/components/brand/TeamIdentity';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import type { LeaderboardEntry } from '@/types/prediction';

function rankBadgeStyle(rank: number): string {
  if (rank === 1) return 'bg-gold/20 text-gold ring-1 ring-gold/50';
  if (rank === 2) return 'bg-slate-300/15 text-slate-200 ring-1 ring-slate-300/40';
  if (rank === 3) return 'bg-amber-700/25 text-amber-400 ring-1 ring-amber-600/40';
  return 'bg-surface text-muted-foreground';
}

export function LeaderboardCard({ entries }: { entries: LeaderboardEntry[] }) {
  const { user } = useAuth();
  const topFive = entries.slice(0, 5);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-gold" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
            Top Predictors
          </h2>
        </div>
        <Link to="/leaderboard" className="text-xs font-bold text-accent hover:underline">
          View all
        </Link>
      </div>

      <div className="p-4">
        {topFive.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No predictions scored yet. Predict the next over to take #1!
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {topFive.map((entry) => {
              const isMe = user?.id === entry.userId;
              return (
                <li
                  key={entry.userId}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all ${
                    isMe ? 'border-gold/50 bg-gold/10' : 'border-border/70 bg-[#0A1320]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${rankBadgeStyle(entry.rank)}`}
                    >
                      {entry.rank}
                    </span>
                    <PlayerAvatar name={entry.name} size="sm" active={entry.rank === 1} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {entry.name}
                        {isMe && <span className="ml-1 text-[10px] text-gold">(You)</span>}
                      </p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {entry.exactHits} exact • {entry.accuracy.toFixed(0)}% acc
                      </p>
                    </div>
                  </div>
                  <span className="font-score shrink-0 text-xl font-extrabold text-primary">
                    {entry.totalPoints}
                    <span className="ml-0.5 font-sans text-[10px] font-semibold text-muted-foreground">
                      PTS
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
