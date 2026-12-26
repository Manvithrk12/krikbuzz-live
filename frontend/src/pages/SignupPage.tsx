import { useState, type FormEvent } from 'react';
import { AlertCircle, Trophy } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/lib/api';

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');

    if (name.trim().length < 2) {
      setFormError('Name must be at least 2 characters long.');
      return;
    }
    if (!email.trim()) {
      setFormError('Please provide a valid email address.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signup({ name: name.trim(), email: email.trim(), password });
      navigate('/');
    } catch (error) {
      setFormError(extractApiError(error, 'Unable to create account. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-16 text-foreground lg:pb-0">
      <Navbar />

      <main
        id="main-content"
        className="mx-auto grid max-w-6xl items-stretch gap-0 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:py-12"
      >
        <section className="relative hidden overflow-hidden rounded-l-2xl border border-r-0 border-border lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-10">
          <img
            src="/images/hero-stadium.jpg"
            alt="Floodlit cricket stadium at night"
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080F19] via-[#080F19]/65 to-[#080F19]/50"
          />
          <div className="relative">
            <BrandLogo />
          </div>
          <div className="relative space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Free Fan Zone Pass
            </span>
            <h2 className="font-display text-5xl font-extrabold uppercase leading-none text-white">
              Join The Matchday Crowd.
            </h2>
            <p className="text-sm text-slate-300">
              Create your fan account in seconds to predict overs, earn points, and chat live with cricket fans.
            </p>
          </div>
        </section>

        <div className="lg:col-span-6">
          <Card className="flex h-full flex-col justify-center space-y-6 rounded-2xl p-6 sm:p-10 lg:rounded-l-none">
            <div className="space-y-1.5">
              <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
                Join Krikbuzz Live
              </h1>
              <p className="text-sm text-muted-foreground">
                Public signups create a free fan account. No fees or wagering involved.
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-danger/45 bg-danger/10 p-3 text-sm text-[#FCA5A5]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
              <Input
                id="signup-name"
                label="Full name"
                type="text"
                autoComplete="name"
                placeholder="Cricket Fan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <Input
                id="signup-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="fan@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                id="signup-password"
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Button type="submit" variant="gold" className="w-full py-2.5 text-sm font-bold uppercase tracking-wide" disabled={isSubmitting}>
                {isSubmitting ? 'Creating account...' : 'Create fan account'}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-accent hover:underline">
                Log in
              </Link>
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
