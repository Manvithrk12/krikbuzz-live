import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  StepForward,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { extractApiError, fetchMatchById, simulateMatchAction } from '@/lib/api';
import type { MatchScoreboard } from '@/types/match';

export function AdminPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isActing, setIsActing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadScoreboard = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchMatchById('demo');
      setScoreboard(data);
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Unable to load match status.') });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      void loadScoreboard();
    }
  }, [authLoading, loadScoreboard]);

  const runAction = async (
    action: 'step' | 'start' | 'stop' | 'reset',
    count?: number,
  ) => {
    setFeedback(null);
    setIsActing(true);
    try {
      const res = await simulateMatchAction('demo', { action, count });
      setScoreboard(res.scoreboard);
      setConfirmReset(false);
      if (action === 'step') {
        setFeedback({
          type: 'success',
          text: `Generated ${res.generatedBalls.length} delivery${res.generatedBalls.length === 1 ? '' : 'ies'} (latest seq #${res.scoreboard.lastSeq}).`,
        });
      } else if (action === 'start') {
        setFeedback({ type: 'success', text: 'Continuous simulator started.' });
      } else if (action === 'stop') {
        setFeedback({ type: 'success', text: 'Continuous simulator paused.' });
      } else {
        setFeedback({
          type: 'success',
          text: `Started match cycle #${res.scoreboard.currentCycleNumber} (lastSeq preserved at #${res.scoreboard.lastSeq}).`,
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Action failed.') });
    } finally {
      setIsActing(false);
    }
  };

  const activeInnings = scoreboard?.innings.find(
    (inn) => inn.inningsNumber === scoreboard.currentInningsNumber,
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-6 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-accent" aria-hidden="true" />
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white">
                Admin Dashboard
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Control the live <code className="text-foreground">demo</code> match simulator and inspect live state.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin/system"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs font-bold text-gold transition-colors hover:bg-gold/20"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                System Diagnostics
              </Link>
            )}
            <Button variant="secondary" onClick={() => void loadScoreboard()} disabled={isLoading}>
              <RefreshCw className={isLoading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </section>

        {!authLoading && !user && (
          <Card className="space-y-3 py-10 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
            <p className="text-base font-medium">Administrator Sign-In Required</p>
            <p className="text-sm text-muted-foreground">
              Log in with an administrator account to control the live match simulator.
            </p>
            <Link
              to="/login"
              className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Log in
            </Link>
          </Card>
        )}

        {!authLoading && user && user.role !== 'ADMIN' && (
          <Card className="space-y-3 border-danger/30 py-10 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
            <p className="text-base font-medium text-danger">403 – Admin Access Required</p>
            <p className="text-sm text-muted-foreground">
              You are signed in as <strong>{user.name}</strong> ({user.role}). Only administrators can access simulator controls.
            </p>
            <Link
              to="/"
              className="inline-flex rounded-lg border border-border bg-slate-800 px-4 py-2 text-sm font-medium text-foreground hover:bg-slate-700"
            >
              Return to Match Centre
            </Link>
          </Card>
        )}

        {user?.role === 'ADMIN' && (
          <>
            {feedback && (
              <div
                role="alert"
                className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                  feedback.type === 'success'
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-danger/40 bg-danger/10 text-danger'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {isLoading && !scoreboard ? (
              <Card className="animate-pulse space-y-4">
                <div className="h-8 w-48 rounded bg-slate-800" />
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="h-16 rounded bg-slate-800/80" />
                  <div className="h-16 rounded bg-slate-800/80" />
                  <div className="h-16 rounded bg-slate-800/80" />
                  <div className="h-16 rounded bg-slate-800/80" />
                </div>
              </Card>
            ) : (
              scoreboard && (
                <>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Card className="space-y-1 p-4">
                      <p className="text-xs text-muted-foreground">Simulator</p>
                      <Badge variant={scoreboard.simulatorRunning ? 'success' : 'neutral'}>
                        {scoreboard.simulatorRunning ? 'Running' : 'Paused'}
                      </Badge>
                    </Card>
                    <Card className="space-y-1 p-4">
                      <p className="text-xs text-muted-foreground">Live Score</p>
                      <p className="text-xl font-bold text-foreground">
                        {activeInnings
                          ? `${activeInnings.battingTeam.shortName} ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs})`
                          : '—'}
                      </p>
                    </Card>
                    <Card className="space-y-1 p-4">
                      <p className="text-xs text-muted-foreground">Match Cycle</p>
                      <p className="text-xl font-bold text-accent">#{scoreboard.currentCycleNumber}</p>
                    </Card>
                    <Card className="space-y-1 p-4">
                      <p className="text-xs text-muted-foreground">Last Sequence</p>
                      <p className="font-mono text-xl font-bold text-primary">#{scoreboard.lastSeq}</p>
                    </Card>
                  </div>

                  <Card className="space-y-4">
                    <h2 className="text-base font-semibold text-foreground">Simulator Controls</h2>
                    <div className="flex flex-wrap gap-3">
                      {scoreboard.simulatorRunning ? (
                        <Button
                          variant="secondary"
                          disabled={isActing}
                          onClick={() => void runAction('stop')}
                        >
                          <Pause className="h-4 w-4" aria-hidden="true" />
                          Pause Simulator
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          disabled={isActing}
                          onClick={() => void runAction('start')}
                        >
                          <Play className="h-4 w-4" aria-hidden="true" />
                          Start Simulator
                        </Button>
                      )}

                      <Button
                        variant="secondary"
                        disabled={isActing}
                        onClick={() => void runAction('step', 1)}
                      >
                        <StepForward className="h-4 w-4" aria-hidden="true" />
                        Step +1 Ball
                      </Button>

                      <Button
                        variant="secondary"
                        disabled={isActing}
                        onClick={() => void runAction('step', 6)}
                      >
                        <FastForward className="h-4 w-4" aria-hidden="true" />
                        Step +6 Balls (Over)
                      </Button>

                      {!confirmReset ? (
                        <Button
                          variant="ghost"
                          disabled={isActing}
                          onClick={() => setConfirmReset(true)}
                          className="border border-danger/30 text-danger hover:bg-danger/10"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          Reset Cycle
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-1.5">
                          <span className="text-xs text-danger">Start a new match cycle?</span>
                          <Button
                            variant="secondary"
                            disabled={isActing}
                            onClick={() => void runAction('reset')}
                            className="border-danger/50 px-2.5 py-1 text-xs text-danger"
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={isActing}
                            onClick={() => setConfirmReset(false)}
                            className="px-2 py-1 text-xs"
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Resetting starts a new <code className="text-foreground">MatchCycle</code> while keeping <code className="text-foreground">matchId=&quot;demo&quot;</code> and monotonically increasing sequence numbers.
                    </p>
                  </Card>
                </>
              )
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
