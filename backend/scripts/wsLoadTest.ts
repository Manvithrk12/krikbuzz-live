import { WebSocket } from 'ws';

/**
 * Standalone 50-client WebSocket load test against a live Krikbuzz Live backend.
 * Usage: npm --prefix backend run test:ws-load
 * Optional env: WS_URL=ws://localhost:4000/ws MATCH_ID=demo CLIENT_COUNT=50 DURATION_MS=12000
 */
const WS_URL = process.env.WS_URL ?? 'ws://localhost:4000/ws';
const MATCH_ID = process.env.MATCH_ID ?? 'demo';
const CLIENT_COUNT = Number(process.env.CLIENT_COUNT ?? 50);
const DURATION_MS = Number(process.env.DURATION_MS ?? 12_000);

interface ClientResult {
  id: number;
  seqs: number[];
  latenciesMs: number[];
  errors: number;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

async function run(): Promise<void> {
  // Connect from the current match head (like 50 live fans) unless SINCE is explicitly set,
  // avoiding replaying thousands of old historical balls during the live fan-out window.
  let since = Number(process.env.SINCE ?? -1);
  if (since < 0) {
    try {
      const apiBase = WS_URL.replace(/^ws/i, 'http').replace(/\/ws.*$/, '');
      const res = await fetch(`${apiBase}/api/matches/${encodeURIComponent(MATCH_ID)}`);
      const body = (await res.json()) as { match?: { lastSeq?: number } };
      since = body.match?.lastSeq ?? 0;
    } catch {
      since = 0;
    }
  }

  console.log(
    `Connecting ${CLIENT_COUNT} clients to ${WS_URL}?matchId=${MATCH_ID}&since=${since} for ${DURATION_MS}ms...`,
  );

  const results: ClientResult[] = [];
  const sockets: WebSocket[] = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, id) =>
      new Promise<void>((resolve) => {
        const result: ClientResult = { id, seqs: [], latenciesMs: [], errors: 0 };
        results.push(result);

        const ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=${since}`);
        sockets.push(ws);

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as {
              type: string;
              seq?: number;
              replayed?: boolean;
              emittedAt?: string;
            };
            if (msg.type === 'ball' && typeof msg.seq === 'number') {
              result.seqs.push(msg.seq);
              if (!msg.replayed && msg.emittedAt) {
                result.latenciesMs.push(Math.max(0, Date.now() - Date.parse(msg.emittedAt)));
              }
            }
          } catch {
            result.errors += 1;
          }
        });

        ws.once('open', () => resolve());
        ws.once('error', () => {
          result.errors += 1;
          resolve();
        });
      }),
    ),
  );

  await new Promise((r) => setTimeout(r, DURATION_MS));

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }

  let totalDuplicates = 0;
  let totalOutOfOrder = 0;
  let totalGaps = 0;
  let totalErrors = 0;
  const allLatencies: number[] = [];

  for (const r of results) {
    totalErrors += r.errors;
    allLatencies.push(...r.latenciesMs);
    const seen = new Set<number>();
    for (let i = 0; i < r.seqs.length; i += 1) {
      if (seen.has(r.seqs[i])) totalDuplicates += 1;
      seen.add(r.seqs[i]);
      if (i > 0 && r.seqs[i] <= r.seqs[i - 1]) totalOutOfOrder += 1;
    }
    if (r.seqs.length > 1) {
      const min = r.seqs[0];
      const max = r.seqs[r.seqs.length - 1];
      for (let s = min; s <= max; s += 1) {
        if (!seen.has(s)) totalGaps += 1;
      }
    }
  }

  const maxLatency = allLatencies.length > 0 ? Math.max(...allLatencies) : 0;
  console.log('=== WebSocket Load Test Report ===');
  console.log(`Clients:        ${CLIENT_COUNT}`);
  console.log(`Live samples:   ${allLatencies.length}`);
  console.log(`Latency p50:    ${percentile(allLatencies, 50)} ms`);
  console.log(`Latency p95:    ${percentile(allLatencies, 95)} ms`);
  console.log(`Latency max:    ${maxLatency} ms`);
  console.log(`Duplicates:     ${totalDuplicates}`);
  console.log(`Out-of-order:   ${totalOutOfOrder}`);
  console.log(`Sequence gaps:  ${totalGaps}`);
  console.log(`Errors:         ${totalErrors}`);

  if (totalDuplicates > 0 || totalOutOfOrder > 0 || totalGaps > 0 || totalErrors > 0) {
    process.exitCode = 1;
  }
  if (maxLatency >= 1000) {
    console.error('FAIL: max broadcast latency exceeded 1000ms.');
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
