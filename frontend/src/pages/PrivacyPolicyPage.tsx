import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';

export function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <section className="space-y-2">
          <Badge variant="info" className="uppercase tracking-widest">
            Privacy Policy
          </Badge>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
            Privacy &amp; Data Handling
          </h1>
          <p className="text-sm text-muted-foreground">
            Last updated: December 27, 2026 • Developer: <strong className="text-white">Manvith R K</strong>
          </p>
        </section>

        <Card className="space-y-4 p-5 text-sm leading-relaxed text-slate-200 sm:p-6">
          <div className="flex items-start gap-2.5 rounded-xl border border-gold/35 bg-gold/5 p-4 text-xs text-slate-200 sm:text-sm">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
            <p>
              This is an independent developer assessment project — <strong>not</strong> Cricbuzz or
              any commercial service. Please register with a <strong>unique demo password</strong>{' '}
              and never reuse passwords from other websites.
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              1. Information Collected
            </h2>
            <p className="text-muted-foreground">
              Only the minimum data required to run the demo features is stored in PostgreSQL
              (hosted on Neon):
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                <strong className="text-white">Account details:</strong> Display name, email
                address, assigned role (<code>FAN</code> by default for all signups), and a
                one-way <code>bcryptjs</code> password hash. Plaintext passwords are never stored
                or logged.
              </li>
              <li>
                <strong className="text-white">Match interactions:</strong> Over predictions, virtual
                points/scores, and accepted Fan Zone chat messages (displayed with your display name
                and timestamp).
              </li>
              <li>
                <strong className="text-white">Browser storage:</strong> Your signed JWT session
                token (<code>krikbuzz_auth_token</code>) and last received delivery sequence number
                (<code>krikbuzz_last_seq_demo</code>) are stored in browser{' '}
                <code>localStorage</code> to maintain your session and catch up missed balls after
                disconnects.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              2. How Authentication Works
            </h2>
            <p className="text-muted-foreground">
              Login and signup requests are sent directly over HTTPS to this application&apos;s own
              backend API (<code>/api/auth/login</code> and <code>/api/auth/signup</code>).
              Passwords are verified server-side against their bcrypt hash. Upon success, the server
              issues a signed HS256 JWT token used as a Bearer header for protected actions.
              Clicking Log out removes the token from browser storage. Credentials are never
              transmitted to any third party.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              3. AI Moderation &amp; Match Questions
            </h2>
            <p className="text-muted-foreground">
              Fan chat message text (for safety moderation) and Ask the Match questions (for
              grounded match Q&amp;A) are processed server-side via Google AI (Gemini/Gemma) with
              Groq as a backup provider. Your email address, password, and JWT token are never sent
              to AI providers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              4. Rate Limiting &amp; Abuse Prevention
            </h2>
            <p className="text-muted-foreground">
              In-memory rate limiting temporarily tracks client IP addresses for authentication
              endpoints and authenticated user IDs for chat spam protection (5 messages per 10
              seconds). Blocked abusive chat messages are rejected and never persisted or broadcast.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              5. No Commercial Tracking or Wagering
            </h2>
            <p className="text-muted-foreground">
              This project does not sell personal data, display third-party ads, collect payment
              information, or offer real-money betting.
            </p>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-border pt-4 text-xs font-semibold">
            <Link to="/about" className="text-accent hover:underline">
              About Krikbuzz Live
            </Link>
            <Link to="/login" className="text-gold hover:underline">
              Back to Login
            </Link>
          </div>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
