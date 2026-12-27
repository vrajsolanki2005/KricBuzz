export type Ball = {
  runs_bat: number;
  extras: number;
  extra_type: string | null;
  wicket: boolean;
};

export type Scoreboard = {
  runs: number;
  wickets: number;
  legal_balls: number;
  overs: string;
  run_rate: number;
};

export function isLegal(ball: Ball): boolean {
  return ball.extra_type !== "wide" && ball.extra_type !== "no_ball";
}

export function scoreboard(balls: Ball[]): Scoreboard {
  let runs = 0;
  let wickets = 0;
  let legal_balls = 0;

  for (const b of balls) {
    runs += b.runs_bat + b.extras;
    if (b.wicket) wickets++;
    if (isLegal(b)) legal_balls++;
  }

  const completedOvers = Math.floor(legal_balls / 6);
  const remainder = legal_balls % 6;
  const overs = `${completedOvers}.${remainder}`;
  const totalOvers = legal_balls / 6;
  const run_rate = totalOvers > 0 ? Math.round((runs / totalOvers) * 100) / 100 : 0;

  return { runs, wickets, legal_balls, overs, run_rate };
}

export function requiredRunRate(target: number, scored: number, ballsRemaining: number): number {
  const needed = target - scored;
  if (ballsRemaining <= 0 || needed <= 0) return 0;
  return Math.round((needed / (ballsRemaining / 6)) * 100) / 100;
}
