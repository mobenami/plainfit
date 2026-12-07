-- Table privileges are explicit, not Supabase's default grants: hosted projects
-- without automatic table exposure have none, and sync then fails with
-- "permission denied".
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

select table_privs_are('public', t, 'anon', array['SELECT'], t || ': anon may only read')
from unnest(array['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules']) as t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], t || ': authenticated may only read')
from unnest(array['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules']) as t;

select table_privs_are('public', t, 'anon', array[]::text[], t || ': anon gets nothing')
from unnest(array['placement_results', 'user_programs', 'user_chain_levels', 'workout_sessions', 'sets']) as t;
select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
                       t || ': authenticated may select, insert and update')
from unnest(array['placement_results', 'user_programs', 'user_chain_levels', 'workout_sessions', 'sets']) as t;

select * from finish();
rollback;
