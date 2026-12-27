import { useEffect, useRef, useState, useCallback } from "react";

export type ConnStatus = "connecting" | "live" | "reconnecting" | "offline";

export type WsMessage =
  | { type: "ball"; seq: number; over: number; delivery: number; batter: string; bowler: string; runs_bat: number; extras: number; extra_type: string | null; wicket: boolean; commentary: string | null; innings: number; cycle: number }
  | { type: "commentary"; seq: number; text: string }
  | { type: "chat"; message: { id: number; match_id: string; user_id: string; user_name: string; message: string; created_at: string } }
  | { type: "leaderboard"; leaderboard: { user_id: string; name: string; points: number }[] }
  | { type: "connected"; matchId: string; since: number }
  | { type: "error"; message: string };

const BASE_DELAY = 1_000;
const MAX_DELAY = 30_000;

export function useMatchSocket(
  matchId: string | null,
  onMessage: (msg: WsMessage) => void
) {
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const lastSeqRef = useRef(0);
  const attemptsRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const connect = useCallback(() => {
    if (!matchId) return;
    const wsBase = (import.meta.env.VITE_WS_URL as string | undefined) ??
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
    const url = `${wsBase}/ws?matchId=${matchId}&since=${lastSeqRef.current}`;

    setStatus(attemptsRef.current === 0 ? "connecting" : "reconnecting");
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      attemptsRef.current = 0;
      setStatus("live");
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string) as WsMessage;
      if (msg.type === "ball") {
        if (msg.seq <= lastSeqRef.current) return; // deduplicate
        lastSeqRef.current = msg.seq;
      }
      onMessageRef.current(msg);
    };

    ws.onclose = () => {
      wsRef.current = null;
      const delay = Math.min(BASE_DELAY * 2 ** attemptsRef.current, MAX_DELAY);
      attemptsRef.current++;
      setStatus(delay >= MAX_DELAY ? "offline" : "reconnecting");
      timerRef.current = setTimeout(connect, delay);
    };

    ws.onerror = () => ws.close();
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return;
    connect();
    return () => {
      timerRef.current && clearTimeout(timerRef.current);
      wsRef.current?.close();
    };
  }, [matchId, connect]);

  const forceReconnect = useCallback(() => {
    timerRef.current && clearTimeout(timerRef.current);
    wsRef.current?.close();
    attemptsRef.current = 0;
    connect();
  }, [connect]);

  return { status, forceReconnect };
}
