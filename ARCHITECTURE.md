# Krikbuzz Live – Architecture & Design Decisions

> **Note:** Krikbuzz Live is an independent cricket simulation project developed by **Manvith R K** for the AccioJob Round 2 Full Stack Developer assessment. It is not affiliated with Cricbuzz, BCCI, ICC, or any official cricket organization.

---

## 1. High-Level System Architecture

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
    BE -. "Future Horizontal Scaling" .-> Redis[("Redis Pub/Sub & Rate Limit")]
```

In production on AWS EC2 (`t3.small`, Ubuntu, `ap-southeast-1` Singapore), frontend API and WebSocket requests use **same-origin URLs** (`VITE_API_URL=""`, `VITE_WS_URL=""`) so host Nginx terminates TLS once and proxies `/api/*` and `/ws` directly to the backend container bound to `127.0.0.1:4000`. PostgreSQL 16 Alpine runs inside the same EC2 instance on a private Docker bridge network (`postgres:5432`, persistent volume `postgres_data`, no publicly exposed port). *(Migrated from Neon after its free-tier 5 GB monthly transfer quota was exhausted; fresh DB initialized — prior Neon data was not transferred.)*

### Backend Layering
1. **Routes (`backend/src/routes/`)** — Map HTTP paths to middleware (`authenticate`, `requireRole`, rate limiters) and controllers.
2. **Controllers (`backend/src/controllers/`)** — Parse/validate inputs with Zod, invoke services, and return JSON with exact HTTP status codes.
3. **Services (`backend/src/services/`)** — Business logic: `AuthService`, `MatchService`, `MatchSimulatorService`, `PredictionService`, `ChatService`, `ChatModerationService`, `CommentaryService`, `AskMatchService`, `InningsSummaryService`, `SystemStatusService`, and `aiProvider.service.ts`.
4. **Match Engine (`backend/src/engine/cricketEngine.ts`)** — Pure TypeScript cricket rules, extras/rotation math, and crash-safe state reconstruction from persisted `Ball` rows.
5. **Repositories & Prisma (`backend/src/repositories/`, `backend/prisma/`)** — Database queries, unique constraints, and transactional writes.
6. **WebSocket Hub (`backend/src/ws/wsHub.ts`)** — Native RFC 6455 `ws` server with ordered replay, live buffering, heartbeat, and backpressure limits.
7. **Config & Middleware (`backend/src/config/env.ts`, `backend/src/middleware/`)** — Zod env validation, `trust proxy = 1`, Helmet headers, CORS, `HS256` JWT auth, and centralized error handling.

---

## 2. Database Model & Relationships

PostgreSQL 16 Alpine (self-hosted inside Docker on EC2 in production; Neon supported as an optional alternative) managed by **Prisma ORM v6** ([`backend/prisma/schema.prisma`](backend/prisma/schema.prisma)). Both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (`directUrl`) point to `postgres:5432` inside the private Docker network (for Neon, use pooled + direct URLs respectively).

```mermaid
erDiagram
    User ||--o{ Prediction : submits
    User ||--o{ ChatMessage : posts
    Team ||--o{ Player : has
    Team ||--o{ Match : "plays as teamA/teamB"
    Team ||--o{ MatchCycle : "bats first / wins"
    Team ||--o{ Innings : "bats / bowls"
    Match ||--o{ MatchCycle : runs
    Match ||--o{ Ball : records
    Match ||--o{ Prediction : hosts
    Match ||--o{ ChatMessage : hosts
    MatchCycle ||--o{ Innings : contains
    MatchCycle ||--o{ Ball : contains
    MatchCycle ||--o{ Prediction : scopes
    MatchCycle ||--o{ InningsSummary : summarizes
    Innings ||--o{ Ball : contains
    Innings ||--o| InningsSummary : has
    Player ||--o{ Ball : "striker / non-striker / bowler / dismissed"
```

### Core Models & Key Constraints

| Model | Purpose | Key Constraints / Indexes |
| --- | --- | --- |
| `User` | Fans (`FAN`) and seeded admins (`ADMIN`) | `email` unique (lowercase); `passwordHash` excluded from public selects |
| `Team` | Cricket teams (`IND`, `AUS`) | `code` unique |
| `Player` | 11-player squads per team | `@@unique([teamId, name])`, `@@index([teamId, battingOrder])` |
| `Match` | Persistent match container (`id = "demo"`) | Monotonic `lastSeq` across looped games; `currentCycleNumber` |
| `MatchCycle` | One complete T20 game in the infinite loop | `@@unique([matchId, cycleNumber])`, `@@index([matchId, status])` |
| `Innings` | Team totals, extras, wickets, legal balls | `@@unique([matchCycleId, inningsNumber])` |
| `Ball` | Immutable delivery ledger + AI commentary | `@@unique([matchId, seq])` (replay index), `@@index([matchCycleId, inningsNumber, overNumber])` |
| `Prediction` | One over-run bucket pick (`0-5`/`6-10`/`11+`) | `@@unique([userId, matchCycleId, inningsNumber, overNumber])` (prevents duplicates per game while letting users play new cycles) |
| `ChatMessage` | Accepted, moderated fan chat messages | `@@index([matchId, createdAt])` |
| `InningsSummary` | 3 verified highlights at end of innings | `inningsId` unique; `source` (`AI` \| `FALLBACK`) |

---

## 3. Key Design Decisions

1. **Native `ws` over Socket.IO:** Satisfies the evaluation contract (`/ws?matchId=demo&since=N`) directly with lightweight RFC 6455 frames and zero proprietary framing overhead.
2. **Race-free Ordered Replay + Live Buffering:** `WsHub` registers every new client in `state = "replaying"` with `liveBuffer = []` **before** awaiting PostgreSQL replay queries. Live balls committed mid-query enter `liveBuffer`; once DB replay finishes, `liveBuffer` is sorted, deduplicated against `lastSentSeq`, and drained synchronously before flipping to `state = "live"`. The client (`useMatchStream`) stores `lastSeq` in `localStorage`, reconnects with jittered exponential backoff (`500ms → 15s`), and triggers REST catch-up if a gap appears.
3. **Separate `MatchCycle` with Monotonic `Match.lastSeq`:** Keeps the mandatory match ID `"demo"` and strictly increasing sequence numbers forever across match resets while isolating innings stats and prediction uniqueness per game.
4. **Persist-Before-Broadcast & Crash Recovery:** Every delivery is committed inside a PostgreSQL transaction before `wsHub.broadcastBall(event)` runs. On restart, `reconstructInningsState()` rebuilds exact crease state purely from persisted `Ball` rows.
5. **Transactional Prediction Locking & Atomic Scoring:** Over locking checks `tx.ball.count({ matchCycleId, inningsNumber, overNumber }) > 0` so even an illegal first ball (wide/no-ball) locks predictions immediately. Scoring uses conditional `updateMany({ where: { id, status: 'PENDING' } })` inside a transaction to prevent double-scoring under concurrency.
6. **Non-Blocking 6-Ball Batched Multi-Provider AI:** Live ball broadcasts never wait for AI. `CommentaryService` persists immediate honest `FALLBACK` text and upgrades entries in place via a separate `commentary` WS event after validating exact-once `seq` JSON output, delivery consistency, and numeric grounding. `AiQuotaManager` tracks RPM/TPM/RPD independently per `(provider, model)` with automatic failover (`Gemini → Gemma 4 → Groq`).
7. **Fail-Closed Moderation & Grounded Q&A:** Chat enforces a rolling 5 msgs / 10s limit (`429`), deterministic + AI moderation (`422`), and fails closed (`503`) if AI moderation is unavailable. `AskMatchService` computes authoritative stats deterministically from PostgreSQL, validates every numeric claim in LLM output, blocks prompt-injection attempts, and returns an explicit refusal when data is insufficient.
8. **Security Baseline:** `bcryptjs` hashing (with dummy `bcrypt.compare` mitigation for missing login emails), `HS256`-pinned JWT sign/verify, `.strip()` Zod schemas forcing `role: "FAN"` on signup, `trust proxy = 1` behind Nginx, explicit Helmet headers (`default-src 'none'`, `no-referrer`, `DENY`), and sanitized `ADMIN`-only diagnostics (`GET /api/admin/system-status`).

---

## 4. Technical Trade-Offs

| Area | Current Choice | Trade-Off / Limitation | Future Path at Scale |
| --- | --- | --- | --- |
| **WebSocket Fan-Out** | Single-node in-memory `WsHub` | Simple, zero extra infra, verified `max 8 ms` local / `11 ms` Neon at 50 clients; limited to 1 Node instance | Stateless WS nodes + **Redis Pub/Sub** + Redis replay ring buffer |
| **Chat Rate Limiter** | In-memory rolling window per user | Exact 5/10s enforcement with zero latency on 1 node; resets on restart & not shared across replicas | Redis sorted-set Lua script (`ZREMRANGEBYSCORE` + `ZCARD`) |
| **Auth Token Storage** | JWT in `localStorage` (`Bearer` header) | Matches mandatory Bearer API evaluation contract; higher XSS exposure if a script flaw ever occurred | `HttpOnly; Secure; SameSite=Strict` cookies + CSRF token |
| **Reconnect Snapshot** | Per-client DB query on WS open | Always authoritative; 50 simultaneous connects over high-RTT remote DB queued ~12s before live mode | Co-locate EC2 & Neon (`ap-southeast-1`) + 1–2s in-memory snapshot cache |
| **AI Free-Tier Quotas** | Google AI primary + Groq backup | Zero billing required, 100% AI in 5-min test; daily RPD caps (`500` on Flash Lite) trigger fallback to Gemma/Groq | Higher-tier quota or slower simulator interval |
| **Match Data** | Self-built T20 simulator | Zero external API dependencies, always live, testable edge cases; not real international cricket | Clearly labelled as simulation across UI, metadata, and About page |

---

## 5. Related Documentation

- [README.md](README.md) — Setup, routes, deployment, CI, test login, AI usage log, and limitations
- [docs/database.md](docs/database.md) — Full model & enum field reference
- [docs/api.md](docs/api.md) — REST endpoint contracts & status codes
- [docs/websocket.md](docs/websocket.md) — Replay sequence diagram & message contracts
- [docs/ai-guardrails.md](docs/ai-guardrails.md) — Grounding, consistency, moderation & quota details
- [docs/testing.md](docs/testing.md) — Automated suites & live verification results
- [docs/deployment.md](docs/deployment.md) — EC2, Docker Compose override, Nginx & Neon guide
- [docs/walkthrough.md](docs/walkthrough.md) — 20-minute walkthrough & interview Q&A
- [docs/progress.md](docs/progress.md) — M1–M7 requirement traceability
