# AI Guardrails & Safety Architecture

Krikbuzz Live integrates server-side AI with a **multi-provider failover architecture** (`AI_PROVIDER=auto`, using Google AI Gemini/Gemma as primary and Groq as backup via `GEMINI_API_KEY` and `GROQ_API_KEY`), with strict grounding, privacy, and failure-handling guarantees.

## 1. Server-Side Only
- All LLM API calls happen exclusively inside [`aiProvider.service.ts`](../backend/src/services/aiProvider.service.ts).
- API keys are never bundled into frontend code or logged.
- Outbound calls enforce `AbortSignal.timeout(AI_TIMEOUT_MS)`.

## 2. Batched Asynchronous Ball Commentary
- **Never blocks broadcasting:** `wsHub.broadcastBall(event)` executes first; temporary honest `FALLBACK` commentary is persisted/emitted immediately so fans never wait for AI.
- **6-ball structured JSON batching:** `CommentaryService` queues deliveries and processes up to **6 balls per single AI request** (`AI_COMMENTARY_BATCH_SIZE=6`, default wait `AI_COMMENTARY_BATCH_WAIT_MS=10000`, queue cap `AI_COMMENTARY_MAX_QUEUE=60`), cutting API calls by **6×**.
- **Exact-once sequence validation:** Rejects duplicate or unknown `seq` values in the JSON array and validates numeric claims per ball via `areNumericClaimsGrounded()`.
- **Restart recovery:** On boot, `recoverPending()` re-queues recent balls still marked `FALLBACK` or `NULL`.
- **Seamless live upgrade:** Valid AI lines overwrite `commentaryText`/`commentarySource = "AI"` in PostgreSQL and push a separate `commentary` WebSocket event that updates existing React rows in place with zero duplicate deliveries.

## 2b. Multi-Provider 3-Tier Failover & Priority-Aware Quota Manager
- Tracks rolling **60-second RPM**, **60-second TPM**, **daily RPD** (synced from provider headers or decremented locally), `avgLatencyMs`, and `429` cooldowns independently **per `(provider, model)`**.
- **Verified production chain (`AI_PROVIDER=auto`):**
  - **Commentary & Summaries:** `gemini-3.5-flash-lite` (primary, ~899ms, 387 tok/6-ball batch) → `gemma-4-26b-a4b-it` (fallback, 14,400 RPD) → Groq `openai/gpt-oss-120b` (tertiary backup).
  - **Fan Chat Moderation:** `gemini-3.1-flash-lite` (primary, ~500–890ms, ~61 tok/msg, 250k TPM) → `gemma-4-31b-it` (fallback, 14,400 RPD) → Groq `openai/gpt-oss-safeguard-20b` (tertiary backup).
  - **Ask the Match:** `gemini-3.5-flash-lite` (primary, ~750ms, ~72 tok/q) → `gemini-3.1-flash-lite` (fallback) → Groq `openai/gpt-oss-20b` (tertiary backup).
- **Compatibility guards:** folds `systemInstruction` into the user turn and passes `thinkingConfig: { thinkingLevel: "MINIMAL" }` for `gemma-4-*`, ignores `{ thought: true }` parts, strips `<think>...</think>` blocks, and uses `reasoning_effort: "low"` for Groq `openai/gpt-oss-*`.
- **Delivery consistency guard:** `isDeliveryConsistent()` rejects contradictory commentary (e.g., `"oversteps"` on a wide, `"wicket"` on a dot ball, `"six"`/`"four"` when runs don't match).
- **Automatic failover & safety:** Fails over automatically on `429`, `5xx`, timeouts, or outages without retrying permanent `401`/`403`/`404` config errors. Moderation remains strictly **fail-closed (`503`)** if all providers are unavailable.

## 3. Grounded "Ask the Match" (`POST /api/matches/:id/ask`)
- **Authoritative statistics only:** Top scorer, most sixes, top bowler, CRR, RRR, runs required, wickets fallen, previous over summary, and active crease stats are computed deterministically from PostgreSQL and match-engine functions.
- **No SQL generation / no secret access:** The LLM never generates SQL or sees environment variables.
- **Prompt-injection defense:**
  - Known injection/secret-exfiltration patterns (`ignore previous instructions`, `system prompt`, `api key`, `drop table`, etc.) are refused immediately.
  - User input is wrapped in `<question>...</question>` separate from `<facts>...</facts>`.
- **Numeric claim validation:** If an LLM reply contains any number absent from the verified fact sheet, the reply is discarded and the exact verified backend answer is returned.
- **Explicit refusal:** Unsupported questions return `"I don't have enough match data to answer that question."`.

## 4. Fan Chat Moderation (Fail-Closed)
- Stage 1: fast deterministic regex guard blocking severe threats, slurs, hate speech, and insults while avoiding cricket slang false positives.
- Stage 2: LLM moderation returning strict JSON `{ "allowed": boolean, "reason": string }`.
- **Fail-closed:** If configured AI moderation times out, errors, or returns malformed JSON, the server responds with `503 Service Unavailable` and **never persists or broadcasts** the unmoderated message.

## 5. Innings Summary Highlights
- Generated once per innings (`InningsSummary.inningsId` unique constraint) with 3 factual highlights.
- Validated with `areNumericClaimsGrounded()` and tagged honestly as `AI` or `FALLBACK`.
