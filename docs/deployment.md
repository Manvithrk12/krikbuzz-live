# Deployment Guide

Krikbuzz Live runs on an **AWS EC2 `t3.small` (Ubuntu Linux, `ap-southeast-1` Singapore)** instance using **Docker Compose** (`docker-compose.ec2.yml`), **self-hosted PostgreSQL 16 Alpine** on a private Docker network, **host Nginx** with **DuckDNS**, and **Let's Encrypt HTTPS/WSS**.

- **Live URL:** https://krikbuzz-live-app.duckdns.org/
- **API Health:** https://krikbuzz-live-app.duckdns.org/api/health

> **Security Review Notice:** Google Safe Browsing / Search Console flagged the DuckDNS login page with a possible phishing warning. Disclaimers, About/Privacy Policy pages, and security hardenings have been deployed and a review request is **pending**. Do not claim the warning is cleared until independently verified by Google.

---

## 1. Incident Record: Neon Quota Exhaustion & Migration

- **What happened:** Production previously used Neon PostgreSQL (free tier). Because the continuous T20 simulator commits deliveries every `2.5s` alongside replay queries and live diagnostics, the **5 GB monthly network transfer quota** on Neon's free tier was exhausted, interrupting database access.
- **Recovery approach:** Migrated production to a **self-hosted `postgres:16-alpine` Docker container** inside the existing EC2 `t3.small` instance on a private Docker bridge network (`krikbuzz_internal`, hostname `postgres:5432`).
- **Fresh initialization:** A **fresh PostgreSQL 16 database was initialized** using existing Prisma migrations (`0001_init`) and the seed script. **Existing Neon data was NOT transferred.**
- **Benefits:** Zero external database egress quota, sub-millisecond in-instance DB latency, persistent Docker volume (`postgres_data`), and no publicly exposed database port.

---

## 2. Production Infrastructure (`docker-compose.ec2.yml`)

| Component | Configuration |
| --- | --- |
| Compute | AWS EC2 `t3.small`, Ubuntu Linux, Singapore (`ap-southeast-1`) |
| Reverse Proxy & TLS | Host Nginx + DuckDNS + Let's Encrypt HTTPS / WSS |
| Frontend | React + Vite container bound to `127.0.0.1:8080` (same-origin `VITE_API_URL=""`, `VITE_WS_URL=""`) |
| Backend | Node.js / Express / Prisma / `ws` container bound to `127.0.0.1:4000` |
| Database | `postgres:16-alpine` at `postgres:5432` (**no public port**), volume `postgres_data`, `shared_buffers=128MB`, `max_connections=50` |

### Environment Setup (root `.env` on EC2 — never commit)

Copy [`.env.example`](../.env.example) to `.env` in the repository root and set strong unique values (`chmod 600 .env`):
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- **Internal URL construction:** `docker-compose.ec2.yml` explicitly constructs both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` as `postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}?schema=public` — it **ignores** any `DATABASE_URL` / `DATABASE_URL_UNPOOLED` values left in `.env` so legacy Neon URLs cannot accidentally reconnect production to Neon.
- `FRONTEND_ORIGIN=https://krikbuzz-live-app.duckdns.org`
- `JWT_SECRET` (random 32+ chars via `openssl rand -hex 32`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`
- `AI_PROVIDER=auto`, `GEMINI_API_KEY`, `GROQ_API_KEY` (optional)

> **Important Distinction (Standalone vs. Active EC2 Override):**
> The repository's [`docker-compose.ec2.yml`](../docker-compose.ec2.yml) is a **standalone** production configuration, whereas the currently running EC2 deployment uses the base `docker-compose.yml` together with a server-side override file. Keep using the active Compose project name and verify the existing volume name with `docker volume ls` and `docker inspect krikbuzz-postgres` before any future switch or redeploy — **never run `docker compose down -v`**, and if migrating from the override stack to `docker-compose.ec2.yml`, map the existing external volume (or match the project name) so no PostgreSQL data is orphaned.

### Deploy / Update Commands (EC2)

```bash
cd ~/krikbuzz-live
git pull origin main

# Build and start PostgreSQL 16, Backend, and Frontend
docker compose -f docker-compose.ec2.yml build backend frontend
docker compose -f docker-compose.ec2.yml up -d

# Check status and logs
docker compose -f docker-compose.ec2.yml ps
docker logs --tail 40 krikbuzz-backend
```

### Migrations & One-Time Seed

The backend container runs `npx prisma migrate deploy` automatically on startup. On a fresh database, seed the admin user, India/Australia squads, and `demo` match once:

```bash
# Run migrations manually if needed (idempotent)
docker exec krikbuzz-backend npx prisma migrate deploy

# One-time seed using server-side env vars (requires tsx or run from host with DB tunnel/local env)
docker compose -f docker-compose.ec2.yml run --rm --no-deps backend sh -c "npx --yes tsx prisma/seed.ts"
```

*(Never run destructive commands like `prisma migrate reset` or `docker compose down -v` on production.)*

---

## 3. Backup & Recovery (Self-Hosted PostgreSQL)

### Create a Compressed Backup (`pg_dump`)
Store backups outside Git (`backups/` is excluded by `.gitignore`):

```bash
mkdir -p ~/krikbuzz-live/backups
docker exec krikbuzz-postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip > ~/krikbuzz-live/backups/krikbuzz-$(date +%F-%H%M).sql.gz
```

Recommended daily cron job (`crontab -e`):

```cron
0 3 * * * docker exec krikbuzz-postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > /home/ubuntu/krikbuzz-live/backups/krikbuzz-$(date +\%F).sql.gz && find /home/ubuntu/krikbuzz-live/backups -name "krikbuzz-*.sql.gz" -mtime +7 -delete
```

### Restore From a Backup (`psql`)
Verify the backup file exists and target database is ready before restoring:

```bash
gunzip -c ~/krikbuzz-live/backups/krikbuzz-YYYY-MM-DD.sql.gz \
  | docker exec -i krikbuzz-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

### Verify Persistent Volume After Restart
```bash
docker compose -f docker-compose.ec2.yml restart postgres backend
docker logs --tail 20 krikbuzz-backend
```

---

## 4. Host Nginx + DuckDNS + Let's Encrypt HTTPS/WSS

- DuckDNS points `krikbuzz-live-app.duckdns.org` to the EC2 public IP.
- Host Nginx terminates TLS (`sudo certbot --nginx -d krikbuzz-live-app.duckdns.org`) and routes:
  - `/` → `http://127.0.0.1:8080` (frontend container)
  - `/api/*` → `http://127.0.0.1:4000` (direct backend REST proxy)
  - `/ws` → `http://127.0.0.1:4000/ws` (`proxy_http_version 1.1`, `Upgrade`, `Connection`, `86400s` timeouts)
- Reference template: [`deploy/nginx-ec2.conf`](../deploy/nginx-ec2.conf).
- EC2 Security Group allows only `22` (your IP), `80`, and `443`. Ports `4000`, `8080`, and `5432` are NOT publicly exposed.

---

## 5. Local Development With Docker Compose

```bash
docker compose up --build -d
docker compose exec backend npx tsx prisma/seed.ts
docker compose ps
```

Open `http://localhost:8080`.

---

## 6. Optional Alternative: Neon PostgreSQL

If you later choose to run against a managed Neon PostgreSQL project (with sufficient transfer quota) instead of self-hosted Postgres:
1. Create a Neon project in `ap-southeast-1` (Singapore).
2. Set `DATABASE_URL` to the Neon **pooled** URL (`?sslmode=require`) and `DATABASE_URL_UNPOOLED` to the Neon **direct** URL (`?sslmode=require`).
3. Apply migrations and seed once:
   ```bash
   cd backend
   DATABASE_URL="<NEON_POOLED_URL>" DATABASE_URL_UNPOOLED="<NEON_DIRECT_URL>" npx prisma migrate deploy
   DATABASE_URL="<NEON_POOLED_URL>" DATABASE_URL_UNPOOLED="<NEON_DIRECT_URL>" \
     ADMIN_EMAIL="<admin-email>" ADMIN_PASSWORD="<strong-admin-password>" npx tsx prisma/seed.ts
   ```
4. Disable or omit the local `postgres` service in your Compose override.

---

## 7. CI Pipeline (GitHub Actions)

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs automatically on every push and pull request to `main`/`master`:
- **Backend:** `npm ci` → `prisma validate` → `prisma generate` → `typecheck` → `build` → `vitest run` (`51/51` tests across 10 files).
- **Frontend:** `npm ci` → `typecheck` → `vite build`.
- **Important:** GitHub Actions runs **automated CI only**. Production deployment on AWS EC2 is manual.
