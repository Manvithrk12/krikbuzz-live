import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Database,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { extractApiError, fetchAdminSystemStatus } from '@/lib/api';
import type { SystemStatusReport } from '@/types/admin';

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function AdminSystemPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [report, setReport] = useState<SystemStatusReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const loadReport = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchAdminSystemStatus();
      setReport(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load system diagnostics.'));
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadReport();
    }
  }, [authLoading, loadReport]);

  useEffect(() => {
    if (!autoRefresh || user?.role !== 'ADMIN') return;
    const timer = setInterval(() => {
      void loadReport();
    }, 10_000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadReport, user?.role]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-3 py-6 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Simulator Controls
            </Link>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-gold" aria-hidden="true" />
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white">
                System Diagnostics
              </h1>
              {report && (
                <Badge variant={report.status === 'ok' ? 'success' : 'danger'}>
                  {report.status === 'ok' ? 'Healthy' : 'Degraded'}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Protected runtime telemetry for backend health, database, WebSockets, simulator, AI quotas, and queues. No secrets or credentials are exposed.
            </p>
          </div>

          {user?.role === 'ADMIN' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={autoRefresh ? 'primary' : 'secondary'}
                onClick={() => setAutoRefresh((prev) => !prev)}
                className="px-3 py-1.5 text-xs"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                {autoRefresh ? 'Auto-refresh ON (10s)' : 'Auto-refresh OFF'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void loadReport()}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs"
              >
                <RefreshCw
                  className={isLoading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
                  aria-hidden="true"
                />
                Refresh
              </Button>
            </div>
          )}
        </section>

        {!authLoading && !user && (
          <Card className="space-y-3 py-10 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
            <p className="text-base font-medium">Administrator Sign-In Required</p>
            <p className="text-sm text-muted-foreground">
              Sign in with an administrator account to view backend diagnostics.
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
              You are signed in as <strong>{user.name}</strong> ({user.role}). System diagnostics are restricted to administrators.
            </p>
            <Link
              to="/dashboard"
              className="inline-flex rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-white hover:bg-[#1B2C42]"
            >
              Open Match Dashboard
            </Link>
          </Card>
        )}

        {user?.role === 'ADMIN' && (
          <>
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger/45 bg-danger/10 px-4 py-3 text-sm text-[#FCA5A5]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {isLoading && !report ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="h-28 animate-pulse rounded-2xl bg-card" />
                ))}
              </div>
            ) : (
              report && (
                <>
                  {/* Top KPI Row */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="space-y-2 p-4">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Server className="h-4 w-4 text-primary" aria-hidden="true" />
                          Backend Uptime
                        </span>
                        <Badge variant={report.status === 'ok' ? 'success' : 'danger'}>
                          {report.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="font-score text-3xl font-bold text-white tabular-nums">
                        {formatUptime(report.uptimeSeconds)}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {report.environment} • {report.nodeVersion} • {report.memoryRssMb} MB RSS
                      </p>
                    </Card>

                    <Card className="space-y-2 p-4">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Database className="h-4 w-4 text-accent" aria-hidden="true" />
                          Database
                        </span>
                        <Badge variant={report.database.connected ? 'success' : 'danger'}>
                          {report.database.connected ? 'Connected' : 'Down'}
                        </Badge>
                      </div>
                      <p className="font-score text-3xl font-bold text-white tabular-nums">
                        {report.database.latencyMs !== null
                          ? `${report.database.latencyMs} ms`
                          : '—'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {report.database.error ?? 'PostgreSQL ping healthy'}
                      </p>
                    </Card>

                    <Card className="space-y-2 p-4">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Wifi className="h-4 w-4 text-gold" aria-hidden="true" />
                          WebSockets
                        </span>
                        <Badge variant="info">Native ws</Badge>
                      </div>
                      <p className="font-score text-3xl font-bold text-white tabular-nums">
                        {report.websocket.totalConnections}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {report.websocket.demoMatchConnections} connected to demo match
                      </p>
                    </Card>

                    <Card className="space-y-2 p-4">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Radio className="h-4 w-4 text-primary" aria-hidden="true" />
                          Simulator
                        </span>
                        <Badge variant={report.simulator.running ? 'success' : 'neutral'}>
                          {report.simulator.running ? 'Running' : 'Paused'}
                        </Badge>
                      </div>
                      <p className="font-score text-3xl font-bold text-primary tabular-nums">
                        Seq #{report.simulator.lastSeq ?? '—'}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Cycle #{report.simulator.currentCycleNumber ?? '—'} •{' '}
                        {report.simulator.intervalMs}ms interval
                      </p>
                    </Card>
                  </div>

                  {/* AI Provider + Queue + Moderation */}
                  <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
                          <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                          AI Providers
                        </h2>
                        <Badge variant={report.ai.configured ? 'info' : 'neutral'}>
                          {report.ai.mode}
                        </Badge>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between rounded-lg border border-border bg-[#0A1320] px-3 py-2">
                          <span className="text-muted-foreground">Google AI (Gemini / Gemma)</span>
                          <Badge variant={report.ai.providers.geminiConfigured ? 'success' : 'neutral'}>
                            {report.ai.providers.geminiConfigured ? 'Configured' : 'Not set'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between rounded-lg border border-border bg-[#0A1320] px-3 py-2">
                          <span className="text-muted-foreground">Groq Backup</span>
                          <Badge variant={report.ai.providers.groqConfigured ? 'success' : 'neutral'}>
                            {report.ai.providers.groqConfigured ? 'Configured' : 'Not set'}
                          </Badge>
                        </div>
                        <dl className="space-y-1 pt-1 text-[11px] text-muted-foreground">
                          <div className="flex justify-between gap-2">
                            <dt>Commentary</dt>
                            <dd className="truncate font-mono text-white">
                              {report.ai.models.commentary || '—'}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt>Moderation</dt>
                            <dd className="truncate font-mono text-white">
                              {report.ai.models.moderation || '—'}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt>Ask the Match</dt>
                            <dd className="truncate font-mono text-white">
                              {report.ai.models.ask || '—'}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </Card>

                    <Card className="space-y-3">
                      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
                        <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
                        Commentary Queue
                      </h2>
                      <dl className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Queued Balls</dt>
                          <dd className="font-score text-2xl font-bold text-white">
                            {report.commentaryQueue.queueLength}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Batches OK</dt>
                          <dd className="font-score text-2xl font-bold text-primary">
                            {report.commentaryQueue.batchesSucceeded}/
                            {report.commentaryQueue.batchesAttempted}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">AI / Fallback</dt>
                          <dd className="font-score text-2xl font-bold text-accent">
                            {report.commentaryQueue.aiGeneratedCount} /{' '}
                            {report.commentaryQueue.fallbackCount}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Overflow Drops</dt>
                          <dd className="font-score text-2xl font-bold text-white">
                            {report.commentaryQueue.droppedOverflowCount}
                          </dd>
                        </div>
                      </dl>
                    </Card>

                    <Card className="space-y-3">
                      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
                        <CheckCircle2 className="h-4 w-4 text-gold" aria-hidden="true" />
                        Chat Moderation
                      </h2>
                      <dl className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Checked</dt>
                          <dd className="font-score text-2xl font-bold text-white">
                            {report.moderation.checked}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Allowed</dt>
                          <dd className="font-score text-2xl font-bold text-primary">
                            {report.moderation.allowed}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Blocked (L / AI)</dt>
                          <dd className="font-score text-2xl font-bold text-gold">
                            {report.moderation.blockedLocal} / {report.moderation.blockedAi}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-[#0A1320] p-2.5">
                          <dt className="text-muted-foreground">Failed Closed</dt>
                          <dd className="font-score text-2xl font-bold text-danger">
                            {report.moderation.failedClosed}
                          </dd>
                        </div>
                      </dl>
                    </Card>
                  </div>

                  {/* Per-model AI Quota Usage Table */}
                  <Card className="space-y-3 overflow-hidden p-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                        AI Model Quota Usage
                      </h2>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Updated {new Date(report.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    {report.ai.quotas.length === 0 ? (
                      <p className="px-5 pb-5 text-sm text-muted-foreground">
                        No AI model traffic recorded yet since server startup.
                      </p>
                    ) : (
                      <div className="sport-scroll overflow-x-auto">
                        <table className="w-full text-left text-xs tabular-nums">
                          <thead className="border-y border-border bg-[#0C1624] text-[11px] uppercase tracking-wider text-muted-foreground">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Provider / Model</th>
                              <th className="px-4 py-2.5 text-right font-semibold">RPM</th>
                              <th className="px-4 py-2.5 text-right font-semibold">TPM</th>
                              <th className="px-4 py-2.5 text-right font-semibold">RPD Left</th>
                              <th className="px-4 py-2.5 text-right font-semibold">OK / Err / 429</th>
                              <th className="px-4 py-2.5 text-right font-semibold">Avg Latency</th>
                              <th className="px-4 py-2.5 text-right font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {report.ai.quotas.map((q) => (
                              <tr key={q.key} className="hover:bg-surface/40">
                                <td className="px-4 py-2.5">
                                  <span className="mr-1.5 uppercase text-muted-foreground">
                                    {q.provider}:
                                  </span>
                                  <span className="font-mono font-semibold text-white">
                                    {q.model}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right text-white">
                                  {q.usedRpm}/{q.maxRpm}
                                </td>
                                <td className="px-4 py-2.5 text-right text-white">
                                  {q.usedTpm.toLocaleString()}/{q.maxTpm.toLocaleString()}
                                </td>
                                <td className="px-4 py-2.5 text-right text-accent">
                                  {q.remainingRpd ?? '—'}/{q.limitRpd ?? '—'}
                                </td>
                                <td className="px-4 py-2.5 text-right text-white">
                                  <span className="text-primary">{q.requestsOk}</span> /{' '}
                                  <span className="text-muted-foreground">{q.requestsFailed}</span> /{' '}
                                  <span className="text-gold">{q.requests429}</span>
                                </td>
                                <td className="px-4 py-2.5 text-right text-muted-foreground">
                                  {q.avgLatencyMs} ms
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <Badge
                                    variant={
                                      q.disabledPermanent
                                        ? 'danger'
                                        : q.cooldownMs > 0
                                          ? 'gold'
                                          : 'success'
                                    }
                                  >
                                    {q.disabledPermanent
                                      ? 'Disabled'
                                      : q.cooldownMs > 0
                                        ? `Cooldown ${Math.ceil(q.cooldownMs / 1000)}s`
                                        : 'Ready'}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>

                  {/* Recent Errors */}
                  <Card className="space-y-2.5">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                      System Alerts & Recent Errors
                    </h2>
                    {report.recentErrors.length === 0 ? (
                      <p className="flex items-center gap-2 text-sm text-primary">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        No active system errors reported.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[#FCA5A5]">
                        {report.recentErrors.map((errText, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 rounded-lg border border-danger/35 bg-danger/10 px-3 py-2"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{errText}</span>
                          </li>
                        ))}
                      </ul>
                    )}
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
