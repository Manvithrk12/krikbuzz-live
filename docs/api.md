# API Reference

Base URL (local): `http://localhost:4000`

Protected endpoints expect the header:

```http
Authorization: Bearer <JWT_TOKEN>
```

## Implemented Endpoints (Phases 0–1)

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

Request:

```json
{
  "email": "fan@example.com",
  "password": "SecurePassword123",
  "name": "Cricket Fan"
}
```

Response (`201 Created`):

```json
{
  "token": "JWT_TOKEN",
  "user": {
    "id": "clx...",
    "email": "fan@example.com",
    "name": "Cricket Fan",
    "role": "FAN",
    "createdAt": "2026-12-22T04:00:00.000Z"
  }
}
```

Errors:
- `400 Bad Request` — Zod validation error with field-level `details`.
- `409 Conflict` — email already registered.
- `429 Too Many Requests` — auth rate limit exceeded.

#### `POST /api/auth/login`

Request:

```json
{
  "email": "fan@example.com",
  "password": "SecurePassword123"
}
```

Response (`200 OK`):

```json
{
  "token": "JWT_TOKEN",
  "user": {
    "id": "clx...",
    "email": "fan@example.com",
    "name": "Cricket Fan",
    "role": "FAN",
    "createdAt": "2026-12-22T04:00:00.000Z"
  }
}
```

Errors:
- `400 Bad Request` — invalid payload format.
- `401 Unauthorized` — generic `"Invalid email or password."` message (avoids email enumeration).
- `429 Too Many Requests` — auth rate limit exceeded.

#### `GET /api/auth/me` *(Protected)*
Returns the currently authenticated user's public profile. Used by the React frontend to restore sessions.

Response (`200 OK`):

```json
{
  "user": {
    "id": "clx...",
    "email": "fan@example.com",
    "name": "Cricket Fan",
    "role": "FAN",
    "createdAt": "2026-12-22T04:00:00.000Z"
  }
}
```

Errors:
- `401 Unauthorized` — missing, malformed, or expired Bearer token.

## Planned Mandatory Endpoints (Phases 2–6)

| Endpoint | Phase | Description |
| --- | --- | --- |
| `GET /api/matches` | Phase 2 | List matches and live scoreboard summary |
| `GET /api/matches/:id/balls?since=0` | Phase 2 | Ordered replay of balls after `since` |
| `POST /api/matches/:id/simulate` | Phase 2 | Admin-only manual simulator control |
| `WS /ws?matchId=demo&since=0` | Phase 3 | Native WebSocket live feed & replay |
| `POST /api/matches/:id/predictions` | Phase 4 | Submit over prediction (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Phase 4 | Live prediction leaderboard |
| `POST /api/matches/:id/chat` | Phase 5 | Rate-limited, AI-moderated fan chat |
| `POST /api/matches/:id/ask` | Phase 6 | Grounded AI "Ask the Match" |
