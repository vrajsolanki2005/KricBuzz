import type { BallRow } from "./simulator";
import { scoreboard, isLegal } from "./scoreboard";

export type BatterFigures = { name: string; runs: number; balls: number };
export type BowlerFigures = { name: string; overs: string; wickets: number; runs: number };

export type MatchStats = {
  cycle: number;
  innings: number;
  score: string;
  run_rate: number;
  target: number | null;
  required_run_rate: number | null;
  fours: number;
  sixes: number;
  top_scorer: BatterFigures | null;
  top_wicket_taker: BowlerFigures | null;
  current_batter: BatterFigures | null;
  current_bowler: BowlerFigures | null;
  last_over: { over: number; runs: number; wickets: number } | null;
};

export function computeStats(balls: BallRow[]): MatchStats | null {
  if (balls.length === 0) return null;

  const last = balls[balls.length - 1];
  const cycle = last.cycle;
  const cycleBalls = balls.filter((b) => b.cycle === cycle);

  // Determine innings: use the highest innings in the cycle
  const innings = Math.max(...cycleBalls.map((b) => b.innings));
  const inningsBalls = cycleBalls.filter((b) => b.innings === innings);

  const sb = scoreboard(inningsBalls);

  // Target: innings 1 total + 1
  let target: number | null = null;
  if (innings === 2) {
    const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
    const inn1sb = scoreboard(inn1Balls);
    target = inn1sb.runs + 1;
  }

  const ballsRemaining = innings === 2 ? 120 - sb.legal_balls : null;
  const required_run_rate =
    target !== null && ballsRemaining !== null && ballsRemaining > 0
      ? Math.round(((target - sb.runs) / (ballsRemaining / 6)) * 100) / 100
      : null;

  const fours = inningsBalls.filter((b) => b.runs_bat === 4).length;
  const sixes = inningsBalls.filter((b) => b.runs_bat === 6).length;

  // Batter figures
  const batterMap = new Map<string, BatterFigures>();
  for (const b of inningsBalls) {
    if (!b.batter) continue;
    const f = batterMap.get(b.batter) ?? { name: b.batter, runs: 0, balls: 0 };
    f.runs += b.runs_bat;
    if (isLegal(b)) f.balls++;
    batterMap.set(b.batter, f);
  }

  // Bowler figures
  const bowlerMap = new Map<string, { wickets: number; runs: number; legal: number }>();
  for (const b of inningsBalls) {
    if (!b.bowler) continue;
    const f = bowlerMap.get(b.bowler) ?? { wickets: 0, runs: 0, legal: 0 };
    f.runs += b.runs_bat + b.extras;
    if (b.wicket) f.wickets++;
    if (isLegal(b)) f.legal++;
    bowlerMap.set(b.bowler, f);
  }

  const toBowlerFigures = (name: string, f: { wickets: number; runs: number; legal: number }): BowlerFigures => ({
    name,
    overs: `${Math.floor(f.legal / 6)}.${f.legal % 6}`,
    wickets: f.wickets,
    runs: f.runs,
  });

  const topScorer = [...batterMap.values()].sort((a, b) => b.runs - a.runs)[0] ?? null;
  const topWicketTaker = [...bowlerMap.entries()]
    .map(([n, f]) => toBowlerFigures(n, f))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] ?? null;

  const currentBatter = last.batter ? (batterMap.get(last.batter) ?? null) : null;
  const currentBowler = last.bowler
    ? toBowlerFigures(last.bowler, bowlerMap.get(last.bowler) ?? { wickets: 0, runs: 0, legal: 0 })
    : null;

  // Last completed over
  const lastOver = (() => {
    const currentOver = last.over;
    const prevOver = currentOver > 1 ? currentOver - 1 : null;
    if (prevOver === null) return null;
    const overBalls = inningsBalls.filter((b) => b.over === prevOver);
    if (overBalls.length === 0) return null;
    return {
      over: prevOver,
      runs: overBalls.reduce((s, b) => s + b.runs_bat + b.extras, 0),
      wickets: overBalls.filter((b) => b.wicket).length,
    };
  })();

  return {
    cycle,
    innings,
    score: `${sb.runs}/${sb.wickets} (${sb.overs})`,
    run_rate: sb.run_rate,
    target,
    required_run_rate,
    fours,
    sixes,
    top_scorer: topScorer ?? null,
    top_wicket_taker: topWicketTaker,
    current_batter: currentBatter,
    current_bowler: currentBowler,
    last_over: lastOver,
  };
}
