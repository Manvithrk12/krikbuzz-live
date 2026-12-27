import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function Footer() {
  return (
    <footer className="mt-8 border-t border-border bg-[#060C14] pb-20 lg:pb-0">
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <Link to="/" className="rounded-lg focus-visible:outline-none">
            <BrandLogo />
          </Link>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-muted-foreground"
          >
            <Link to="/" className="hover:text-white">Live Match</Link>
            <Link to="/dashboard" className="hover:text-white">Dashboard</Link>
            <Link to="/leaderboard" className="hover:text-white">Leaderboard</Link>
            <Link to="/about" className="hover:text-white">About</Link>
            <Link to="/privacy" className="hover:text-white">Privacy Policy</Link>
          </nav>
        </div>

        <div className="space-y-1 border-t border-border/70 pt-4 text-[11px] leading-relaxed text-muted-foreground">
          <p>
            <strong className="text-slate-300">Krikbuzz Live</strong> is an independent cricket
            simulation project developed by <strong className="text-slate-300">Manvith R K</strong>{' '}
            for a full-stack developer assessment.
          </p>
          <p>
            It is not affiliated with or endorsed by Cricbuzz, BCCI, ICC, or any official cricket
            organization. All matches are simulated and predictions involve no real money or
            wagering.
          </p>
        </div>
      </div>
    </footer>
  );
}
