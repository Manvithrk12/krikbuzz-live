import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { extractApiError, fetchMyPredictions, submitPrediction } from '@/lib/api';
import type { MatchScoreboard } from '@/types/match';
import type { PredictionBucket, PredictionView } from '@/types/prediction';

const BUCKETS: Array<{ value: PredictionBucket; label: string; title: string }> = [
  { value: '0-5', label: '0–5', title: 'Defensive Over' },
  { value: '6-10', label: '6–10', title: 'Balanced Over' },
  { value: '11+', label: '11+', title: 'Explosive Over' },
];

export function PredictionPanel({ scoreboard }: { scoreboard: MatchScoreboard | null }) {
  const { user } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionView[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const matchId = scoreboard?.id ?? 'demo';

  let targetInnings = scoreboard?.currentInningsNumber ?? 1;
  let targetOver = (scoreboard?.currentOverNumber ?? 1) + 1;
  let isLocked = false;
  let lockReason = '';

  if (scoreboard) {
    const activeInnings = scoreboard.innings.find(
      (inn) => inn.inningsNumber === scoreboard.currentInningsNumber,
    );
    const hasBallsInCurrentOver =
      (activeInnings?.legalBalls ?? 0) % 6 > 0 ||
      scoreboard.recentDeliveries.some(
        (d) =>
          d.inningsNumber === scoreboard.currentInningsNumber &&
          d.overNumber === scoreboard.currentOverNumber,
      );

    if (scoreboard.cycleStatus === 'COMPLETED') {
      isLocked = true;
      lockReason = 'Match finished — awaiting next cycle.';
      targetOver = scoreboard.currentOverNumber;
    } else if (!hasBallsInCurrentOver) {
      targetOver = scoreboard.currentOverNumber;
    } else if (scoreboard.currentOverNumber < scoreboard.oversPerInnings) {
      targetOver = scoreboard.currentOverNumber + 1;
    } else if (scoreboard.currentInningsNumber === 1) {
      targetInnings = 2;
      targetOver = 1;
    } else {
      isLocked = true;
      lockReason = 'Final over in progress — predictions locked.';
      targetOver = scoreboard.currentOverNumber;
    }
  }

  const loadMine = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const summary = await fetchMyPredictions(matchId);
      setMyPredictions(summary.predictions);
    } catch {
      // ignore transient history errors
    }
  }, [matchId, user]);

  useEffect(() => {
    void loadMine();
  }, [loadMine, scoreboard?.currentCycleNumber, scoreboard?.currentOverNumber]);

  const existingForTarget = scoreboard
    ? myPredictions.find(
        (p) =>
          p.matchCycleId === scoreboard.matchCycleId &&
          p.innings === targetInnings &&
          p.over === targetOver,
      )
    : undefined;

  const lastResult = myPredictions.find((p) => p.status === 'SCORED');

  const handleSubmit = async () => {
    if (!scoreboard || !user || isLocked || existingForTarget) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const created = await submitPrediction(matchId, {
        innings: targetInnings,
        over: targetOver,
        bucket: selectedBucket,
      });
      setMyPredictions((prev) => [created, ...prev]);
      setFeedback({
        type: 'success',
        text: `Locked in "${created.bucket}" for Innings ${created.innings}, Over ${created.over}!`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: extractApiError(error, 'Could not submit prediction.'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="overflow-hidden border-gold/25 p-0">
      <div className="h-1 w-full bg-gradient-to-r from-gold via-[#FDE68A] to-pitch" />
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Target className="h-4 w-4 text-gold" aria-hidden="true" />
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
                Predict the Next Over
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Think like a cricket expert. Predict the runs and climb the leaderboard.
            </p>
          </div>
          {isLocked ? (
            <Badge variant="danger">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Locked
            </Badge>
          ) : (
            <Badge variant="success">Open</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border border-border bg-[#0C1624] px-3 py-2 text-xs">
          <span className="font-semibold text-white">
            Innings {targetInnings} • Over {targetOver}
          </span>
          <span className="text-muted-foreground tabular-nums">
            <strong className="text-primary">10 pts</strong> exact •{' '}
            <strong className="text-accent">3 pts</strong> adjacent
          </span>
        </div>

        {isLocked && (
          <p className="rounded-lg border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-[#FCA5A5]">
            {lockReason}
          </p>
        )}

        <div role="radiogroup" aria-label="Predicted runs bucket" className="grid grid-cols-3 gap-2">
          {BUCKETS.map((bucket) => {
            const selected = existingForTarget
              ? existingForTarget.bucket === bucket.value
              : selectedBucket === bucket.value;
            return (
              <button
                key={bucket.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!user || isLocked || Boolean(existingForTarget)}
                onClick={() => setSelectedBucket(bucket.value)}
                className={`min-w-0 rounded-xl border px-1.5 py-3 text-center transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 sm:px-2 ${
                  selected
                    ? 'border-gold bg-gold/15 text-gold shadow-sm shadow-amber-950/50'
                    : 'border-border bg-surface text-white hover:border-gold/40'
                }`}
              >
                <span className="font-score block text-2xl font-extrabold leading-none">
                  {bucket.label}
                </span>
                <span className="mt-1 block text-[10px] font-medium text-muted-foreground">
                  {bucket.title}
                </span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            role="alert"
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
              feedback.type === 'success'
                ? 'border-primary/35 bg-primary/10 text-primary'
                : 'border-danger/40 bg-danger/10 text-[#FCA5A5]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {!user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-xs">
            <span className="text-muted-foreground">Log in to enter the challenge.</span>
            <Link to="/login" className="font-bold text-gold hover:underline">
              Log in
            </Link>
          </div>
        ) : existingForTarget ? (
          <div className="flex items-center justify-between rounded-lg border border-primary/35 bg-primary/10 px-3 py-2.5 text-xs text-primary">
            <span>
              Your pick for Over {targetOver}: <strong>{existingForTarget.bucket} runs</strong>
            </span>
            <Link to="/predictions" className="font-bold text-gold hover:underline">
              History
            </Link>
          </div>
        ) : (
          <Button
            variant="gold"
            onClick={() => void handleSubmit()}
            disabled={isLocked || isSubmitting || !scoreboard}
            className="w-full py-2.5 uppercase tracking-wide"
          >
            {isSubmitting ? 'Submitting...' : `Lock Prediction (${selectedBucket})`}
          </Button>
        )}

        {lastResult && (
          <div className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
            <span>
              Last result (Ov {lastResult.over}): picked{' '}
              <strong className="text-white">{lastResult.bucket}</strong>, got{' '}
              <strong className="text-white">{lastResult.actualOverRuns}</strong>
            </span>
            <span className="font-bold text-primary">+{lastResult.pointsAwarded ?? 0} pts</span>
          </div>
        )}
      </div>
    </Card>
  );
}
