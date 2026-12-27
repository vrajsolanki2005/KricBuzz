import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "./api";
import { useAuth } from "./auth";
import { Logo, ConnectionBadge, MatchCard, SkeletonMatchCard, EmptyState, ErrorState, Match } from "./components";
import { ConnStatus } from "./useMatchSocket";

export function MatchListScreen({ onSelect }: { onSelect: (id: string) => void }) {
  const { logout } = useAuth();
  const [matches, setMatches] = useState<Match[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const data = await apiFetch<{ matches: Match[] }>("/api/matches");
      setMatches(data.matches);
      setStatus("ok");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Match list uses a static "live" badge — the WS is per-match, not here
  const connStatus: ConnStatus = "live";

  return (
    <div className="min-h-screen w-full max-w-md mx-auto bg-surface flex flex-col border-x border-outline-variant">
      <header className="sticky top-0 z-20 bg-surface-container-low border-b border-outline-variant px-gutter-lg py-gutter-xs flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <Logo />
          <span className="font-label text-label-sm text-on-surface-variant">MATCHES</span>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <ConnectionBadge status={connStatus} onRetry={load} />
          <button onClick={logout} aria-label="Log out"
            className="min-h-touch-min min-w-touch-min flex items-center justify-center text-on-surface-variant hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-sm bg-surface">
        {status === "loading" && (
          <section aria-label="Loading matches" aria-busy="true">
            <SkeletonMatchCard />
            <div className="mt-gutter-sm"><SkeletonMatchCard /></div>
          </section>
        )}

        {status === "ok" && matches.length === 0 && (
          <EmptyState
            icon="sports_cricket"
            title="No live matches right now"
            body="Check back before the toss for live ball-by-ball coverage and predictions."
            action={{ label: "Refresh Matches", onClick: load }}
          />
        )}

        {status === "ok" && matches.length > 0 && (
          <section aria-label="Live and upcoming matches" className="flex flex-col gap-gutter-sm">
            {matches.map(m => (
              <MatchCard key={m.id} match={m} onClick={() => onSelect(m.id)} />
            ))}
          </section>
        )}

        {status === "error" && (
          <ErrorState message={error || "The match feed timed out. Check your connection and try again."} onRetry={load} />
        )}
      </main>
    </div>
  );
}
