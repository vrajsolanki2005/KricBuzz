import { useState, useCallback, useReducer } from "react";
import { useAuth } from "./auth";
import { apiFetch } from "./api";
import { useMatchSocket, WsMessage } from "./useMatchSocket";
import { Logo, ConnectionBadge, Scoreboard, MatchTabs, ScoreboardData, TabId } from "./components";
import { FeedTab, BallEvent } from "./FeedTab";
import { PredictTab } from "./PredictTab";
import { LeaderboardTab } from "./LeaderboardTab";
import { ChatTab } from "./ChatTab";
import { AskTab } from "./AskTab";

type ChatMsg = { id: number; match_id: string; user_id: string; user_name: string; message: string; created_at: string };

type State = {
  balls: BallEvent[];
  leaderboard: { user_id: string; name: string; points: number }[];
  latestChat: ChatMsg | null;
  loading: boolean;
  error: string;
};

type Action =
  | { type: "loaded"; balls: BallEvent[] }
  | { type: "error"; message: string }
  | { type: "ball"; ball: BallEvent }
  | { type: "leaderboard"; leaderboard: { user_id: string; name: string; points: number }[] }
  | { type: "chat"; message: ChatMsg };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loaded":
      return { ...state, loading: false, error: "", balls: action.balls };
    case "error":
      return { ...state, loading: false, error: action.message };
    case "ball":
      if (state.balls.some(b => b.seq === action.ball.seq)) return state;
      return { ...state, balls: [action.ball, ...state.balls] };
    case "leaderboard":
      return { ...state, leaderboard: action.leaderboard };
    case "chat":
      return { ...state, latestChat: action.message };
    default:
      return state;
  }
}

function computeScoreboard(balls: BallEvent[], matchId: string): ScoreboardData {
  const innings1 = balls.filter(b => b.innings === 1);
  const innings2 = balls.filter(b => b.innings === 2);
  const hasInnings2 = innings2.length > 0;
  const batting = hasInnings2 ? innings2 : innings1;
  const opposition = hasInnings2 ? innings1 : [];

  function tally(bs: BallEvent[]) {
    let runs = 0, wickets = 0, legal = 0;
    for (const b of bs) {
      runs += b.runs_bat + b.extras;
      if (b.wicket) wickets++;
      if (b.extra_type !== "wide" && b.extra_type !== "no_ball") legal++;
    }
    const overs = `${Math.floor(legal / 6)}.${legal % 6}`;
    const crr = legal > 0 ? ((runs / legal) * 6).toFixed(2) : "0.00";
    return { runs, wickets, overs, crr };
  }

  const bat = tally(batting);
  const opp = tally(opposition);

  const last = batting[0];
  const battingTeam = last ? (hasInnings2 ? "INN2" : "INN1") : "—";
  const oppositionTeam = hasInnings2 ? "INN1" : "";

  let target: string | null = null;
  let rrr: string | null = null;
  if (hasInnings2) {
    const needed = opp.runs + 1 - bat.runs;
    const legal2 = innings2.filter(b => b.extra_type !== "wide" && b.extra_type !== "no_ball").length;
    const ballsLeft = 120 - legal2;
    target = `Need ${needed} off ${ballsLeft} balls`;
    rrr = ballsLeft > 0 ? ((needed / ballsLeft) * 6).toFixed(2) : null;
  }

  const lastBalls = batting.slice(0, 6).reverse().map(b => ({
    runs_bat: b.runs_bat,
    extras: b.extras,
    extra_type: b.extra_type,
    wicket: b.wicket,
  }));

  // Compute partnership: runs since last wicket
  let pRuns = 0, pBalls = 0;
  for (const b of batting) {
    if (b.wicket) break;
    pRuns += b.runs_bat + b.extras;
    if (b.extra_type !== "wide" && b.extra_type !== "no_ball") pBalls++;
  }
  const partnership = batting.length > 0 ? `P'ship ${pRuns} (${pBalls})` : null;

  void matchId;
  return {
    battingTeam,
    score: `${bat.runs}/${bat.wickets}`,
    overs: bat.overs,
    oppositionTeam,
    oppositionScore: hasInnings2 ? `${opp.runs}/${opp.wickets}` : null,
    crr: bat.crr,
    rrr,
    partnership,
    target,
    lastBalls,
  };
}

export function LiveMatchScreen({ matchId, onBack }: { matchId: string; onBack: () => void }) {
  const { logout } = useAuth();
  const [tab, setTab] = useState<TabId>("feed");
  const [state, dispatch] = useReducer(reducer, {
    balls: [],
    leaderboard: [],
    latestChat: null,
    loading: true,
    error: "",
  });

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ balls: BallEvent[] }>(`/api/matches/${matchId}/balls`);
      dispatch({ type: "loaded", balls: [...data.balls].reverse() });
    } catch (e) {
      dispatch({ type: "error", message: (e as Error).message });
    }
  }, [matchId]);

  const onMessage = useCallback((msg: WsMessage) => {
    if (msg.type === "connected") {
      load();
      return;
    }
    if (msg.type === "ball") dispatch({ type: "ball", ball: msg });
    if (msg.type === "leaderboard") dispatch({ type: "leaderboard", leaderboard: msg.leaderboard });
    if (msg.type === "chat") dispatch({ type: "chat", message: msg.message });
  }, [load]);

  const { status, forceReconnect } = useMatchSocket(matchId, onMessage);

  const scoreboard = computeScoreboard(state.balls, matchId);
  const latestBall = state.balls[0];
  const liveAnnouncement = latestBall
    ? `Score: ${scoreboard.score} (${scoreboard.overs})`
    : "";

  return (
    <div className="min-h-screen w-full max-w-md mx-auto bg-surface flex flex-col border-x border-outline-variant">
      <header className="sticky top-0 z-20 bg-surface-container-low border-b border-outline-variant">
        <div className="flex items-center justify-between px-gutter-lg py-gutter-xs border-b border-outline-variant">
          <div className="flex items-center gap-gutter-sm">
            <button onClick={onBack} aria-label="Back to match list"
              className="min-h-touch-min min-w-touch-min flex items-center justify-center text-on-surface-variant hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
            </button>
            <Logo />
          </div>
          <div className="flex items-center gap-gutter-sm">
            <ConnectionBadge status={status} onRetry={forceReconnect} />
            <button onClick={logout} aria-label="Log out"
              className="min-h-touch-min min-w-touch-min flex items-center justify-center text-on-surface-variant hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">logout</span>
            </button>
          </div>
        </div>

        {/* aria-live for score — announces only when score changes, not the whole feed */}
        <div aria-live="polite" aria-atomic="true" className="sr-only">{liveAnnouncement}</div>

        <Scoreboard data={scoreboard} />
        <MatchTabs active={tab} onChange={setTab} />
      </header>

      <main
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="flex-1 p-gutter-lg flex flex-col gap-gutter-sm bg-surface"
      >
        {tab === "feed" && (
          <FeedTab balls={state.balls} loading={state.loading} error={state.error} onRetry={load} />
        )}
        {tab === "predict" && <PredictTab matchId={matchId} />}
        {tab === "leaderboard" && <LeaderboardTab matchId={matchId} liveRows={state.leaderboard} />}
        {tab === "chat" && <ChatTab matchId={matchId} incoming={state.latestChat} />}
        {tab === "ask" && <AskTab matchId={matchId} />}
      </main>
    </div>
  );
}
