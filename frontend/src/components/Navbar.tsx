import { LogOut, Radio, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="border-b border-border bg-card/90">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/30 bg-primary/15 text-primary">
            <Radio className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-semibold leading-tight tracking-tight text-foreground">
              Krikbuzz Live
            </p>
            <p className="text-xs text-muted-foreground">AI-Powered Cricket Match Centre</p>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
          {user ? (
            <>
              <div className="hidden items-center gap-2 text-sm sm:flex">
                {user.role === 'ADMIN' ? (
                  <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                ) : (
                  <UserIcon className="h-4 w-4 text-primary" aria-hidden="true" />
                )}
                <span className="max-w-[140px] truncate font-medium text-foreground">
                  {user.name}
                </span>
                <Badge variant={user.role === 'ADMIN' ? 'info' : 'success'}>{user.role}</Badge>
              </div>
              <Button variant="secondary" onClick={handleLogout} className="px-3 py-1.5">
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-slate-800/60 hover:text-foreground"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center rounded-lg bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
