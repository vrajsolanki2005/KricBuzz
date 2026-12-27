import { WsMessage } from "./useMatchSocket";
import { BallChip, EmptyState, SkeletonCard } from "./components";

export type BallEvent = Extract<WsMessage, { type: "ball" }>;

type Props = {
  balls: BallEvent[];
  loading: boolean;
  error: string;
  onRetry: () => void;
};

export function FeedTab({ balls, loading, error, onRetry }: Props) {
  if (loading) return (
    <div className="flex flex-col gap-gutter-sm" aria-busy="true" aria-label="Loading feed">
      {[1, 2, 3].map(i => <SkeletonCard key={i} lines={1} />)}
    </div>
  );

  if (error) return (
    <div className="p-gutter-xl rounded-lg bg-surface-container-low border border-error flex flex-col items-center text-center gap-gutter-md">
      <span className="material-symbols-outlined text-headline-lg-mobile text-error" aria-hidden="true">wifi_off</span>
      <p className="font-body text-body-sm text-on-surface-variant">{error}</p>
      <button onClick={onRetry}
        className="min-h-touch-min px-gutter-lg rounded-lg bg-primary-container text-on-primary-container font-label text-label-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Retry
      </button>
    </div>
  );

  if (balls.length === 0) return (
    <EmptyState icon="sports_cricket" title="Waiting for first ball" body="Ball-by-ball commentary will appear here once play begins." />
  );

  return (
    <>
      {/* aria-live region announces only the latest ball, not the whole list */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {balls[0] && `${balls[0].over}.${balls[0].delivery} — ${balls[0].commentary ?? (balls[0].wicket ? "Wicket" : `${balls[0].runs_bat} runs`)}`}
      </div>
      <ul className="flex flex-col gap-gutter-sm">
        {balls.map(b => {
          const isHighlight = b.wicket || b.runs_bat === 6 || b.runs_bat === 4;
          return (
            <li key={b.seq}
              className={`p-gutter-lg rounded-lg flex items-start gap-gutter-md border transition-colors duration-feed-insert ${
                b.wicket
                  ? "bg-surface-container border-error"
                  : isHighlight
                  ? "bg-surface-container border-accent"
                  : "bg-surface-container-low border-outline-variant"
              }`}>
              <div className="flex flex-col items-start gap-gutter-xs shrink-0 w-20">
                <span className={`font-mono text-mono-sm tabular-nums ${b.wicket ? "text-error" : isHighlight ? "text-primary" : "text-on-surface-variant"}`}>
                  {b.over}.{b.delivery}{b.extra_type ? "b" : ""}
                </span>
                <BallChip runs_bat={b.runs_bat} extras={b.extras} extra_type={b.extra_type} wicket={b.wicket} />
              </div>
              <p className="font-body text-body-md text-on-surface text-pretty">
                {b.commentary ?? (b.wicket ? "Wicket!" : `${b.runs_bat} run${b.runs_bat !== 1 ? "s" : ""}`)}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
