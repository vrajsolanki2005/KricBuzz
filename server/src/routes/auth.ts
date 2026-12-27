import { Router } from "express";
import { z } from "zod";
import { supabase } from "../supabase";
import { supabaseAnon } from "../supabaseAnon";

export const authRouter = Router();

const signupBody = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
});

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/signup", async (req, res) => {
  const parsed = signupBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { email, password, name } = parsed.data;

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError) {
    const status = createError.message.toLowerCase().includes("already") ? 409 : 400;
    res.status(status).json({ error: createError.message });
    return;
  }

  const { error: profileError } = await supabase.rpc("create_profile", {
    user_id: created.user.id,
    user_name: name,
    user_role: "fan",
  });
  if (profileError) {
    console.error("profile insert error:", profileError.message, profileError.code);
    await supabase.auth.admin.deleteUser(created.user.id);
    res.status(500).json({ error: "failed to create profile", detail: profileError.message });
    return;
  }

  const { data: session, error: signInError } = await supabaseAnon.auth.signInWithPassword({ email, password });
  if (signInError || !session.session) {
    res.status(500).json({ error: "account created but sign-in failed" });
    return;
  }

  res.status(201).json({
    token: session.session.access_token,
    user: { id: created.user.id, email, name, role: "fan" },
  });
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { email, password } = parsed.data;

  const { data: session, error: signInError } = await supabaseAnon.auth.signInWithPassword({ email, password });
  if (signInError || !session.session) {
    res.status(401).json({ error: "invalid credentials" });
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("name, role")
    .eq("id", session.user.id)
    .single();
  if (profileError || !profile) {
    console.error("login profile fetch error:", profileError?.message, profileError?.code, "user_id:", session.user.id);
    res.status(500).json({ error: "profile not found", detail: profileError?.message });
    return;
  }

  res.json({
    token: session.session.access_token,
    user: { id: session.user.id, email, name: profile.name, role: profile.role },
  });
});
