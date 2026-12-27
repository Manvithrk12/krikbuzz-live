import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  MessageCircle,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PlayerAvatar, TeamFlag } from '@/components/brand/TeamIdentity';
import { DeliveryBall } from '@/components/cricket/DeliveryBall';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { PredictionPanel } from '@/components/PredictionPanel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { useMatchStream, type StreamConnectionState } from '@/hooks/useMatchStream';
import { fetchMyPredictions } from '@/lib/api';
import { getTeamTheme } from '@/lib/cricket';
import type { UserPredictionSummary } from '@/types/prediction';

function StreamStatusBadge({
  state,
  attempt,
}: {
  state: StreamConnectionState;
  attempt: number;
}) {
  if (state === 'live') {
    return (
      <Badge variant="live">
        <span className="h-2 w-2 rounded-full bg-primary animate-live-ring" aria-hidden="true" />
        Live Stream
      </Badge>
    );
  }
  if (state === 'replaying') {
    return (
      <Badge variant="gold">
        <Activity className="h-3 w-3 animate-pulse" aria-hidden="true" />
        Catching Up
      </Badge>
    );
  }
  if (state === 'connecting' || state === 'reconnecting') {
    return (
      <Badge variant="info">
        <Wifi className="h-3 w-3 animate-pulse" aria-hidden="true" />
        {state === 'reconnecting' ? `Reconnecting (${attempt})` : 'Connecting'}
      </Badge>
    );
  }
  return (
    <Badge variant="danger">
      <WifiOff className="h-3 w-3" aria-hidden="true" />
      Offline
    </Badge>
  );
}

export function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const {
    scoreboard,
    balls,
    leaderboard,
    summaries,
    connectionState,
    errorMessage,
    reconnectAttempt,
    manualReconnect,
  } = useMatchStream('demo');

  const [mySummary, setMySummary] = useState<UserPredictionSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setMySummary(null);
      return;
    }
    let cancelled = false;
    setSummaryLoading(true);
    fetchMyPredictions('demo')
      .then((data) => {
        if (!cancelled) setMySummary(data);
      })
      .catch(() => {
        if (!cancelled) setMySummary(null);
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, scoreboard?.currentOverNumber]);

  const activeInnings = scoreboard?.innings.find(
    (inn) => inn.inningsNumber === scoreboard.currentInningsNumber,
  );
  const battingTheme = getTeamTheme(activeInnings?.battingTeam.code);

  const totalBallsInInnings = (scoreboard?.oversPerInnings ?? 20) * 6;
  const progressPct = activeInnings
    ? Math.min(100, Math.round((activeInnings.legalBalls / totalBallsInInnings) * 100))
    : 0;

  // Latest real AI-generated commentary lines from the current match cycle
  const aiInsights = useMemo(() => {
    const cycleBalls = scoreboard?.matchCycleId
      ? balls.filter((b) => b.matchCycleId === scoreboard.matchCycleId)
      : balls;
    const withCommentary = cycleBalls.filter((b) => Boolean(b.commentaryText));
    const aiOnly = withCommentary.filter((b) => b.commentarySource === 'AI');
    const sourceList = aiOnly.length > 0 ? aiOnly : withCommentary;
    return sourceList.slice(-3).reverse();
  }, [balls, scoreboard?.matchCycleId]);

  const myLeaderboardEntry = useMemo(
    () => (user ? leaderboard.find((entry) => entry.userId === user.id) ?? null : null),
    [leaderboard, user],
  );

  const topThree = leaderboard.slice(0, 3);
  const latestDeliveries = scoreboard?.recentDeliveries.slice(-10) ?? [];

  const quickActions = [
    {
      to: '/',
      label: 'Live Match Centre',
      desc: 'Full ball-by-ball broadcast feed',
      icon: Radio,
      accent: 'text-primary bg-primary/15 border-primary/30',
    },
    {
      to: '/#scorecard',
      label: 'Scorecard',
      desc: 'Batting, bowling & fall of wickets',
      icon: BarChart3,
      accent: 'text-accent bg-accent/15 border-accent/30',
    },
    {
      to: '/predictions',
      label: 'My Predictions',
      desc: 'History, points & accuracy stats',
      icon: Target,
      accent: 'text-gold bg-gold/15 border-gold/30',
    },
    {
      to: '/#fan-zone',
      label: 'Fan Zone Chat',
      desc: 'Moderated live fan reactions',
      icon: MessageCircle,
      accent: 'text-[#60A5FA] bg-[#2563EB]/15 border-[#2563EB]/30',
    },
    {
      to: '/#ask',
      label: 'Ask the Match',
      desc: 'AI analyst grounded in live stats',
      icon: Sparkles,
      accent: 'text-primary bg-primary/15 border-primary/30',
    },
    {
      to: '/leaderboard',
      label: 'Leaderboard',
      desc: 'Full rankings & top predictors',
      icon: Trophy,
      accent: 'text-gold bg-gold/15 border-gold/30',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar connectionState={connectionState} />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-6 sm:px-6">
        {/* Personalized Welcome Header */}
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold" className="uppercase tracking-widest">
                Simulated Live Demo
              </Badge>
              <StreamStatusBadge state={connectionState} attempt={reconnectAttempt} />
            </div>
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-4xl">
              {authLoading
                ? 'Match Centre Dashboard'
                : user
                  ? `Welcome back, ${user.name}`
                  : 'Match Centre Dashboard'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {user
                ? 'Your live match snapshot, AI insights, upcoming over prediction, and rankings.'
                : 'Follow the live simulated IND vs AUS T20 clash, read AI insights, and join the fan leaderboard.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(connectionState === 'reconnecting' || connectionState === 'offline') && (
              <Button variant="secondary" onClick={manualReconnect} className="px-3 py-1.5 text-xs">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reconnect
              </Button>
            )}
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin/system"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-bold text-gold transition-colors hover:bg-gold/20"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                System Diagnostics
              </Link>
            )}
            {!authLoading && !user && (
              <Link
                to="/signup"
                className="inline-flex items-center gap-1.5 rounded-lg bg-pitch px-4 py-2 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#15803D]"
              >
                Join Fan Zone
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/45 bg-danger/10 px-4 py-3 text-sm text-[#FCA5A5]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <Button variant="secondary" onClick={manualReconnect} className="px-3 py-1 text-xs">
              Retry
            </Button>
          </div>
        )}

        {/* Live Match Banner */}
        {!scoreboard || !activeInnings ? (
          <Card className="animate-pulse space-y-4 rounded-2xl p-5 sm:p-6">
            <div className="h-6 w-full max-w-[12rem] rounded bg-surface" />
            <div className="h-14 w-full max-w-[18rem] rounded bg-surface" />
            <div className="h-3 w-full rounded bg-surface" />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="h-16 rounded-xl bg-surface" />
              <div className="h-16 rounded-xl bg-surface" />
              <div className="h-16 rounded-xl bg-surface" />
            </div>
          </Card>
        ) : (
          <section
            aria-label="Live simulated match banner"
            className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/40"
          >
            <img
              src="/images/scoreboard-bg.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-20"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#080F19]/95 via-[#0F1B2C]/85 to-[#080F19]/90"
            />
            <div className={`relative h-1.5 w-full bg-gradient-to-r ${battingTheme.accentBar}`} />

            <div className="relative space-y-5 p-5 sm:p-6">
              {/* Top matchup row */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <TeamFlag code={scoreboard.teamA.code} size="md" />
                    <span className="font-display text-2xl font-bold text-white">
                      {scoreboard.teamA.shortName}
                    </span>
                  </div>
                  <span className="text-xs font-bold uppercase text-muted-foreground">vs</span>
                  <div className="flex items-center gap-2">
                    <TeamFlag code={scoreboard.teamB.code} size="md" />
                    <span className="font-display text-2xl font-bold text-white">
                      {scoreboard.teamB.shortName}
                    </span>
                  </div>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    • {scoreboard.format} • {scoreboard.venue}
                  </span>
                </div>

                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-gold-foreground transition-colors hover:bg-[#FBD36A]"
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Watch Live Match
                </Link>
              </div>

              {/* Score + Run rates */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className={`text-xs font-bold uppercase tracking-wider ${battingTheme.text}`}>
                    {activeInnings.battingTeam.name} Batting • Innings {activeInnings.inningsNumber}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="font-score text-5xl font-extrabold leading-none text-white sm:text-6xl tabular-nums">
                      {activeInnings.runs}/{activeInnings.wickets}
                    </p>
                    <p className="font-score text-2xl font-bold text-muted-foreground tabular-nums">
                      ({activeInnings.overs} / {scoreboard.oversPerInnings} OV)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-right tabular-nums">
                  <div className="rounded-xl border border-border bg-[#080F19]/80 px-3.5 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      CRR
                    </p>
                    <p className="font-score text-2xl font-bold text-white">
                      {activeInnings.currentRunRate.toFixed(2)}
                    </p>
                  </div>
                  {activeInnings.requiredRunRate !== null && (
                    <div className="rounded-xl border border-gold/30 bg-[#080F19]/80 px-3.5 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gold">
                        RRR
                      </p>
                      <p className="font-score text-2xl font-bold text-gold">
                        {activeInnings.requiredRunRate.toFixed(2)}
                      </p>
                    </div>
                  )}
                  {activeInnings.targetRuns !== null && (
                    <div className="rounded-xl border border-border bg-[#080F19]/80 px-3.5 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Target
                      </p>
                      <p className="font-score text-2xl font-bold text-accent">
                        {activeInnings.targetRuns}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Match Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    Innings {activeInnings.inningsNumber} Progress • {activeInnings.legalBalls} /{' '}
                    {totalBallsInInnings} legal balls
                  </span>
                  <span className="font-semibold text-white">{progressPct}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Innings ${activeInnings.inningsNumber} progress`}
                  className="h-2 w-full overflow-hidden rounded-full bg-[#080F19]"
                >
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${battingTheme.accentBar} transition-all duration-500`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {scoreboard.resultText && (
                  <p className="text-xs font-semibold text-primary">{scoreboard.resultText}</p>
                )}
              </div>

              {/* Current Batters & Bowler */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-primary/30 bg-[#080F19]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      Striker *
                    </span>
                    {scoreboard.striker && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        SR {scoreboard.striker.strikeRate.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    {scoreboard.striker ? scoreboard.striker.name : '—'}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {scoreboard.striker
                      ? `${scoreboard.striker.runs} (${scoreboard.striker.balls}) • ${scoreboard.striker.fours}×4 ${scoreboard.striker.sixes}×6`
                      : 'Waiting for delivery'}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-[#080F19]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Non-Striker
                    </span>
                    {scoreboard.nonStriker && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        SR {scoreboard.nonStriker.strikeRate.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    {scoreboard.nonStriker ? scoreboard.nonStriker.name : '—'}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {scoreboard.nonStriker
                      ? `${scoreboard.nonStriker.runs} (${scoreboard.nonStriker.balls}) • ${scoreboard.nonStriker.fours}×4 ${scoreboard.nonStriker.sixes}×6`
                      : 'Waiting for delivery'}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-[#080F19]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                      Current Bowler
                    </span>
                    {scoreboard.currentBowler && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        Econ {scoreboard.currentBowler.economy.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    {scoreboard.currentBowler ? scoreboard.currentBowler.name : '—'}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {scoreboard.currentBowler
                      ? `${scoreboard.currentBowler.wickets}/${scoreboard.currentBowler.runsConceded} (${scoreboard.currentBowler.overs} ov)`
                      : 'Waiting for delivery'}
                  </p>
                </div>
              </div>

              {/* Recent Deliveries */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3.5">
                <div className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto">
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Recent
                  </span>
                  {latestDeliveries.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No deliveries yet</span>
                  ) : (
                    latestDeliveries.map((ball) => (
                      <DeliveryBall
                        key={ball.seq}
                        label={ball.displayLabel}
                        isWicket={ball.isWicket}
                        totalRuns={ball.totalRuns}
                        extraType={ball.extraType}
                        size="sm"
                      />
                    ))
                  )}
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">
                  Simulated T20 Demo • Updates live
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Main Dashboard Columns */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: AI Insights + Prediction Card + Quick Access */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            {/* Latest AI-Generated Match Insights */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-accent" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                    Latest AI Match Insights
                  </h2>
                </div>
                <Link
                  to="/#ask"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                >
                  Ask the Match
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {aiInsights.length === 0 ? (
                <p className="rounded-xl border border-border bg-[#0A1320] p-4 text-sm text-muted-foreground">
                  Live commentary insights will appear here as deliveries are bowled.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {aiInsights.map((ball) => (
                    <li
                      key={ball.seq}
                      className="flex items-start gap-3 rounded-xl border border-border bg-[#0A1320] p-3.5"
                    >
                      <DeliveryBall
                        label={ball.displayLabel}
                        isWicket={ball.isWicket}
                        totalRuns={ball.totalRuns}
                        extraType={ball.extraType}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {ball.overDisplay}
                          </span>
                          <span className="text-xs font-semibold text-white">
                            {ball.bowlerName} to {ball.strikerName}
                          </span>
                          <Badge variant={ball.commentarySource === 'AI' ? 'info' : 'neutral'}>
                            {ball.commentarySource === 'AI' ? 'AI' : 'Auto'}
                          </Badge>
                        </div>
                        <p className="text-sm leading-relaxed text-slate-200">
                          {ball.commentaryText}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {summaries.length > 0 && (
                <div className="space-y-2 border-t border-border/70 pt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Latest Innings Highlights
                  </p>
                  {summaries.slice(0, 1).map((sum) => (
                    <div
                      key={sum.id}
                      className="space-y-1.5 rounded-xl border border-accent/25 bg-accent/5 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          Innings {sum.inningsNumber} – {sum.teamName}
                        </span>
                        <Badge variant={sum.source === 'AI' ? 'info' : 'neutral'}>
                          {sum.source === 'AI' ? 'AI Summary' : 'Auto Summary'}
                        </Badge>
                      </div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
                        {sum.highlights.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Quick Access Grid */}
            <Card className="space-y-3">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                Quick Access
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {quickActions.map(({ to, label, desc, icon: Icon, accent }) => (
                  <Link
                    key={label}
                    to={to}
                    className="group flex flex-col gap-2 rounded-xl border border-border bg-[#0A1320] p-3.5 transition-colors hover:border-gold/50 hover:bg-surface"
                  >
                    <div
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${accent}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white group-hover:text-gold">{label}</p>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          </div>

          {/* Right Column: User Stats, Top 3 Leaderboard, Prediction Card */}
          <div className="min-w-0 space-y-5 lg:col-span-5">
            {/* Personal Prediction Summary */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-gold" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                    Your Fan Stats
                  </h2>
                </div>
                {user && (
                  <Link to="/predictions" className="text-xs font-bold text-accent hover:underline">
                    Full History
                  </Link>
                )}
              </div>

              {!user ? (
                <div className="space-y-3 rounded-xl border border-border bg-[#0A1320] p-4 text-sm text-muted-foreground">
                  <p>
                    Sign in to track your prediction points, accuracy, and live leaderboard rank.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/login"
                      className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                    >
                      Log in
                    </Link>
                    <Link
                      to="/signup"
                      className="rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1B2C42]"
                    >
                      Create Account
                    </Link>
                  </div>
                </div>
              ) : summaryLoading && !mySummary ? (
                <div className="h-24 animate-pulse rounded-xl bg-surface" />
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-border bg-[#0A1320] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Total Points
                    </p>
                    <p className="font-score text-3xl font-extrabold text-primary tabular-nums">
                      {mySummary?.totalPoints ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-[#0A1320] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Rank
                    </p>
                    <p className="font-score text-3xl font-extrabold text-gold tabular-nums">
                      {myLeaderboardEntry ? `#${myLeaderboardEntry.rank}` : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-[#0A1320] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Accuracy
                    </p>
                    <p className="font-score text-2xl font-bold text-accent tabular-nums">
                      {(mySummary?.accuracy ?? 0).toFixed(1)}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-[#0A1320] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Exact / Pending
                    </p>
                    <p className="font-score text-2xl font-bold text-white tabular-nums">
                      {mySummary?.exactHits ?? 0} / {mySummary?.pendingPredictions ?? 0}
                    </p>
                  </div>
                </div>
              )}
            </Card>

            {/* Top Three Leaderboard Participants */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-gold" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                    Top Predictors
                  </h2>
                </div>
                <Link to="/leaderboard" className="text-xs font-bold text-accent hover:underline">
                  View All
                </Link>
              </div>

              {topThree.length === 0 ? (
                <p className="rounded-xl border border-border bg-[#0A1320] p-4 text-center text-sm text-muted-foreground">
                  No scored predictions yet. Be the first fan on the podium!
                </p>
              ) : (
                <ul className="space-y-2">
                  {topThree.map((entry) => {
                    const isMe = user?.id === entry.userId;
                    const rankColor =
                      entry.rank === 1
                        ? 'text-gold'
                        : entry.rank === 2
                          ? 'text-slate-300'
                          : 'text-amber-500';
                    return (
                      <li
                        key={entry.userId}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                          isMe
                            ? 'border-gold/50 bg-gold/10'
                            : 'border-border bg-[#0A1320]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={`font-score text-2xl font-extrabold ${rankColor}`}>
                            #{entry.rank}
                          </span>
                          <PlayerAvatar name={entry.name} size="sm" active={entry.rank === 1} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">
                              {entry.name}
                              {isMe && <span className="ml-1 text-xs text-gold">(You)</span>}
                            </p>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              {entry.exactHits} exact • {entry.accuracy.toFixed(0)}% acc
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-score text-2xl font-bold text-primary tabular-nums">
                          {entry.totalPoints}{' '}
                          <span className="font-sans text-[10px] font-semibold uppercase text-muted-foreground">
                            PTS
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Live Upcoming Over Prediction Card */}
            <PredictionPanel scoreboard={scoreboard} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
