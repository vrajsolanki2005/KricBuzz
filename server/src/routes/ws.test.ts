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
    match_id: "demo",
    seq,
    cycle: 1,
    innings: 1,
    over: 1,
    delivery: seq,
    batter: "Batter",
    bowler: "Bowler",
    runs_bat: 1,
    extras: 0,
    extra_type: null,
    wicket: false,
    commentary: `ball ${seq}`,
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

function connect(port: number, matchId: string, since: number): Promise<{ ws: WebSocket; messages: object[] }> {
  return new Promise((resolve, reject) => {
    const messages: object[] = [];
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=${matchId}&since=${since}`);
    ws.on("error", reject);
    ws.on("message", (data) => {
      messages.push(JSON.parse(data.toString()));
    });
    ws.on("open", () => resolve({ ws, messages }));
  });
}

function waitForMessages(messages: object[], count: number, timeoutMs = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const interval = setInterval(() => {
      if (messages.length >= count) {
        clearInterval(interval);
        resolve();
      }
    }, 10);
    setTimeout(() => {
      clearInterval(interval);
      reject(new Error(`timeout waiting for ${count} messages, got ${messages.length}`));
    }, timeoutMs);
  });
}

function closeWs(ws: WebSocket): Promise<void> {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) { resolve(); return; }
    ws.once("close", () => resolve());
    ws.close();
  });
}

describe("WebSocket reconnect — no gaps or duplicates", () => {
  let server: Server;
  let port: number;

  beforeEach(async () => {
    ({ server, port } = await startServer());
  });

  afterEach(async () => {
    await stopServer(server);
  });

  it("delivers all balls with no gaps or duplicates after reconnect", async () => {
    const BALLS_BEFORE_DISCONNECT = 4;
    const BALLS_WHILE_DISCONNECTED = 3;
    const TOTAL = BALLS_BEFORE_DISCONNECT + BALLS_WHILE_DISCONNECTED;

    const storedBalls: BallRow[] = [];

    mockFrom.mockImplementation(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      then: vi.fn(),
      // make it thenable so await works
      async [Symbol.asyncIterator]() {},
    }));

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

    const { ws: ws1, messages: messages1 } = await connect(port, "demo", 0);

    for (let seq = 1; seq <= BALLS_BEFORE_DISCONNECT; seq++) {
      const ball = makeBall(seq);
      storedBalls.push(ball);
      matchEvents.emit("ball", { matchId: "demo", ball });
    }

    await waitForMessages(messages1, BALLS_BEFORE_DISCONNECT + 1);

    const ballMessages1 = (messages1 as Array<{ type: string; seq?: number }>)
      .filter((m) => m.type === "ball");
    expect(ballMessages1).toHaveLength(BALLS_BEFORE_DISCONNECT);

    const lastSeq = ballMessages1[ballMessages1.length - 1].seq!;
    await closeWs(ws1);

    for (let seq = BALLS_BEFORE_DISCONNECT + 1; seq <= TOTAL; seq++) {
      const ball = makeBall(seq);
      storedBalls.push(ball);
      matchEvents.emit("ball", { matchId: "demo", ball });
    }

    const { ws: ws2, messages: messages2 } = await connect(port, "demo", lastSeq);

    await waitForMessages(messages2, BALLS_WHILE_DISCONNECTED + 1);

    const ballMessages2 = (messages2 as Array<{ type: string; seq?: number }>)
      .filter((m) => m.type === "ball");

    const allSeqs = [
      ...ballMessages1.map((m) => m.seq!),
      ...ballMessages2.map((m) => m.seq!),
    ];

    const sorted = [...allSeqs].sort((a, b) => a - b);
    expect(sorted).toHaveLength(TOTAL);

    for (let i = 0; i < sorted.length; i++) {
      expect(sorted[i]).toBe(i + 1);
    }

    const unique = new Set(allSeqs);
    expect(unique.size).toBe(TOTAL);

    await closeWs(ws2);
  });
});
