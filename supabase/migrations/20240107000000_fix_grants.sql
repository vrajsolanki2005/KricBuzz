-- Grant schema usage
grant usage on schema public to anon, authenticated, service_role;

-- profiles
grant all on table public.profiles to anon, authenticated, service_role;

-- matches
grant all on table public.matches to anon, authenticated, service_role;

-- balls
grant all on table public.balls to anon, authenticated, service_role;

-- predictions
grant all on table public.predictions to anon, authenticated, service_role;

-- over_scores
grant all on table public.over_scores to anon, authenticated, service_role;

-- chat_messages
grant all on table public.chat_messages to anon, authenticated, service_role;

-- sequences for identity columns
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
