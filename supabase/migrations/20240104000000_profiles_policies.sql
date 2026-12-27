-- Allow users to read any profile (needed for leaderboard name lookups)
create policy "profiles read" on profiles
  for select using (true);

-- Allow the service role to insert profiles on signup
create policy "profiles insert" on profiles
  for insert with check (true);

-- Allow users to update their own profile
create policy "profiles update" on profiles
  for update using (auth.uid() = id);
