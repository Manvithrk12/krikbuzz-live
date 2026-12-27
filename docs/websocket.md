# WebSocket Protocol & Replay Architecture

Krikbuzz Live uses the **native `ws` WebSocket server** (not Socket.IO) on the backend and the **browser-native `WebSocket` API** on the frontend.

## Endpoint

```text
Local:    ws://localhost:4000/ws?matchId=demo&since=0
Deployed: wss://krikbuzz-live-app.duckdns.org/ws?matchId=demo&since=0
```

In production (HTTPS), always use `wss://`. Host Nginx forwards `/ws` directly to `http://127.0.0.1:4000/ws` with `Upgrade` / `Connection` headers and `86400s` read/send timeouts.

Query parameters:
- `matchId` — match identifier (default `demo`).
- `since` — last sequence number successfully processed by the client (non-negative integer, default `0`). Invalid values close the socket with code `1008`.

## Message Contracts

### Server → Client

#### `ball` (Mandatory Contract)
```json
{
  "type": "ball",
  "seq": 42,
  "matchId": "demo",
  "ball": { "...": "SerializedBall" },
  "scoreboard": { "...": "MatchScoreboard (on live events)" },
  "replayed": false,
  "emittedAt": "2026-12-22T09:30:00.000Z"
}
```

#### `snapshot`
Sent once during connection initialization with the authoritative `MatchScoreboard`.

#### `replay_complete`
Sent after historical replay and buffered live events have been drained and the socket transitions to `live` mode.

#### `error`
Sent immediately before closing with code `1008` on invalid query parameters or unknown match IDs.

#### Auxiliary Live Events
- `commentary` — asynchronous batched AI/fallback commentary update (`{ "type": "commentary", "matchId", "seq", "commentaryText", "commentarySource": "AI" | "FALLBACK" }`).
- `chat` — accepted moderated fan chat message (`{ "type": "chat", "matchId", "message": { ... } }`).
- `leaderboard` — live leaderboard snapshot pushed after an over/innings settles predictions.
- `innings_summary` — 3 factual highlights generated when an innings finishes.

### Client → Server

#### `ping`
Optional application-level ping (`{ "type": "ping" }`) answered with `{ "type": "pong", "ts": ... }`, complementing protocol-level WebSocket `ping`/`pong` frames.

## Ordered Replay + Live Buffering Algorithm

To prevent **missing**, **duplicate**, or **out-of-order** deliveries during reconnection:

```mermaid
sequenceDiagram
    participant C as React Client
    participant H as WsHub (ws)
    participant DB as PostgreSQL

    C->>H: Connect /ws?matchId=demo&since=10
    Note over H: Register client in state="replaying"<br/>with lastSentSeq=10 & liveBuffer=[]
    H->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 10 ORDER BY seq ASC
    Note over H: Live ball #12 commits mid-query!<br/>Hub pushes #12 into client.liveBuffer
    DB-->>H: Returns [#11, #12]
    H->>C: snapshot (scoreboard)
    H->>C: ball #11 (replayed=true) -> lastSentSeq=11
    H->>C: ball #12 (replayed=true) -> lastSentSeq=12
    Note over H: Drain liveBuffer sorted by seq:<br/>#12 <= lastSentSeq (DEDUPED/skipped!)
    Note over H: Switch client.state = "live" synchronously
    H->>C: replay_complete (lastSeq=12)
    Note over H: Live ball #13 commits -> sent immediately
    H->>C: ball #13 (replayed=false)
```

### Why this prevents race conditions
1. The client is registered **before** awaiting the PostgreSQL query, so no live event committed mid-query can slip through.
2. Live frames arriving during replay are buffered instead of sent immediately, preventing `#12` from arriving before `#11`.
3. `sendBallIfNew` enforces `msg.seq > client.lastSentSeq`, guaranteeing strict monotonicity and deduplicating overlap between DB replay and `liveBuffer`.
4. Node's single-threaded event loop ensures draining `liveBuffer` and flipping `state = 'live'` happen atomically without interleaving.

## Client Resilience (`useMatchStream`)

- Stores `lastSeq` in both `useRef` and `localStorage` (`krikbuzz_last_seq_<matchId>`).
- Automatically reconnects with **jittered exponential backoff** (`500ms → 1s → 2s → 4s → 8s → max 15s`).
- Detects unexpected sequence gaps (`seq > lastSeq + 1`) and triggers a REST catch-up replay (`GET /api/matches/:id/balls?since=<lastSeq>`) while buffering live WebSocket frames.

## Heartbeat & Backpressure Safety

- **Heartbeat:** Every 30 seconds, the server sends protocol `ping()` frames. Clients failing to respond with `pong` before the next tick are terminated and cleaned up.
- **Slow-client protection:** If `ws.bufferedAmount > 1 MB`, the socket is terminated so one slow connection cannot exhaust server memory. On reconnect, the client replays missed balls via `?since=<lastSeq>`.
