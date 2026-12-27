import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { fetchMyPredictions } from '@/lib/api';
import type { UserPredictionSummary } from '@/types/prediction';

export function PredictionsHistoryPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [summary, setSummary] = useState<UserPredictionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchMyPredictions('demo');
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load prediction history.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadHistory();
    }
  }, [authLoading, loadHistory]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-6 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-accent" aria-hidden="true" />
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white">
                My Predictions
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Track your predicted over buckets, accuracy, and points across demo match cycles.
            </p>
          </div>
          {user && (
            <Button variant="secondary" onClick={() => void loadHistory()} disabled={isLoading}>
              <RefreshCw className={isLoading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
              Refresh
            </Button>
          )}
        </section>

        {!authLoading && !user && (
          <Card className="space-y-3 py-10 text-center">
            <p className="text-sm text-muted-foreground">
              Log in to view your prediction history and accuracy stats.
            </p>
            <div className="flex justify-center gap-2">
              <Link
                to="/login"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-lg border border-border bg-slate-800 px-4 py-2 text-sm font-medium text-foreground hover:bg-slate-700"
              >
                Sign up
              </Link>
            </div>
          </Card>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
            {error}
          </div>
        )}

        {user && summary && (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              <Card className="space-y-1 p-4">
                <p className="text-xs text-muted-foreground">Total Points</p>
                <p className="text-2xl font-bold text-primary">{summary.totalPoints}</p>
              </Card>
              <Card className="space-y-1 p-4">
                <p className="text-xs text-muted-foreground">Accuracy</p>
                <p className="text-2xl font-bold text-accent">{summary.accuracy.toFixed(1)}%</p>
              </Card>
              <Card className="space-y-1 p-4">
                <p className="text-xs text-muted-foreground">Exact / Adjacent</p>
                <p className="text-2xl font-bold text-foreground">
                  {summary.exactHits} / {summary.adjacentHits}
                </p>
              </Card>
              <Card className="space-y-1 p-4">
                <p className="text-xs text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold text-foreground">{summary.pendingPredictions}</p>
              </Card>
            </div>

            <Card className="overflow-hidden p-0">
              {summary.predictions.length === 0 ? (
                <p className="p-10 text-center text-sm text-muted-foreground">
                  You haven&apos;t submitted any predictions yet. Head to the{' '}
                  <Link to="/" className="font-medium text-accent hover:underline">
                    Match Centre
                  </Link>{' '}
                  to start predicting!
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-background/60 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Cycle</th>
                        <th className="px-4 py-3 font-medium">Innings / Over</th>
                        <th className="px-4 py-3 font-medium">Predicted</th>
                        <th className="px-4 py-3 font-medium">Actual Runs</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {summary.predictions.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 text-muted-foreground">#{p.cycleNumber}</td>
                          <td className="px-4 py-3 font-medium text-foreground">
                            Inn {p.innings} · Over {p.over}
                          </td>
                          <td className="px-4 py-3 font-semibold text-accent">{p.bucket}</td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {p.actualOverRuns !== null
                              ? `${p.actualOverRuns} (${p.actualBucket})`
                              : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={p.status === 'SCORED' ? 'success' : 'info'}>
                              {p.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-primary">
                            {p.pointsAwarded !== null ? `+${p.pointsAwarded}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
