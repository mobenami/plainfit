-- Catalog schema: exercises, programs, program days, slots and placement rules.
-- Data lives in supabase/seed.sql. Model notes and assignment rules: SPEC.md and
-- the header of supabase/seed.sql.
--
-- Rollback: drop table placement_rules, program_slots, program_days, programs, exercises;

create table if not exists exercises (
  slug       text primary key,
  name       text not null,
  chain      text not null,
  level      smallint not null check (level >= 1),
  category   text not null check (category in
               ('push','legs','pull','core','cardio')),
  measure    text not null check (measure in ('reps','seconds')),
  per_side   boolean not null default false,
  cues       text,
  unique (chain, level)
);

create table if not exists programs (
  slug           text primary key,
  name           text not null,
  level          text not null check (level in ('beginner','intermediate','advanced')),
  days_per_week  smallint not null,
  est_minutes    smallint not null,
  description    text
);

create table if not exists program_days (
  program_slug text not null references programs(slug) on delete cascade,
  day_code     text not null,
  name         text not null,
  primary key (program_slug, day_code)
);

create table if not exists program_slots (
  program_slug  text not null,
  day_code      text not null,
  position      smallint not null,
  chain         text not null,
  default_level smallint not null,
  sets          smallint not null check (sets between 1 and 6),
  target_min    smallint not null,   -- reps, or seconds if measure = 'seconds'
  target_max    smallint not null,
  rest_sec      smallint not null,   -- rest between sets
  is_finisher   boolean not null default false,
  primary key (program_slug, day_code, position),
  foreign key (program_slug, day_code)
    references program_days(program_slug, day_code) on delete cascade,
  foreign key (chain, default_level) references exercises(chain, level),
  check (target_min <= target_max)
);

create table if not exists placement_rules (
  test         text not null,   -- 'push_ups_max' | 'squats_60s' | 'plank_sec'
  chain        text not null,
  min_result   integer not null,
  max_result   integer,         -- null = no upper bound
  start_level  smallint not null,
  primary key (test, chain, min_result),
  foreign key (chain, start_level) references exercises(chain, level)
);

-- ---------------------------------------------------------------------
-- Row Level Security: the catalog is readable by everyone (guests use the
-- anon key) and writable by no client. Only migrations and the seed write it.
-- ---------------------------------------------------------------------
alter table exercises       enable row level security;
alter table programs        enable row level security;
alter table program_days    enable row level security;
alter table program_slots   enable row level security;
alter table placement_rules enable row level security;

create policy "catalog is public" on exercises       for select to anon, authenticated using (true);
create policy "catalog is public" on programs        for select to anon, authenticated using (true);
create policy "catalog is public" on program_days    for select to anon, authenticated using (true);
create policy "catalog is public" on program_slots   for select to anon, authenticated using (true);
create policy "catalog is public" on placement_rules for select to anon, authenticated using (true);
