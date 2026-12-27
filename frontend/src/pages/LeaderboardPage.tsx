import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { PlayerAvatar } from '@/components/brand/TeamIdentity';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { fetchLeaderboard } from '@/lib/api';
import type { LeaderboardEntry } from '@/types/prediction';

export function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLeaderboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchLeaderboard('demo');
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const podium = entries.slice(0, 3);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-3 py-6 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/25 bg-gradient-to-r from-[#142131] via-[#101C2B] to-[#1A160B] p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gold/15 text-gold ring-1 ring-gold/40">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-4xl">
                Predictor Leaderboard
              </h1>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Earn 10 points for exact over ranges and 3 for adjacent calls. Free fan competition.
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => void loadLeaderboard()} disabled={isLoading}>
            <RefreshCw className={isLoading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
            Refresh
          </Button>
        </section>

        {error && (
          <div role="alert" className="rounded-xl border border-danger/45 bg-danger/10 p-4 text-sm text-[#FCA5A5]">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-44 animate-pulse rounded-2xl bg-card" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <Card className="p-12 text-center text-sm text-muted-foreground">
            No fan predictions scored yet. Head to the Live Match Centre and predict the next over!
          </Card>
        ) : (
          <>
            <section aria-label="Top three predictors" className="grid gap-4 sm:grid-cols-3">
              {podium.map((entry) => {
                const isMe = user?.id === entry.userId;
                const accent =
                  entry.rank === 1
                    ? 'border-gold/55 bg-gradient-to-b from-gold/15 to-card'
                    : entry.rank === 2
                      ? 'border-slate-300/40 bg-gradient-to-b from-slate-300/10 to-card'
                      : 'border-amber-700/50 bg-gradient-to-b from-amber-700/15 to-card';
                const labelColor =
                  entry.rank === 1
                    ? 'text-gold'
                    : entry.rank === 2
                      ? 'text-slate-200'
                      : 'text-amber-400';

                return (
                  <Card
                    key={entry.userId}
                    className={`flex flex-col items-center gap-3 p-5 text-center ${accent} ${isMe ? 'ring-2 ring-gold' : ''}`}
                  >
                    <span className={`font-display text-2xl font-extrabold uppercase ${labelColor}`}>
                      #{entry.rank}
                    </span>
                    <PlayerAvatar name={entry.name} size="lg" active={entry.rank === 1} />
                    <div>
                      <p className="font-bold text-white">
                        {entry.name}
                        {isMe && <span className="ml-1 text-xs text-gold">(You)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {entry.exactHits} exact • {entry.accuracy.toFixed(1)}% accuracy
                      </p>
                    </div>
                    <p className="font-score text-4xl font-extrabold text-primary">
                      {entry.totalPoints}{' '}
                      <span className="font-sans text-xs font-semibold uppercase text-muted-foreground">
                        pts
                      </span>
                    </p>
                  </Card>
                );
              })}
            </section>

            <Card className="overflow-hidden p-0">
              <div className="sport-scroll overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-[#0C1624] text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Rank</th>
                      <th className="px-4 py-3 font-semibold">Fan</th>
                      <th className="px-4 py-3 text-right font-semibold">Points</th>
                      <th className="px-4 py-3 text-right font-semibold">Played</th>
                      <th className="px-4 py-3 text-right font-semibold">Exact</th>
                      <th className="px-4 py-3 text-right font-semibold">Adjacent</th>
                      <th className="px-4 py-3 text-right font-semibold">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70 tabular-nums">
                    {entries.map((entry) => {
                      const isMe = user?.id === entry.userId;
                      return (
                        <tr
                          key={entry.userId}
                          className={isMe ? 'bg-gold/10' : 'hover:bg-surface/40'}
                        >
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                entry.rank === 1
                                  ? 'gold'
                                  : entry.rank === 2
                                    ? 'info'
                                    : 'neutral'
                              }
                            >
                              #{entry.rank}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <PlayerAvatar name={entry.name} size="sm" active={entry.rank === 1} />
                              <span className="font-semibold text-white">
                                {entry.name}
                                {isMe && <span className="ml-1.5 text-xs text-gold">(You)</span>}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-score text-xl font-bold text-primary">
                            {entry.totalPoints}
                          </td>
                          <td className="px-4 py-3 text-right text-muted-foreground">
                            {entry.scoredPredictions}/{entry.totalPredictions}
                          </td>
                          <td className="px-4 py-3 text-right text-white">{entry.exactHits}</td>
                          <td className="px-4 py-3 text-right text-accent">{entry.adjacentHits}</td>
                          <td className="px-4 py-3 text-right text-muted-foreground">
                            {entry.accuracy.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
