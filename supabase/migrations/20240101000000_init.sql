-- profiles
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('fan', 'admin')),
  created_at timestamptz not null default now()
);
alter table profiles enable row level security;

-- matches
create table matches (
  id text primary key,
  team_a text not null,
  team_b text not null,
  status text not null default 'scheduled',
  created_at timestamptz not null default now()
);
alter table matches enable row level security;

-- balls
create table balls (
  id bigint generated always as identity primary key,
  match_id text not null references matches on delete cascade,
  seq integer not null,
  cycle integer not null,
  innings integer not null,
  over integer not null,
  delivery integer not null,
  batter text not null,
  bowler text not null,
  runs_bat integer not null default 0,
  extras integer not null default 0,
  extra_type text,
  wicket boolean not null default false,
  commentary text,
  unique (match_id, seq)
);
alter table balls enable row level security;

-- predictions
create table predictions (
  id bigint generated always as identity primary key,
  match_id text not null references matches on delete cascade,
  cycle integer not null,
  innings integer not null,
  over integer not null,
  user_id uuid not null references auth.users on delete cascade,
  prediction text not null,
  created_at timestamptz not null default now(),
  unique (match_id, cycle, innings, over, user_id)
);
alter table predictions enable row level security;

-- chat_messages
create table chat_messages (
  id bigint generated always as identity primary key,
  match_id text not null references matches on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);
alter table chat_messages enable row level security;
