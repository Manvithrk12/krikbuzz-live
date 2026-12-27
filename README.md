# Krikbuzz Live – Real-Time Cricket Simulation Match Centre

An independent, mobile-first real-time cricket simulation application built by **Manvith R K** for the **Round 2 Full Stack Developer** hiring assessment. Features a self-built T20 match simulator (India vs Australia), native WebSocket streaming with gapless replay, over predictions & live leaderboard, moderated Fan Zone chat, and multi-provider AI commentary & analyst.

> **Disclaimer:** Krikbuzz Live is an independent developer assessment project. It is **not** affiliated with or endorsed by Cricbuzz, BCCI, ICC, or any official cricket organization. All matches are simulated and predictions involve **no real money or wagering**.

![Stack](https://img.shields.io/badge/Stack-React%20%7C%20Express%20%7C%20WebSocket%20%7C%20PostgreSQL%20%7C%20Prisma-16A34A)
![Tests](https://img.shields.io/badge/Tests-51%2F51%20Passing-22C55E)
![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2563EB)

## Developer Information

- **Name:** Manvith R K
- **GitHub:** https://github.com/Manvithrk12
- **LinkedIn:** https://www.linkedin.com/in/manvith-r-k-a25435255

## Deployed Demo

- **Live URL:** https://krikbuzz-live-app.duckdns.org/
- **API Health:** https://krikbuzz-live-app.duckdns.org/api/health
- **Hosting:** AWS EC2 (`t3.small`, Ubuntu Linux, Singapore `ap-southeast-1`) running Docker & Docker Compose
- **Reverse Proxy & TLS:** Host Nginx with DuckDNS and Let's Encrypt HTTPS / WSS
- **Database:** Self-hosted **PostgreSQL 16 Alpine** Docker container inside EC2 (private Docker network at `postgres:5432`, volume `postgres_data`, `shared_buffers=128MB`, `max_connections=50`, no public DB port). *(Migrated from Neon free tier after its 5 GB monthly network transfer quota was exhausted; fresh DB initialized — prior Neon data was not transferred.)*

> **Status Note:** Google Safe Browsing / Search Console flagged the DuckDNS login page with a possible phishing warning. Transparency disclaimers, About & Privacy Policy pages, and security hardenings have been deployed, and a **security review request has been submitted and is currently pending** — the warning is not claimed as removed until independently cleared by Google.

## Architecture

```mermaid
flowchart LR
    Browser["User Browser\n(HTTPS / WSS)"] --> DNS["DuckDNS\nkrikbuzz-live-app.duckdns.org"]
    subgraph EC2["AWS EC2 (t3.small, Ubuntu, ap-southeast-1)"]
        Nginx["Host Nginx Reverse Proxy\n(TLS Termination — Let's Encrypt)"]
        subgraph Docker["Private Docker Network (krikbuzz_internal)"]
            FE["Frontend Container\n(React + Vite + Nginx)\n127.0.0.1:8080"]
            BE["Backend Container\n(Express + ws + Simulator)\n127.0.0.1:4000"]
            PG[("PostgreSQL 16 Alpine\npostgres:5432 (no public port)\nshared_buffers=128MB, max_conn=50")]
            VOL[("Persistent Volume\npostgres_data")]
            PG --- VOL
        end
        Nginx -->|"/"| FE
        Nginx -->|"/api/* & /ws"| BE
        BE -->|"DATABASE_URL & UNPOOLED"| PG
    end
    DNS --> Nginx
    BE -->|"Primary / Fallback"| AI["AI Providers\n(Google Gemini / Gemma -> Groq)"]
    GH["GitHub Push / PR"] --> CI["GitHub Actions CI\n(Typecheck, Build, 51 Tests)"]
    CI -. "Manual Deploy (SSH)" .-> Nginx
```

## Key Features (M1–M7)

- **M1 – Auth & RBAC:** JWT auth (`HS256`-pinned) with `bcryptjs` hashing, `FAN` / `ADMIN` roles enforced server-side, public signup always assigns `FAN`, rate-limited auth endpoints behind `trust proxy`.
- **M2 – T20 Match Engine & Continuous Simulator:** Always-live `demo` match (IND vs AUS) ticking every 2.5s inside PostgreSQL transactions, accurate extras/strike/bowler rotation/CRR/RRR/stats, looping `MatchCycle` with globally increasing `lastSeq`, and crash recovery from persisted `Ball` rows.
- **M3 – Native WebSocket Streaming & Replay:** RFC 6455 `ws` hub (`/ws?matchId=demo&since=N`), race-free replay with live event buffering, deduplication, heartbeat cleanup, backpressure limits, exponential-backoff reconnect, and 50-client load test.
- **M4 – Over Predictions & Live Leaderboard:** Predict `0-5`, `6-10`, or `11+` runs for upcoming overs; server-side locking on first ball (even wides/no-balls); single-time atomic scoring (`10` exact / `3` adjacent / `0` mismatch, extras included); real-time WS leaderboard updates.
- **M5 – Fan Zone Real-Time Chat:** Per-user rolling rate limit (**5 msgs / 10s** → HTTP `429`), two-stage moderation (deterministic filter + AI moderation → HTTP `422`), **fail-closed (`503`)** on AI outage so unmoderated messages are never published.
- **M6 – Grounded Multi-Provider AI (`AI_PROVIDER=auto`):**
  - Asynchronous **6-ball batched commentary** with independent per-`(provider, model)` RPM/TPM/RPD quota tracking, automatic failover (**Google Gemini → Gemma 4 → Groq**), delivery consistency & numeric grounding checks, restart recovery, and honest `AI` vs `FALLBACK` labels.
  - Grounded **Ask the Match** (`POST /api/matches/:id/ask`) computing verified stats from Postgres, numeric claim validation, prompt-injection defense, and explicit refusal when data is insufficient.
  - Auto-generated 3-bullet **Innings Summaries** at innings end.
- **M7 – Broadcast Cricket UI/UX & Transparency:** Floodlit stadium hero, dynamic team themes, inline SVG flags, color-coded delivery pills, non-blocking `FOUR!` / `SIX!` / `WICKET!` flashes, mobile bottom tab bar (`0` page-level horizontal overflow tested on `/`, `/dashboard`, `/leaderboard`, `/login`, `/signup`, `/about`, and `/privacy` at `320px`, `375px`, `393px`, and `430px`), loading/empty/error states, ARIA live regions, reduced-motion support, global footer, and dedicated About & Privacy Policy pages.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite 6, TypeScript 5, Tailwind CSS 3, React Router v6, Axios, Lucide React, Native `WebSocket` |
| Backend | Node.js 20, Express 4, TypeScript 5, `ws` 8, Zod 3, `jsonwebtoken` 9 (`HS256`), `bcryptjs`, Helmet 8, CORS, `express-rate-limit` |
| Database | PostgreSQL 16 Alpine (self-hosted in Docker on EC2, private network; Neon supported as optional alternative), Prisma ORM v6 |
| AI | Server-side multi-provider failover: Google AI (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemma-4-26b-a4b-it`, `gemma-4-31b-it`) with Groq backup (`openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`, `openai/gpt-oss-20b`) |
| Infrastructure & CI | AWS EC2 (Ubuntu, `ap-southeast-1`), Docker & Docker Compose, Host Nginx, DuckDNS, Let's Encrypt TLS, GitHub Actions, Vitest 3, Supertest |

## Security & Transparency Measures

- **`bcryptjs` password hashing** (plus dummy `bcrypt.compare` when an email does not exist on login to mitigate timing-based user enumeration).
- **JWT `HS256` algorithm enforcement** on both `jwt.sign` and `jwt.verify` (blocks `alg: "none"` / algorithm-confusion attacks).
- **Server-side RBAC** (`FAN` / `ADMIN`); public signup strips any caller-supplied role and always creates `FAN`.
- **Zod input validation** with `.strip()`, explicit length caps, and `express.json({ limit: '100kb' })`.
- **Rate limiting** (`express-rate-limit` on `/api/auth/login` & `/api/auth/signup` with `trust proxy = 1` for real client IP behind Nginx, plus rolling 5 msgs / 10s chat limit).
- **Helmet security headers** (strict API CSP `default-src 'none'`, `frame-ancestors 'none'`, `no-referrer`, `DENY` framing, `nosniff`).
- **Direct Nginx API/WS routing** to `127.0.0.1:4000` (backend port stays off the public Internet; `/api/*` and `/ws` terminate TLS at host Nginx).
- **Independent project disclaimers** placed prominently above both Login and Signup forms, in `index.html` metadata, and in the global footer.
- **Dedicated `/about` and `/privacy` pages** explaining simulated data, non-affiliation, no real-money wagering, and exact data/auth/AI handling.
- **Safe admin diagnostics** (`GET /api/admin/system-status`, `ADMIN`-only) with zero secret or credential exposure.

## Application Routes

| Route | Description |
| --- | --- |
| `/` | Live Match Centre (`IND vs AUS` scoreboard, commentary, scorecard, summary, Predict, Fan Zone, AI Analyst) |
| `/landing` | Product Landing / Hero Page |
| `/matches/:id` | Parameterized Match Centre route (defaults to `demo`) |
| `/dashboard` | Match Centre Dashboard (personalized greeting, live score, progress bar, AI insights, stats, podium, quick access) |
| `/status` | Alias rendering the Match Centre Dashboard |
| `/leaderboard` | Top-3 Podium & Full Rankings |
| `/predictions` | My Prediction History |
| `/admin` | Admin Simulator Controls (`ADMIN` only) |
| `/admin/system` | Admin System Diagnostics (`ADMIN` only — health, DB latency, WS counts, AI quotas, queue & moderation stats) |
| `/login` · `/signup` | Split-Screen Auth Pages with independent assessment disclaimer |
| `/about` | Independent Project Overview, Non-Affiliation & Simulated Match Notice |
| `/privacy` | Privacy Policy & Actual Data Handling Summary |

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
Update `backend/.env` with your local or Neon credentials (**never commit `.env` files**):
- `DATABASE_URL` — pooled connection string (or local Docker Postgres URL)
- `DATABASE_URL_UNPOOLED` — **required by Prisma** (`directUrl` in `backend/prisma/schema.prisma`) for migrations against Neon; use the same URL locally
- `JWT_SECRET` — random 32+ character string (required in production)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` — used by `prisma:seed`
- `AI_PROVIDER=auto`, `GEMINI_API_KEY`, and/or `GROQ_API_KEY` (optional; deterministic fallback is used when unset)

*(All required backend environment variable placeholders — including `DATABASE_URL_UNPOOLED` — are listed in [`backend/.env.example`](backend/.env.example).)*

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

## Production Deployment (AWS EC2 – Self-Hosted PostgreSQL 16)

Production runs on an **AWS EC2 `t3.small` (Ubuntu, Singapore)** instance using [`docker-compose.ec2.yml`](docker-compose.ec2.yml) and a root server-side `.env` file (created from [`.env.example`](.env.example), never committed).

- **Private database:** `postgres:16-alpine` runs on the internal Docker bridge network (`postgres:5432`) with persistent volume `postgres_data`, `shared_buffers=128MB`, `max_connections=50`, and **no publicly exposed database port**.
- **Guaranteed internal DB URLs:** `docker-compose.ec2.yml` explicitly constructs both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` from `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` targeting `postgres:5432?schema=public`, so legacy Neon URLs left in `.env` cannot accidentally reconnect the backend to Neon.
- **Standalone file vs. active EC2 override:** [`docker-compose.ec2.yml`](docker-compose.ec2.yml) is a **standalone** Compose configuration in this repository, whereas the currently running EC2 deployment uses base `docker-compose.yml` + a server-side override file. Before switching or redeploying, keep the same Compose project name (`-p <project>` or directory name) and inspect existing volume names (`docker volume ls`) so the running `postgres_data` volume is preserved (never run `docker compose down -v`).
- **Loopback bindings:** Frontend binds to `127.0.0.1:8080`, backend binds to `127.0.0.1:4000`, and host Nginx handles Let's Encrypt TLS termination.
- **Same-origin requests:** Frontend API and WebSocket requests use same-origin URLs (`VITE_API_URL=""`, `VITE_WS_URL=""`), proxied through host Nginx over HTTPS/WSS.
- **Neon migration note:** Production previously used Neon PostgreSQL until its free-tier **5 GB monthly network transfer quota** was exhausted. A **fresh self-hosted PostgreSQL 16 database was initialized** — existing Neon data was **not** transferred. Neon remains supported as an optional alternative by overriding `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.

Deploy updates manually on EC2:

```bash
git pull origin main
docker compose -f docker-compose.ec2.yml build backend frontend
docker compose -f docker-compose.ec2.yml up -d
```

For full migration, seeding, backup (`pg_dump`), and recovery instructions, see [docs/deployment.md](docs/deployment.md).

## CI & Testing

- **Automated CI (GitHub Actions — [`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs on every push/PR to `main` or `master` (backend Prisma validate/generate, typecheck, build, and Vitest suite; frontend typecheck and Vite build).
- **Latest Verified CI Run:** Commit `cf9da22` — **passed in 47 seconds** (automated CI only; **production EC2 deployment is manual**).
- **Local Verification:** `npm --prefix backend test` — **10 test files, 51/51 tests passing**.
- **Run tests locally:**
  ```bash
  npm --prefix backend test
  npm --prefix backend run test:ws-load
  npm run typecheck
  npm run build
  ```

## Dedicated Test Login Instructions

- **Testing as a Fan (Live or Local):** Do not reuse real passwords from other sites. Open `/signup` on the live app (or `http://localhost:5173/signup` locally) and register a fresh account with a unique demo password (for example, `evaluator@example.com` + a unique 8+ character password). Every public signup automatically receives the `FAN` role and unlocks over predictions, prediction history, Fan Zone chat, and leaderboard participation.
- **Testing Admin Controls (Local Development Only):** Production administrator credentials are **intentionally excluded** from this repository. To test `/admin` and `/admin/system` locally, set your own `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` and run `npm --prefix backend run prisma:seed`, then log in at `/login`.

## AI Development Usage Log

This log accurately summarizes how AI assistance was used during development without fabricating exact prompt histories or unrecorded session transcripts:

| Area | How AI Assistance Was Used | Human Verification Performed |
| --- | --- | --- |
| **Scaffolding & Architecture** | Drafting modular Express/TypeScript/React file layouts, Prisma schema structure, and Zod validators | Reviewed file separation, env validation, and API contracts |
| **Backend Engine & Realtime** | Implementing cricket engine logic, transactional simulator, native `ws` replay hub, and prediction scoring | Verified with Vitest unit/concurrency tests (`51/51`) and live 50-client WS load tests |
| **Multi-Provider AI Integration** | Structuring 6-ball batched commentary, grounding checks, fail-closed moderation, and Gemini → Gemma → Groq failover | Verified with live API probes, 5-minute stability run, and prompt-injection tests |
| **UI, Responsiveness & Transparency** | Redesigning broadcast UI, Match Dashboard, Admin Diagnostics, About/Privacy pages, auth disclaimers, and `320px–430px` overflow fixes | Verified with `tsc`, `vite build`, and multi-viewport browser checks |
| **Security & Documentation** | Auditing headers, JWT `HS256` pinning, `trust proxy`, dummy bcrypt check, Git secret scan, and writing `README.md`, `ARCHITECTURE.md`, and `docs/*.md` | Re-verified via live HTTP header/JWT checks, secret scan across all 6 commits, and `git status` |

*Exact historical chat timestamps and verbatim prompt logs are not stored in this repository and are therefore not fabricated here.*

## Known Limitations

- **Simulated data only:** Matches, scores, and player figures are generated by a self-built simulator, not official live cricket feeds.
- **External AI availability & quotas:** Free-tier AI providers may hit rate limits or temporary outages; multi-provider failover mitigates this, and deterministic fallback commentary is explicitly labelled `FALLBACK` / `Auto` (never `AI`).
- **Fail-closed chat moderation:** If all configured AI moderation providers are unavailable, chat returns HTTP `503` rather than publishing unmoderated messages.
- **JWT stored in `localStorage`:** Compatible with the Bearer-token evaluation contract; migrating to `HttpOnly; Secure; SameSite` cookies would require a broader architectural change.
- **Dependency audit findings:** `npm audit --omit=dev` flags high/moderate advisories requiring breaking major upgrades (`zod@4`, `react-router-dom@7`, and Prisma CLI/config transitive deps `deepmerge-ts`/`effect`), which require separate regression assessment before upgrading.
- **Pending Google Safe Browsing review:** A security review request has been submitted in Google Search Console following the transparency and security updates and is currently **pending**. Do not assume the warning is cleared until independently verified.
- **Single-instance in-memory WS hub & rate limiter:** Verified for 50 simultaneous clients (`max 8 ms` local / `max 11 ms` Neon fan-out in live tests); horizontal scaling across multiple nodes requires Redis Pub/Sub and a Redis-backed rate limiter.

## Documentation

- [Architecture & Design Decisions](ARCHITECTURE.md)
- [Architecture Overview](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database.md)
- [API Reference](docs/api.md)
- [WebSocket Protocol & Replay](docs/websocket.md)
- [AI Guardrails & Quota Safety](docs/ai-guardrails.md)
- [Testing Guide & Results](docs/testing.md)
- [Deployment Guide (Docker, Neon, EC2, Nginx)](docs/deployment.md)
- [20-Minute Technical Walkthrough & Interview Guide](docs/walkthrough.md)
- [Progress & Requirement Traceability](docs/progress.md)
