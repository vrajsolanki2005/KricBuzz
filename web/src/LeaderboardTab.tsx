import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "./api";
import { useAuth } from "./auth";
import { SkeletonCard, EmptyState, ErrorState } from "./components";

type Entry = { user_id: string; name: string; points: number };

export function LeaderboardTab({ matchId, liveRows }: { matchId: string; liveRows: Entry[] }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Entry[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const data = await apiFetch<{ leaderboard: Entry[] }>(`/api/matches/${matchId}/predictions/leaderboard`);
      setRows(data.leaderboard);
      setStatus("ok");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (liveRows.length > 0) setRows(liveRows);
  }, [liveRows]);

  if (status === "loading") return <SkeletonCard lines={5} />;
  if (status === "error") return <ErrorState message={error} onRetry={load} />;
  if (rows.length === 0) return (
    <EmptyState icon="leaderboard" title="No scores yet" body="Leaderboard updates after each over is scored." />
  );

  const myEntry = rows.find(r => r.user_id === user?.id);
  const myRank = myEntry ? rows.indexOf(myEntry) + 1 : null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {myEntry && (
        <section className="p-gutter-lg rounded-lg bg-surface-container-high border border-accent flex items-center justify-between gap-gutter-md"
          aria-label="Your current standing">
          <div className="flex items-center gap-gutter-md">
            <span className="font-headline text-headline-lg-mobile text-primary tabular-nums">#{myRank}</span>
            <div className="flex flex-col">
              <div className="flex items-center gap-gutter-sm">
                <span className="font-title text-title-md text-on-surface">{myEntry.name}</span>
                <span className="inline-flex items-center px-gutter-xs py-gutter-xs rounded bg-primary-container text-on-primary-container font-label text-label-sm">YOU</span>
              </div>
            </div>
          </div>
          <span className="font-headline text-headline-md text-primary tabular-nums">{myEntry.points.toLocaleString()} pts</span>
        </section>
      )}

      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between px-gutter-lg text-on-surface-variant">
          <div className="flex items-center gap-gutter-lg">
            <span className="font-label text-label-sm min-w-10">RANK</span>
            <span className="font-label text-label-sm">PLAYER</span>
          </div>
          <span className="font-label text-label-sm">POINTS</span>
        </div>
        <ul className="divide-y divide-outline-variant bg-surface-container-low rounded-lg border border-outline-variant">
          {rows.map((r, i) => {
            const isMe = r.user_id === user?.id;
            return (
              <li key={r.user_id}
                className={`flex items-center justify-between min-h-touch-min px-gutter-lg py-gutter-sm ${isMe ? "bg-surface-container-high border-y border-accent" : ""}`}>
                <div className="flex items-center gap-gutter-lg">
                  <span className={`font-mono text-mono-sm tabular-nums min-w-10 ${i === 0 ? "text-primary" : "text-on-surface-variant"}`}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="flex items-center gap-gutter-sm">
                    <span className={`font-body text-body-md ${isMe ? "text-primary" : "text-on-surface"}`}>{r.name}</span>
                    {isMe && (
                      <span className="inline-flex items-center px-gutter-xs rounded bg-primary-container text-on-primary-container font-label text-label-sm">YOU</span>
                    )}
                  </div>
                </div>
                <span className={`font-mono text-mono-sm tabular-nums ${isMe ? "text-primary" : "text-on-surface-variant"}`}>
                  {r.points.toLocaleString()} pts
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
