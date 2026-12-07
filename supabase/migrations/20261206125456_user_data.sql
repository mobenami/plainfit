-- User data for sync (milestone 5): placement results, the program, chain levels,
-- workouts and sets. Same shape as the Dexie tables in src/data/db.ts.
--
-- Every table:
--   user_id            the owner; RLS limits every client to its own rows
--   modified_at        the client's time of the change; the later change wins
--   server_updated_at  set by the server on every write; the pull cursor
--   deleted            a tombstone, so other devices learn of a delete
-- Clients never hard-delete; deleting the account (delete_my_account) cascades.
--
-- Rollback:
--   drop table sets, workout_sessions, user_chain_levels, user_programs, placement_results cascade;
--   drop function skip_stale_update(), set_server_updated_at();

create table placement_results (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  push_ups_max      int,
  squats_60s        int,
  plank_sec         int,
  taken_at          timestamptz,
  retest            jsonb,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  check (deleted or (push_ups_max is not null and squats_60s is not null
                     and plank_sec is not null and taken_at is not null))
);

-- One program per user: each device's local row has its own id, so the server
-- keys it by user.
create table user_programs (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  program_slug        text not null references programs (slug),
  started_at          timestamptz not null,
  next_day_code       text not null,
  retest_dismissed_at timestamptz,
  modified_at         timestamptz not null,
  server_updated_at   timestamptz not null default now(),
  deleted             boolean not null default false
);

create table user_chain_levels (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chain             text not null,
  level             int check (level >= 1),
  -- When the level last changed (local `updatedAt`); progression reads it.
  level_updated_at  timestamptz,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  primary key (user_id, chain),
  check (deleted or (level is not null and level_updated_at is not null))
);

create table workout_sessions (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_slug      text,
  day_code          text,
  status            text check (status in ('active', 'ended')),
  started_at        timestamptz,
  ended_at          timestamptz,
  plan              jsonb,
  skipped           jsonb,
  level_changes     jsonb,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  check (deleted or (program_slug is not null and day_code is not null and status is not null
                     and started_at is not null and plan is not null and skipped is not null
                     and level_changes is not null))
);

create table sets (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id        uuid references workout_sessions (id) on delete cascade,
  slot_position     int,
  exercise_slug     text,
  set_number        int,
  target            int,
  result            int,
  rating            text check (rating in ('easy', 'good', 'hard')),
  created_at        timestamptz,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  check (deleted or (session_id is not null and slot_position is not null
                     and exercise_slug is not null and set_number is not null
                     and target is not null and result is not null and created_at is not null))
);

-- The pull reads one user's rows in (server_updated_at, key) order.
create index placement_results_pull on placement_results (user_id, server_updated_at, id);
create index user_chain_levels_pull on user_chain_levels (user_id, server_updated_at, chain);
create index workout_sessions_pull on workout_sessions (user_id, server_updated_at, id);
create index sets_pull on sets (user_id, server_updated_at, id);
create index sets_session on sets (session_id);

-- Every write gets the server's time, the pull cursor (never the client's clock).
create function set_server_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

-- The later change wins: an update that isn't newer than the stored row is
-- skipped, so a slow device can't overwrite a newer change. The owner never changes.
create function skip_stale_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.modified_at <= old.modified_at then
    return null;
  end if;
  new.user_id := old.user_id;
  new.server_updated_at := now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['placement_results', 'user_programs', 'user_chain_levels',
                           'workout_sessions', 'sets'] loop
    execute format('create trigger set_server_updated_at before insert on %I
                    for each row execute function set_server_updated_at()', t);
    execute format('create trigger skip_stale_update before update on %I
                    for each row execute function skip_stale_update()', t);
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows: select" on %I for select to authenticated
                    using (user_id = (select auth.uid()))', t);
    execute format('create policy "own rows: insert" on %I for insert to authenticated
                    with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own rows: update" on %I for update to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    -- No delete policy: clients soft-delete with `deleted`.
    execute format('revoke all on %I from anon', t);
  end loop;
end;
$$;
