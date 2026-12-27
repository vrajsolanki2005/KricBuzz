alter table predictions add column points integer;

create table over_scores (
  id bigint generated always as identity primary key,
  match_id text not null references matches on delete cascade,
  cycle integer not null,
  innings integer not null,
  over integer not null,
  runs integer not null,
  scored_at timestamptz not null default now(),
  unique (match_id, cycle, innings, over)
);
alter table over_scores enable row level security;
