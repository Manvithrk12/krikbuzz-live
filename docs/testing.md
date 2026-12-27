# Testing Guide & Actual Results

Krikbuzz Live is verified across automated unit/contract tests, live Neon PostgreSQL integration checks, 50-client WebSocket load tests, security header/JWT probes, and desktop/mobile browser verification.

## Test Suites

Run from the repository root:

```bash
# Backend unit, API contract, multi-provider failover, admin diagnostics & WS replay tests
npm --prefix backend test

# Standalone 50-client live WebSocket load test (requires running backend)
npm --prefix backend run test:ws-load

# Typechecks & production builds
npm run typecheck
npm run build
```

## Automated Test Results (Verified)

- **Backend Vitest Suite:** **10 test files passed, 51/51 tests passed**
  - `tests/health.test.ts` (2) — `GET /api/health` contract (`{"status":"ok"}`), 404 JSON handler.
  - `tests/auth.test.ts` (7) — signup always creates `FAN`, duplicate `409`, validation `400`, login `200`, generic `401`, no `passwordHash`, Bearer JWT `/me`, `requireRole('ADMIN')` `403`.
  - `tests/cricketEngine.test.ts` (5) — overs/CRR/RRR formatting, wides & no-balls do not increment legal balls, strike & bowler rotation, wickets/run-out rules, innings transitions, chase/defense/tie outcomes.
  - `tests/matches.api.test.ts` (5) — `GET /api/matches`, ordered `GET /api/matches/:id/balls?since=N`, negative `since` `400`, `401`/`403`/`200` on `POST /api/matches/:id/simulate`, `start`/`stop`/`reset` actions.
  - `tests/wsHub.test.ts` (3) — live event buffering during delayed replay (0 duplicates/gaps), invalid `since` closes with code `1008`, **50-client load test with mid-stream disconnect & reconnect replay**.
  - `tests/predictions.test.ts` (8) — `0-5`/`6-10`/`11+` bucket scoring (10/3/0 pts incl. extras), server-side over locking (incl. wide/no-ball start), accuracy math, `401`/`400`/`201`/`409` contracts, leaderboard & history endpoints.
  - `tests/chat.test.ts` (6) — auth & sanitization, cricket slang allowed, rolling 5 msgs / 10s rate limit (`429` + `Retry-After` + user isolation + cooldown recovery), `422` deterministic block, `422` AI block, `503` fail-closed AI outage.
  - `tests/ai.test.ts` (7) — numeric grounding guard, retry + honest `FALLBACK` label, hallucination rejection, `POST /api/matches/:id/ask` verified answers + refusal + prompt injection guard, 3 factual innings highlights, `<think>` stripping & priority-aware `AiQuotaManager`, batched JSON validation.
  - `tests/multiProvider.test.ts` (4) — Google AI primary → Groq backup failover on `429`, non-retry on permanent `404`, quota isolation per `(provider, model)`.
  - `tests/adminStatus.test.ts` (4) — `401` unauth, `403` `FAN`, `200` `ADMIN` diagnostics with zero secret leakage, sanitized `degraded` status on DB error.

## GitHub Actions CI

- Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)
- Runs on push/PR to `main` or `master` (automated CI only — **production EC2 deployment is manual**).
- Latest verified CI commit: **`cf9da22`** — **passed in 47 seconds**.

## Live Integration Checks (Actual Results)

- **Previous Cloud Neon Check (pre-migration):** Applied `0001_init` on Neon (`ap-southeast-1`); verified signup, scored prediction (`+3 pts`, `SCORED`), 4 accepted chat messages, and monotonic `lastSeq` (`472 → 473`) persisted cleanly across a backend restart. *(Production later migrated to self-hosted PostgreSQL 16 on EC2 after Neon's 5 GB monthly transfer quota was exhausted; fresh DB initialized.)*
- **Predictions & Locking:** Invalid bucket `400`, locked current over `409`, valid upcoming over `201`, duplicate `409`, concurrent race `[201, 409]`.
- **Fan Chat & Moderation:** Abusive message `422` (`0` persisted, `0` WS broadcasts); concurrent 6-message burst returned `429` with `Retry-After: 10`.
- **Multi-Provider AI Stability (5-min run at 24 balls/min, 6-ball batch):** `33/33` batches succeeded, **`118/118` matured balls (`100.0%`) upgraded to `AI` commentary**, `0` permanent fallbacks, `0` overflow drops, `0` HTTP `429`s. Live failover verified to `gemma-4-26b-a4b-it` and Groq (`openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`).
- **50-Client WebSocket Load Tests (Actual Runs):**
  - Local Postgres (`since=7376`, 12s window): `50` clients, `250` live samples, **p50 = 3 ms | p95 = 7 ms | max = 8 ms**, `0` dupes/gaps/out-of-order/errors.
  - Remote Neon (`since=404`, 35s window): `50` clients, `150` live samples, **p50 = 6 ms | p95 = 10 ms | max = 11 ms**, `0` dupes/gaps/out-of-order/errors. *(Note: an earlier 12s remote-Neon run returned `0` live samples because all 50 clients spent the initial ~12s completing remote snapshot queries before transitioning from `replaying` to `live`.)*
- **Security Headers & JWT Probe:** Verified `content-security-policy: default-src 'none'...frame-ancestors 'none'`, `referrer-policy: no-referrer`, `x-frame-options: DENY`, `x-content-type-options: nosniff`, `HS256` token header, and `401` rejection on forged `alg: "none"` JWT.
- **Mobile Responsiveness (`320px`, `375px`, `393px`, `430px`):** Tested routes `/`, `/dashboard`, `/leaderboard`, `/login`, `/signup`, `/about`, and `/privacy` with `body` `overflow-x-hidden` removed — **`0` page-level horizontal overflow**, `0` console errors, `0` failed HTTP requests. *(Other routes such as `/predictions`, `/admin`, `/admin/system`, and `/landing` were not re-measured across all four narrow viewports in that pass.)*
