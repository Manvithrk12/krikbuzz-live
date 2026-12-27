import { Trophy } from 'lucide-react';
import { PlayerAvatar, TeamFlag } from '@/components/brand/TeamIdentity';
import { DeliveryBall } from '@/components/cricket/DeliveryBall';
import { getTeamTheme } from '@/lib/cricket';
import type { MatchScoreboard } from '@/types/match';

function CricketBatIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M14 4l6 6-8.5 8.5a2 2 0 01-2.8 0L5.5 15.3a2 2 0 010-2.8L14 4z" fill="currentColor" opacity="0.9" />
      <path d="M17 7l3.5-3.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function BroadcastScoreboard({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const activeInnings = scoreboard.innings.find(
    (inn) => inn.inningsNumber === scoreboard.currentInningsNumber,
  );
  const firstInnings = scoreboard.innings.find((inn) => inn.inningsNumber === 1);
  const secondInnings = scoreboard.innings.find((inn) => inn.inningsNumber === 2);

  if (!activeInnings) return null;

  const battingTheme = getTeamTheme(activeInnings.battingTeam.code);
  const bowlingTheme = getTeamTheme(activeInnings.bowlingTeam.code);
  const latestSeq =
    scoreboard.recentDeliveries.length > 0
      ? scoreboard.recentDeliveries[scoreboard.recentDeliveries.length - 1].seq
      : 0;

  return (
    <section
      aria-label="Live Match Scoreboard"
      className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/40"
    >
      {/* Subtle pitch texture background */}
      <img
        src="/images/scoreboard-bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#080F19]/92 via-[#0E1929]/86 to-[#080F19]/95"
      />

      {/* Dynamic team color broadcast top stripe */}
      <div className={`relative h-1.5 w-full bg-gradient-to-r ${battingTheme.accentBar}`} />

      <div className="relative space-y-4 p-3.5 sm:space-y-5 sm:p-6">
        {scoreboard.resultText && (
          <div className="flex items-center gap-2 rounded-lg border border-gold/45 bg-gold/15 px-3.5 py-2 text-sm font-bold text-gold">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{scoreboard.resultText}</span>
          </div>
        )}

        {/* Teams & Main Score Row */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            {/* Batting team vs Bowling team header */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <TeamFlag code={activeInnings.battingTeam.code} size="md" />
                <span className="font-display text-xl font-bold uppercase tracking-wide text-white sm:text-2xl">
                  {activeInnings.battingTeam.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${battingTheme.softBg} ${battingTheme.text} border ${battingTheme.border}`}
                >
                  Batting
                </span>
              </div>
              <span className="text-xs font-bold text-muted-foreground">vs</span>
              <div className="flex items-center gap-1.5 opacity-85">
                <TeamFlag code={activeInnings.bowlingTeam.code} size="sm" />
                <span className="text-sm font-semibold text-slate-300">
                  {activeInnings.bowlingTeam.shortName}
                </span>
              </div>
            </div>

            {/* Huge broadcast score */}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-score text-5xl font-extrabold leading-none tracking-tight text-white sm:text-7xl">
                {activeInnings.runs}
                <span className="text-muted-foreground">/</span>
                {activeInnings.wickets}
              </p>
              <div className="min-w-0 space-y-0.5">
                <p className="font-score text-xl font-bold leading-none text-slate-200 sm:text-3xl">
                  {activeInnings.overs}
                  <span className="ml-1 text-base font-semibold text-muted-foreground">
                    / {scoreboard.oversPerInnings} OV
                  </span>
                </p>
                {firstInnings && secondInnings && (
                  <p className="text-xs font-medium text-muted-foreground tabular-nums">
                    1st Inn: <span className="text-slate-200">{firstInnings.battingTeam.shortName} {firstInnings.runs}/{firstInnings.wickets}</span> ({firstInnings.overs})
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Broadcast Metric Strip */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
            <div className="min-w-0 rounded-xl border border-border bg-[#080F19]/80 px-3 py-2 sm:min-w-[84px] sm:px-3.5 sm:py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                CRR
              </p>
              <p className="font-score text-2xl font-bold leading-tight text-primary">
                {activeInnings.currentRunRate.toFixed(2)}
              </p>
            </div>

            {activeInnings.targetRuns !== null && (
              <div className="min-w-0 rounded-xl border border-border bg-[#080F19]/80 px-3 py-2 sm:min-w-[84px] sm:px-3.5 sm:py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Target
                </p>
                <p className="font-score text-2xl font-bold leading-tight text-gold">
                  {activeInnings.targetRuns}
                </p>
              </div>
            )}

            {activeInnings.requiredRunRate !== null && (
              <div className="min-w-0 rounded-xl border border-border bg-[#080F19]/80 px-3 py-2 sm:min-w-[84px] sm:px-3.5 sm:py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  RRR
                </p>
                <p className="font-score text-2xl font-bold leading-tight text-accent">
                  {activeInnings.requiredRunRate.toFixed(2)}
                </p>
              </div>
            )}

            {activeInnings.runsRequired !== null && activeInnings.ballsRemaining !== null && (
              <div className="col-span-2 rounded-xl border border-gold/30 bg-gold/10 px-3.5 py-2.5 sm:col-span-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gold">
                  Chase Equation
                </p>
                <p className="font-score text-xl font-bold leading-tight text-white">
                  {activeInnings.runsRequired} OFF {activeInnings.ballsRemaining} BALLS
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Active Players Strip (Striker / Non-Striker / Current Bowler) */}
        <div className="grid gap-2.5 sm:grid-cols-3">
          {/* Striker */}
          <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-gold/40 bg-[#080F19]/75 px-3 py-2.5 sm:gap-3 sm:px-3.5">
            {scoreboard.striker && (
              <PlayerAvatar
                name={scoreboard.striker.name}
                teamCode={activeInnings.battingTeam.code}
                active
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-white">
                  {scoreboard.striker?.name ?? '—'}
                </span>
                <CricketBatIcon className="h-3.5 w-3.5 shrink-0 text-gold" />
              </div>
              {scoreboard.striker ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  <span className="font-bold text-gold">{scoreboard.striker.runs}</span> ({scoreboard.striker.balls}) • {scoreboard.striker.fours}×4 {scoreboard.striker.sixes}×6 • SR {scoreboard.striker.strikeRate.toFixed(0)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Striker</p>
              )}
            </div>
          </div>

          {/* Non-striker */}
          <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-[#080F19]/65 px-3 py-2.5 sm:gap-3 sm:px-3.5">
            {scoreboard.nonStriker && (
              <PlayerAvatar
                name={scoreboard.nonStriker.name}
                teamCode={activeInnings.battingTeam.code}
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-200">
                {scoreboard.nonStriker?.name ?? '—'}
              </p>
              {scoreboard.nonStriker ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  <span className="font-semibold text-white">{scoreboard.nonStriker.runs}</span> ({scoreboard.nonStriker.balls}) • {scoreboard.nonStriker.fours}×4 {scoreboard.nonStriker.sixes}×6 • SR {scoreboard.nonStriker.strikeRate.toFixed(0)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Non-striker</p>
              )}
            </div>
          </div>

          {/* Current Bowler */}
          <div className={`flex min-w-0 items-center gap-2.5 rounded-xl border bg-[#080F19]/65 px-3 py-2.5 sm:gap-3 sm:px-3.5 ${bowlingTheme.border}`}>
            {scoreboard.currentBowler && (
              <PlayerAvatar
                name={scoreboard.currentBowler.name}
                teamCode={activeInnings.bowlingTeam.code}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="truncate text-sm font-semibold text-white">
                  {scoreboard.currentBowler?.name ?? '—'}
                </p>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Bowl
                </span>
              </div>
              {scoreboard.currentBowler ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  <span className={`font-bold ${bowlingTheme.text}`}>
                    {scoreboard.currentBowler.wickets}-{scoreboard.currentBowler.runsConceded}
                  </span>{' '}
                  ({scoreboard.currentBowler.overs}) • Econ {scoreboard.currentBowler.economy.toFixed(2)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Current bowler</p>
              )}
            </div>
          </div>
        </div>

        {/* Recent Deliveries Horizontal Strip */}
        <div className="flex flex-col gap-2 border-t border-border/80 pt-3.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            This Spell
          </span>
          {scoreboard.recentDeliveries.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Waiting for the first delivery of this innings...
            </p>
          ) : (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {scoreboard.recentDeliveries.map((ball) => (
                <DeliveryBall
                  key={ball.seq}
                  label={ball.displayLabel}
                  isWicket={ball.isWicket}
                  totalRuns={ball.totalRuns}
                  extraType={ball.extraType}
                  animate={ball.seq === latestSeq}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
