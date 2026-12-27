import { KeyboardEvent } from "react";
import { ConnStatus } from "./useMatchSocket";

// ── Logo ──────────────────────────────────────────────────────────────────────
export function Logo() {
  return (
    <div className="flex items-center gap-gutter-sm">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="2" y="2" width="12" height="12" rx="2" stroke="#F59E0B" strokeWidth="1.5" />
        <line x1="6" y1="4" x2="6" y2="12" stroke="#EDF0FF" strokeWidth="1.5" />
        <line x1="10" y1="4" x2="10" y2="12" stroke="#EDF0FF" strokeWidth="1.5" />
        <line x1="5" y1="4" x2="11" y2="4" stroke="#F59E0B" strokeWidth="1.5" />
      </svg>
      <span className="font-headline text-headline-md text-on-surface tracking-wide">
        KRIKBUZZ <span className="text-primary">LIVE</span>
      </span>
    </div>
  );
}

// ── ConnectionBadge ───────────────────────────────────────────────────────────
export function ConnectionBadge({ status, onRetry }: { status: ConnStatus; onRetry: () => void }) {
  if (status === "live") {
    return (
      <span role="status" aria-label="Connection status: Live"
        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-container-high border border-outline-variant text-primary transition-colors duration-state-change">
        <span className="w-2 h-2 rounded-full bg-accent" />
        <span className="font-label text-label-sm">Live</span>
      </span>
    );
  }
  if (status === "reconnecting" || status === "connecting") {
    return (
      <button onClick={onRetry} aria-label="Reconnecting — tap to retry"
        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-container-high border border-accent text-on-surface transition-colors duration-state-change focus-visible:ring-2 focus-visible:ring-accent focus:outline-none">
        <span className="w-2 h-2 rounded-full bg-primary" />
        <span className="font-label text-label-sm">Reconnecting</span>
      </button>
    );
  }
  return (
    <button onClick={onRetry} aria-label="Offline — tap to retry"
      className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-error-container text-on-error-container transition-colors duration-state-change focus-visible:ring-2 focus-visible:ring-accent focus:outline-none">
      <span className="w-2 h-2 rounded-full bg-error" />
      <span className="font-label text-label-sm">Offline</span>
    </button>
  );
}

// ── BallChip ──────────────────────────────────────────────────────────────────
type BallChipProps = { runs_bat: number; extras: number; extra_type: string | null; wicket: boolean };

export function BallChip({ runs_bat, extra_type, wicket }: BallChipProps) {
  if (wicket) return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-error-container text-on-error-container shrink-0">
      <span className="font-mono text-mono-sm">W</span>
      <span className="font-label text-label-sm">WKT</span>
    </span>
  );
  if (extra_type === "wide") return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container border border-dashed border-outline text-secondary shrink-0">
      <span className="font-mono text-mono-sm">WD</span>
      <span className="font-label text-label-sm">WIDE</span>
    </span>
  );
  if (extra_type === "no_ball") return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container border border-dashed border-primary text-primary shrink-0">
      <span className="font-mono text-mono-sm">NB</span>
      <span className="font-label text-label-sm">NO BALL</span>
    </span>
  );
  if (runs_bat === 6) return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container shrink-0">
      <span className="font-mono text-mono-sm">6</span>
      <span className="font-label text-label-sm">SIX</span>
    </span>
  );
  if (runs_bat === 4) return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-highest border border-accent text-primary shrink-0">
      <span className="font-mono text-mono-sm">4</span>
      <span className="font-label text-label-sm">FOUR</span>
    </span>
  );
  if (runs_bat === 0) return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant shrink-0">
      <span className="font-mono text-mono-sm">0</span>
      <span className="font-label text-label-sm">DOT</span>
    </span>
  );
  return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-high border border-outline-variant text-on-surface shrink-0">
      <span className="font-mono text-mono-sm">{runs_bat}</span>
      <span className="font-label text-label-sm">RUN{runs_bat !== 1 ? "S" : ""}</span>
    </span>
  );
}

// ── Scoreboard ────────────────────────────────────────────────────────────────
export type ScoreboardData = {
  battingTeam: string;
  score: string;
  overs: string;
  oppositionTeam: string;
  oppositionScore: string | null;
  crr: string;
  rrr: string | null;
  partnership: string | null;
  target: string | null;
  lastBalls: BallChipProps[];
};

export function Scoreboard({ data }: { data: ScoreboardData }) {
  const { battingTeam, score, overs, oppositionTeam, oppositionScore, crr, rrr, partnership, target, lastBalls } = data;
  return (
    <div className="p-gutter-lg flex flex-col gap-gutter-sm">
      <div className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-headline text-headline-lg-mobile text-primary" aria-live="polite" aria-atomic="true">
              {battingTeam}
            </span>
            <span className="font-display text-display-lg-mobile text-on-surface tabular-nums" aria-live="polite" aria-atomic="true">
              {score}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">({overs})</span>
          </div>
          <div className="flex flex-col items-end">
            {oppositionScore && (
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{oppositionTeam} {oppositionScore}</span>
            )}
            {target && (
              <span className="font-label text-label-sm text-primary tabular-nums">{target}</span>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <div className="flex items-center gap-gutter-lg">
            <div className="flex items-baseline gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">CRR</span>
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">{crr}</span>
            </div>
            {rrr && (
              <div className="flex items-baseline gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-variant">RRR</span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">{rrr}</span>
              </div>
            )}
          </div>
          {partnership && (
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">{partnership}</span>
          )}
        </div>
      </div>
      {lastBalls.length > 0 && (
        <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs" aria-label="Last 6 balls">
          {lastBalls.map((b, i) => <BallChip key={i} {...b} />)}
        </div>
      )}
    </div>
  );
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
export type TabId = "feed" | "predict" | "leaderboard" | "chat" | "ask";
const TAB_LABELS: { id: TabId; label: string }[] = [
  { id: "feed", label: "Feed" },
  { id: "predict", label: "Predict" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
];

export function MatchTabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  function handleKey(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key === "ArrowRight") {
      const next = TAB_LABELS[(idx + 1) % TAB_LABELS.length];
      onChange(next.id);
      (e.currentTarget.parentElement?.children[(idx + 1) % TAB_LABELS.length] as HTMLElement)?.focus();
    } else if (e.key === "ArrowLeft") {
      const prev = TAB_LABELS[(idx - 1 + TAB_LABELS.length) % TAB_LABELS.length];
      onChange(prev.id);
      (e.currentTarget.parentElement?.children[(idx - 1 + TAB_LABELS.length) % TAB_LABELS.length] as HTMLElement)?.focus();
    }
  }

  return (
    <nav aria-label="Match centre sections">
      <div role="tablist" aria-label="Match centre views"
        className="flex items-stretch justify-between border-t border-outline-variant bg-surface-container-lowest px-gutter-xs">
        {TAB_LABELS.map(({ id, label }, idx) => {
          const isActive = id === active;
          return (
            <button key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={isActive}
              aria-controls={`panel-${id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(id)}
              onKeyDown={(e) => handleKey(e, idx)}
              className={`min-h-touch-min px-gutter-sm flex items-center justify-center border-b-2 whitespace-nowrap font-label text-label-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? "border-accent text-primary"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ── MatchCard ─────────────────────────────────────────────────────────────────
export type Match = {
  id: string;
  team_a: string;
  team_b: string;
  status: string;
  created_at: string;
};

export function MatchCard({ match, onClick }: { match: Match; onClick: () => void }) {
  const isLive = match.status === "live";
  return (
    <button onClick={onClick}
      className="w-full text-left p-gutter-lg rounded-lg bg-surface-container border border-outline-variant hover:border-accent flex flex-col gap-gutter-md transition-colors duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="font-label text-label-sm text-on-surface-variant uppercase">{match.status}</span>
        {isLive && (
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-container-high border border-outline-variant text-primary">
            <span className="w-2 h-2 rounded-full bg-accent" />
            <span className="font-label text-label-sm">Live</span>
          </span>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="font-headline text-headline-md text-on-surface">{match.team_a} vs {match.team_b}</span>
        <span className="material-symbols-outlined text-title-md text-on-surface-variant" aria-hidden="true">chevron_right</span>
      </div>
    </button>
  );
}

export function SkeletonMatchCard() {
  return (
    <div className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-md animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-3 w-24 rounded bg-surface-container-highest" />
        <div className="h-5 w-14 rounded bg-surface-container-highest" />
      </div>
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <div className="h-6 w-16 rounded bg-surface-container-highest" />
          <div className="h-7 w-24 rounded bg-surface-container-highest" />
        </div>
        <div className="flex items-center justify-between">
          <div className="h-5 w-16 rounded bg-surface-container-highest" />
          <div className="h-5 w-20 rounded bg-surface-container-highest" />
        </div>
      </div>
    </div>
  );
}

// ── Shared states ─────────────────────────────────────────────────────────────
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-md animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-3 w-24 rounded bg-surface-container-highest" />
        <div className="h-5 w-14 rounded bg-surface-container-highest" />
      </div>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="flex items-center justify-between">
          <div className="h-6 w-16 rounded bg-surface-container-highest" />
          <div className="h-6 w-24 rounded bg-surface-container-highest" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: {
  icon: string; title: string; body: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="p-gutter-xl rounded-lg bg-surface-container-low border border-outline-variant flex flex-col items-center text-center gap-gutter-md">
      <span className="material-symbols-outlined text-headline-lg-mobile text-on-surface-variant" aria-hidden="true">{icon}</span>
      <div className="flex flex-col gap-gutter-xs">
        <h2 className="font-title text-title-md text-on-surface">{title}</h2>
        <p className="font-body text-body-sm text-on-surface-variant">{body}</p>
      </div>
      {action && (
        <button onClick={action.onClick}
          className="min-h-touch-min px-gutter-lg rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="p-gutter-xl rounded-lg bg-surface-container-low border border-error flex flex-col items-center text-center gap-gutter-md">
      <span className="material-symbols-outlined text-headline-lg-mobile text-error" aria-hidden="true">wifi_off</span>
      <div className="flex flex-col gap-gutter-xs">
        <h2 className="font-title text-title-md text-on-surface">Something went wrong</h2>
        <p className="font-body text-body-sm text-on-surface-variant">{message}</p>
      </div>
      <button onClick={onRetry}
        className="min-h-touch-min px-gutter-lg rounded-lg bg-primary-container text-on-primary-container font-label text-label-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Retry
      </button>
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <span id={id} role="alert" className="font-body text-body-sm text-error flex items-center gap-gutter-xs">
      <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">error</span>
      {message}
    </span>
  );
}
