import { Info, ShieldAlert, Sparkles, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';

export function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <section className="space-y-2">
          <Badge variant="gold" className="uppercase tracking-widest">
            Independent Assessment Project
          </Badge>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
            About Krikbuzz Live
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Krikbuzz Live is a portfolio and full-stack developer assessment application built by{' '}
            <strong className="text-white">Manvith R K</strong> to demonstrate real-time web
            architecture, WebSocket replay, cloud databases, authentication, and server-side AI
            integration.
          </p>
        </section>

        <Card className="space-y-3 border-gold/35 bg-gold/5 p-5">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
            <div className="space-y-1.5 text-sm leading-relaxed text-slate-200">
              <h2 className="font-bold text-gold">Non-Affiliation Notice</h2>
              <p>
                Krikbuzz Live is an independent educational project. It is{' '}
                <strong>not</strong> affiliated with, sponsored by, or endorsed by Cricbuzz, BCCI,
                ICC, Cricket Australia, or any official sports broadcaster or cricket board.
              </p>
              <p className="text-xs text-muted-foreground">
                Please use a unique demo password when testing this application. Never enter
                credentials belonging to another website or service.
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="space-y-2 p-5">
            <div className="flex items-center gap-2 text-primary">
              <Info className="h-4 w-4" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Simulated Matches Only
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Scores, wickets, deliveries, and player figures are generated continuously by a
              self-built backend T20 match simulator. This app does not pull data from external
              official cricket feeds and does not represent live international fixtures.
            </p>
          </Card>

          <Card className="space-y-2 p-5">
            <div className="flex items-center gap-2 text-gold">
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                No Real-Money Wagering
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              The over prediction challenge awards virtual leaderboard points (10 for an exact
              bucket, 3 for an adjacent bucket) purely for fun and technical demonstration. There
              are no fees, odds, payouts, or real-money prizes.
            </p>
          </Card>
        </div>

        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-accent">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold uppercase text-white">
              How It Is Built
            </h2>
          </div>
          <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <li>• Frontend: React, Vite, TypeScript, Tailwind CSS</li>
            <li>• Backend: Node.js, Express, native WebSockets (`ws`)</li>
            <li>• Database: PostgreSQL on Neon with Prisma ORM</li>
            <li>• AI: Server-side Google AI &amp; Groq failover</li>
          </ul>
          <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold">
            <Link to="/privacy" className="text-accent hover:underline">
              Read Privacy Policy
            </Link>
            <Link to="/" className="text-primary hover:underline">
              Open Live Simulation
            </Link>
          </div>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
