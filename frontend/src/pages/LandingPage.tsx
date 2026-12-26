import { useEffect, useState } from 'react';
import {
  ArrowRight,
  MessageCircle,
  Radio,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PlayerAvatar, TeamFlag } from '@/components/brand/TeamIdentity';
import { DeliveryBall } from '@/components/cricket/DeliveryBall';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { fetchLeaderboard, fetchMatches } from '@/lib/api';
import { getTeamTheme } from '@/lib/cricket';
import type { MatchScoreboard } from '@/types/match';
import type { LeaderboardEntry } from '@/types/prediction';

export function LandingPage() {
  const [demo, setDemo] = useState<MatchScoreboard | null>(null);
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    fetchMatches()
      .then((list) => setDemo(list.find((m) => m.id === 'demo') ?? list[0] ?? null))
      .catch(() => setDemo(null));

    fetchLeaderboard('demo')
      .then((rows) => setLeaders(rows.slice(0, 3)))
      .catch(() => setLeaders([]));
  }, []);

  const activeInnings = demo?.innings.find(
    (inn) => inn.inningsNumber === demo.currentInningsNumber,
  );
  const latestBall =
    demo && demo.recentDeliveries.length > 0
      ? demo.recentDeliveries[demo.recentDeliveries.length - 1]
      : null;
  const battingTheme = getTeamTheme(activeInnings?.battingTeam.code);

  return (
    <div className="min-h-screen bg-background pb-16 text-foreground lg:pb-0">
      <Navbar />

      <main id="main-content">
        {/* Cinematic Floodlit Stadium Hero */}
        <section className="relative overflow-hidden border-b border-border">
          <img
            src="/images/hero-stadium.jpg"
            alt="Floodlit cricket stadium at night packed with fans"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#080F19]/95 via-[#080F19]/80 to-[#080F19]/55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080F19] via-transparent to-[#080F19]/40"
          />

          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:py-20">
            {/* Hero copy */}
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="live" className="py-1 text-xs uppercase tracking-widest">
                  <span className="h-2 w-2 rounded-full bg-primary animate-live-ring" />
                  Live Simulation
                </Badge>
                <span className="text-xs font-semibold uppercase tracking-widest text-gold">
                  T20 Match Centre • IND vs AUS
                </span>
              </div>

              <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight text-white sm:text-6xl lg:text-7xl">
                Every Ball.
                <br />
                Every Moment.
                <br />
                <span className="text-primary">Live.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Experience cricket like never before. Live scores, intelligent commentary,
                match predictions and a community of passionate cricket fans.
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 rounded-lg bg-pitch px-6 py-3 text-sm font-bold uppercase tracking-wide text-white shadow-lg shadow-black/40 transition-all hover:bg-[#15803D]"
                >
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  Watch Live Match
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/#fan-zone"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-[#101C2B]/80 px-6 py-3 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:border-gold/60 hover:bg-surface"
                >
                  Join the Fan Zone
                </Link>
              </div>
            </div>

            {/* Integrated Broadcast Live Match Preview Card */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#101C2B]/90 shadow-2xl shadow-black/60 backdrop-blur-sm">
                <div className={`h-1.5 w-full bg-gradient-to-r ${battingTheme.accentBar}`} />

                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-gold">
                      <span className="h-2 w-2 rounded-full bg-primary animate-live-ring" />
                      Live Simulation • T20
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                      IND vs AUS
                    </span>
                  </div>

                  {/* Teams Row */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <TeamFlag code="IND" size="lg" />
                      <div>
                        <p className="font-display text-2xl font-bold leading-none text-white">IND</p>
                        <p className="text-[11px] text-muted-foreground">India</p>
                      </div>
                    </div>
                    <span className="font-display text-lg font-bold text-muted-foreground">VS</span>
                    <div className="flex items-center gap-2.5">
                      <div className="text-right">
                        <p className="font-display text-2xl font-bold leading-none text-white">AUS</p>
                        <p className="text-[11px] text-muted-foreground">Australia</p>
                      </div>
                      <TeamFlag code="AUS" size="lg" />
                    </div>
                  </div>

                  {/* Live Score Display */}
                  {activeInnings ? (
                    <div className="rounded-xl border border-border bg-[#080F19]/80 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${battingTheme.text}`}>
                          <span className="h-2 w-2 rounded-full bg-current" />
                          {activeInnings.battingTeam.name} Batting
                        </span>
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          CRR {activeInnings.currentRunRate.toFixed(2)}
                        </span>
                      </div>

                      <div className="mt-2 flex items-baseline justify-between gap-3">
                        <div className="flex items-baseline gap-2.5">
                          <p className="font-score text-5xl font-extrabold leading-none text-white">
                            {activeInnings.runs}/{activeInnings.wickets}
                          </p>
                          <p className="font-score text-xl font-bold text-muted-foreground">
                            ({activeInnings.overs} OV)
                          </p>
                        </div>

                        {latestBall && (
                          <div className="flex flex-col items-end gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Last Ball
                            </span>
                            <DeliveryBall
                              label={latestBall.displayLabel}
                              isWicket={latestBall.isWicket}
                              totalRuns={latestBall.totalRuns}
                              extraType={latestBall.extraType}
                              size="md"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="h-24 animate-pulse rounded-xl bg-surface" />
                  )}

                  <Link
                    to="/"
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-gold-foreground transition-colors hover:bg-[#FBD36A]"
                  >
                    Watch Live
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Match Spotlight & Fan Experience */}
        <section className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 sm:py-16">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
              The Complete Broadcast Experience
            </p>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
              Built for Passionate Cricket Fans
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Zap,
                title: 'Never Miss a Ball',
                desc: 'Every delivery arrives live without refreshing, and missed moments catch up automatically when your network drops.',
                accent: 'text-primary bg-primary/15 border-primary/30',
              },
              {
                icon: Target,
                title: 'Prediction Challenge',
                desc: 'Predict 0–5, 6–10, or 11+ runs for upcoming overs before the first ball is bowled and earn points on the leaderboard.',
                accent: 'text-gold bg-gold/15 border-gold/30',
              },
              {
                icon: Sparkles,
                title: 'AI Match Analyst',
                desc: 'Ask natural questions about top scorers, run rates, wickets, and previous overs backed strictly by real match data.',
                accent: 'text-accent bg-accent/15 border-accent/30',
              },
              {
                icon: MessageCircle,
                title: 'Fan Zone Chat',
                desc: 'React to boundaries and wickets alongside other fans in a fast, moderated, spam-protected match room.',
                accent: 'text-[#60A5FA] bg-[#2563EB]/15 border-[#2563EB]/30',
              },
            ].map(({ icon: Icon, title, desc, accent }) => (
              <Card key={title} className="space-y-3 border-border/80 bg-surface p-5">
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${accent}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  {title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{desc}</p>
              </Card>
            ))}
          </div>

          {/* Prediction Challenge + AI Insights Split */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="flex flex-col justify-between gap-5 border-gold/25 bg-surface p-6">
              <div className="space-y-2">
                <Badge variant="gold">Fan Challenge</Badge>
                <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                  Predict the Next Over
                </h3>
                <p className="text-sm text-muted-foreground">
                  Pick the exact run range for the upcoming over — earn 10 points for an exact call
                  and 3 points for an adjacent range. All predictions are free fan fun.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                {[
                  { range: '0–5', tag: 'Defensive' },
                  { range: '6–10', tag: 'Balanced' },
                  { range: '11+', tag: 'Explosive' },
                ].map((b) => (
                  <div
                    key={b.range}
                    className="rounded-lg border border-border bg-background/70 px-3 py-3"
                  >
                    <p className="font-score text-2xl font-bold text-white">{b.range}</p>
                    <p className="text-[11px] font-medium text-muted-foreground">{b.tag}</p>
                  </div>
                ))}
              </div>
              <Link
                to="/#predict"
                className="inline-flex items-center gap-2 text-sm font-bold text-gold hover:underline"
              >
                Make your prediction now
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Card>

            {/* Top Leaderboard Performers */}
            <Card className="flex flex-col justify-between gap-5 bg-surface p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <Badge variant="success">Live Rankings</Badge>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    Top Performers
                  </h3>
                </div>
                <Trophy className="h-8 w-8 text-gold" aria-hidden="true" />
              </div>

              {leaders.length === 0 ? (
                <p className="rounded-lg border border-border bg-background/60 p-6 text-center text-sm text-muted-foreground">
                  No scored predictions yet. Be the first cricket fan to claim #1!
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {leaders.map((entry) => (
                    <li
                      key={entry.userId}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-score text-2xl font-extrabold ${
                            entry.rank === 1
                              ? 'text-gold'
                              : entry.rank === 2
                                ? 'text-slate-300'
                                : 'text-amber-600'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <PlayerAvatar name={entry.name} size="sm" />
                        <div>
                          <p className="text-sm font-semibold text-white">{entry.name}</p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {entry.exactHits} exact • {entry.accuracy.toFixed(0)}% accuracy
                          </p>
                        </div>
                      </div>
                      <span className="font-score text-2xl font-bold text-primary">
                        {entry.totalPoints} <span className="text-xs font-sans">PTS</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <Link
                to="/leaderboard"
                className="inline-flex items-center gap-2 text-sm font-bold text-accent hover:underline"
              >
                View full leaderboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Card>
          </div>
        </section>
      </main>

      {/* Sports-themed Footer */}
      <footer className="border-t border-border bg-[#060C14]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-center sm:flex-row sm:px-6 sm:text-left">
          <BrandLogo />
          <p className="text-xs text-muted-foreground">
            Krikbuzz Live runs a self-built T20 match simulation for fan entertainment and evaluation. No real-money wagering.
          </p>
          <div className="flex items-center gap-4 text-xs font-semibold text-muted-foreground">
            <Link to="/" className="hover:text-white">Live Match</Link>
            <Link to="/dashboard" className="hover:text-white">Dashboard</Link>
            <Link to="/leaderboard" className="hover:text-white">Leaderboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
