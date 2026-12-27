/**
 * HACKATHON JUDGE — Part 3
 * 500-client WebSocket load test — measures ball delivery delay per client
 *
 * Run:  npm run judge:load
 */

import { createServer } from "http";
import express from "express";
import { WebSocket } from "ws";
import { attachWebSocket } from "../ws";
import { matchEvents } from "../simulator";
import type { BallRow } from "../simulator";
import { supabase } from "../supabase";

(supabase as any).from = (_table: string) => ({
  select: () => ({
    eq: () => ({
      gt: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    }),
  }),
});

const NUM_CLIENTS = 500;
const MATCH_ID = "load-test";
const BALL_COUNT = 3;
const CONNECT_BATCH = 50;
const CONNECT_BATCH_DELAY_MS = 20;

function makeBall(seq: number): BallRow {
  return {
    match_id: MATCH_ID, seq, cycle: 1, innings: 1, over: 1,
    delivery: seq, batter: "B", bowler: "W",
    runs_bat: 1, extras: 0, extra_type: null, wicket: false, commentary: null,
  };
}

async function connectBatch(
  port: number,
  count: number,
  clients: Array<{ ws: WebSocket; received: number[] }>
): Promise<number> {
  let connected = 0;
  await Promise.all(
    Array.from({ length: count }, () =>
      new Promise<void>((resolve) => {
        const entry = { ws: null as unknown as WebSocket, received: [] as number[] };
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${MATCH_ID}&since=0`);
        entry.ws = ws;
        ws.on("error", () => resolve());
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string };
          if (msg.type === "connected") { connected++; resolve(); }
          if (msg.type === "ball") entry.received.push(Date.now());
        });
        ws.on("close", () => resolve());
        clients.push(entry);
      })
    )
  );
  return connected;
}

async function run() {
  const app = express();
  const server = createServer(app);
  attachWebSocket(server);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const port = addr.port;
  console.log(`\nLoad-test server on 127.0.0.1:${port}`);
  console.log(`Connecting ${NUM_CLIENTS} WebSocket clients in batches of ${CONNECT_BATCH}…`);

  const t0 = Date.now();
  const clients: Array<{ ws: WebSocket; received: number[] }> = [];
  let totalConnected = 0;

  for (let i = 0; i < NUM_CLIENTS; i += CONNECT_BATCH) {
    const batchSize = Math.min(CONNECT_BATCH, NUM_CLIENTS - i);
    const n = await connectBatch(port, batchSize, clients);
    totalConnected += n;
    if (i + CONNECT_BATCH < NUM_CLIENTS) {
      await new Promise((r) => setTimeout(r, CONNECT_BATCH_DELAY_MS));
    }
  }

  const connectMs = Date.now() - t0;
  console.log(`${totalConnected}/${NUM_CLIENTS} clients connected in ${connectMs} ms`);

  const emitTimes: number[] = [];
  for (let seq = 1; seq <= BALL_COUNT; seq++) {
    await new Promise((r) => setTimeout(r, 200));
    emitTimes.push(Date.now());
    matchEvents.emit("ball", { matchId: MATCH_ID, ball: makeBall(seq) });
  }

  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const done = clients.filter(c => c.ws.readyState === WebSocket.OPEN)
      .every(c => c.received.length >= BALL_COUNT);
    if (done) break;
    await new Promise((r) => setTimeout(r, 50));
  }

  const openClients = clients.filter(c => c.ws.readyState === WebSocket.OPEN);
  const delays: number[] = [];
  let missed = 0;

  for (const client of openClients) {
    if (client.received.length < BALL_COUNT) {
      missed += BALL_COUNT - client.received.length;
      continue;
    }
    for (let i = 0; i < BALL_COUNT; i++) {
      delays.push(client.received[i] - emitTimes[i]);
    }
  }

  delays.sort((a, b) => a - b);
  const avg = delays.length ? Math.round(delays.reduce((s, d) => s + d, 0) / delays.length) : -1;
  const p50 = delays[Math.floor(delays.length * 0.50)] ?? -1;
  const p95 = delays[Math.floor(delays.length * 0.95)] ?? -1;
  const p99 = delays[Math.floor(delays.length * 0.99)] ?? -1;
  const max = delays[delays.length - 1] ?? -1;

  console.log("\n══════════════════════════════════════════");
  console.log("  LOAD TEST RESULTS — 500 WS clients");
  console.log("══════════════════════════════════════════");
  console.log(`  Clients attempted  : ${NUM_CLIENTS}`);
  console.log(`  Clients connected  : ${totalConnected}`);
  console.log(`  Open at emit time  : ${openClients.length}`);
  console.log(`  Connect time       : ${connectMs} ms`);
  console.log(`  Balls emitted      : ${BALL_COUNT}`);
  console.log(`  Missed deliveries  : ${missed}`);
  console.log(`  Delay avg          : ${avg} ms`);
  console.log(`  Delay p50          : ${p50} ms`);
  console.log(`  Delay p95          : ${p95} ms`);
  console.log(`  Delay p99          : ${p99} ms`);
  console.log(`  Delay max          : ${max} ms`);
  console.log("══════════════════════════════════════════\n");

  const PASS_P95_MS = 200;
  if (missed > 0) {
    console.error(`FAIL: ${missed} missed deliveries (expected 0)`);
    process.exitCode = 1;
  } else if (p95 > PASS_P95_MS) {
    console.error(`FAIL: p95 delay ${p95} ms exceeds ${PASS_P95_MS} ms threshold`);
    process.exitCode = 1;
  } else {
    console.log("PASS: all deliveries within threshold");
  }

  for (const { ws } of clients) ws.terminate();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

run().catch((err) => { console.error(err); process.exit(1); });
