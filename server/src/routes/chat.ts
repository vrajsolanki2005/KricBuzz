import { Router, Request } from "express";
import { ParamsDictionary } from "express-serve-static-core";
import { z } from "zod";
import { supabase } from "../supabase";
import { requireAuth } from "../middleware";
import { checkRateLimit, blocklisted, llmModerate, broadcastChat, ChatMessage } from "../chat";

export const chatRouter = Router({ mergeParams: true });

const chatBody = z.object({ text: z.string().min(1).max(500) });

chatRouter.post("/", requireAuth, async (req, res) => {
  const parsed = chatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  const { text } = parsed.data;
  const userId: string = res.locals.user.id;
  const userName: string = res.locals.user.name;
  const matchId = req.params.id;

  if (!checkRateLimit(userId)) {
    res.status(429).json({ error: "rate limit exceeded" });
    return;
  }

  if (blocklisted(text)) {
    res.status(422).json({ error: "message rejected" });
    return;
  }

  const llmVerdict = await llmModerate(text);
  if (llmVerdict === "block") {
    res.status(422).json({ error: "message rejected" });
    return;
  }

  const { data, error } = await supabase
    .from("chat_messages")
    .insert({ match_id: matchId, user_id: userId, message: text })
    .select("id, match_id, user_id, message, created_at")
    .single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const msg: ChatMessage = { ...(data as Omit<ChatMessage, "user_name">), user_name: userName };
  broadcastChat(matchId, msg);
  res.status(201).json({ message: msg });
});

type RawChatRow = {
  id: number;
  match_id: string;
  user_id: string;
  message: string;
  created_at: string;
};

chatRouter.get("/", async (req: Request<ParamsDictionary>, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);

  const { data: rawData, error } = await (supabase
    .from("chat_messages") as any)
    .select("id, match_id, user_id, message, created_at")
    .eq("match_id", req.params.id)
    .order("created_at", { ascending: false })
    .limit(limit) as { data: RawChatRow[] | null; error: { message: string } | null };

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const rows = ((rawData ?? []) as unknown as RawChatRow[]).reverse();
  const userIds = [...new Set(rows.map((r) => r.user_id))];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, name")
    .in("id", userIds);

  const nameMap = new Map(
    ((profiles ?? []) as unknown as Array<{ id: string; name: string }>).map((p) => [p.id, p.name])
  );

  const messages = rows.map((r) => ({ ...r, user_name: nameMap.get(r.user_id) ?? r.user_id }));
  res.json({ messages });
});
