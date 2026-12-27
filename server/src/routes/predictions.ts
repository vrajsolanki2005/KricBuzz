import { Router, Request } from "express";
import { ParamsDictionary } from "express-serve-static-core";
import { z } from "zod";
import { supabase } from "../supabase";
import { requireAuth } from "../middleware";
import { matchEvents, OverEndEvent, InningsEndEvent } from "../simulator";
import { bucketFor, scorePrediction, openOvers, Bucket } from "../predictions";

export const predictionsRouter = Router({ mergeParams: true });

const MAX_OVERS = 20;

const predictBody = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(MAX_OVERS),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

predictionsRouter.post("/", requireAuth, async (req, res) => {
  const parsed = predictBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { innings, over, bucket } = parsed.data;
  const matchId = req.params.id;
  const userId = res.locals.user.id as string;

  const { data: lastBall } = await supabase
    .from("balls")
    .select("innings, over, cycle, extra_type")
    .eq("match_id", matchId)
    .order("seq", { ascending: false })
    .limit(1)
    .single();

  const currentInnings: number = lastBall?.innings ?? 1;
  const currentOver: number = lastBall?.over ?? 1;
  const currentCycle: number = lastBall?.cycle ?? 1;

  const { count: legalInCurrentOver } = await supabase
    .from("balls")
    .select("id", { count: "exact", head: true })
    .eq("match_id", matchId)
    .eq("cycle", currentCycle)
    .eq("innings", currentInnings)
    .eq("over", currentOver)
    .not("extra_type", "in", '("wide","no_ball")');

  const allowed = openOvers(currentInnings, currentOver, legalInCurrentOver ?? 0, MAX_OVERS);
  const isOpen = allowed.some((o) => o.innings === innings && o.over === over);

  if (!isOpen) {
    res.status(409).json({ error: "over is locked or not open for predictions" });
    return;
  }

  const { data: scored } = await supabase
    .from("over_scores")
    .select("id")
    .eq("match_id", matchId)
    .eq("cycle", currentCycle)
    .eq("innings", innings)
    .eq("over", over)
    .single();

  if (scored) {
    res.status(409).json({ error: "over is locked or not open for predictions" });
    return;
  }

  const { data: existing } = await supabase
    .from("predictions")
    .select("id")
    .eq("match_id", matchId)
    .eq("cycle", currentCycle)
    .eq("innings", innings)
    .eq("over", over)
    .eq("user_id", userId)
    .single();

  if (existing) {
    res.status(409).json({ error: "prediction already submitted for this over" });
    return;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("predictions")
    .insert({
      match_id: matchId,
      cycle: currentCycle,
      innings,
      over,
      user_id: userId,
      prediction: bucket,
    })
    .select()
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      res.status(409).json({ error: "prediction already submitted for this over" });
      return;
    }
    res.status(500).json({ error: insertError.message });
    return;
  }

  res.status(201).json({ prediction: inserted });
});

predictionsRouter.get("/leaderboard", async (req: Request<ParamsDictionary>, res) => {
  const matchId = req.params.id;

  const { data, error } = await supabase
    .from("predictions")
    .select("user_id, points, profiles(name)")
    .eq("match_id", matchId)
    .not("points", "is", null);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const totals = new Map<string, { name: string; points: number }>();
  for (const row of data ?? []) {
    const profile = row.profiles as unknown as { name: string } | null;
    const name = profile?.name ?? row.user_id;
    const existing = totals.get(row.user_id) ?? { name, points: 0 };
    existing.points += row.points ?? 0;
    totals.set(row.user_id, existing);
  }

  const leaderboard = [...totals.entries()]
    .map(([user_id, { name, points }]) => ({ user_id, name, points }))
    .sort((a, b) => b.points - a.points);

  res.json({ leaderboard });
});

async function scoreOver(matchId: string, cycle: number, innings: number, over: number, runs: number) {
  const { error: osError } = await supabase
    .from("over_scores")
    .insert({ match_id: matchId, cycle, innings, over, runs });

  if (osError) {
    if (osError.code === "23505") return;
    throw osError;
  }

  const actual = bucketFor(runs);

  const { data: preds } = await supabase
    .from("predictions")
    .select("id, prediction")
    .eq("match_id", matchId)
    .eq("cycle", cycle)
    .eq("innings", innings)
    .eq("over", over);

  for (const pred of preds ?? []) {
    const points = scorePrediction((pred as { id: number; prediction: string }).prediction as Bucket, actual);
    await supabase.from("predictions").update({ points }).eq("id", (pred as { id: number }).id);
  }

  const { data: leaderboard } = await supabase
    .from("predictions")
    .select("user_id, points, profiles(name)")
    .eq("match_id", matchId)
    .not("points", "is", null);

  const totals = new Map<string, { name: string; points: number }>();
  for (const row of leaderboard ?? []) {
    const profile = row.profiles as unknown as { name: string } | null;
    const name = profile?.name ?? row.user_id;
    const existing = totals.get(row.user_id) ?? { name, points: 0 };
    existing.points += row.points ?? 0;
    totals.set(row.user_id, existing);
  }

  const sorted = [...totals.entries()]
    .map(([user_id, { name, points }]) => ({ user_id, name, points }))
    .sort((a, b) => b.points - a.points);

  matchEvents.emit("leaderboard", { matchId, leaderboard: sorted });
}

async function voidUnbowledOvers(matchId: string, cycle: number, innings: number, highestOver: number) {
  const { data } = await supabase
    .from("predictions")
    .select("id")
    .eq("match_id", matchId)
    .eq("cycle", cycle)
    .eq("innings", innings)
    .gt("over", highestOver)
    .is("points", null);

  const preds = (data ?? []) as Array<{ id: number }>;
  for (const pred of preds) {
    await supabase.from("predictions").update({ points: 0 }).eq("id", pred.id);
  }
}

matchEvents.on("over_end", (e: OverEndEvent) => {
  scoreOver(e.matchId, e.cycle, e.innings, e.over, e.runs).catch(console.error);
});

matchEvents.on("innings_end", (e: InningsEndEvent) => {
  voidUnbowledOvers(e.matchId, e.cycle, e.innings, e.highestOver).catch(console.error);
});
