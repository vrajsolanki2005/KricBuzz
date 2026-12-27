import { describe, it, expect } from "vitest";
import { scoreboard, requiredRunRate, isLegal } from "../scoreboard";

const ball = (runs_bat: number, extras = 0, extra_type: string | null = null, wicket = false) => ({
  runs_bat,
  extras,
  extra_type,
  wicket,
});

describe("isLegal", () => {
  it("counts normal deliveries as legal", () => {
    expect(isLegal(ball(4))).toBe(true);
  });

  it("counts wides as not legal", () => {
    expect(isLegal(ball(0, 1, "wide"))).toBe(false);
  });

  it("counts no-balls as not legal", () => {
    expect(isLegal(ball(0, 1, "no_ball"))).toBe(false);
  });

  it("counts byes and leg-byes as legal", () => {
    expect(isLegal(ball(0, 1, "bye"))).toBe(true);
    expect(isLegal(ball(0, 1, "leg_bye"))).toBe(true);
  });
});

describe("scoreboard", () => {
  it("returns zeros for empty innings", () => {
    const s = scoreboard([]);
    expect(s).toEqual({ runs: 0, wickets: 0, legal_balls: 0, overs: "0.0", run_rate: 0 });
  });

  it("counts runs from bat and extras", () => {
    const s = scoreboard([ball(4), ball(0, 1, "wide"), ball(6)]);
    expect(s.runs).toBe(11);
  });

  it("counts wickets", () => {
    const s = scoreboard([ball(0, 0, null, true), ball(1), ball(0, 0, null, true)]);
    expect(s.wickets).toBe(2);
  });

  it("does not count wides or no-balls as legal deliveries", () => {
    const s = scoreboard([ball(0, 1, "wide"), ball(0, 1, "no_ball"), ball(1)]);
    expect(s.legal_balls).toBe(1);
    expect(s.overs).toBe("0.1");
  });

  it("formats overs correctly after a full over", () => {
    const sixBalls = Array(6).fill(ball(1));
    const s = scoreboard(sixBalls);
    expect(s.overs).toBe("1.0");
    expect(s.legal_balls).toBe(6);
  });

  it("calculates run rate", () => {
    const sixBalls = Array(6).fill(ball(1));
    const s = scoreboard(sixBalls);
    expect(s.run_rate).toBe(6);
  });

  it("run rate is 0 when no legal balls bowled", () => {
    const s = scoreboard([ball(0, 1, "wide")]);
    expect(s.run_rate).toBe(0);
  });
});

describe("requiredRunRate", () => {
  it("calculates correctly", () => {
    expect(requiredRunRate(150, 50, 60)).toBe(10);
  });

  it("returns 0 when target already met", () => {
    expect(requiredRunRate(100, 110, 30)).toBe(0);
  });

  it("returns 0 when no balls remaining", () => {
    expect(requiredRunRate(150, 100, 0)).toBe(0);
  });
});
