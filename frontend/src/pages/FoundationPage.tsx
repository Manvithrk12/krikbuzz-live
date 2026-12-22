import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { fetchHealth } from '@/lib/api';

type ConnectionState = 'checking' | 'connected' | 'error';

const phaseChecklist = [
  { phase: 'Phase 0', label: 'Project Foundation & Health Check', status: 'Done' },
  { phase: 'Phase 1', label: 'PostgreSQL (Prisma) & Authentication', status: 'Active' },
  { phase: 'Phase 2', label: 'T20 Match Engine & Continuous Simulator', status: 'Pending' },
  { phase: 'Phase 3', label: 'WebSocket Hub & Sequence Replay', status: 'Pending' },
  { phase: 'Phase 4', label: 'Over Predictions & Live Leaderboard', status: 'Pending' },
  { phase: 'Phase 5', label: 'Moderated Real-Time Fan Chat', status: 'Pending' },
  { phase: 'Phase 6', label: 'AI Commentary & Ask the Match', status: 'Pending' },
];

export function FoundationPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [state, setState] = useState<ConnectionState>('checking');
  const [responsePayload, setResponsePayload] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastChecked, setLastChecked] = useState<string>('');

  const checkBackend = useCallback(async () => {
    setState('checking');
    setErrorMessage('');
    try {
      const data = await fetchHealth();
      setResponsePayload(JSON.stringify(data));
      setState(data.status === 'ok' ? 'connected' : 'error');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach backend API (/api/health)';
      setErrorMessage(message);
      setResponsePayload('');
      setState('error');
    } finally {
      setLastChecked(new Date().toLocaleTimeString());
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  const healthEndpoint = import.meta.env.VITE_API_URL
    ? `${import.meta.env.VITE_API_URL}/api/health`
    : '/api/health (via Vite proxy)';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <section className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Match Centre Foundation & Auth Status
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Phase 1 adds PostgreSQL/Prisma schema modeling and JWT-based fan/admin authentication.
            </p>
          </div>
          <Badge variant="info">Phase 1 Active</Badge>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Server className="h-4 w-4 text-accent" aria-hidden="true" />
                  Backend Health Check
                </div>
                {state === 'checking' && <Badge variant="info">Checking</Badge>}
                {state === 'connected' && <Badge variant="success">Connected</Badge>}
                {state === 'error' && <Badge variant="danger">Unreachable</Badge>}
              </div>

              <div className="flex items-start gap-3" aria-live="polite">
                {state === 'connected' && (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                )}
                {state === 'error' && (
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
                )}
                {state === 'checking' && (
                  <Activity className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                )}

                <div className="min-w-0 space-y-1">
                  <p className="text-base font-medium">
                    {state === 'connected' && 'Backend API is online'}
                    {state === 'checking' && 'Contacting GET /api/health...'}
                    {state === 'error' && 'Could not connect to backend API'}
                  </p>
                  <p className="break-all text-xs text-muted-foreground">
                    Endpoint: <code className="text-foreground">{healthEndpoint}</code>
                  </p>
                  {responsePayload && (
                    <p className="text-xs text-muted-foreground">
                      Response: <code className="text-primary">{responsePayload}</code>
                    </p>
                  )}
                  {errorMessage && <p className="text-xs text-danger">{errorMessage}</p>}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                {lastChecked ? `Last checked at ${lastChecked}` : 'Not checked yet'}
              </span>
              <Button variant="secondary" onClick={() => void checkBackend()} disabled={state === 'checking'}>
                <RefreshCw className={state === 'checking' ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
                Re-check
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  Authentication Session
                </div>
                <Badge variant={user ? (user.role === 'ADMIN' ? 'info' : 'success') : 'neutral'}>
                  {authLoading ? 'Checking' : user ? user.role : 'Signed out'}
                </Badge>
              </div>

              {user ? (
                <div className="space-y-1 text-sm">
                  <p className="font-medium text-foreground">{user.name}</p>
                  <p className="text-muted-foreground">{user.email}</p>
                  <p className="text-xs text-muted-foreground">
                    Authenticated with Bearer JWT via <code className="text-foreground">/api/auth/me</code>.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  You are browsing as a guest. Sign up or log in to unlock predictions, fan chat, and personalized match features in upcoming phases.
                </p>
              )}
            </div>

            {!user && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-lg border border-border bg-slate-800 px-3.5 py-1.5 text-sm font-medium text-foreground hover:bg-slate-700"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center rounded-lg bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Create fan account
                </Link>
              </div>
            )}
          </Card>
        </div>

        <Card className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">Implementation Roadmap</h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {phaseChecklist.map((item) => (
              <li
                key={item.phase}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-accent">{item.phase}</span>
                  <span className="mx-2 text-muted-foreground">·</span>
                  <span className="text-foreground">{item.label}</span>
                </div>
                <Badge
                  variant={
                    item.status === 'Done'
                      ? 'success'
                      : item.status === 'Active'
                        ? 'info'
                        : 'neutral'
                  }
                >
                  {item.status}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </div>
  );
}
