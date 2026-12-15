-- Table privileges are explicit, not Supabase's default grants: hosted projects
-- without automatic table exposure have none, and sync then fails with
-- "permission denied".
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Every object in public is listed here, so a new one fails this test until its
-- grants are added to a migration and checked below.
select tables_are('public', array['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules',
  'placement_results', 'user_programs', 'user_chain_levels', 'workout_sessions', 'sets',
  'user_exercise_types', 'user_languages', 'exercise_test_results'],
  'public holds only the tables whose grants are checked here');
select views_are('public', array[]::name[], 'public has no views');
select sequences_are('public', array[]::name[], 'public has no sequences');

select table_privs_are('public', t, 'anon', array['SELECT'], t || ': anon may only read')
from unnest(array['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules']) as t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], t || ': authenticated may only read')
from unnest(array['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules']) as t;

select table_privs_are('public', t, 'anon', array[]::text[], t || ': anon gets nothing')
from unnest(array['placement_results', 'user_programs', 'user_chain_levels', 'workout_sessions', 'sets',
                   'user_exercise_types', 'user_languages', 'exercise_test_results']) as t;
select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
                       t || ': authenticated may select, insert and update')
from unnest(array['placement_results', 'user_programs', 'user_chain_levels', 'workout_sessions', 'sets',
                   'user_exercise_types', 'user_languages', 'exercise_test_results']) as t;

select * from finish();
rollback;
