import { cn } from '@/lib/utils';

export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D1A2B] ring-1 ring-white/10">
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7"
          fill="none"
          aria-hidden="true"
        >
          {/* Cricket stumps */}
          <rect x="8.5" y="10" width="2.2" height="17" rx="1.1" fill="#F5C451" />
          <rect x="13" y="10" width="2.2" height="17" rx="1.1" fill="#F5C451" />
          <rect x="17.5" y="10" width="2.2" height="17" rx="1.1" fill="#F5C451" />
          <rect x="8" y="8.5" width="12.2" height="1.8" rx="0.9" fill="#FDE68A" />
          {/* Live signal arcs */}
          <path
            d="M24.2 10.2C27.2 12.2 29 15.1 29 18.5"
            stroke="#22C55E"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M22.8 13.6C24.6 14.8 25.6 16.5 25.6 18.5"
            stroke="#22C55E"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Cricket ball with seam */}
          <circle cx="24" cy="23.5" r="5.6" fill="#EF4444" stroke="#0D1A2B" strokeWidth="1.2" />
          <path
            d="M19.7 21.8C22 23.2 26 23.2 28.3 21.8"
            stroke="#F8FAFC"
            strokeWidth="1.1"
            strokeDasharray="1.8 1.2"
          />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0 leading-none">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xl font-extrabold uppercase tracking-wide text-white sm:text-2xl">
              Krikbuzz
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-primary ring-1 ring-primary/35">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-live-ring" />
              Live
            </span>
          </div>
          <p className="hidden text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground sm:block">
            Simulated Cricket Project
          </p>
        </div>
      )}
    </div>
  );
}
