# Krikbuzz Live – AI-Powered Real-Time Cricket Match Centre

A production-ready, mobile-first real-time cricket broadcast centre built for the **Round 2 Full Stack Developer** hiring challenge. Features a self-built T20 match simulator (India vs Australia), native WebSocket streaming with gapless replay, over predictions & live leaderboard, moderated Fan Zone chat, and grounded Groq/Gemini AI commentary & analyst.

![Stack](https://img.shields.io/badge/Stack-React%20%7C%20Express%20%7C%20WebSocket%20%7C%20PostgreSQL%20%7C%20Prisma-16A34A)
![Tests](https://img.shields.io/badge/Tests-42%2F42%20Passing-22C55E)

## Key Features

- **M1 – Auth & RBAC:** JWT auth with `bcryptjs` hashing, `FAN` / `ADMIN` roles enforced server-side, public signup always assigns `FAN`, rate-limited auth endpoints.
- **M2 – T20 Match Engine & Continuous Simulator:** Always-live `demo` match (IND vs AUS) ticking every 2.5s inside PostgreSQL transactions, accurate extras/strike/bowler rotation/CRR/RRR/stats, looping `MatchCycle` with globally increasing `lastSeq`, and crash recovery from persisted `Ball` rows.
- **M3 – Native WebSocket Streaming & Replay:** RFC 6455 `ws` hub (`/ws?matchId=demo&since=N`), race-free replay with live event buffering, deduplication, heartbeat cleanup, backpressure limits, exponential-backoff reconnect, and 50-client load test.
- **M4 – Over Predictions & Live Leaderboard:** Predict `0-5`, `6-10`, or `11+` runs for upcoming overs; server-side locking on first ball (even wides/no-balls); single-time atomic scoring (`10` exact / `3` adjacent / `0` mismatch, extras included); real-time WS leaderboard updates.
- **M5 – Fan Zone Real-Time Chat:** Per-user rolling rate limit (**5 msgs / 10s** → HTTP `429`), two-stage moderation (deterministic filter + AI moderation → HTTP `422`), **fail-closed (`503`)** on AI outage so unmoderated messages are never published.
- **M6 – Grounded AI Integration (Groq / Gemini):**
  - Async ball commentary queue with priority-aware **quota manager** (`AI_RPM_LIMIT`, `AI_COMMENTARY_RPM_LIMIT`), Qwen `<think>` stripping, retries, and honest `AI` vs `FALLBACK` labels.
  - Grounded **Ask the Match** (`POST /api/matches/:id/ask`) computing verified stats from Postgres, numeric claim validation, prompt-injection defense, and explicit refusal when data is insufficient.
  - Auto-generated 3-bullet **Innings Summaries**.
- **M7 – Broadcast Cricket UI/UX:** Floodlit stadium hero, dynamic team themes, inline SVG flags, color-coded delivery pills, non-blocking `FOUR!` / `SIX!` / `WICKET!` flashes, mobile bottom tab bar, loading/empty/error states, ARIA live regions, and reduced-motion support.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, React Router, Axios, Lucide React, Native `WebSocket` |
| Backend | Node.js, Express, TypeScript, `ws`, Zod, JWT, `bcryptjs`, Helmet, CORS |
| Database | PostgreSQL (Neon / Docker), Prisma ORM v6 |
| AI | Groq or Gemini REST API (server-side only, priority-aware quota manager) |
| DevOps & Testing | Docker, Docker Compose, Nginx (HTTPS/WSS), GitHub Actions CI, Vercel, Vitest, Supertest |

## Quick Start (Local Development)

### 1. Start PostgreSQL
```powershell
docker start krikbuzz-db
# Or create a fresh container:
# docker run --name krikbuzz-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=krikbuzz -p 5432:5432 -d postgres:16
```

### 2. Configure Environment Variables
```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```
Update `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and (optional) `AI_PROVIDER=groq` + `AI_API_KEY` + `AI_MODEL` in `backend/.env`. **Never commit `.env` files.**

### 3. Install, Migrate & Seed
```powershell
npm run install:all
npm --prefix backend run prisma:migrate:deploy
npm --prefix backend run prisma:seed
```

### 4. Run Backend & Frontend
```powershell
# Terminal 1 – Backend API + WS + Simulator (http://localhost:4000)
npm run dev:backend

# Terminal 2 – Frontend Client (http://localhost:5173)
npm run dev:frontend
```

### 5. Pages
- `/` — Live Match Centre (`IND vs AUS` broadcast scoreboard, commentary, scorecard, summary, Predict, Fan Zone, AI Analyst)
- `/landing` — Product Landing / Hero Page
- `/leaderboard` — Top-3 Podium & Full Rankings
- `/predictions` — My Prediction History
- `/admin` — Admin Simulator Controls (`ADMIN` only)
- `/login` · `/signup` — Split-Screen Auth Pages
- `/status` — Health Check & Diagnostics

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database.md)
- [API Reference](docs/api.md)
- [WebSocket Protocol & Replay](docs/websocket.md)
- [AI Guardrails & Quota Safety](docs/ai-guardrails.md)
- [Testing Guide & Results](docs/testing.md)
- [Deployment Guide (Docker, Neon, EC2, Vercel)](docs/deployment.md)
- [20-Minute Technical Walkthrough & Interview Guide](docs/walkthrough.md)
- [Progress & Requirement Traceability](docs/progress.md)
