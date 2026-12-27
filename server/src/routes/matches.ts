import { Router } from "express";
import { z } from "zod";
import { supabase } from "../supabase";
import { requireAuth, requireAdmin } from "../middleware";
import { startSimulator, isSimulatorRunning } from "../simulator";
import { predictionsRouter } from "./predictions";
import { chatRouter } from "./chat";
import { askRouter } from "./ask";

export const matchesRouter = Router();

matchesRouter.use("/:id/predictions", predictionsRouter);
matchesRouter.use("/:id/chat", chatRouter);
matchesRouter.use("/:id/ask", askRouter);

matchesRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase
    .from("matches")
    .select("id, team_a, team_b, status, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ matches: data });
});

const sinceSchema = z.coerce.number().int().min(0).default(0);

matchesRouter.get("/:id/balls", async (req, res) => {
  const since = sinceSchema.safeParse(req.query.since);
  if (!since.success) {
    res.status(400).json({ error: "since must be a non-negative integer" });
    return;
  }

  const { data, error } = await supabase
    .from("balls")
    .select("*")
    .eq("match_id", req.params.id)
    .gt("seq", since.data)
    .order("seq", { ascending: true });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ balls: data });
});

matchesRouter.post("/:id/simulate", requireAuth, requireAdmin, async (req, res) => {
  const matchId = req.params.id;

  const { data: match, error } = await supabase
    .from("matches")
    .select("id")
    .eq("id", matchId)
    .single();

  if (error || !match) {
    res.status(404).json({ error: "match not found" });
    return;
  }

  if (isSimulatorRunning(matchId)) {
    res.json({ started: false, matchId, running: true });
    return;
  }

  startSimulator(matchId).catch(console.error);
  res.json({ started: true, matchId });
});
