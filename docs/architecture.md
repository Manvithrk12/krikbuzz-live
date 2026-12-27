# Architecture Overview

Krikbuzz Live uses a clean monorepo separating the **React + Vite client** from the **Express + native WebSocket backend**, deployed via Docker Compose behind host Nginx on AWS EC2 (`ap-southeast-1`, Singapore).

## Production Deployment Architecture

```mermaid
flowchart LR
    Browser["User Browser\n(HTTPS / WSS)"] --> DNS["DuckDNS\nkrikbuzz-live-app.duckdns.org"]
    subgraph EC2["AWS EC2 (t3.small, Ubuntu, ap-southeast-1)"]
        Nginx["Host Nginx Reverse Proxy\n(Let's Encrypt TLS Termination)"]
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
    BE -->|"Primary -> Fallback"| AI["Multi-Provider AI\n(Gemini -> Gemma -> Groq)"]
    GH["GitHub Push / PR"] --> CI["GitHub Actions CI\n(Typecheck, Build, 51 Tests)"]
    CI -. "Manual SSH Deploy" .-> Nginx
    BE -. "Future Scaling" .-> Redis[("Redis Pub/Sub & Rate Limit")]
```

## Internal Backend Layering

To keep business logic modular and interview-ready, concerns stay strictly separated:

1. **Routes** (`backend/src/routes/`) — map HTTP paths to middleware (`authenticate`, `requireRole`, rate limiters) and controllers.
2. **Controllers** (`backend/src/controllers/`) — validate request payloads with Zod, invoke services, and return clean HTTP status codes and JSON.
3. **Services** (`backend/src/services/`) — house domain logic (`AuthService`, `MatchService`, `MatchSimulatorService`, `PredictionService`, `ChatService`, `ChatModerationService`, `CommentaryService`, `AskMatchService`, `InningsSummaryService`, `SystemStatusService`, and `aiProvider.service.ts`).
4. **Match Engine** (`backend/src/engine/cricketEngine.ts`) — pure TypeScript cricket rules and state reconstruction from persisted `Ball` rows.
5. **Repositories & Prisma** (`backend/src/repositories/`, `backend/src/db/`, `backend/prisma/`) — database queries, unique constraints, and transactions.
6. **WebSocket Hub** (`backend/src/ws/wsHub.ts`) — native `ws` server with pre-query `replaying` registration, `liveBuffer`, heartbeat cleanup, and backpressure protection.
7. **Config & Middleware** (`backend/src/config/env.ts`, `backend/src/middleware/`) — Zod env validation, `trust proxy = 1`, Helmet CSP/security headers, CORS, JWT verification (`HS256`), and centralized error handling.

## Key Environment Variables

### Backend (`backend/.env`)
- **Core:** `NODE_ENV`, `PORT` (`4000`), `FRONTEND_ORIGIN` (comma-separated allowed CORS origins)
- **Database:** `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (both point to `postgres:5432` on the private EC2 Docker network; for optional Neon cloud deployments, use pooled + direct URLs respectively)
- **Auth:** `JWT_SECRET` (min 32 chars in production), `JWT_EXPIRES_IN` (`7d`), `BCRYPT_ROUNDS` (`10`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`
- **Simulator:** `SIMULATOR_INTERVAL_MS` (`2500`), `SIMULATOR_AUTO_START` (`true`)
- **Multi-Provider AI:** `AI_PROVIDER` (`auto` | `gemini` | `groq` | `none`), `GEMINI_API_KEY`, `GROQ_API_KEY`, per-workload model vars (`GEMINI_*_MODEL`, `GEMINI_*_FALLBACK_MODEL`, `GROQ_*_MODEL`), `AI_TIMEOUT_MS`, `AI_RPM_LIMIT`, `AI_COMMENTARY_RPM_LIMIT`, `AI_RPD_LIMIT`, `AI_TPM_LIMIT`, `AI_COMMENTARY_BATCH_SIZE`, `AI_COMMENTARY_BATCH_WAIT_MS`, `AI_COMMENTARY_MAX_QUEUE`
- **Chat:** `CHAT_RATE_LIMIT_MAX` (`5`), `CHAT_RATE_LIMIT_WINDOW_MS` (`10000`)

### Frontend (`frontend/.env`)
- In **production**, API and WebSocket requests use **same-origin URLs** (`VITE_API_URL=""` and `VITE_WS_URL=""`), so the browser sends requests to `https://krikbuzz-live-app.duckdns.org/api/*` and `wss://krikbuzz-live-app.duckdns.org/ws`, routed by host Nginx to `127.0.0.1:4000`.
- For **local development**, set `VITE_API_URL=http://localhost:4000` (no trailing slash) and `VITE_WS_URL=ws://localhost:4000/ws`.
