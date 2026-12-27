import { EventEmitter } from "events";
import { supabase } from "./supabase";

export const matchEvents = new EventEmitter();

const INTERVAL_MS = 2500;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;

const TEAM_A = [
  "Arjun Mehta", "Rohan Das", "Vikram Nair", "Suresh Pillai", "Kiran Rao",
  "Deepak Joshi", "Manish Tiwari", "Rahul Bose", "Anil Sharma", "Pradeep Kumar", "Sanjay Gupta",
];
const TEAM_B = [
  "Carlos Rivera", "Marco Silva", "Diego Reyes", "Luis Morales", "Pedro Vega",
  "Andres Torres", "Felipe Ruiz", "Javier Mendez", "Roberto Diaz", "Miguel Flores", "Hector Romero",
];

const BOWLERS_A = [TEAM_A[6], TEAM_A[7], TEAM_A[8], TEAM_A[9], TEAM_A[10]];
const BOWLERS_B = [TEAM_B[6], TEAM_B[7], TEAM_B[8], TEAM_B[9], TEAM_B[10]];

type SimState = {
  cycle: number;
  innings: number;
  over: number;
  delivery: number;
  legalInOver: number;
  batterIdx: number;
  nonStrikerIdx: number;
  wickets: number;
  runs: number;
  nextBowlerIdx: number;
  currentBowler: string;
  lastBowler: string;
  target: number | null;
  seq: number;
};

function pickBowler(bowlers: string[], last: string, nextIdx: number): { bowler: string; nextIdx: number } {
  let idx = nextIdx % bowlers.length;
  if (bowlers[idx] === last) idx = (idx + 1) % bowlers.length;
  return { bowler: bowlers[idx], nextIdx: (idx + 1) % bowlers.length };
}

function randomDelivery(): { runs_bat: number; extras: number; extra_type: string | null; wicket: boolean; commentary: string } {
  const roll = Math.random();

  if (roll < 0.06) {
    return { runs_bat: 0, extras: 1, extra_type: "wide", wicket: false, commentary: "Wide ball" };
  }
  if (roll < 0.10) {
    return { runs_bat: 0, extras: 1, extra_type: "no_ball", wicket: false, commentary: "No ball" };
  }
  if (roll < 0.18) {
    return { runs_bat: 0, extras: 0, extra_type: null, wicket: true, commentary: "Wicket!" };
  }

  const runs = weightedRuns();
  const commentary = runs === 4 ? "Four!" : runs === 6 ? "Six!" : runs === 0 ? "Dot ball" : `${runs} run${runs > 1 ? "s" : ""}`;
  return { runs_bat: runs, extras: 0, extra_type: null, wicket: false, commentary };
}

function weightedRuns(): number {
  const r = Math.random();
  if (r < 0.30) return 0;
  if (r < 0.55) return 1;
  if (r < 0.68) return 2;
  if (r < 0.75) return 3;
  if (r < 0.88) return 4;
  if (r < 0.95) return 6;
  return 1;
}

function initialState(cycle: number, seq: number): SimState {
  const { bowler, nextIdx } = pickBowler(BOWLERS_B, "", 0);
  return {
    cycle, innings: 1, over: 1, delivery: 1, legalInOver: 0,
    batterIdx: 0, nonStrikerIdx: 1, wickets: 0, runs: 0,
    nextBowlerIdx: nextIdx, currentBowler: bowler, lastBowler: "",
    target: null, seq,
  };
}

function startInnings2(state: SimState): SimState {
  const target = state.runs + 1;
  const { bowler, nextIdx } = pickBowler(BOWLERS_A, "", 0);
  return {
    ...state,
    innings: 2, over: 1, delivery: 1, legalInOver: 0,
    batterIdx: 0, nonStrikerIdx: 1, wickets: 0, runs: 0,
    nextBowlerIdx: nextIdx, currentBowler: bowler, lastBowler: "",
    target,
  };
}

function advanceState(state: SimState, delivery: ReturnType<typeof randomDelivery>): SimState {
  const s = { ...state };
  const legal = delivery.extra_type !== "wide" && delivery.extra_type !== "no_ball";

  s.runs += delivery.runs_bat + delivery.extras;

  if (delivery.wicket) {
    s.wickets++;
    s.batterIdx = s.wickets + 1;
  }

  if (legal) {
    s.legalInOver++;
    s.delivery++;

    const totalRuns = delivery.runs_bat;
    if (totalRuns % 2 === 1) {
      [s.batterIdx, s.nonStrikerIdx] = [s.nonStrikerIdx, s.batterIdx];
    }

    if (s.legalInOver === 6) {
      s.over++;
      s.delivery = 1;
      s.legalInOver = 0;
      s.lastBowler = s.currentBowler;
      const bowlers = s.innings === 1 ? BOWLERS_B : BOWLERS_A;
      const picked = pickBowler(bowlers, s.lastBowler, s.nextBowlerIdx);
      s.currentBowler = picked.bowler;
      s.nextBowlerIdx = picked.nextIdx;
      [s.batterIdx, s.nonStrikerIdx] = [s.nonStrikerIdx, s.batterIdx];
    }
  } else {
    s.delivery++;
  }

  return s;
}

function battingTeam(innings: number): string[] {
  return innings === 1 ? TEAM_A : TEAM_B;
}

const activeSimulators = new Map<string, boolean>();

async function resumeSeq(matchId: string): Promise<number> {
  const { data } = await supabase
    .from("balls")
    .select("seq")
    .eq("match_id", matchId)
    .order("seq", { ascending: false })
    .limit(1)
    .single();
  return data ? (data.seq as number) + 1 : 1;
}

async function resumeCycle(matchId: string): Promise<number> {
  const { data } = await supabase
    .from("balls")
    .select("cycle")
    .eq("match_id", matchId)
    .order("seq", { ascending: false })
    .limit(1)
    .single();
  return data ? (data.cycle as number) : 1;
}

async function saveBall(matchId: string, state: SimState, delivery: ReturnType<typeof randomDelivery>) {
  const row = {
    match_id: matchId,
    seq: state.seq,
    cycle: state.cycle,
    innings: state.innings,
    over: state.over,
    delivery: state.delivery,
    batter: battingTeam(state.innings)[state.batterIdx] ?? "Unknown",
    bowler: state.currentBowler,
    runs_bat: delivery.runs_bat,
    extras: delivery.extras,
    extra_type: delivery.extra_type,
    wicket: delivery.wicket,
    commentary: delivery.commentary,
  };

  const { error } = await supabase.from("balls").insert(row);
  if (error) throw error;
  return row;
}

export type OverEndEvent = {
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  runs: number;
};

export type InningsEndEvent = {
  matchId: string;
  cycle: number;
  innings: number;
  highestOver: number;
};

export type BallRow = {
  match_id: string;
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  delivery: number;
  batter: string;
  bowler: string;
  runs_bat: number;
  extras: number;
  extra_type: string | null;
  wicket: boolean;
  commentary: string | null;
};

export async function startSimulator(matchId: string) {
  if (activeSimulators.get(matchId)) return;
  activeSimulators.set(matchId, true);

  const nextSeq = await resumeSeq(matchId);
  const cycle = await resumeCycle(matchId);
  let state = initialState(cycle, nextSeq);

  const tick = async () => {
    if (!activeSimulators.get(matchId)) return;

    const delivery = randomDelivery();
    const row = await saveBall(matchId, state, delivery);
    matchEvents.emit("ball", { matchId, ball: row });

    const nextState = advanceState(state, delivery);

    const overJustCompleted =
      delivery.extra_type !== "wide" &&
      delivery.extra_type !== "no_ball" &&
      nextState.legalInOver === 0 &&
      nextState.over > state.over;

    if (overJustCompleted) {
      const overRuns = nextState.runs - (state.runs - delivery.runs_bat - delivery.extras);
      const ballsInOver = await supabase
        .from("balls")
        .select("runs_bat, extras")
        .eq("match_id", matchId)
        .eq("cycle", state.cycle)
        .eq("innings", state.innings)
        .eq("over", state.over);
      const totalOverRuns = (ballsInOver.data ?? []).reduce(
        (sum: number, b: { runs_bat: number; extras: number }) => sum + b.runs_bat + b.extras,
        0
      );
      matchEvents.emit("over_end", {
        matchId,
        cycle: state.cycle,
        innings: state.innings,
        over: state.over,
        runs: totalOverRuns,
      } satisfies OverEndEvent);
    }

    const inningsOver =
      nextState.wickets >= MAX_WICKETS ||
      nextState.over > MAX_OVERS ||
      (nextState.target !== null && nextState.runs >= nextState.target);

    if (state.innings === 1 && inningsOver) {
      matchEvents.emit("innings_end", {
        matchId,
        cycle: state.cycle,
        innings: 1,
        highestOver: state.over,
      } satisfies InningsEndEvent);
      state = startInnings2(nextState);
    } else if (state.innings === 2 && inningsOver) {
      matchEvents.emit("innings_end", {
        matchId,
        cycle: state.cycle,
        innings: 2,
        highestOver: state.over,
      } satisfies InningsEndEvent);
      state = initialState(nextState.cycle + 1, nextState.seq + 1);
    } else {
      state = { ...nextState, seq: nextState.seq + 1 };
    }

    setTimeout(tick, INTERVAL_MS);
  };

  setTimeout(tick, 0);
}

export function stopSimulator(matchId: string) {
  activeSimulators.delete(matchId);
}

export function isSimulatorRunning(matchId: string): boolean {
  return activeSimulators.get(matchId) === true;
}
