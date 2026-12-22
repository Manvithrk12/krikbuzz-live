# Architecture Overview

Krikbuzz Live uses a clean monorepo structure separating the **React + Vite client** from the **Express + WebSocket backend**.

## High-Level Target Architecture

```mermaid
flowchart LR
    Client["React + Vite Client\n(Vercel)"] -->|REST HTTPS| API["Express API\n(Node.js + TypeScript)"]
    Client <-->|Native WebSocket WSS| WSHub["WebSocket Hub\n(ws)"]
    API --> Services["Domain Services\n(Auth, Match Engine, Predictions, Chat, AI)"]
    Sim["Continuous T20 Simulator"] --> Engine["Match Engine"]
    Engine --> DB[("PostgreSQL (Neon)\nvia Prisma ORM")]
    Services --> DB
    Engine --> WSHub
    Services --> AI["AI Service\n(Gemini / Groq)"]
    AI --> WSHub
    WSHub -. Optional Scaling .-> Redis[("Redis Pub/Sub")]
```

## Phase 0 Active Slice

In Phase 0, the foundation is intentionally minimal and verified end to end:

```mermaid
flowchart LR
    Browser["Browser (localhost:5173)"] --> Vite["React + Vite Frontend"]
    Vite -->|Axios GET /api/health| Express["Express API (localhost:4000)"]
    Express -->|200 OK {"status":"ok"}| Vite
```

## Backend Layering Rules

To keep code easy to understand and interview-ready, business logic stays out of routes and controllers:

1. **Routes** (`src/routes/`) — map HTTP verbs/paths to middleware and controllers.
2. **Controllers** (`src/controllers/`) — parse validated inputs, call services, return HTTP status codes and JSON payloads.
3. **Services** (`src/services/`, added in Phases 1–6) — contain business logic (auth, cricket rules, predictions, moderation, AI orchestration).
4. **Repositories / Prisma** (`src/db/` or `prisma/`, added in Phase 1) — database access and transactions.
5. **Config & Middleware** (`src/config/`, `src/middleware/`) — validated env config, Helmet, CORS, error handling, auth/role guards.

## Environment Variables

### Backend (`backend/.env.example`)
- `NODE_ENV` — `development` | `test` | `production`
- `PORT` — HTTP server port (default `4000`)
- `FRONTEND_ORIGIN` — comma-separated list of allowed CORS origins (default `http://localhost:5173`)

### Frontend (`frontend/.env.example`)
- `VITE_API_URL` — backend REST base URL (default `http://localhost:4000`)
- `VITE_WS_URL` — backend WebSocket URL (default `ws://localhost:4000/ws`, used from Phase 3)
