import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'success' | 'info' | 'danger' | 'neutral' | 'gold' | 'live';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  success: 'bg-primary/15 text-primary border-primary/35',
  live: 'bg-primary/20 text-[#4ADE80] border-primary/50',
  info: 'bg-accent/15 text-accent border-accent/35',
  gold: 'bg-gold/15 text-gold border-gold/40',
  danger: 'bg-danger/15 text-[#FCA5A5] border-danger/45',
  neutral: 'bg-surface text-muted-foreground border-border',
};

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
