import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { Server } from "http";
import { URL } from "url";
import { supabase } from "./supabase";
import { matchEvents, BallRow } from "./simulator";
import { ChatMessage } from "./chat";
import { queueCommentary } from "./commentary";

type LeaderboardEntry = { user_id: string; name: string; points: number };

const HEARTBEAT_INTERVAL_MS = 15_000;
const MAX_BUFFERED_BYTES = 512 * 1024;
const BALL_DELIVERY_DEADLINE_MS = 1_000;

type Client = {
  ws: WebSocket;
  matchId: string;
  alive: boolean;
};

const clients = new Map<WebSocket, Client>();

function send(ws: WebSocket, payload: object) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
    ws.terminate();
    return;
  }
  ws.send(JSON.stringify(payload));
}

function ballMessage(ball: BallRow) {
  return { type: "ball", ...ball };
}

async function fetchBallsSince(matchId: string, since: number): Promise<BallRow[]> {
  const { data, error } = await supabase
    .from("balls")
    .select("*")
    .eq("match_id", matchId)
    .gt("seq", since)
    .order("seq", { ascending: true });
  if (error) throw error;
  return (data ?? []) as BallRow[];
}

async function handleConnect(ws: WebSocket, matchId: string, since: number) {
  const client: Client = { ws, matchId, alive: true };
  clients.set(ws, client);

  const buffer: BallRow[] = [];

  const onBall = ({ matchId: mid, ball }: { matchId: string; ball: BallRow }) => {
    if (mid !== matchId) return;
    buffer.push(ball);
  };

  matchEvents.on("ball", onBall);

  let lastSentSeq = since;

  try {
    const stored = await fetchBallsSince(matchId, since);

    for (const ball of stored) {
      send(ws, ballMessage(ball));
      lastSentSeq = ball.seq;
    }

    for (const ball of buffer) {
      if (ball.seq > lastSentSeq) {
        send(ws, ballMessage(ball));
        lastSentSeq = ball.seq;
      }
    }
  } catch {
    send(ws, { type: "error", message: "failed to load history" });
  } finally {
    matchEvents.off("ball", onBall);
  }

  const onBallLive = ({ matchId: mid, ball }: { matchId: string; ball: BallRow }) => {
    if (mid !== matchId) return;
    if (ball.seq <= lastSentSeq) return;

    const deadline = setTimeout(() => {
      if (ws.readyState === WebSocket.OPEN) ws.terminate();
    }, BALL_DELIVERY_DEADLINE_MS);

    try {
      send(ws, ballMessage(ball));
      lastSentSeq = ball.seq;
    } finally {
      clearTimeout(deadline);
    }

    queueCommentary(ball, (seq, text) => {
      send(ws, { type: "commentary", seq, text });
    });
  };

  const onLeaderboard = ({ matchId: mid, leaderboard }: { matchId: string; leaderboard: LeaderboardEntry[] }) => {
    if (mid !== matchId) return;
    send(ws, { type: "leaderboard", leaderboard });
  };

  const onChat = ({ matchId: mid, message }: { matchId: string; message: ChatMessage }) => {
    if (mid !== matchId) return;
    send(ws, { type: "chat", message });
  };

  matchEvents.on("ball", onBallLive);
  matchEvents.on("leaderboard", onLeaderboard);
  matchEvents.on("chat", onChat);

  ws.on("close", () => {
    matchEvents.off("ball", onBallLive);
    matchEvents.off("leaderboard", onLeaderboard);
    matchEvents.off("chat", onChat);
  });

  send(ws, { type: "connected", matchId, since });
}

export function attachWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });
  matchEvents.setMaxListeners(0);

  const heartbeat = setInterval(() => {
    for (const [ws, client] of clients) {
      if (!client.alive) {
        ws.terminate();
        clients.delete(ws);
        continue;
      }
      client.alive = false;
      ws.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);

  wss.on("close", () => clearInterval(heartbeat));

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url ?? "", "ws://localhost");
    const matchId = url.searchParams.get("matchId") ?? "";
    const since = Math.max(0, parseInt(url.searchParams.get("since") ?? "0", 10) || 0);

    if (!matchId) {
      ws.close(1008, "matchId required");
      return;
    }

    ws.on("pong", () => {
      const client = clients.get(ws);
      if (client) client.alive = true;
    });

    ws.on("close", () => {
      clients.delete(ws);
    });

    handleConnect(ws, matchId, since).catch(() => {
      if (ws.readyState === WebSocket.OPEN) ws.close(1011, "internal error");
    });
  });

  return wss;
}
