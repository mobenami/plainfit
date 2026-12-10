-- Pull-up bar (specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md):
-- 1. exercises.equipment: what an exercise needs beyond the floor and the home
--    ('pull_up_bar' or null). Exercises that need equipment sit at the top of
--    their chain (catalog.test.sql), so the levels a user can do are 1..n.
-- 2. user_exercise_types.equipment: the equipment the user has, synced with
--    the exercise types on the same row (later change wins).
--    equipment_changed_at: when that list last changed; a slot on a level
--    that needs equipment restarts its target after it (spec AC13).
--
-- Rollback (the old app build can't show Pull levels above 5, so clamp first):
--   update user_chain_levels set level = 5, modified_at = now() where chain = 'pull' and level > 5;
--   alter table user_exercise_types drop column equipment_changed_at, drop column equipment;
--   delete from exercises where equipment is not null;
--   alter table exercises drop column equipment;
-- and roll the client back too: a build without the bar exercises throws on a
-- local Pull level above 5.

alter table exercises add column equipment text check (equipment in ('pull_up_bar'));

alter table user_exercise_types add column equipment text[] not null default '{}'
  check (equipment <@ array['pull_up_bar']);
alter table user_exercise_types add column equipment_changed_at timestamptz;
