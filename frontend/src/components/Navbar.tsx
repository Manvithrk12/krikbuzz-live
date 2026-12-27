import { useState } from 'react';
import {
  BarChart3,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import type { StreamConnectionState } from '@/hooks/useMatchStream';

export function Navbar({
  connectionState,
}: {
  connectionState?: StreamConnectionState;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/login');
  };

  const links = [
    { to: '/landing', label: 'Home', icon: Home, active: pathname === '/landing' },
    {
      to: '/',
      label: 'Live Matches',
      icon: Radio,
      active: (pathname === '/' || pathname.startsWith('/matches/')) && hash !== '#scorecard',
    },
    {
      to: '/#scorecard',
      label: 'Scorecard',
      icon: BarChart3,
      active: pathname === '/' && hash === '#scorecard',
    },
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      active: pathname === '/dashboard' || pathname === '/status',
    },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy, active: pathname === '/leaderboard' },
    ...(user
      ? [
          {
            to: '/predictions',
            label: 'Predictions',
            icon: Target,
            active: pathname === '/predictions',
          },
        ]
      : []),
    ...(user?.role === 'ADMIN'
      ? [
          {
            to: '/admin',
            label: 'Admin',
            icon: ShieldCheck,
            active: pathname === '/admin' || pathname === '/admin/system',
          },
        ]
      : []),
  ];

  const renderConnectionDot = () => {
    if (!connectionState) return null;
    if (connectionState === 'live') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#4ADE80]">
          <span className="h-2 w-2 rounded-full bg-primary animate-live-ring" aria-hidden="true" />
          Live
        </span>
      );
    }
    if (connectionState === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/45 bg-danger/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5]">
          <span className="h-2 w-2 rounded-full bg-danger" aria-hidden="true" />
          Offline
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-gold">
        <span className="h-2 w-2 rounded-full bg-gold animate-pulse" aria-hidden="true" />
        Syncing
      </span>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/90 bg-[#080F19]/95 backdrop-blur-md">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-3 py-2 focus:text-sm focus:font-bold focus:text-gold-foreground"
        >
          Skip to main content
        </a>

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 lg:gap-6">
            <Link to="/" className="min-w-0 rounded-lg focus-visible:outline-none">
              <BrandLogo />
            </Link>

            <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
              {links.map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  className={`relative px-3 py-2 text-sm font-semibold transition-colors ${
                    link.active
                      ? 'text-white'
                      : 'text-muted-foreground hover:text-white'
                  }`}
                >
                  {link.label}
                  {link.active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 -bottom-[11px] h-[3px] rounded-t-full bg-gold"
                    />
                  )}
                </Link>
              ))}
            </nav>
          </div>

          <div className="hidden items-center gap-3 lg:flex">
            {renderConnectionDot()}

            {user ? (
              <div className="flex items-center gap-2.5 border-l border-border pl-3">
                <div className="flex items-center gap-2 text-sm">
                  {user.role === 'ADMIN' ? (
                    <ShieldCheck className="h-4 w-4 text-gold" aria-hidden="true" />
                  ) : (
                    <UserIcon className="h-4 w-4 text-primary" aria-hidden="true" />
                  )}
                  <span className="max-w-[130px] truncate font-semibold text-white">
                    {user.name}
                  </span>
                  <Badge variant={user.role === 'ADMIN' ? 'gold' : 'success'}>
                    {user.role}
                  </Badge>
                </div>
                <Button variant="secondary" onClick={handleLogout} className="px-3 py-1.5 text-xs">
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Log out
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 border-l border-border pl-3">
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-surface hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-pitch px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803D]"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-[#1B2C42]"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div id="mobile-nav" className="space-y-3 border-t border-border bg-surface px-4 py-3 lg:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {links.map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.label}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold ${
                      link.active
                        ? 'bg-card text-gold ring-1 ring-gold/30'
                        : 'text-muted-foreground hover:bg-card hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              {user ? (
                <>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold text-white">{user.name}</span>
                    <Badge variant={user.role === 'ADMIN' ? 'gold' : 'success'}>
                      {user.role}
                    </Badge>
                  </div>
                  <Button variant="secondary" onClick={handleLogout} className="px-3 py-1.5 text-xs">
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Log out
                  </Button>
                </>
              ) : (
                <div className="flex w-full gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-border bg-card py-2 text-center text-sm font-semibold text-white"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-pitch py-2 text-center text-sm font-semibold text-white"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile bottom tab bar for one-hand cricket browsing */}
      <nav
        aria-label="Quick mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-[#080F19]/95 px-1 py-1.5 backdrop-blur-md lg:hidden"
      >
        {[
          { to: '/landing', label: 'Home', icon: Home, active: pathname === '/landing' },
          { to: '/', label: 'Live', icon: Radio, active: pathname === '/' && hash !== '#scorecard' },
          { to: '/#scorecard', label: 'Scorecard', icon: BarChart3, active: hash === '#scorecard' },
          { to: '/leaderboard', label: 'Ranks', icon: Trophy, active: pathname === '/leaderboard' },
          {
            to: user ? '/predictions' : '/login',
            label: user ? 'Picks' : 'Login',
            icon: user ? Target : UserIcon,
            active: pathname === '/predictions' || pathname === '/login',
          },
        ].map(({ to, label, icon: Icon, active }) => (
          <Link
            key={label}
            to={to}
            className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors ${
              active ? 'text-gold' : 'text-muted-foreground hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">{label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
