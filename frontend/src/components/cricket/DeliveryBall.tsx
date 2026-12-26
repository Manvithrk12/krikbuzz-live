import { getDeliveryStyle } from '@/lib/cricket';
import type { ExtraType } from '@/types/match';
import { cn } from '@/lib/utils';

export function DeliveryBall({
  label,
  isWicket,
  totalRuns,
  extraType,
  size = 'md',
  animate = false,
  title,
}: {
  label: string;
  isWicket: boolean;
  totalRuns: number;
  extraType: ExtraType;
  size?: 'sm' | 'md' | 'lg';
  animate?: boolean;
  title?: string;
}) {
  const style = getDeliveryStyle({ isWicket, totalRuns, extraType });
  const sizeClass =
    size === 'sm'
      ? 'h-7 min-w-[28px] px-1.5 text-[11px]'
      : size === 'lg'
        ? 'h-10 min-w-[40px] px-2.5 text-sm'
        : 'h-8 min-w-[32px] px-2 text-xs';

  return (
    <span
      title={title ?? style.labelTitle}
      aria-label={`${style.labelTitle}: ${label}`}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border font-bold tabular-nums leading-none',
        sizeClass,
        style.bg,
        animate && 'animate-ball-in',
      )}
    >
      {label}
    </span>
  );
}
