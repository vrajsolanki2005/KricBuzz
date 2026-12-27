import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "./api";
import { EmptyState, SkeletonCard } from "./components";

type Bucket = "0-5" | "6-10" | "11+";

type OpenOver = { innings: number; over: number };

type PredictionState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "none" }
  | { phase: "open"; over: OpenOver; pick: Bucket | null; countdown: number }
  | { phase: "submitted"; over: OpenOver; pick: Bucket }
  | { phase: "locked"; over: OpenOver; pick: Bucket }
  | { phase: "scored"; over: OpenOver; pick: Bucket; actual: Bucket; points: number };

const BUCKETS: Bucket[] = ["0-5", "6-10", "11+"];
const BUCKET_PCT: Record<Bucket, string> = { "0-5": "18%", "6-10": "46%", "11+": "36%" };

export function PredictTab({ matchId }: { matchId: string }) {
  const [state, setState] = useState<PredictionState>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    try {
      // Fetch the current open over from the server via balls endpoint
      const { balls } = await apiFetch<{ balls: Array<{ innings: number; over: number; extra_type: string | null }> }>(
        `/api/matches/${matchId}/balls`
      );
      if (balls.length === 0) {
        setState({ phase: "none" });
        return;
      }
      const last = balls[balls.length - 1];
      const over: OpenOver = { innings: last.innings, over: last.over };
      setState({ phase: "open", over, pick: null, countdown: 24 });
    } catch (e) {
      setState({ phase: "error", message: (e as Error).message });
    }
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  // Countdown timer when open
  useEffect(() => {
    if (state.phase !== "open") return;
    if (state.countdown <= 0) {
      setState(s => s.phase === "open" ? { phase: "locked", over: s.over, pick: s.pick ?? "0-5" } : s);
      return;
    }
    const t = setTimeout(() => setState(s => s.phase === "open" ? { ...s, countdown: s.countdown - 1 } : s), 1000);
    return () => clearTimeout(t);
  }, [state]);

  async function submit(bucket: Bucket) {
    if (state.phase !== "open") return;
    const over = state.over;
    setState({ phase: "submitted", over, pick: bucket });
    try {
      await apiFetch(`/api/matches/${matchId}/predictions/`, {
        method: "POST",
        body: JSON.stringify({ innings: over.innings, over: over.over, bucket }),
      });
    } catch {
      // Already submitted or locked — stay in submitted state
    }
  }

  if (state.phase === "loading") return <SkeletonCard lines={3} />;
  if (state.phase === "error") return (
    <div className="p-gutter-xl rounded-lg bg-surface-container-low border border-error flex flex-col items-center text-center gap-gutter-md">
      <p className="font-body text-body-sm text-on-surface-variant">{state.message}</p>
      <button onClick={load} className="min-h-touch-min px-gutter-lg rounded-lg bg-primary-container text-on-primary-container font-label text-label-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">Retry</button>
    </div>
  );
  if (state.phase === "none") return (
    <EmptyState icon="pending" title="No prediction open" body="Predictions open before each over. Check back soon." />
  );

  const { over, pick } = state as { over: OpenOver; pick: Bucket | null };
  const isLocked = state.phase === "locked" || state.phase === "scored";
  const actual = state.phase === "scored" ? state.actual : null;

  let badgeText = "";
  let badgeCls = "bg-surface-container-high border border-outline-variant text-primary";
  if (state.phase === "open") { badgeText = `OPEN · 0:${String(state.countdown).padStart(2, "0")}`; badgeCls = "bg-surface-container-high border border-accent text-primary"; }
  if (state.phase === "submitted") { badgeText = "SUBMITTED"; badgeCls = "bg-primary-container text-on-primary-container"; }
  if (state.phase === "locked") { badgeText = "LOCKED"; badgeCls = "bg-surface-container-highest border border-outline-variant text-on-surface-variant"; }
  if (state.phase === "scored") { badgeText = "SCORED"; badgeCls = "bg-primary-container text-on-primary-container"; }

  let feedbackText = "Tap a bracket to lock your prediction (+50 pts).";
  if (state.phase === "submitted") feedbackText = `Pick saved: ${pick} runs. You can change until lock.`;
  if (state.phase === "locked") feedbackText = `Over ${over.over} in play. Your pick (${pick}) is locked.`;
  if (state.phase === "scored") feedbackText = `Over ${over.over} finished. Actual: ${actual}.`;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <section className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-lg"
        aria-label={`Over ${over.over} prediction`}>
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-headline text-headline-lg-mobile text-on-surface tabular-nums">OVER {over.over}</span>
            <span className="font-body text-body-sm text-on-surface-variant">Innings {over.innings}</span>
          </div>
          <span className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded shrink-0 font-label text-label-sm whitespace-nowrap ${badgeCls}`}>
            {badgeText}
          </span>
        </div>

        <p className="font-title text-title-md text-on-surface">Runs scored in Over {over.over}?</p>

        <div className="grid grid-cols-3 gap-gutter-sm" role="group" aria-label="Prediction options">
          {BUCKETS.map(b => {
            const isCorrect = state.phase === "scored" && b === actual;
            const isSelected = b === pick;
            let cls = "min-h-touch-min py-gutter-lg px-gutter-sm rounded-lg flex flex-col items-center justify-center gap-gutter-xs transition-colors duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ";
            if (isCorrect) cls += "bg-primary-container text-on-primary-container";
            else if (isSelected && !isLocked) cls += "bg-surface-container-highest border border-accent text-primary";
            else if (isSelected && isLocked) cls += "bg-surface-container-highest border border-accent text-primary opacity-80";
            else if (isLocked) cls += "bg-surface-container-low border border-outline-variant text-on-surface-variant opacity-60";
            else cls += "bg-surface-container-high border border-outline-variant text-on-surface hover:border-accent";

            return (
              <button key={b} type="button" disabled={isLocked} onClick={() => submit(b)}
                aria-pressed={isSelected} aria-label={`${b} runs`}
                className={cls}>
                <span className="font-headline text-headline-lg-mobile tabular-nums">{b}</span>
                <span className={`font-mono text-mono-sm tabular-nums ${isCorrect || (isSelected && isLocked) ? "text-inherit" : "text-on-surface-variant"}`}>
                  {BUCKET_PCT[b]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-on-surface-variant">{feedbackText}</span>
          {state.phase === "scored" && (
            <span className="font-mono text-mono-sm text-primary tabular-nums shrink-0">
              {state.points > 0 ? `+${state.points} pts` : "0 pts"}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
