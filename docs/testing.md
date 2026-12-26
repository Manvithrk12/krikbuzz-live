# Testing Guide & Actual Results

Krikbuzz Live is verified across unit tests, API contract tests, concurrency tests, live WebSocket load tests, and browser visual inspection.

## Test Suites

Run from the repository root:

```bash
# Backend unit, API contract, and 50-client WS replay tests
npm --prefix backend test

# Standalone 50-client live WebSocket load test (requires running backend)
npm --prefix backend run test:ws-load

# Typechecks & production builds
npm run typecheck
npm run build
```

## Automated Test Results (Phase 8 Audit)

- **Backend Vitest Suite:** **8 test files passed, 42/42 tests passed**
  - `tests/health.test.ts` (2) — `GET /api/health` contract (`{"status":"ok"}`), 404 JSON handler.
  - `tests/auth.test.ts` (7) — signup always creates `FAN`, duplicate `409`, validation `400`, login `200`, generic `401`, no `passwordHash`, Bearer JWT `/me`, `requireRole('ADMIN')` `403`.
  - `tests/cricketEngine.test.ts` (5) — overs/CRR/RRR formatting, wides & no-balls do not increment legal balls, strike & bowler rotation, wickets/run-out rules, innings transitions, chase/defense/tie outcomes.
  - `tests/matches.api.test.ts` (5) — `GET /api/matches`, ordered `GET /api/matches/:id/balls?since=N`, negative `since` `400`, `401`/`403`/`200` on `POST /api/matches/:id/simulate`, `start`/`stop`/`reset` actions.
  - `tests/wsHub.test.ts` (3) — live event buffering during delayed replay (0 duplicates/gaps), invalid `since` closes with code `1008`, **50-client load test with mid-stream disconnect & reconnect replay**.
  - `tests/predictions.test.ts` (8) — `0-5`/`6-10`/`11+` bucket scoring (10/3/0 pts incl. extras), server-side over locking (incl. wide/no-ball start), accuracy math, `401`/`400`/`201`/`409` contracts, leaderboard & history endpoints.
  - `tests/chat.test.ts` (6) — auth & sanitization, cricket slang allowed, rolling 5 msgs / 10s rate limit (`429` + `Retry-After` + user isolation + cooldown recovery), `422` deterministic block, `422` AI block, `503` fail-closed AI outage.
  - `tests/ai.test.ts` (6) — numeric grounding guard, retry + honest `FALLBACK` label, hallucination rejection, `POST /api/matches/:id/ask` verified answers + refusal + prompt injection guard, 3 factual innings highlights, Qwen `<think>` stripping & priority-aware `AiQuotaManager`.

## Live Integration Checks Performed

- **PostgreSQL Migration & Seed:** Applied `0001_init` cleanly against Docker Postgres 16; seeded admin, India & Australia squads, `demo` match, cycle #1, and innings #1.
- **Concurrent Prediction Race Check:** Two simultaneous `POST /api/matches/demo/predictions` calls for the same open over returned exact `[201, 409]`; locked current over returned `409`.
- **Live Fan Chat Check:** Abusive message returned `422` (0 persisted, 0 WS broadcasts). Six rapid valid messages returned `[201, 201, 201, 201, 201, 429]` with exact 5 WS broadcasts.
- **Live Groq AI Probe (`qwen/qwen3.8-27b`):**
  - Confirmed real LLM commentary generation (`seq=3527 source=AI`).
  - Discovered Groq free-tier **10 RPM** limit triggered `429` when commentary ran uncapped on every 2.5s ball (24 balls/min). Added priority-aware `AiQuotaManager` (`AI_RPM_LIMIT=9`, `AI_COMMENTARY_RPM_LIMIT=4`) + `<think>` tag stripping + no-retry-on-429 for low-priority commentary so interactive Chat Moderation and Ask the Match always retain quota headroom.
- **Live 50-Client WebSocket Fan-Out Load Test (`since=3641`, 8.5s, 3 live deliveries):**
  - Clients: **50** | Live samples: **150**
  - Latency: **p50 = 5 ms | p95 = 9 ms | max = 9 ms** (requirement: `< 1000 ms`)
  - Duplicates: **0** | Out-of-order: **0** | Sequence gaps: **0** | Errors: **0**
- **Frontend Visual Inspection:** Checked at `1440×900` desktop and `390×844` mobile — zero broken images, zero horizontal overflow, zero console/CSS errors on `http://localhost:5173`.
