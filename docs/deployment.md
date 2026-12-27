# Deployment Guide

Krikbuzz Live is deployed on **AWS EC2 (Ubuntu, `ap-southeast-1` Singapore)** using **Docker Compose**, **host Nginx** with **DuckDNS** and **Let's Encrypt HTTPS/WSS**, and **Neon PostgreSQL**.

- **Live URL:** https://krikbuzz-live-app.duckdns.org/
- **API Health:** https://krikbuzz-live-app.duckdns.org/api/health

> **Security Review Notice:** Google Safe Browsing / Search Console flagged the DuckDNS login page with a possible phishing warning. Disclaimers, About/Privacy Policy pages, and security hardenings have been deployed and a review request is **pending**. Do not claim the warning is cleared until independently verified by Google.

---

## 1. Local Stack with Docker Compose

From the repository root:

```bash
# Build and start PostgreSQL 16, Backend (API + WS), and Frontend (Nginx SPA)
docker compose up --build -d

# Seed the admin user and live "demo" match (one-time)
docker compose exec backend npx tsx prisma/seed.ts

# Check status & logs
docker compose ps
docker compose logs -f backend
```

Open `http://localhost:8080`.

---

## 2. Database: Neon PostgreSQL

1. Create a project on [neon.tech](https://neon.tech) in `ap-southeast-1` (co-located with EC2).
2. Copy **both** connection strings (required by `backend/prisma/schema.prisma`):
   - `DATABASE_URL` — pooled connection string (`?sslmode=require`)
   - `DATABASE_URL_UNPOOLED` — direct (non-pooled) connection string (`directUrl` for Prisma migrations)
3. Apply migrations and seed once:

```bash
cd backend
DATABASE_URL="<NEON_POOLED_URL>" DATABASE_URL_UNPOOLED="<NEON_DIRECT_URL>" npx prisma migrate deploy
DATABASE_URL="<NEON_POOLED_URL>" DATABASE_URL_UNPOOLED="<NEON_DIRECT_URL>" \
  ADMIN_EMAIL="<admin-email>" ADMIN_PASSWORD="<strong-admin-password>" npx tsx prisma/seed.ts
```

---

## 3. AWS EC2 Production Deployment (Docker Compose Override)

### EC2 Prerequisites
- Ubuntu 22.04/24.04 EC2 instance in `ap-southeast-1` (Singapore).
- Security Group inbound rules: `22` (SSH — your IP only), `80` (HTTP), `443` (HTTPS/WSS). Keep ports `4000` and `8080` bound to `127.0.0.1` only.
- Installed packages: `docker.io`, `docker-compose-plugin`, `nginx`, `certbot`, `python3-certbot-nginx`, `git`.

### Production Environment Variables (root `.env` on EC2 — never commit)

Production environment variables are loaded from the **root server-side `.env` file** by Docker Compose interpolation. Frontend API and WebSocket requests use **same-origin URLs** in production (`VITE_API_URL=""` and `VITE_WS_URL=""`), proxied through host Nginx over HTTPS/WSS.

```env
NODE_ENV=production
PORT=4000
FRONTEND_ORIGIN=https://<your-duckdns-domain>
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<NEON_POOLED_HOST>/<DB>?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://<USER>:<PASSWORD>@<NEON_DIRECT_HOST>/<DB>?sslmode=require"
JWT_SECRET="<MIN_32_CHAR_RANDOM_SECRET>"
JWT_EXPIRES_IN="7d"
BCRYPT_ROUNDS=10
SIMULATOR_INTERVAL_MS=2500
SIMULATOR_AUTO_START=true

AI_PROVIDER=auto
GEMINI_API_KEY="<YOUR_GOOGLE_AI_STUDIO_KEY>"
GEMINI_COMMENTARY_MODEL="gemini-3.5-flash-lite"
GEMINI_MODERATION_MODEL="gemini-3.1-flash-lite"
GEMINI_ASK_MODEL="gemini-3.5-flash-lite"
GEMINI_COMMENTARY_FALLBACK_MODEL="gemma-4-26b-a4b-it"
GEMINI_MODERATION_FALLBACK_MODEL="gemma-4-31b-it"
GEMINI_ASK_FALLBACK_MODEL="gemini-3.1-flash-lite"

GROQ_API_KEY="<YOUR_GROQ_KEY>"
GROQ_COMMENTARY_MODEL="openai/gpt-oss-120b"
GROQ_MODERATION_MODEL="openai/gpt-oss-safeguard-20b"
GROQ_ASK_MODEL="openai/gpt-oss-20b"

AI_TIMEOUT_MS=12000
AI_RPM_LIMIT=10
AI_COMMENTARY_RPM_LIMIT=5
AI_RPD_LIMIT=100
AI_TPM_LIMIT=8000
AI_COMMENTARY_BATCH_SIZE=6
AI_COMMENTARY_BATCH_WAIT_MS=10000
AI_COMMENTARY_MAX_QUEUE=60
CHAT_RATE_LIMIT_MAX=5
CHAT_RATE_LIMIT_WINDOW_MS=10000
```

### Server-Side `docker-compose.prod.yml` Override

The production override file resides on the EC2 server (not stored in the local repository). It disables the local `postgres` container behind a `local` profile, clears `depends_on`, requires production variables from the root `.env` file, and binds frontend/backend to loopback ports only for host Nginx:

```yaml
services:
  postgres:
    profiles:
      - local
  backend:
    depends_on: !reset {}
    environment:
      DATABASE_URL: ${DATABASE_URL:?Required}
      DATABASE_URL_UNPOOLED: ${DATABASE_URL_UNPOOLED:?Required}
      FRONTEND_ORIGIN: ${FRONTEND_ORIGIN:?Required}
      JWT_SECRET: ${JWT_SECRET:?Required}
      ADMIN_EMAIL: ${ADMIN_EMAIL:?Required}
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:?Required}
    ports: !override
      - "127.0.0.1:4000:4000"
  frontend:
    ports: !override
      - "127.0.0.1:8080:80"
```

### Manual Deploy Commands (EC2)

```bash
git pull origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml build backend frontend
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps backend frontend
docker compose ps
docker logs --tail 40 krikbuzz-backend
```

### Host Nginx + DuckDNS + Let's Encrypt HTTPS/WSS
- DuckDNS points `krikbuzz-live-app.duckdns.org` to the EC2 public IP.
- Host Nginx terminates TLS (via `certbot --nginx`) and routes:
  - `/` → `http://127.0.0.1:8080` (frontend container)
  - `/api/*` → `http://127.0.0.1:4000` (direct API proxy to backend container)
  - `/ws` → `http://127.0.0.1:4000/ws` (`proxy_http_version 1.1`, `Upgrade`, `Connection`, `86400s` timeouts)
- Reference template: [`deploy/nginx-ec2.conf`](../deploy/nginx-ec2.conf).

---

## 4. CI Pipeline (GitHub Actions)

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs automatically on every push and pull request to `main`/`master`:
- **Backend:** `npm ci` → `prisma validate` → `prisma generate` → `typecheck` → `build` → `vitest run` (`51/51` tests across 10 files).
- **Frontend:** `npm ci` → `typecheck` → `vite build`.
- **Latest verified CI commit:** `cf9da22` (47 seconds).
- **Important:** GitHub Actions handles **automated CI only**. Production deployment on AWS EC2 is executed **manually**.

*(Optional alternative: [`frontend/vercel.json`](../frontend/vercel.json) is also included in the repo for SPA hosting if deploying the frontend separately on Vercel.)*
