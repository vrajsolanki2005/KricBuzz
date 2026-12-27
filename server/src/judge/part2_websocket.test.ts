/**
 * HACKATHON JUDGE — Part 2
 * Covers: WebSocket replay (no gaps, no duplicates), all WS message types
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createServer, Server } from "http";
import { WebSocket } from "ws";
import express from "express";

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock("../env", () => ({
  env: {
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SECRET_KEY: "test-secret-key",
    SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
    PORT: 0,
  },
}));

vi.mock("../supabase", () => ({
  supabase: {
    auth: { admin: {}, getUser: vi.fn() },
    from: mockFrom,
  },
}));

import { attachWebSocket } from "../ws";
import { matchEvents } from "../simulator";
import type { BallRow } from "../simulator";

function makeBall(seq: number): BallRow {
  return {
    match_id: "demo", seq, cycle: 1, innings: 1, over: 1,
    delivery: seq, batter: "Batter", bowler: "Bowler",
    runs_bat: 1, extras: 0, extra_type: null, wicket: false, commentary: `ball ${seq}`,
  };
}

function startServer(): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const app = express();
    const server = createServer(app);
    attachWebSocket(server);
    server.listen(0, () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({ server, port });
    });
  });
}

function stopServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

function connect(
  port: number,
  matchId: string,
  since: number
): Promise<{ ws: WebSocket; messages: object[] }> {
  return new Promise((resolve, reject) => {
    const messages: object[] = [];
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=${matchId}&since=${since}`);
    ws.on("error", reject);
    ws.on("message", (data) => messages.push(JSON.parse(data.toString())));
    ws.on("open", () => resolve({ ws, messages }));
  });
}

function waitFor(messages: object[], count: number, ms = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const iv = setInterval(() => {
      if (messages.length >= count) { clearInterval(iv); resolve(); }
    }, 10);
    setTimeout(() => { clearInterval(iv); reject(new Error(`timeout: want ${count}, got ${messages.length}`)); }, ms);
  });
}

function closeWs(ws: WebSocket): Promise<void> {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) { resolve(); return; }
    ws.once("close", () => resolve());
    ws.close();
  });
}

function setupStoreMock(storedBalls: BallRow[]) {
  mockFrom.mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gt: vi.fn((_, since: number) => ({
      order: vi.fn().mockResolvedValue({
        data: storedBalls.filter((b) => b.seq > since),
        error: null,
      }),
    })),
  });
}

let server: Server;
let port: number;

beforeEach(async () => {
  ({ server, port } = await startServer());
});

afterEach(async () => {
  await stopServer(server);
});

// ── 1. Replay: no gaps, no duplicates ─────────────────────────────────────────
describe("WS REPLAY: no gaps or duplicates after reconnect", () => {
  it("delivers all balls exactly once across disconnect/reconnect", async () => {
    const stored: BallRow[] = [];
    setupStoreMock(stored);

    const { ws: ws1, messages: m1 } = await connect(port, "demo", 0);

    for (let seq = 1; seq <= 4; seq++) {
      const ball = makeBall(seq);
      stored.push(ball);
      matchEvents.emit("ball", { matchId: "demo", ball });
    }
    await waitFor(m1, 5); // 4 balls + 1 connected

    const balls1 = (m1 as Array<{ type: string; seq?: number }>).filter((m) => m.type === "ball");
    expect(balls1).toHaveLength(4);
    const lastSeq = balls1[balls1.length - 1].seq!;
    await closeWs(ws1);

    for (let seq = 5; seq <= 7; seq++) {
      const ball = makeBall(seq);
      stored.push(ball);
      matchEvents.emit("ball", { matchId: "demo", ball });
    }

    const { ws: ws2, messages: m2 } = await connect(port, "demo", lastSeq);
    await waitFor(m2, 4); // 3 missed balls + 1 connected

    const balls2 = (m2 as Array<{ type: string; seq?: number }>).filter((m) => m.type === "ball");

    const allSeqs = [...balls1.map((b) => b.seq!), ...balls2.map((b) => b.seq!)].sort((a, b) => a - b);
    expect(allSeqs).toHaveLength(7);
    for (let i = 0; i < 7; i++) expect(allSeqs[i]).toBe(i + 1);
    expect(new Set(allSeqs).size).toBe(7);

    await closeWs(ws2);
  });
});

// ── 2. Connected message ──────────────────────────────────────────────────────
describe("WS: connected message", () => {
  it("sends { type: connected, matchId, since } on open", async () => {
    setupStoreMock([]);
    const { ws, messages } = await connect(port, "demo", 0);
    await waitFor(messages, 1);
    const conn = (messages as Array<{ type: string; matchId?: string; since?: number }>).find(
      (m) => m.type === "connected"
    );
    expect(conn).toBeDefined();
    expect(conn!.matchId).toBe("demo");
    expect(conn!.since).toBe(0);
    await closeWs(ws);
  });
});

// ── 3. Closes with 1008 when matchId missing ──────────────────────────────────
describe("WS: rejects connection without matchId", () => {
  it("closes with code 1008", async () => {
    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}/ws`);
      ws.on("close", (code) => resolve(code));
      ws.on("error", () => resolve(-1));
    });
    expect(closeCode).toBe(1008);
  });
});

// ── 4. Leaderboard push ───────────────────────────────────────────────────────
describe("WS: leaderboard push", () => {
  it("receives leaderboard event after over_end", async () => {
    setupStoreMock([]);
    const { ws, messages } = await connect(port, "demo", 0);
    await waitFor(messages, 1);

    const lb = [{ user_id: "u1", name: "Fan", points: 10 }];
    matchEvents.emit("leaderboard", { matchId: "demo", leaderboard: lb });
    await waitFor(messages, 2);

    const lbMsg = (messages as Array<{ type: string; leaderboard?: unknown[] }>).find(
      (m) => m.type === "leaderboard"
    );
    expect(lbMsg).toBeDefined();
    expect(lbMsg!.leaderboard).toHaveLength(1);
    await closeWs(ws);
  });
});

// ── 5. Chat push ──────────────────────────────────────────────────────────────
describe("WS: chat push", () => {
  it("receives chat event broadcast", async () => {
    setupStoreMock([]);
    const { ws, messages } = await connect(port, "demo", 0);
    await waitFor(messages, 1);

    matchEvents.emit("chat", {
      matchId: "demo",
      message: { id: 1, match_id: "demo", user_id: "u1", user_name: "Fan", message: "hi", created_at: "" },
    });
    await waitFor(messages, 2);

    const chatMsg = (messages as Array<{ type: string }>).find((m) => m.type === "chat");
    expect(chatMsg).toBeDefined();
    await closeWs(ws);
  });
});

// ── 6. No cross-match leakage ─────────────────────────────────────────────────
describe("WS: no cross-match leakage", () => {
  it("client for match A does not receive balls for match B", async () => {
    setupStoreMock([]);
    const { ws, messages } = await connect(port, "match-A", 0);
    await waitFor(messages, 1);

    matchEvents.emit("ball", { matchId: "match-B", ball: makeBall(99) });
    await new Promise((r) => setTimeout(r, 100));

    const balls = (messages as Array<{ type: string }>).filter((m) => m.type === "ball");
    expect(balls).toHaveLength(0);
    await closeWs(ws);
  });
});
