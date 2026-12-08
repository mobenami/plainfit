-- Exercise types (specs/features/20261207-1422-choose-exercise-types.md):
-- 1. user_exercise_types: the user's selected exercise types, one row per
--    user. No row means all ten types. A table of its own, so a program write
--    (a workout ending on another device) can never undo a selection change.
-- 2. placement_results: a test can now cover only some of the three tests,
--    or none (null = not taken), and added_type marks a test taken for a type added
--    later, which sets one chain's level and never decides the program.
--
-- Rollback:
--   drop table user_exercise_types;
--   alter table placement_results drop constraint placement_results_tests_taken;
--   alter table placement_results drop column added_type;
--   -- Re-adding the old check fails while partial rows exist: delete or fill them first.
--   alter table placement_results add constraint placement_results_check
--     check (deleted or (push_ups_max is not null and squats_60s is not null
--                        and plank_sec is not null and taken_at is not null));

create table user_exercise_types (
  user_id           uuid primary key default auth.uid()
                    constraint user_exercise_types_owner_fkey references auth.users (id) on delete cascade,
  types             text[],
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  -- Known type ids only. "At least one besides finishers" is the client's rule.
  check (deleted or (types is not null and cardinality(types) > 0
                     and types <@ array['push', 'shoulder', 'squat', 'hinge', 'calves', 'pull',
                                        'plank', 'core_front', 'side_plank', 'finishers']))
);

-- The same sync triggers and owner-only policies as the other user tables
-- (*_user_data.sql). No delete policy: clients soft-delete; account deletion
-- cascades through the foreign key.
create trigger set_server_updated_at before insert on user_exercise_types
  for each row execute function set_server_updated_at();
create trigger skip_stale_update before update on user_exercise_types
  for each row execute function skip_stale_update();

alter table user_exercise_types enable row level security;
create policy "own rows: select" on user_exercise_types for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows: insert" on user_exercise_types for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own rows: update" on user_exercise_types for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit grants, as in *_table_grants.sql: signed-in users select, insert
-- and update; anonymous clients get nothing.
revoke all on user_exercise_types from anon, authenticated;
grant select, insert, update on user_exercise_types to authenticated;

alter table placement_results add column added_type boolean not null default false;
alter table placement_results drop constraint placement_results_check;
-- An onboarding with no tested type selected saves a row with no result (it
-- still records when the program was assigned); a test for an added type
-- always has one.
alter table placement_results add constraint placement_results_tests_taken
  check (deleted or (taken_at is not null
                     and (not added_type
                          or push_ups_max is not null or squats_60s is not null or plank_sec is not null)));
