import { Request, Response, NextFunction } from "express";
import { supabase } from "./supabase";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "missing token" });
    return;
  }
  const token = header.slice(7);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: "invalid token" });
    return;
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, name")
    .eq("id", data.user.id)
    .single();
  if (profileError || !profile) {
    res.status(401).json({ error: "profile not found" });
    return;
  }
  res.locals.user = { id: data.user.id, email: data.user.email, role: profile.role, name: profile.name };
  next();
}

export function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.user?.role !== "admin") {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  next();
}
