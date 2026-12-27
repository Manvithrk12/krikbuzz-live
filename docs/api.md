# API Reference

Base URL (local): `http://localhost:4000`  
Base URL (deployed): `https://krikbuzz-live-app.duckdns.org`

Protected endpoints expect the header:

```http
Authorization: Bearer <JWT_TOKEN>
```

Security baseline applied across all API routes:
- `trust proxy = 1` so `express-rate-limit` uses real client IPs behind Nginx.
- Explicit Helmet headers (`default-src 'none'`, `frame-ancestors 'none'`, `no-referrer`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- JWT strictly pinned to `HS256` on both sign and verify (`alg: "none"` rejected with `401`).
- Dummy `bcrypt.compare` when an email is not found on login (mitigates timing-based user enumeration rather than guaranteeing constant-time authentication).

## Implemented Endpoints

### Health

#### `GET /api/health`
Public health probe.

Response (`200 OK`):

```json
{
  "status": "ok"
}
```

### Authentication

Both signup and login are rate-limited (`express-rate-limit`). All public signups create `FAN` accounts; any `role` field in the request body is stripped and ignored.

#### `POST /api/auth/signup`
Request: `{ "email": "fan@example.com", "password": "SecurePassword123", "name": "Cricket Fan" }`  
Response (`201 Created`): `{ "token": "JWT_TOKEN", "user": { ... } }` (never includes `passwordHash`).  
Errors: `400` validation error, `409` duplicate email, `429` rate limit exceeded.

#### `POST /api/auth/login`
Request: `{ "email": "fan@example.com", "password": "SecurePassword123" }`  
Response (`200 OK`): `{ "token": "JWT_TOKEN", "user": { ... } }` (never includes `passwordHash`).  
Errors: `400` validation error, `401` invalid credentials, `429` rate limit exceeded.

#### `GET /api/auth/me` *(Protected)*
Returns `{ "user": { ... } }` for the authenticated Bearer token.

---

### Matches & Simulator

#### `GET /api/matches`
Returns all matches with live scoreboard snapshots (including `demo`: India vs Australia T20).

Response (`200 OK`):

```json
{
  "matches": [
    {
      "id": "demo",
      "title": "India vs Australia – Live T20",
      "status": "LIVE",
      "lastSeq": 12,
      "currentCycleNumber": 1,
      "currentInningsNumber": 1,
      "currentOverNumber": 3,
      "innings": [],
      "striker": {},
      "nonStriker": {},
      "currentBowler": {},
      "recentDeliveries": [],
      "simulatorRunning": true
    }
  ]
}
```

#### `GET /api/matches/:id`
Returns `{ "match": { ...scoreboard } }` for a single match (`404` if not found).

#### `GET /api/matches/:id/balls?since=0`
Returns every committed ball for the match with `seq > since` in strictly ascending `seq` order.

Response (`200 OK`):

```json
{
  "balls": []
}
```

Errors: `400` if `since` is negative or non-integer, `404` if match does not exist.

#### `POST /api/matches/:id/simulate` *(Admin Only)*
Requires `Authorization: Bearer <ADMIN_JWT>`.

Optional JSON body (empty body defaults to stepping 1 delivery):

```json
{
  "action": "step",
  "count": 1
}
```

Supported actions:
- `step` (default): commits `count` (1–10) deliveries transactionally and returns `generatedBalls`.
- `start`: starts the continuous background simulator loop.
- `stop`: pauses the continuous background simulator loop.
- `reset`: completes the active cycle and starts a new match cycle while keeping `match.lastSeq` strictly increasing.

Errors: `401` unauthenticated, `403` non-admin (`FAN`), `400` invalid payload, `404` unknown match.

---

### WebSocket

#### `WS /ws?matchId=demo&since=0`
Native WebSocket live feed with ordered replay and live event buffering. Every ball event contains `{ "type": "ball", "seq": <number>, "ball": {...}, "scoreboard": {...} }`. See [websocket.md](websocket.md) for full protocol and replay sequence diagram.

---

### Predictions & Leaderboard

#### `POST /api/matches/:id/predictions` *(Protected)*
Submit one prediction for an upcoming over in the active match cycle.

Request:

```json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
```

Valid buckets: `0-5`, `6-10`, `11+`.  
Response (`201 Created`): `{ "prediction": { ... } }`.  
Errors: `400` invalid input/bucket/over range, `401` unauthenticated, `404` unknown match, `409` duplicate prediction for that `(user, cycle, innings, over)` or over already started/completed.

Scoring (applied once inside a PostgreSQL transaction when the over or innings finishes, including extras):
- Exact bucket: **10 points**
- Adjacent bucket: **3 points**
- Non-adjacent mismatch: **0 points**

#### `GET /api/matches/:id/leaderboard`
Returns ranked leaderboard entries (`rank`, `userId`, `name`, `totalPoints`, `totalPredictions`, `scoredPredictions`, `exactHits`, `adjacentHits`, `missed`, `accuracy`). Also pushed in real time over WebSocket as `{ "type": "leaderboard", "matchId", "leaderboard" }`.

#### `GET /api/matches/:id/predictions/me` *(Protected)*
Returns the current user's prediction history, total points, exact/adjacent hits, pending count, and accuracy.

---

### Fan Chat

#### `GET /api/matches/:id/chat`
Returns the latest 50 accepted fan chat messages in ascending chronological order (`{ "messages": [...] }`).

#### `POST /api/matches/:id/chat` *(Protected)*
Request:

```json
{
  "text": "What an amazing match!"
}
```

Response (`201 Created`): `{ "message": { "id", "matchId", "userId", "userName", "text", "createdAt" } }`.  
Also broadcast in real time over WebSocket as `{ "type": "chat", "matchId", "message" }`.

Protections & errors:
- `400 Bad Request` — empty after sanitization or > 300 characters.
- `401 Unauthorized` — missing/invalid Bearer JWT.
- `422 Unprocessable Entity` — blocked by deterministic filter or AI moderation (never persisted, never broadcast).
- `429 Too Many Requests` — exceeded **5 messages per rolling 10-second window** per user (`Retry-After` header included).
- `503 Service Unavailable` — configured AI moderation provider failed/timed out (**fail-closed**: unmoderated message is never published).

---

### Admin Diagnostics

#### `GET /api/admin/system-status` *(Admin Only)*
Requires `Authorization: Bearer <ADMIN_JWT>`. Returns safe runtime telemetry for the admin-only System Diagnostics page (`/admin/system`):
- `status` (`"ok"` | `"degraded"`), `timestamp`, `uptimeSeconds`, `nodeVersion`, `environment`, `memoryRssMb`
- `database`: `{ connected, latencyMs, error }` (never exposes connection strings)
- `websocket`: `{ totalConnections, demoMatchConnections }`
- `simulator`: `{ matchId, running, intervalMs, lastSeq, currentCycleNumber, cycleStatus }`
- `ai`: `{ configured, mode, providers: { geminiConfigured, groqConfigured }, models, quotas }` (never exposes API keys)
- `commentaryQueue`: queue length, batch counts, AI/fallback counts, overflow drops, `lastError`
- `moderation`: checked, allowed, blocked (local/AI), failedClosed counts
- `recentErrors`: sanitized alert strings

Errors: `401` unauthenticated, `403` non-admin (`FAN`).

---

### AI Features

#### `POST /api/matches/:id/ask`
Grounded conversational assistant answering match questions using verified backend statistics only.

Request:

```json
{
  "question": "Who is the top scorer?"
}
```

Response (`200 OK`):

```json
{
  "answer": "Virat Kohli (India) is the top scorer with 72 runs off 45 balls (6 fours, 3 sixes, SR 160.0).",
  "source": "VERIFIED"
}
```

Unsupported questions or prompt-injection attempts return:

```json
{
  "answer": "I don't have enough match data to answer that question.",
  "source": "VERIFIED"
}
```

#### `GET /api/matches/:id/summaries`
Returns stored 3-bullet innings summaries for the active match cycle (`source`: `AI` or `FALLBACK`).

Additional WebSocket events pushed asynchronously:
- `{ "type": "commentary", "matchId", "seq", "commentaryText", "commentarySource": "AI" | "FALLBACK" }`
- `{ "type": "innings_summary", "matchId", "summary": { ... } }`
