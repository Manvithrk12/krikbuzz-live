import { getInitials, getTeamTheme } from '@/lib/cricket';
import { cn } from '@/lib/utils';

/**
 * Crisp inline SVG flags — zero broken external URLs, legally clean,
 * exact broadcast aspect ratio.
 */
export function TeamFlag({
  code,
  size = 'md',
  className,
}: {
  code: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const upper = code.toUpperCase();
  const sizeClass =
    size === 'sm' ? 'h-4 w-6' : size === 'lg' ? 'h-8 w-12' : 'h-5 w-8';

  if (upper === 'IND') {
    return (
      <svg
        viewBox="0 0 36 24"
        className={cn('shrink-0 rounded-[3px] ring-1 ring-white/20', sizeClass, className)}
        role="img"
        aria-label="India flag"
      >
        <rect width="36" height="8" fill="#FF9933" />
        <rect y="8" width="36" height="8" fill="#FFFFFF" />
        <rect y="16" width="36" height="8" fill="#138808" />
        <circle cx="18" cy="12" r="2.8" fill="none" stroke="#000080" strokeWidth="0.9" />
        <circle cx="18" cy="12" r="0.8" fill="#000080" />
      </svg>
    );
  }

  if (upper === 'AUS') {
    return (
      <svg
        viewBox="0 0 36 24"
        className={cn('shrink-0 rounded-[3px] ring-1 ring-white/20', sizeClass, className)}
        role="img"
        aria-label="Australia flag"
      >
        <rect width="36" height="24" fill="#012169" />
        {/* Stylized Union Jack canton */}
        <rect width="16" height="11" fill="#012169" />
        <path d="M0 0L16 11M16 0L0 11" stroke="#FFFFFF" strokeWidth="2.2" />
        <path d="M0 0L16 11M16 0L0 11" stroke="#C8102E" strokeWidth="1" />
        <path d="M8 0V11M0 5.5H16" stroke="#FFFFFF" strokeWidth="3" />
        <path d="M8 0V11M0 5.5H16" stroke="#C8102E" strokeWidth="1.6" />
        {/* Commonwealth star + Southern Cross */}
        <circle cx="8" cy="17.5" r="2" fill="#FFFFFF" />
        <circle cx="26.5" cy="5.5" r="1.2" fill="#FFFFFF" />
        <circle cx="30.5" cy="10.2" r="1.2" fill="#FFFFFF" />
        <circle cx="22.8" cy="11.2" r="1.2" fill="#FFFFFF" />
        <circle cx="26.5" cy="18.2" r="1.4" fill="#FFFFFF" />
        <circle cx="29.8" cy="14.5" r="0.8" fill="#FFFFFF" />
      </svg>
    );
  }

  const theme = getTeamTheme(upper);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[3px] text-[10px] font-bold uppercase ring-1 ring-white/20',
        sizeClass,
        theme.softBg,
        theme.text,
        className,
      )}
    >
      {upper.slice(0, 3)}
    </span>
  );
}

export function PlayerAvatar({
  name,
  teamCode,
  size = 'md',
  active = false,
}: {
  name: string;
  teamCode?: string;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}) {
  const theme = getTeamTheme(teamCode);
  const dims =
    size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
        ? 'h-11 w-11 text-sm'
        : 'h-9 w-9 text-xs';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border font-bold tracking-tight',
        dims,
        theme.softBg,
        theme.text,
        active ? 'border-gold ring-2 ring-gold/30' : theme.border,
      )}
    >
      {getInitials(name)}
    </div>
  );
}
