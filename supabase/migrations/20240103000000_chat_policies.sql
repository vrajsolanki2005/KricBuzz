-- Allow any authenticated user to read chat messages
create policy "chat read" on chat_messages
  for select using (true);

-- Allow authenticated users to insert their own messages
create policy "chat insert" on chat_messages
  for insert with check (auth.uid() = user_id);
