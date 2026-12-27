import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  MessageSquareText,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { AskMatchPanel } from '@/components/AskMatchPanel';
import { TeamFlag } from '@/components/brand/TeamIdentity';
import { EventFlashBanner } from '@/components/cricket/EventFlashBanner';
import { FanChatPanel } from '@/components/FanChatPanel';
import { Footer } from '@/components/Footer';
import { LeaderboardCard } from '@/components/LeaderboardCard';
import { BroadcastScoreboard } from '@/components/match/BroadcastScoreboard';
import { CommentaryTimeline } from '@/components/match/CommentaryTimeline';
import { ScorecardPanel } from '@/components/match/ScorecardPanel';
import { Navbar } from '@/components/Navbar';
import { PredictionPanel } from '@/components/PredictionPanel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useMatchStream, type StreamConnectionState } from '@/hooks/useMatchStream';

type MatchTab = 'commentary' | 'scorecard' | 'summary';
type MobileSection = 'feed' | 'scorecard' | 'predict' | 'chat' | 'ai';

function ConnectionPill({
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
        Live
      </Badge>
    );
  }
  if (state === 'replaying') {
    return (
      <Badge variant="gold">
        <Activity className="h-3 w-3 animate-pulse" aria-hidden="true" />
        Catching up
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

export function MatchCentrePage({ matchId = 'demo' }: { matchId?: string }) {
  const {
    scoreboard,
    balls,
    leaderboard,
    chatMessages,
    summaries,
    lastLiveBall,
    connectionState,
    errorMessage,
    reconnectAttempt,
    lastSeq,
    latestAnnouncement,
    manualReconnect,
  } = useMatchStream(matchId);

  const { hash } = useLocation();
  const [activeTab, setActiveTab] = useState<MatchTab>('commentary');
  const [mobileSection, setMobileSection] = useState<MobileSection>('feed');
  const [showTechDetails, setShowTechDetails] = useState(false);

  // Sync URL hashes from Navbar links (#scorecard, #fan-zone, #predict)
  useEffect(() => {
    if (hash === '#scorecard') {
      setActiveTab('scorecard');
      setMobileSection('scorecard');
    } else if (hash === '#fan-zone') {
      setMobileSection('chat');
      document.getElementById('fan-zone')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (hash === '#predict') {
      setMobileSection('predict');
      document.getElementById('predict')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (hash === '#ask') {
      setMobileSection('ai');
      document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  const activeInnings = scoreboard?.innings.find(
    (inn) => inn.inningsNumber === scoreboard.currentInningsNumber,
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar connectionState={connectionState} />

      {/* Screen-reader live region for new deliveries */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latestAnnouncement}
      </div>

      {/* Non-blocking animated broadcast flash (FOUR! / SIX! / WICKET!) on new live balls only */}
      <EventFlashBanner ball={lastLiveBall} />

      {/* Compact Sticky Mobile Score Strip */}
      {activeInnings && scoreboard && (
        <div className="sticky top-[57px] z-20 flex items-center justify-between border-b border-border bg-[#0A1320]/95 px-4 py-1.5 text-xs backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2">
            <TeamFlag code={activeInnings.battingTeam.code} size="sm" />
            <span className="font-score text-lg font-extrabold text-white">
              {activeInnings.battingTeam.shortName} {activeInnings.runs}/{activeInnings.wickets}
            </span>
            <span className="text-muted-foreground tabular-nums">({activeInnings.overs})</span>
          </div>
          <ConnectionPill state={connectionState} attempt={reconnectAttempt} />
        </div>
      )}

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-5 sm:px-6">
        {/* Match Broadcast Header */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold" className="uppercase tracking-widest">
                Live Simulation
              </Badge>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <TeamFlag code={scoreboard?.teamA.code ?? 'IND'} size="sm" />
                <span className="text-white">{scoreboard?.teamA.shortName ?? 'IND'}</span>
                <span>vs</span>
                <span className="text-white">{scoreboard?.teamB.shortName ?? 'AUS'}</span>
                <TeamFlag code={scoreboard?.teamB.code ?? 'AUS'} size="sm" />
              </div>
              <span className="text-xs text-muted-foreground">
                • {scoreboard?.format ?? 'T20'}
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white sm:text-3xl">
              {scoreboard?.title ?? 'India vs Australia – Live T20'}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {scoreboard?.venue ?? 'Loading stadium details...'}
              {scoreboard ? ` • Innings ${scoreboard.currentInningsNumber}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden lg:block">
              <ConnectionPill state={connectionState} attempt={reconnectAttempt} />
            </div>
            {(connectionState === 'reconnecting' || connectionState === 'offline') && (
              <Button variant="secondary" onClick={manualReconnect} className="px-3 py-1.5 text-xs">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reconnect
              </Button>
            )}
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-danger/45 bg-danger/10 px-4 py-3 text-sm text-[#FCA5A5]"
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

        {/* Scoreboard Skeleton or Live Broadcast Scoreboard */}
        {!scoreboard ? (
          <Card className="animate-pulse space-y-4 rounded-2xl p-5 sm:p-6">
            <div className="h-12 w-full max-w-[16rem] rounded bg-surface" />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="h-16 rounded-xl bg-surface" />
              <div className="h-16 rounded-xl bg-surface" />
              <div className="h-16 rounded-xl bg-surface" />
            </div>
          </Card>
        ) : (
          <BroadcastScoreboard scoreboard={scoreboard} />
        )}

        {/* Mobile Section Tabs */}
        <nav
          aria-label="Match centre sections"
          className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface p-1 lg:hidden"
        >
          {(
            [
              { id: 'feed', label: 'Commentary' },
              { id: 'scorecard', label: 'Scorecard' },
              { id: 'predict', label: 'Predict' },
              { id: 'chat', label: 'Fan Zone' },
              { id: 'ai', label: 'AI Analyst' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileSection(tab.id)}
              className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
                mobileSection === tab.id
                  ? 'bg-gold text-gold-foreground'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Desktop 65/35 Broadcast Grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Primary Column (~65% -> 8/12) */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            {/* Desktop Tab Switcher */}
            <div
              id="scorecard"
              role="tablist"
              aria-label="Match views"
              className="hidden scroll-mt-20 gap-1.5 rounded-xl border border-border bg-surface p-1.5 lg:flex"
            >
              {(
                [
                  { id: 'commentary', label: 'Ball-by-Ball', icon: MessageSquareText },
                  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
                  { id: 'summary', label: 'Match Summary', icon: Activity },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const selected = activeTab === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() => setActiveTab(id)}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold uppercase tracking-wide transition-colors ${
                      selected
                        ? 'bg-card text-gold ring-1 ring-gold/35'
                        : 'text-muted-foreground hover:bg-card/50 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Commentary Feed */}
            <div
              className={`${mobileSection === 'feed' ? 'block' : 'hidden'} ${
                activeTab === 'commentary' ? 'lg:block' : 'lg:hidden'
              }`}
            >
              <CommentaryTimeline balls={balls} currentCycleId={scoreboard?.matchCycleId} />
            </div>

            {/* Full Scorecard */}
            <div
              className={`${mobileSection === 'scorecard' ? 'block' : 'hidden'} ${
                activeTab === 'scorecard' ? 'lg:block' : 'lg:hidden'
              }`}
            >
              {scoreboard && <ScorecardPanel scoreboard={scoreboard} balls={balls} />}
            </div>

            {/* Match Summary & Innings Highlights */}
            <div className={activeTab === 'summary' ? 'hidden lg:block' : 'hidden'}>
              {scoreboard && (
                <div className="space-y-4">
                  <Card className="space-y-4">
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                      Match Summary
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {scoreboard.innings.map((inn) => (
                        <div
                          key={inn.inningsNumber}
                          className="space-y-2 rounded-xl border border-border bg-[#0A1320] p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <TeamFlag code={inn.battingTeam.code} size="sm" />
                              <span className="text-sm font-bold text-white">
                                {inn.battingTeam.name}
                              </span>
                            </div>
                            <Badge variant={inn.isCompleted ? 'neutral' : 'success'}>
                              {inn.isCompleted ? 'Completed' : 'Live'}
                            </Badge>
                          </div>
                          <p className="font-score text-3xl font-extrabold text-white">
                            {inn.runs}/{inn.wickets}{' '}
                            <span className="text-base font-semibold text-muted-foreground">
                              ({inn.overs} ov)
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Extras: {inn.extras} (wd {inn.wides}, nb {inn.noBalls}) • CRR{' '}
                            {inn.currentRunRate.toFixed(2)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {summaries.length > 0 && (
                    <Card className="space-y-3">
                      <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                        Innings Highlights
                      </h2>
                      {summaries.map((sum) => (
                        <div
                          key={sum.id}
                          className="space-y-2 rounded-xl border border-border bg-[#0A1320] p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-white">
                              Innings {sum.inningsNumber} – {sum.teamName}
                            </span>
                            <Badge variant={sum.source === 'AI' ? 'info' : 'neutral'}>
                              {sum.source === 'AI' ? 'AI' : 'Auto'}
                            </Badge>
                          </div>
                          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
                            {sum.highlights.map((line, idx) => (
                              <li key={idx}>{line}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </Card>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Engagement Rail (~35% -> 4/12) */}
          <aside className="min-w-0 space-y-4 lg:col-span-4">
            <div
              id="predict"
              className={`scroll-mt-20 ${mobileSection === 'predict' ? 'block' : 'hidden'} lg:block`}
            >
              <PredictionPanel scoreboard={scoreboard} />
            </div>

            <div
              id="ask"
              className={`scroll-mt-20 ${mobileSection === 'ai' ? 'block' : 'hidden'} lg:block`}
            >
              <AskMatchPanel matchId={matchId} />
            </div>

            <div
              id="fan-zone"
              className={`scroll-mt-20 ${mobileSection === 'chat' ? 'block' : 'hidden'} lg:block`}
            >
              <FanChatPanel
                matchId={matchId}
                messages={chatMessages}
                connectionState={connectionState}
              />
            </div>

            <div className={`${mobileSection === 'predict' ? 'block' : 'hidden'} lg:block`}>
              <LeaderboardCard entries={leaderboard} />
            </div>

            {/* Collapsible Technical Details (keeps ordinary fan view uncluttered) */}
            <div className="rounded-xl border border-border/70 bg-surface/60">
              <button
                type="button"
                aria-expanded={showTechDetails}
                onClick={() => setShowTechDetails((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-white"
              >
                <span>Technical Stream Details</span>
                {showTechDetails ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              {showTechDetails && (
                <dl className="space-y-1.5 border-t border-border/70 px-4 py-3 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Match ID</dt>
                    <dd className="font-mono text-white">{scoreboard?.id ?? matchId}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Match Cycle</dt>
                    <dd className="font-mono text-accent">#{scoreboard?.currentCycleNumber ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Last Sequence</dt>
                    <dd className="font-mono text-primary">#{lastSeq}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Buffered History</dt>
                    <dd className="text-white">{balls.length} balls</dd>
                  </div>
                </dl>
              )}
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
