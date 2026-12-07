-- Owner keys for the user tables (code review of milestone 5):
-- 1. The user_id foreign keys get explicit names (<table>_owner_fkey). Sync
--    treats a write that breaks one as "the account was deleted elsewhere"
--    (auth spec AC24), so it must not depend on Postgres's generated names.
-- 2. A set's workout reference includes the owner, so a set can never point
--    at, or be cascaded by, another user's workout. Foreign-key checks bypass
--    RLS, so the key itself enforces it.
--
-- Rollback:
--   alter table sets drop constraint sets_session_owner_fkey;
--   alter table sets add constraint sets_session_id_fkey foreign key (session_id)
--     references workout_sessions (id) on delete cascade;
--   alter table workout_sessions drop constraint workout_sessions_id_owner_key;
--   and rename each <table>_owner_fkey back to <table>_user_id_fkey.

alter table placement_results rename constraint placement_results_user_id_fkey to placement_results_owner_fkey;
alter table user_programs     rename constraint user_programs_user_id_fkey     to user_programs_owner_fkey;
alter table user_chain_levels rename constraint user_chain_levels_user_id_fkey to user_chain_levels_owner_fkey;
alter table workout_sessions  rename constraint workout_sessions_user_id_fkey  to workout_sessions_owner_fkey;
alter table sets              rename constraint sets_user_id_fkey              to sets_owner_fkey;

alter table workout_sessions add constraint workout_sessions_id_owner_key unique (id, user_id);
alter table sets drop constraint sets_session_id_fkey;
-- A tombstone has no session_id; MATCH SIMPLE skips the check then.
alter table sets add constraint sets_session_owner_fkey foreign key (session_id, user_id)
  references workout_sessions (id, user_id) on delete cascade;
