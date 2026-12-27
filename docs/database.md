# Database Schema Documentation

Krikbuzz Live uses **PostgreSQL** (hosted on Neon in production) with **Prisma ORM v6**.

Schema file: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)  
Initial migration: [`backend/prisma/migrations/0001_init/migration.sql`](../backend/prisma/migrations/0001_init/migration.sql)  
Seed script: [`backend/prisma/seed.ts`](../backend/prisma/seed.ts)

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Prediction : submits
    User ||--o{ ChatMessage : posts
    Team ||--o{ Player : has
    Team ||--o{ Match : "plays as teamA/teamB"
    Team ||--o{ MatchCycle : "bats first / wins"
    Team ||--o{ Innings : "bats / bowls"
    Match ||--o{ MatchCycle : runs
    Match ||--o{ Ball : records
    Match ||--o{ Prediction : hosts
    Match ||--o{ ChatMessage : hosts
    MatchCycle ||--o{ Innings : contains
    MatchCycle ||--o{ Ball : contains
    MatchCycle ||--o{ Prediction : scopes
    MatchCycle ||--o{ InningsSummary : summarizes
    Innings ||--o{ Ball : contains
    Innings ||--o| InningsSummary : has
    Player ||--o{ Ball : "striker / non-striker / bowler / dismissed"
```

## Enums

| Enum | Values | Purpose |
| --- | --- | --- |
| `Role` | `FAN`, `ADMIN` | Enforces server-side authorization; public signup always sets `FAN`. |
| `PlayerRole` | `BATSMAN`, `BOWLER`, `ALL_ROUNDER`, `WICKET_KEEPER` | Supports simulator selection and scorecard display. |
| `MatchStatus` | `SCHEDULED`, `LIVE`, `COMPLETED` | Top-level match lifecycle. |
| `MatchCycleStatus` | `IN_PROGRESS`, `COMPLETED` | Tracks each looped game of the always-live `demo` match. |
| `ExtraType` | `NONE`, `WIDE`, `NO_BALL` | Ensures wides and no-balls do not increment legal ball count. |
| `PredictionBucket` | `0-5`, `6-10`, `11+` | Mapped via Prisma `@map` to match the required API contract. |
| `PredictionStatus` | `PENDING`, `SCORED` | Prevents double-scoring predictions when an over finishes. |
| `ContentSource` | `AI`, `FALLBACK` | Distinguishes LLM-generated commentary/summaries from deterministic fallbacks. |

## Models & Relationships

### 1. `User` (`users`)
Stores registered fans and seeded admins.
- **Key fields:** `id`, `email` (unique, normalized lowercase), `name`, `passwordHash`, `role` (default `FAN`), `createdAt`, `updatedAt`.
- **Security:** `passwordHash` is strictly excluded from repository selects for public responses.

### 2. `Team` (`teams`)
Represents cricket teams (India `IND` and Australia `AUS`).
- **Constraints:** `code` unique index.

### 3. `Player` (`players`)
Squad members belonging to a team with `battingOrder` and `role`.
- **Constraints & Indexes:** `@@unique([teamId, name])`, `@@index([teamId, battingOrder])`.

### 4. `Match` (`matches`)
Top-level match container. The always-live match uses the exact primary key `id = "demo"`.
- **Key fields:** `lastSeq` (monotonically increasing sequence counter across cycles), `currentCycleNumber`, `oversPerInnings` (default 20), `teamAId`, `teamBId`, `status`.
- **Why `lastSeq`?** Incrementing `lastSeq` inside a PostgreSQL transaction guarantees globally increasing sequence numbers for `demo` even across restarts and match resets.

### 5. `MatchCycle` (`match_cycles`)
Represents one complete T20 game inside the looping `demo` match.
- **Key fields:** `matchId`, `cycleNumber`, `status`, `battingFirstTeamId`, `targetRuns`, `winnerTeamId`, `resultText`, `startedAt`, `endedAt`.
- **Constraints & Indexes:** `@@unique([matchId, cycleNumber])`, `@@index([matchId, status])`.
- **Why separate from `Match`?** Lets `demo` loop forever while keeping predictions and innings statistics cleanly scoped to a single game.

### 6. `Innings` (`innings`)
Tracks scoreboard totals for each innings (`1` or `2`) of a `MatchCycle`.
- **Key fields:** `runs`, `wickets`, `legalBalls`, `extras`, `wides`, `noBalls`, `targetRuns`, `isCompleted`.
- **Constraints & Indexes:** `@@unique([matchCycleId, inningsNumber])`, `@@index([matchCycleId, isCompleted])`.

### 7. `Ball` (`balls`)
Immutable ball-by-ball ledger persisted before WebSocket broadcast.
- **Key fields:** `matchId`, `matchCycleId`, `inningsId`, `inningsNumber`, `seq`, `overNumber`, `ballInOver`, `legalBallNumber`, `strikerId`, `nonStrikerId`, `bowlerId`, `dismissedPlayerId`, `runsBat`, `runsExtra`, `totalRuns`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `commentaryText`, `commentarySource`, `commentaryUpdatedAt`.
- **Constraints & Indexes:**
  - `@@unique([matchId, seq])` — guarantees no duplicate sequences and provides the composite index for `GET /api/matches/:id/balls?since=N` replay.
  - `@@index([matchCycleId, inningsNumber, overNumber])` — fast over totals for prediction scoring and commentary.
  - `@@index([inningsId, seq])` — ordered innings reconstruction.

### 8. `Prediction` (`predictions`)
Stores one over-run prediction per user per over per innings per match cycle.
- **Constraints & Indexes:**
  - `@@unique([userId, matchCycleId, inningsNumber, overNumber])` — prevents duplicate predictions under concurrent requests while allowing fans to predict again in new demo cycles.
  - `@@index([matchId, matchCycleId, inningsNumber, overNumber])` — efficient batch scoring when an over completes.
  - `@@index([matchId, status, pointsAwarded])` — fast leaderboard aggregation.
  - `@@index([userId, createdAt])` — fast user prediction history.

### 9. `ChatMessage` (`chat_messages`)
Accepted (moderated) fan chat messages tied to a match and user.
- **Indexes:** `@@index([matchId, createdAt])` for chronological history queries.

### 10. `InningsSummary` (`innings_summaries`)
Stores 3 verified factual highlights at the end of an innings (Phase 6 optional/good-to-have).
- **Constraints:** `inningsId` unique (one summary per innings), `source` tracks `AI` vs `FALLBACK`.

## Connection Configuration (Neon)

Prisma requires two environment variables in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma):
- `DATABASE_URL` — pooled connection string used by the runtime API and simulator (`?sslmode=require`).
- `DATABASE_URL_UNPOOLED` — direct (non-pooled) connection string configured as `directUrl` for Prisma migrations (`prisma migrate deploy`).

*(For local Docker PostgreSQL, both variables may point to the same local connection string.)*

## Running Migrations & Seed

```bash
# Validate schema
npm --prefix backend run prisma:validate

# Generate Prisma Client
npm --prefix backend run prisma:generate

# Apply migrations to your PostgreSQL / Neon database
npm --prefix backend run prisma:migrate:deploy

# Seed admin user, India/Australia squads, and match "demo"
npm --prefix backend run prisma:seed
```
