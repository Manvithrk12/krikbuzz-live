# Krikbuzz Live

AI-Powered Real-Time Cricket Match Centre built for the Round 2 Full Stack Developer hiring challenge.

> **Current status:** Phase 0 (Project Foundation) complete. Subsequent phases (database/auth, match engine, WebSockets, predictions, chat, AI, testing, deployment) are implemented one phase at a time.

## Tech Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, React Router DOM, Axios, Native WebSocket API
- **Backend:** Node.js, Express, TypeScript, Zod, Helmet, CORS (plus `ws`, JWT, bcrypt, Prisma in upcoming phases)
- **Database:** PostgreSQL (Neon) + Prisma ORM (Phase 1)
- **Testing:** Vitest, Supertest (plus WebSocket load tests in Phase 3 & 8)

## Project Structure

```text
krikbuzz-live/
├── backend/
│   ├── src/
│   │   ├── config/env.ts
│   │   ├── controllers/health.controller.ts
│   │   ├── middleware/errorHandler.ts
│   │   ├── routes/health.routes.ts
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/health.test.ts
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── frontend/
│   ├── src/
│   │   ├── components/ui/
│   │   ├── lib/
│   │   ├── pages/FoundationPage.tsx
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
├── docs/
│   ├── architecture.md
│   └── progress.md
├── .gitignore
└── package.json
```

## Quick Start (Local Development)

### 1. Install dependencies

```bash
npm run install:all
```

### 2. Configure environment variables

Copy the example files (never commit `.env` files):

```bash
# PowerShell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

### 3. Run backend and frontend

Open two terminals:

```bash
# Terminal 1 – Backend (http://localhost:4000)
npm run dev:backend

# Terminal 2 – Frontend (http://localhost:5173)
npm run dev:frontend
```

### 4. Verify

- Open `http://localhost:5173` — the connectivity card should display **Connected** with response `{"status":"ok"}`.
- Check `http://localhost:4000/api/health` directly — returns `{"status":"ok"}`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run install:all` | Install dependencies for both `backend` and `frontend` |
| `npm run dev:backend` | Start backend in watch mode (`tsx watch`) |
| `npm run dev:frontend` | Start Vite dev server |
| `npm run typecheck` | Run TypeScript typechecking for both packages |
| `npm run build` | Build backend and frontend for production |
| `npm run test:backend` | Run backend Vitest tests |
| `node --version` | Requires Node.js 20+ (verified on v24.14.1) |

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Progress & Requirement Traceability](docs/progress.md)
