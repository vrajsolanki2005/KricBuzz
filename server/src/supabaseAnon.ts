import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

export const supabaseAnon = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
