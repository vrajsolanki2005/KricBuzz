-- Grant table access to the roles the sb_secret_ key actually uses
grant usage on schema public to anon, authenticated;

-- profiles
grant select, insert, update on table profiles to anon, authenticated;

-- matches
grant select on table matches to anon, authenticated;

-- balls
grant select on table balls to anon, authenticated;

-- predictions
grant select, insert, update on table predictions to anon, authenticated;

-- over_scores
grant select, insert on table over_scores to anon, authenticated;

-- chat_messages
grant select, insert on table chat_messages to anon, authenticated;

-- sequences (needed for identity columns)
grant usage, select on all sequences in schema public to anon, authenticated;
