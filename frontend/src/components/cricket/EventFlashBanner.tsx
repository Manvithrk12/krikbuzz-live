import { useEffect, useState } from 'react';
import type { SerializedBall } from '@/types/match';

interface FlashState {
  key: number;
  label: 'FOUR!' | 'SIX!' | 'WICKET!';
  subtitle: string;
  styleClass: string;
}

/**
 * Displays a brief, non-blocking broadcast banner for FOUR!, SIX!, and WICKET!
 * Strictly fires only for newly arriving live deliveries (never on replay or mount).
 */
export function EventFlashBanner({ ball }: { ball: SerializedBall | null }) {
  const [flash, setFlash] = useState<FlashState | null>(null);

  useEffect(() => {
    if (!ball) return;

    let next: FlashState | null = null;
    if (ball.isWicket) {
      next = {
        key: ball.seq,
        label: 'WICKET!',
        subtitle: `${ball.dismissedPlayerName ?? ball.strikerName} • ${ball.wicketType?.replace('_', ' ') ?? 'out'}`,
        styleClass: 'border-[#EF4444]/70 bg-[#EF4444] text-white shadow-red-950/70',
      };
    } else if (ball.runsBat === 6 || ball.totalRuns === 6) {
      next = {
        key: ball.seq,
        label: 'SIX!',
        subtitle: `${ball.strikerName} clears the ropes`,
        styleClass: 'border-[#FDE68A]/70 bg-[#F5C451] text-[#1A1302] shadow-amber-950/60',
      };
    } else if (ball.runsBat === 4) {
      next = {
        key: ball.seq,
        label: 'FOUR!',
        subtitle: `${ball.strikerName} finds the boundary`,
        styleClass: 'border-[#7DD3FC]/70 bg-[#0EA5E9] text-white shadow-sky-950/60',
      };
    }

    if (!next) return;
    setFlash(next);

    const timer = window.setTimeout(() => {
      setFlash((current) => (current?.key === next!.key ? null : current));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [ball?.seq]);

  if (!flash) return null;

  return (
    <div
      key={flash.key}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 md:bottom-8"
    >
      <div
        className={`animate-flash-pop flex items-center gap-3 rounded-xl border px-5 py-2.5 shadow-2xl ${flash.styleClass}`}
      >
        <span className="font-display text-3xl font-extrabold italic tracking-wide leading-none">
          {flash.label}
        </span>
        <span className="hidden text-xs font-semibold opacity-90 sm:inline">
          {flash.subtitle}
        </span>
      </div>
    </div>
  );
}
