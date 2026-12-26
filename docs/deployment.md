# Deployment Guide

Krikbuzz Live is designed for free/low-cost production hosting with **Neon PostgreSQL**, **AWS EC2 (or any always-on VM/PaaS)** for the Express + native WebSocket backend, and **Vercel** for the React + Vite frontend.

> **Important:** Never deploy paid infrastructure without verifying your budget, and never commit `.env` files to Git.

---

## 1. Local Production Stack with Docker Compose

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

Open `http://localhost:8080` — Nginx serves the React SPA and proxies `/api/` and `/ws` to the backend container.

---

## 2. Database: Neon PostgreSQL

1. Create a free project on [neon.tech](https://neon.tech).
2. Copy the pooled connection string (`postgresql://...sslmode=require`).
3. Apply migrations and seed once from your machine or CI:

```bash
cd backend
DATABASE_URL="YOUR_NEON_URL" npx prisma migrate deploy
DATABASE_URL="YOUR_NEON_URL" ADMIN_EMAIL="admin@yourdomain.com" ADMIN_PASSWORD="StrongPassword123!" npx tsx prisma/seed.ts
```

---

## 3. Backend: AWS EC2 with HTTPS & WSS

Why an always-on instance? Because the `demo` T20 simulator runs continuously even with zero connected users, and native WebSockets (`ws`) require persistent TCP connections (not serverless functions).

### Step A – Provision EC2
- Launch an Ubuntu 22.04/24.04 EC2 instance (e.g., `t3.micro` / Free Tier eligible).
- Security Group inbound rules:
  - `22` (SSH — your IP only)
  - `80` (HTTP — Let's Encrypt validation & redirect to HTTPS)
  - `443` (HTTPS & WSS)
  - *Keep port `4000` private (Nginx proxies locally to `127.0.0.1:4000`).*

### Step B – Install Docker & Nginx
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx
sudo usermod -aG docker $USER
```

### Step C – Configure Environment & Start Backend
Clone your repo and create `backend/.env` with production values:

```env
NODE_ENV=production
PORT=4000
FRONTEND_ORIGIN=https://your-app.vercel.app
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
JWT_SECRET="generate-with-openssl-rand-hex-32"
JWT_EXPIRES_IN="7d"
BCRYPT_ROUNDS=10
SIMULATOR_INTERVAL_MS=2500
SIMULATOR_AUTO_START=true
AI_PROVIDER=groq
AI_API_KEY="YOUR_GROQ_KEY"
AI_MODEL="qwen/qwen3.8-27b"
AI_RPM_LIMIT=9
AI_COMMENTARY_RPM_LIMIT=4
CHAT_RATE_LIMIT_MAX=5
CHAT_RATE_LIMIT_WINDOW_MS=10000
```

Build and run the backend container:

```bash
docker build -t krikbuzz-backend ./backend
docker run -d --name krikbuzz-backend --restart unless-stopped \
  --env-file ./backend/.env \
  -p 127.0.0.1:4000:4000 \
  krikbuzz-backend
```

### Step D – Enable HTTPS & WSS with Nginx + Certbot
1. Point your backend DNS `A` record (e.g., `api.your-domain.com`) to the EC2 public IP.
2. Copy [`deploy/nginx-ec2.conf`](../deploy/nginx-ec2.conf) to `/etc/nginx/sites-available/krikbuzz`, replace `api.your-domain.com`, and symlink to `sites-enabled/`.
3. Obtain TLS certificate & reload Nginx:
```bash
sudo certbot --nginx -d api.your-domain.com
sudo nginx -t && sudo systemctl reload nginx
```
4. Verify:
   - `https://api.your-domain.com/api/health` → `{"status":"ok"}`
   - `wss://api.your-domain.com/ws?matchId=demo&since=0` → streams `{ "type": "ball", "seq": ... }`

---

## 4. Frontend: Vercel

1. Import your GitHub repository into [vercel.com](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite** (build command: `npm run build`, output directory: `dist`).
4. [`frontend/vercel.json`](../frontend/vercel.json) automatically configures SPA rewrites (`/(.*) -> /index.html`).
5. Add Environment Variables:
   - `VITE_API_URL=https://api.your-domain.com`
   - `VITE_WS_URL=wss://api.your-domain.com/ws`
6. Deploy, then verify `FRONTEND_ORIGIN` on the backend matches your exact Vercel URL (no trailing slash).

---

## 5. CI Pipeline (GitHub Actions)

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs automatically on every push and pull request:
- Backend: `npm ci` → `prisma validate` → `prisma generate` → `typecheck` → `build` → `vitest run` (42 tests).
- Frontend: `npm ci` → `typecheck` → `vite build`.
