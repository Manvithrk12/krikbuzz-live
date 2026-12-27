# 20-Minute Technical Walkthrough & Interview Guide

This guide walks you through **Krikbuzz Live** end-to-end and gives clear, interview-ready answers to the 8 core engineering questions.

---

## Suggested 20-Minute Demo Agenda

1. **0:00 – 2:00 | Product Overview:** Open `/landing`, `/`, and `/dashboard`. Point out the `LIVE SIMULATION` badge, independent project disclaimer, `/about` and `/privacy` links, dynamic team themes (`IND`/`AUS`), real-time delivery chips, and mobile bottom nav (`320px–430px`).
2. **2:00 – 5:00 | Match Engine & Simulator (M2):** Show [`cricketEngine.ts`](../backend/src/engine/cricketEngine.ts) and [`matchSimulator.service.ts`](../backend/src/services/matchSimulator.service.ts). Explain legal vs illegal deliveries, crash recovery via persisted `Ball` rows, and looping `MatchCycle` with monotonic `Match.lastSeq`.
3. **5:00 – 9:00 | WebSockets, Replay & 50-Client Load Test (M3):** Show [`wsHub.ts`](../backend/src/ws/wsHub.ts) and [`useMatchStream.ts`](../frontend/src/hooks/useMatchStream.ts). Walk through DevTools → Network → WS frames, kill/restart backend briefly to show automatic reconnect + replay, and run `npm --prefix backend run test:ws-load`.
4. **9:00 – 12:00 | Auth, RBAC & Admin Dashboard (M1):** Show signup stripping `role`, `HS256`-pinned JWT, dummy `bcrypt.compare` mitigation on missing emails, `requireRole('ADMIN')`, `/admin` simulator controls, and `/admin/system` diagnostics (`403` for fans).
5. **12:00 – 15:00 | Predictions & Real-Time Leaderboard (M4):** Submit a prediction for the next open over, wait for over completion, and watch **Top Predictors** update live over WebSocket.
6. **15:00 – 18:00 | Fan Zone Chat & Grounded AI (M5 & M6):** Post a safe cheer, trigger `422` moderation block, trigger `429` rate limit, ask `"Who is the top scorer?"` vs `"What is the weather tomorrow?"` vs a prompt-injection query.
7. **18:00 – 20:00 | Scaling to 100k Fans & Trade-offs:** Explain Redis Pub/Sub, read replicas, and stateless WS horizontal scaling.

---

## Core Architecture Questions (Interview Prep)

### 1. How does a reconnecting fan receive missed balls?
- The React hook `useMatchStream` persists `lastSeq` in both `useRef` and `localStorage` (`krikbuzz_last_seq_<matchId>`).
- On reconnect, it opens `/ws?matchId=demo&since=<lastSeq>` using jittered exponential backoff (`500ms → 15s`).
- `WsHub` queries PostgreSQL using the composite unique index on `(match_id, seq)`:
  `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`.
- Every missed ball is replayed in strictly ascending `seq` order before the client transitions back to `live` mode.

### 2. How are race conditions during replay prevented?
- On connection, `WsHub` registers the socket in `state = "replaying"` with a `liveBuffer: []` **before** awaiting the PostgreSQL replay query.
- Any live ball committed while the DB query is running is appended to `liveBuffer` instead of being sent immediately (preventing `#12` arriving before `#11`).
- After replaying DB rows, the hub sorts & drains `liveBuffer`, skipping any ball with `seq <= client.lastSentSeq` (deduplicating overlap between DB and live stream).
- Because Node's event loop is single-threaded, draining `liveBuffer` and flipping `client.state = "live"` executes synchronously without interleaving.
- On the client side, `useMatchStream` also deduplicates `seq <= lastSeqRef.current` and triggers REST catch-up replay if it detects a live gap (`seq > lastSeq + 1`).

### 3. How are AI hallucinations prevented?
- **No LLM math or guessing:** All authoritative statistics (runs, wickets, top scorer, most sixes, CRR, RRR, previous over, innings highlights) are calculated deterministically by TypeScript and PostgreSQL queries.
- **Fact-grounded prompting:** Both `CommentaryService` and `AskMatchService` wrap verified stats inside `<facts>...</facts>` and untrusted user input inside `<question>...</question>`.
- **Post-generation numeric validation:** `areNumericClaimsGrounded()` extracts every number from the LLM response and checks that every single number exists inside `<facts>`. If the LLM invents even one number, the output is discarded and replaced with the verified deterministic answer (or `FALLBACK` commentary).
- **Honest labeling & refusal:** Fallback commentary is explicitly tagged `FALLBACK` (never `AI`), unsupported questions return `"I don't have enough match data to answer that question."`, and injection/secret-exfiltration patterns are refused up front.
- **Multi-provider failover & quota protection:** `AiQuotaManager` tracks RPM, TPM, and RPD independently per `(provider, model)` and automatically fails over from Google Gemini → Gemma 4 → Groq while reserving headroom for interactive chat moderation and Ask the Match.

### 4. How does prediction locking work?
- Every prediction is validated **server-side** inside a PostgreSQL transaction (`PredictionService.submitPrediction`).
- `evaluateOverLockStatus()` rejects predictions with HTTP `409 Conflict` if:
  - The match cycle is `COMPLETED`.
  - The target innings has already finished.
  - The target over is less than `currentOverNumber`.
  - `tx.ball.count({ matchCycleId, inningsNumber, overNumber }) > 0` — meaning **even if the first ball of an over is a wide or no-ball**, the over immediately locks!

### 5. How is duplicate scoring prevented?
- Two distinct protections prevent duplicates:
  1. **Duplicate predictions:** Composite unique constraint `@@unique([userId, matchCycleId, inningsNumber, overNumber])` rejects concurrent double-submits with Prisma `P2002` → HTTP `409`.
  2. **Duplicate scoring:** Inside a transaction when an over (or innings) completes, `scoreCompletedOver()` executes a **conditional atomic update**:
     `tx.prediction.updateMany({ where: { id, status: "PENDING" }, data: { status: "SCORED", ... } })`.
     Only the first transaction matches `status = "PENDING"` and awards points (`10` exact, `3` adjacent, `0` otherwise).

### 6. How does the simulator handle illegal deliveries?
- Wides and no-balls set `isLegal: false`.
- `legalBalls` and `overs` (`Math.floor(legalBalls/6).${legalBalls%6}`) **do not increment** on illegal deliveries.
- Both add `1` to `runsExtra` and `totalRuns`, and increment `wides` / `noBalls`.
- Batting stats exclude **wides** from balls faced, while **no-balls** count as balls faced (and any bat runs off a no-ball credit the batter and rotate strike if odd).
- Over totals used for prediction scoring sum `totalRuns` across **every ball in the over (including extras)**.
- `reconstructInningsState()` rebuilds exact crease state purely from persisted `Ball` rows so restarts recover seamlessly.

### 7. What breaks first at 100,000 concurrent fans?
1. **Single-node WebSocket fan-out & memory:** Holding 100k TLS + `ws` sockets on one Node process hits OS file-descriptor limits, RAM pressure, and single-threaded JSON broadcast lag (>1s tail latency).
2. **Reconnect "thundering herd" on PostgreSQL:** If a brief network blip disconnects 50k fans and all 50k query `GET /balls?since=N` or replay thousands of rows at once, Postgres CPU and connection pool saturate immediately.
3. **In-memory chat rate limiter:** `RollingWindowRateLimiter` lives in one process's RAM, so behind a load balancer users could bypass limits by hitting different nodes.
4. **External AI API RPM limits:** Uncapped commentary or moderation spikes quickly hit provider `429` limits (proven during our live Groq 10 RPM test!).

### 8. How would Redis and horizontal scaling solve those problems?
1. **Multiple stateless WS nodes behind a load balancer:** Run N backend containers (e.g., 10×10k sockets).
2. **Redis Pub/Sub:** The single leader simulator (using a PostgreSQL advisory lock or Redis lock) commits each ball to Postgres and publishes `{ type: "ball", seq, ... }` to Redis channel `match:demo`. Every WS node subscribes and fans out to its local sockets.
3. **Redis hot replay cache (ring buffer / Sorted Set):** Store the latest ~500 balls in Redis (`ZADD match:demo:balls <seq> <json>`) so 50k reconnecting clients hit in-memory Redis (`ZRANGEBYSCORE`) in <1ms instead of hammering PostgreSQL.
4. **Redis-backed rolling rate limiter:** Move `RollingWindowRateLimiter` to a Redis sorted set (`ZREMRANGEBYSCORE` + `ZCARD` + `ZADD` in a Lua script) so the 5 msgs/10s cap is enforced globally across all nodes.
5. **PgBouncer + Postgres read replicas** for scorecard/leaderboard queries, and **higher-tier AI keys / batched commentary queue** so external LLM limits never affect core real-time latency.
