-- Table privileges for the API roles, stated explicitly.
--
-- The earlier migrations relied on Supabase's default grants on the public schema.
-- Hosted projects created with "automatically expose new tables" turned off have
-- none, so every request failed with "permission denied" although RLS policies
-- existed. RLS still decides which rows; these grants decide which operations.
--
-- Catalog: anyone may read, no client may write.
-- User tables: signed-in users select, insert and update (sync upserts); no delete
-- (clients soft-delete, delete_my_account cascades). Anonymous clients get nothing.
--
-- Rollback (restores Supabase's local defaults):
--   grant all on exercises, programs, program_days, program_slots, placement_rules,
--     placement_results, user_programs, user_chain_levels, workout_sessions, sets
--     to authenticated;
--   grant all on exercises, programs, program_days, program_slots, placement_rules to anon;

revoke all on exercises, programs, program_days, program_slots, placement_rules
  from anon, authenticated;
grant select on exercises, programs, program_days, program_slots, placement_rules
  to anon, authenticated;

revoke all on placement_results, user_programs, user_chain_levels, workout_sessions, sets
  from anon, authenticated;
grant select, insert, update on placement_results, user_programs, user_chain_levels,
  workout_sessions, sets
  to authenticated;
