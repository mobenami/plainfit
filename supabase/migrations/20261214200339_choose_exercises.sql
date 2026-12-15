-- Choose individual exercises (specs/features/20261214-2113-choose-individual-exercises.md):
-- 1. user_exercise_types.picks: the exercises the user picked, by catalog
--    slug, synced with the types and equipment on the same row (later change
--    wins). A type with picks trains only those exercises; a selected type
--    without picks is Automatic.
-- 2. exercise_test_results: each max test of a picked exercise (spec AC8),
--    one row per test, synced like placement_results. A picked exercise's
--    initial target is 65% of its latest result (AC17).
--
-- Rollback (roll the client back first: a build without picks shows the
-- automatic program). End any active workout that plans a picked slot
-- (position 1000 or more); ended ones stay as history:
--   update workout_sessions set status = 'ended', ended_at = now(), modified_at = now()
--     where status = 'active' and plan @? '$[*] ? (@.position >= 1000)';
--   drop table exercise_test_results;
--   drop trigger check_exercise_picks on user_exercise_types;
--   drop function check_exercise_picks();
--   alter table user_exercise_types drop column picks;
-- An old client shows the sets of such history but throws if it plans from
-- it, so don't roll the client back past this feature while that history
-- exists, or delete those sessions.

alter table user_exercise_types add column picks text[] not null default '{}';

-- A foreign key can't cover array elements, so a trigger checks each pick is
-- a catalog exercise.
create function check_exercise_picks() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (
    select 1 from unnest(new.picks) as pick
    where not exists (select 1 from exercises e where e.slug = pick)
  ) then
    raise exception 'Unknown exercise in picks' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger check_exercise_picks before insert or update of picks on user_exercise_types
  for each row execute function check_exercise_picks();

create table exercise_test_results (
  id                uuid primary key,
  -- Sync recognizes a deleted account by this constraint's name.
  user_id           uuid not null default auth.uid()
                    constraint exercise_test_results_owner_fkey references auth.users (id) on delete cascade,
  -- Null only on a tombstone, as the other user tables' fields.
  exercise_slug     text references exercises (slug),
  result            int,
  taken_at          timestamptz,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  check (deleted or (exercise_slug is not null and taken_at is not null
                     and result is not null and result between 0 and 999))
);

create index exercise_test_results_pull on exercise_test_results (user_id, server_updated_at, id);

-- The same sync triggers and owner-only policies as the other user tables
-- (*_user_data.sql). No delete policy: clients soft-delete; account deletion
-- cascades through the foreign key.
create trigger set_server_updated_at before insert on exercise_test_results
  for each row execute function set_server_updated_at();
create trigger skip_stale_update before update on exercise_test_results
  for each row execute function skip_stale_update();

alter table exercise_test_results enable row level security;
create policy "own rows: select" on exercise_test_results for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows: insert" on exercise_test_results for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own rows: update" on exercise_test_results for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit grants, as in *_table_grants.sql: signed-in users select, insert
-- and update; anonymous clients get nothing.
revoke all on exercise_test_results from anon, authenticated;
grant select, insert, update on exercise_test_results to authenticated;
