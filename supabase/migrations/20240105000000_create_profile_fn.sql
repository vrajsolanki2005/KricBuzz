-- Function runs as the table owner (postgres), bypassing RLS
create or replace function create_profile(
  user_id uuid,
  user_name text,
  user_role text default 'fan'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, name, role)
  values (user_id, user_name, user_role)
  on conflict (id) do nothing;
end;
$$;

-- Only the service role / authenticated users can call it
revoke all on function create_profile(uuid, text, text) from public;
grant execute on function create_profile(uuid, text, text) to service_role;
grant execute on function create_profile(uuid, text, text) to authenticated;
