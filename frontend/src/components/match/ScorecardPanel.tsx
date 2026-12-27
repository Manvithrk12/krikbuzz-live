import { useState } from 'react';
import { TeamFlag } from '@/components/brand/TeamIdentity';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { computeFallOfWickets, getTeamTheme, getYetToBat } from '@/lib/cricket';
import type { MatchScoreboard, SerializedBall } from '@/types/match';

export function ScorecardPanel({
  scoreboard,
  balls,
}: {
  scoreboard: MatchScoreboard;
  balls: SerializedBall[];
}) {
  const [selectedInnings, setSelectedInnings] = useState<number>(scoreboard.currentInningsNumber);
  const inn =
    scoreboard.innings.find((i) => i.inningsNumber === selectedInnings) ?? scoreboard.innings[0];

  if (!inn) {
    return (
      <Card className="py-10 text-center text-sm text-muted-foreground">
        Scorecard will appear once play begins.
      </Card>
    );
  }

  const battingTheme = getTeamTheme(inn.battingTeam.code);
  const activeIds = new Set(
    [scoreboard.striker?.playerId, scoreboard.nonStriker?.playerId].filter(Boolean),
  );
  const yetToBat = getYetToBat(inn);
  const fow = computeFallOfWickets(balls, scoreboard.matchCycleId, inn.inningsNumber);

  return (
    <div className="space-y-4">
      {/* Innings Selector Tabs */}
      {scoreboard.innings.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Innings selector">
          {scoreboard.innings.map((item) => {
            const active = item.inningsNumber === inn.inningsNumber;
            return (
              <button
                key={item.inningsNumber}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedInnings(item.inningsNumber)}
                className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold uppercase tracking-wide transition-colors sm:text-sm ${
                  active
                    ? 'border-gold/50 bg-gold/15 text-gold'
                    : 'border-border bg-card text-muted-foreground hover:text-white'
                }`}
              >
                <TeamFlag code={item.battingTeam.code} size="sm" />
                <span>
                  {item.battingTeam.shortName} {item.runs}/{item.wickets} ({item.overs})
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Card className="overflow-hidden p-0">
        {/* Innings Banner */}
        <div className={`h-1 w-full bg-gradient-to-r ${battingTheme.accentBar}`} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <TeamFlag code={inn.battingTeam.code} size="md" />
            <div>
              <h2 className="font-display text-2xl font-bold uppercase leading-none text-white">
                {inn.battingTeam.name} Innings
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {inn.isCompleted ? 'Completed' : 'In Progress'} • Innings {inn.inningsNumber}
              </p>
            </div>
          </div>
          <p className="font-score text-3xl font-extrabold text-white">
            {inn.runs}/{inn.wickets}{' '}
            <span className="text-base font-semibold text-muted-foreground">({inn.overs} OV)</span>
          </p>
        </div>

        {/* Batting Table */}
        <div className="sport-scroll overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-[#0C1624] text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-2.5 pl-4 pr-3 font-semibold sm:pl-5">Batter</th>
                <th className="px-2 py-2.5 text-right font-semibold">R</th>
                <th className="px-2 py-2.5 text-right font-semibold">B</th>
                <th className="px-2 py-2.5 text-right font-semibold">4s</th>
                <th className="px-2 py-2.5 text-right font-semibold">6s</th>
                <th className="py-2.5 pl-2 pr-4 text-right font-semibold sm:pr-5">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 tabular-nums">
              {inn.battingStats.map((b) => {
                const isAtCrease =
                  inn.inningsNumber === scoreboard.currentInningsNumber &&
                  !inn.isCompleted &&
                  activeIds.has(b.playerId);
                return (
                  <tr
                    key={b.playerId}
                    className={isAtCrease ? 'bg-gold/5' : 'hover:bg-surface/40'}
                  >
                    <td className="py-2.5 pl-4 pr-3 sm:pl-5">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-semibold ${isAtCrease ? 'text-gold' : 'text-white'}`}>
                          {b.name}
                        </span>
                        {isAtCrease && (
                          <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-label="At crease" />
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {b.isOut ? (b.dismissalType?.replace('_', ' ') ?? 'out') : 'not out'}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-white">{b.runs}</td>
                    <td className="px-2 py-2.5 text-right text-muted-foreground">{b.balls}</td>
                    <td className="px-2 py-2.5 text-right text-muted-foreground">{b.fours}</td>
                    <td className="px-2 py-2.5 text-right text-muted-foreground">{b.sixes}</td>
                    <td className="py-2.5 pl-2 pr-4 text-right text-muted-foreground sm:pr-5">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Extras & Total Summary */}
        <div className="space-y-2 border-t border-border bg-[#0C1624]/60 px-4 py-3 text-xs sm:px-5 sm:text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-muted-foreground">Extras</span>
            <span className="tabular-nums text-white">
              <strong>{inn.extras}</strong>{' '}
              <span className="text-xs text-muted-foreground">
                (wd {inn.wides}, nb {inn.noBalls})
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
            <span className="font-bold uppercase tracking-wide text-white">Total</span>
            <span className="tabular-nums font-bold text-white">
              {inn.runs}/{inn.wickets}{' '}
              <span className="font-normal text-muted-foreground">
                ({inn.overs} ov, CRR {inn.currentRunRate.toFixed(2)})
              </span>
            </span>
          </div>
        </div>

        {/* Yet to bat */}
        {yetToBat.length > 0 && (
          <div className="border-t border-border px-4 py-3 text-xs sm:px-5">
            <span className="font-bold uppercase tracking-wider text-muted-foreground">
              Yet to bat:{' '}
            </span>
            <span className="text-slate-300">{yetToBat.join(', ')}</span>
          </div>
        )}

        {/* Fall of Wickets */}
        {fow.length > 0 && (
          <div className="space-y-2 border-t border-border px-4 py-3 sm:px-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Fall of Wickets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {fow.map((item) => (
                <Badge key={item.wicketNumber} variant="neutral" className="tabular-nums font-normal">
                  <strong className="text-[#FCA5A5]">
                    {item.score}-{item.wicketNumber}
                  </strong>{' '}
                  {item.batterName} ({item.overDisplay})
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Bowling Table */}
        <div className="sport-scroll overflow-x-auto border-t border-border">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-[#0C1624] text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-2.5 pl-4 pr-3 font-semibold sm:pl-5">Bowler</th>
                <th className="px-2 py-2.5 text-right font-semibold">O</th>
                <th className="px-2 py-2.5 text-right font-semibold">R</th>
                <th className="px-2 py-2.5 text-right font-semibold">W</th>
                <th className="px-2 py-2.5 text-right font-semibold">WD</th>
                <th className="px-2 py-2.5 text-right font-semibold">NB</th>
                <th className="py-2.5 pl-2 pr-4 text-right font-semibold sm:pr-5">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 tabular-nums">
              {inn.bowlingStats.map((bw) => (
                <tr key={bw.playerId} className="hover:bg-surface/40">
                  <td className="py-2.5 pl-4 pr-3 font-semibold text-white sm:pl-5">{bw.name}</td>
                  <td className="px-2 py-2.5 text-right text-muted-foreground">{bw.overs}</td>
                  <td className="px-2 py-2.5 text-right text-muted-foreground">{bw.runsConceded}</td>
                  <td className="px-2 py-2.5 text-right font-bold text-accent">{bw.wickets}</td>
                  <td className="px-2 py-2.5 text-right text-muted-foreground">{bw.wides}</td>
                  <td className="px-2 py-2.5 text-right text-muted-foreground">{bw.noBalls}</td>
                  <td className="py-2.5 pl-2 pr-4 text-right text-muted-foreground sm:pr-5">
                    {bw.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
