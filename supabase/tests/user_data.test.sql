-- User tables (auth spec AC18, AC24, AC25): each user reaches only their own
-- rows, anonymous clients reach none, the later change wins, and
-- delete_my_account removes exactly the caller's data.
begin;
create extension if not exists pgtap with schema extensions;
select plan(123);

-- Two users and a row of each kind for user B.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.test', 'authenticated', 'authenticated');

insert into placement_results (id, user_id, push_ups_max, squats_60s, plank_sec, taken_at, modified_at)
values ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 3, 15, 25, now(), now());
insert into user_programs (user_id, program_slug, started_at, next_day_code, modified_at)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'beginner_3x', now(), 'A', now());
insert into user_chain_levels (user_id, chain, level, level_updated_at, modified_at)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'push', 3, now(), now());
insert into workout_sessions (id, user_id, program_slug, day_code, status, started_at, plan, skipped, level_changes, modified_at)
values ('b0000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002',
        'beginner_3x', 'A', 'active', now(), '[]', '[]', '[]', now());
insert into sets (id, user_id, session_id, slot_position, exercise_slug, set_number, target, result, created_at, modified_at)
values ('b0000000-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002',
        'b0000000-0000-0000-0000-000000000002', 1, 'knee-push-up', 1, 8, 8, now(), now());
insert into user_exercise_types (user_id, types, modified_at)
values ('bbbbbbbb-0000-0000-0000-000000000002', '{push,pull}', now());
insert into user_languages (user_id, language, modified_at)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'en', now());
insert into exercise_test_results (id, user_id, exercise_slug, result, taken_at, modified_at)
values ('b0000000-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000002', 'superman', 12, now(), now());

select ok(
  (select bool_and(relrowsecurity) from pg_class
   where relnamespace = 'public'::regnamespace
     and relname in ('placement_results','user_programs','user_chain_levels','workout_sessions','sets',
                     'user_exercise_types','user_languages','exercise_test_results')),
  'RLS enabled on all user tables');

-- Act as user A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

-- A writes and reads their own rows (user_id defaults to auth.uid()).
select lives_ok($$ insert into placement_results (id, push_ups_max, squats_60s, plank_sec, taken_at, modified_at)
                   values ('a0000000-0000-0000-0000-000000000001', 10, 35, 60, now(), now()) $$,
  'A inserts own placement_results');
select lives_ok($$ insert into user_programs (program_slug, started_at, next_day_code, modified_at)
                   values ('beginner_3x', now(), 'A', now()) $$,
  'A inserts own user_programs');
select lives_ok($$ insert into user_chain_levels (chain, level, level_updated_at, modified_at)
                   values ('push', 4, now(), now()) $$,
  'A inserts own user_chain_levels');
select lives_ok($$ insert into workout_sessions (id, program_slug, day_code, status, started_at, plan, skipped, level_changes, modified_at)
                   values ('a0000000-0000-0000-0000-000000000002', 'beginner_3x', 'A', 'active', now(), '[]', '[]', '[]', now()) $$,
  'A inserts own workout_sessions');
select lives_ok($$ insert into sets (id, session_id, slot_position, exercise_slug, set_number, target, result, created_at, modified_at)
                   values ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 1, 'push-up', 1, 8, 8, now(), now()) $$,
  'A inserts own sets');

select is((select count(*)::int from placement_results), 1, 'A reads only own placement_results');
select is((select count(*)::int from user_programs),     1, 'A reads only own user_programs');
select is((select count(*)::int from user_chain_levels), 1, 'A reads only own user_chain_levels');
select is((select count(*)::int from workout_sessions),  1, 'A reads only own workout_sessions');
select is((select count(*)::int from sets),              1, 'A reads only own sets');

select isnt_empty($$ update placement_results set plank_sec = 61, modified_at = now() + interval '1 s' returning id $$,
  'A updates own placement_results');
select isnt_empty($$ update user_programs set next_day_code = 'B', modified_at = now() + interval '1 s' returning user_id $$,
  'A updates own user_programs');
select isnt_empty($$ update user_chain_levels set level = 5, modified_at = now() + interval '1 s' returning chain $$,
  'A updates own user_chain_levels');
select isnt_empty($$ update workout_sessions set status = 'ended', modified_at = now() + interval '1 s' returning id $$,
  'A updates own workout_sessions');
select isnt_empty($$ update sets set rating = 'good', modified_at = now() + interval '1 s' returning id $$,
  'A updates own sets');

-- A can't read, change or delete B's rows.
select is_empty($$ select id from placement_results where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$, 'A cannot read B placement_results');
select is_empty($$ select user_id from user_programs where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$, 'A cannot read B user_programs');
select is_empty($$ select chain from user_chain_levels where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$, 'A cannot read B user_chain_levels');
select is_empty($$ select id from workout_sessions where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$, 'A cannot read B workout_sessions');
select is_empty($$ select id from sets where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$, 'A cannot read B sets');

select is_empty($$ update placement_results set plank_sec = 0, modified_at = now() + interval '1 h'
                   where id = 'b0000000-0000-0000-0000-000000000001' returning id $$, 'A cannot update B placement_results');
select is_empty($$ update user_programs set next_day_code = 'B', modified_at = now() + interval '1 h'
                   where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$, 'A cannot update B user_programs');
select is_empty($$ update user_chain_levels set level = 1, modified_at = now() + interval '1 h'
                   where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning chain $$, 'A cannot update B user_chain_levels');
select is_empty($$ update workout_sessions set status = 'ended', modified_at = now() + interval '1 h'
                   where id = 'b0000000-0000-0000-0000-000000000002' returning id $$, 'A cannot update B workout_sessions');
select is_empty($$ update sets set result = 0, modified_at = now() + interval '1 h'
                   where id = 'b0000000-0000-0000-0000-000000000003' returning id $$, 'A cannot update B sets');

-- Deletes are refused by the missing DELETE grant, not by RLS (there is no delete policy).
select throws_ok($$ delete from placement_results where id = 'b0000000-0000-0000-0000-000000000001' returning id $$, '42501', null, 'A cannot delete B placement_results');
select throws_ok($$ delete from user_programs where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$, '42501', null, 'A cannot delete B user_programs');
select throws_ok($$ delete from user_chain_levels where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning chain $$, '42501', null, 'A cannot delete B user_chain_levels');
select throws_ok($$ delete from workout_sessions where id = 'b0000000-0000-0000-0000-000000000002' returning id $$, '42501', null, 'A cannot delete B workout_sessions');
select throws_ok($$ delete from sets where id = 'b0000000-0000-0000-0000-000000000003' returning id $$, '42501', null, 'A cannot delete B sets');

-- No hard deletes, even of own rows (no DELETE grant): clients soft-delete with `deleted`.
select throws_ok($$ delete from sets returning id $$, '42501', null, 'A cannot hard-delete own sets');
select throws_ok($$ delete from user_programs returning user_id $$, '42501', null, 'A cannot hard-delete own user_programs');

-- A can't write rows owned by B.
select throws_ok($$ insert into placement_results (id, user_id, push_ups_max, squats_60s, plank_sec, taken_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 1, 1, 1, now(), now()) $$,
  '42501', null, 'A cannot insert placement_results for B');
select throws_ok($$ insert into user_programs (user_id, program_slug, started_at, next_day_code, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'beginner_3x', now(), 'A', now()) $$,
  '42501', null, 'A cannot insert user_programs for B');
select throws_ok($$ insert into user_chain_levels (user_id, chain, level, level_updated_at, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'squat', 1, now(), now()) $$,
  '42501', null, 'A cannot insert user_chain_levels for B');
select throws_ok($$ insert into workout_sessions (id, user_id, program_slug, day_code, status, started_at, plan, skipped, level_changes, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'beginner_3x', 'A', 'active', now(), '[]', '[]', '[]', now()) $$,
  '42501', null, 'A cannot insert workout_sessions for B');
select throws_ok($$ insert into sets (id, user_id, session_id, slot_position, exercise_slug, set_number, target, result, created_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 1, 'x', 1, 1, 1, now(), now()) $$,
  '42501', null, 'A cannot insert sets for B');

-- The later change wins (skip_stale_update).
select is((select level from user_chain_levels where chain = 'push'), 5, 'level is 5 before stale writes');
update user_chain_levels set level = 9, modified_at = modified_at - interval '1 min' where chain = 'push';
select is((select level from user_chain_levels where chain = 'push'), 5, 'an older change is ignored');
update user_chain_levels set level = 9, modified_at = modified_at where chain = 'push';
select is((select level from user_chain_levels where chain = 'push'), 5, 'an equal-time change is ignored');
update user_chain_levels set level = 6, modified_at = modified_at + interval '1 min' where chain = 'push';
select is((select level from user_chain_levels where chain = 'push'), 6, 'a later change applies');
update user_chain_levels set user_id = 'bbbbbbbb-0000-0000-0000-000000000002',
  modified_at = modified_at + interval '2 min' where chain = 'push';
select is((select user_id::text from user_chain_levels where chain = 'push'),
  'aaaaaaaa-0000-0000-0000-000000000001', 'the owner of a row never changes');

-- An upsert with an older change keeps the stored row, without an error.
select lives_ok($$ insert into user_chain_levels (chain, level, level_updated_at, modified_at)
                   values ('push', 2, now(), now() - interval '1 day')
                   on conflict (user_id, chain) do update set level = excluded.level, modified_at = excluded.modified_at $$,
  'stale upsert does not fail');
select is((select level from user_chain_levels where chain = 'push'), 6, 'stale upsert keeps the newer row');

-- A tombstone needs only the key.
select lives_ok($$ insert into sets (id, modified_at, deleted) values (gen_random_uuid(), now(), true) $$,
  'a tombstone needs no data columns');
select throws_ok($$ insert into sets (id, modified_at) values (gen_random_uuid(), now()) $$,
  '23514', null, 'a live row needs its data columns');

-- A set can't point at another user's workout (owner-scoped key; FK checks bypass RLS).
select throws_ok($$ insert into sets (id, session_id, slot_position, exercise_slug, set_number, target, result, created_at, modified_at)
                    values (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000002', 1, 'x', 1, 1, 1, now(), now()) $$,
  '23503', null, 'A cannot attach a set to B''s workout');

-- server_updated_at is the server's time, whatever the client sends.
select ok((select server_updated_at = now() from user_chain_levels where chain = 'push'),
  'server_updated_at is set by the server');

-- The exercise types selection (exercise types spec AC29): one row per user,
-- own rows only, known types only, the later change wins.
select lives_ok($$ insert into user_exercise_types (types, modified_at) values ('{squat,pull,finishers}', now()) $$,
  'A inserts own user_exercise_types');
select is((select count(*)::int from user_exercise_types), 1, 'A reads only own user_exercise_types');
select isnt_empty($$ update user_exercise_types set types = '{pull}', modified_at = now() + interval '1 s' returning user_id $$,
  'A updates own user_exercise_types');
select is_empty($$ select user_id from user_exercise_types where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$,
  'A cannot read B user_exercise_types');
select is_empty($$ update user_exercise_types set types = '{squat}', modified_at = now() + interval '1 h'
                   where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$,
  'A cannot update B user_exercise_types');
select throws_ok($$ delete from user_exercise_types where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$,
  '42501', null, 'A cannot delete B user_exercise_types');
select throws_ok($$ insert into user_exercise_types (user_id, types, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', '{squat}', now() + interval '2 h') $$,
  '42501', null, 'A cannot write user_exercise_types as B');
select throws_ok($$ update user_exercise_types set types = '{pull,lunges}', modified_at = now() + interval '3 s' $$,
  '23514', null, 'an unknown exercise type is rejected');
select throws_ok($$ update user_exercise_types set types = '{}', modified_at = now() + interval '3 s' $$,
  '23514', null, 'an empty selection is rejected');
select is_empty($$ update user_exercise_types set types = '{squat}', modified_at = now() - interval '1 h' returning user_id $$,
  'a stale user_exercise_types change is skipped');

-- The pull-up bar (pull-up bar spec AC17, AC18): equipment rides on the same
-- own row; known ids only; B's never shows.
select isnt_empty($$ update user_exercise_types set equipment = '{pull_up_bar}', equipment_changed_at = now(),
                     modified_at = now() + interval '5 s' returning user_id $$,
  'A saves own equipment');
select is((select equipment from user_exercise_types), array['pull_up_bar'],
  'A reads own equipment, and only own');
select ok((select equipment_changed_at is not null from user_exercise_types),
  'A reads own equipment_changed_at');
-- An app version from before the bar writes only types: the equipment stays.
select isnt_empty($$ update user_exercise_types set types = '{squat,pull}', modified_at = now() + interval '5500 ms' returning user_id $$,
  'an old client updates only the types');
select is((select equipment from user_exercise_types), array['pull_up_bar'],
  'equipment survives an update that leaves it out');
select throws_ok($$ update user_exercise_types set equipment = '{rings}', modified_at = now() + interval '6 s' $$,
  '23514', null, 'unknown equipment is rejected');

-- Picks (choose individual exercises spec AC7, AC25): on the same own row,
-- catalog exercises only, kept by a client that writes only the types.
select isnt_empty($$ update user_exercise_types set picks = '{knee_push_up,superman}',
                     modified_at = now() + interval '7 s' returning user_id $$,
  'A saves own picks');
select is((select picks from user_exercise_types), array['knee_push_up', 'superman'],
  'A reads own picks, and only own');
select throws_ok($$ update user_exercise_types set picks = '{flying_kick}', modified_at = now() + interval '8 s' $$,
  '23503', null, 'an unknown pick is rejected');
select isnt_empty($$ update user_exercise_types set types = '{push,pull}', modified_at = now() + interval '9 s' returning user_id $$,
  'an old client updates only the types');
select is((select picks from user_exercise_types), array['knee_push_up', 'superman'],
  'picks survive an update that leaves them out');

-- Exercise test results (choose individual exercises spec AC8, AC25): own rows
-- only, a catalog exercise, a result from 0 to 999.
select lives_ok($$ insert into exercise_test_results (id, exercise_slug, result, taken_at, modified_at)
                   values ('a0000000-0000-0000-0000-000000000010', 'knee_push_up', 20, now(), now()) $$,
  'A inserts own exercise_test_results');
select is((select count(*)::int from exercise_test_results), 1, 'A reads only own exercise_test_results');
select is_empty($$ select id from exercise_test_results where id = 'b0000000-0000-0000-0000-000000000004' $$,
  'A cannot read B exercise_test_results');
select is_empty($$ update exercise_test_results set result = 0, modified_at = now() + interval '1 h'
                   where id = 'b0000000-0000-0000-0000-000000000004' returning id $$,
  'A cannot update B exercise_test_results');
select throws_ok($$ delete from exercise_test_results where id = 'b0000000-0000-0000-0000-000000000004' returning id $$,
  '42501', null, 'A cannot delete B exercise_test_results');
select throws_ok($$ insert into exercise_test_results (id, user_id, exercise_slug, result, taken_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'superman', 3, now(), now()) $$,
  '42501', null, 'A cannot write exercise_test_results as B');
select throws_ok($$ insert into exercise_test_results (id, exercise_slug, result, taken_at, modified_at)
                    values (gen_random_uuid(), 'superman', 1000, now(), now()) $$,
  '23514', null, 'an exercise test result above 999 is rejected');
select throws_ok($$ insert into exercise_test_results (id, exercise_slug, result, taken_at, modified_at)
                    values (gen_random_uuid(), 'flying_kick', 3, now(), now()) $$,
  '23503', null, 'an exercise test of an unknown exercise is rejected');
select lives_ok($$ insert into exercise_test_results (id, modified_at, deleted)
                   values (gen_random_uuid(), now(), true) $$,
  'an exercise test tombstone without fields is accepted');

-- The language choice (Hebrew language support spec AC22, AC25): one row per
-- user, own rows only, 'en' or 'he' only, the later change wins.
select lives_ok($$ insert into user_languages (language, modified_at) values ('he', now()) $$,
  'A inserts own user_languages');
select is((select count(*)::int from user_languages), 1, 'A reads only own user_languages');
select isnt_empty($$ update user_languages set language = 'en', modified_at = now() + interval '1 s' returning user_id $$,
  'A updates own user_languages');
select is_empty($$ select user_id from user_languages where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' $$,
  'A cannot read B user_languages');
select is_empty($$ update user_languages set language = 'he', modified_at = now() + interval '1 h'
                   where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$,
  'A cannot update B user_languages');
select throws_ok($$ delete from user_languages where user_id = 'bbbbbbbb-0000-0000-0000-000000000002' returning user_id $$,
  '42501', null, 'A cannot delete B user_languages');
select throws_ok($$ insert into user_languages (user_id, language, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'he', now() + interval '2 h') $$,
  '42501', null, 'A cannot write user_languages as B');
select throws_ok($$ update user_languages set language = 'fr', modified_at = now() + interval '3 s' $$,
  '23514', null, 'an unknown language is rejected');
select throws_ok($$ update user_languages set language = null, modified_at = now() + interval '3 s' $$,
  '23514', null, 'a missing language on a live row is rejected');
select is_empty($$ update user_languages set language = 'he', modified_at = now() - interval '1 h' returning user_id $$,
  'a stale user_languages change is skipped');
select lives_ok($$ update user_languages set language = null, deleted = true, modified_at = now() + interval '4 s' $$,
  'a tombstone without a language is accepted');

-- A placement test may cover only some tests (exercise types spec AC3, AC17).
select lives_ok($$ insert into placement_results (id, push_ups_max, taken_at, modified_at, added_type)
                   values ('a0000000-0000-0000-0000-000000000009', 12, now(), now(), true) $$,
  'a placement row with one test is accepted');
select lives_ok($$ insert into placement_results (id, taken_at, modified_at)
                   values (gen_random_uuid(), now(), now()) $$,
  'an onboarding row with no test is accepted (no tested type selected)');
select throws_ok($$ insert into placement_results (id, taken_at, modified_at, added_type)
                    values (gen_random_uuid(), now(), now(), true) $$,
  '23514', null, 'an added-type row with no test is rejected');
select is((select added_type from placement_results where id = 'a0000000-0000-0000-0000-000000000001'), false,
  'added_type defaults to false');

-- Anonymous clients get nothing.
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from placement_results $$, '42501', null, 'anon cannot read placement_results');
select throws_ok($$ select * from user_programs $$,     '42501', null, 'anon cannot read user_programs');
select throws_ok($$ select * from user_chain_levels $$, '42501', null, 'anon cannot read user_chain_levels');
select throws_ok($$ select * from workout_sessions $$,  '42501', null, 'anon cannot read workout_sessions');
select throws_ok($$ select * from sets $$,              '42501', null, 'anon cannot read sets');
select throws_ok($$ select * from user_exercise_types $$, '42501', null, 'anon cannot read user_exercise_types');
select throws_ok($$ insert into user_exercise_types (user_id, types, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', '{pull}', now()) $$,
  '42501', null, 'anon cannot insert user_exercise_types');
select throws_ok($$ update user_exercise_types set types = '{pull}' $$, '42501', null, 'anon cannot update user_exercise_types');
select throws_ok($$ select * from user_languages $$, '42501', null, 'anon cannot read user_languages');
select throws_ok($$ insert into user_languages (user_id, language, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'he', now()) $$,
  '42501', null, 'anon cannot insert user_languages');
select throws_ok($$ update user_languages set language = 'he' $$, '42501', null, 'anon cannot update user_languages');
select throws_ok($$ select * from exercise_test_results $$, '42501', null, 'anon cannot read exercise_test_results');
select throws_ok($$ insert into exercise_test_results (id, user_id, exercise_slug, result, taken_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'superman', 3, now(), now()) $$,
  '42501', null, 'anon cannot insert exercise_test_results');
select throws_ok($$ update exercise_test_results set result = 0 $$, '42501', null, 'anon cannot update exercise_test_results');
select throws_ok($$ insert into placement_results (id, user_id, push_ups_max, squats_60s, plank_sec, taken_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 1, 1, 1, now(), now()) $$,
  '42501', null, 'anon cannot insert placement_results');
select throws_ok($$ insert into user_programs (user_id, program_slug, started_at, next_day_code, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'beginner_3x', now(), 'A', now()) $$,
  '42501', null, 'anon cannot insert user_programs');
select throws_ok($$ insert into user_chain_levels (user_id, chain, level, level_updated_at, modified_at)
                    values ('bbbbbbbb-0000-0000-0000-000000000002', 'squat', 1, now(), now()) $$,
  '42501', null, 'anon cannot insert user_chain_levels');
select throws_ok($$ insert into workout_sessions (id, user_id, program_slug, day_code, status, started_at, plan, skipped, level_changes, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'beginner_3x', 'A', 'active', now(), '[]', '[]', '[]', now()) $$,
  '42501', null, 'anon cannot insert workout_sessions');
select throws_ok($$ insert into sets (id, user_id, session_id, slot_position, exercise_slug, set_number, target, result, created_at, modified_at)
                    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 1, 'x', 1, 1, 1, now(), now()) $$,
  '42501', null, 'anon cannot insert sets');
select throws_ok($$ update placement_results set plank_sec = 0 $$, '42501', null, 'anon cannot update placement_results');
select throws_ok($$ update user_programs set next_day_code = 'B' $$, '42501', null, 'anon cannot update user_programs');
select throws_ok($$ update user_chain_levels set level = 1 $$, '42501', null, 'anon cannot update user_chain_levels');
select throws_ok($$ update workout_sessions set status = 'ended' $$, '42501', null, 'anon cannot update workout_sessions');
select throws_ok($$ update sets set result = 0 $$, '42501', null, 'anon cannot update sets');
select throws_ok($$ select public.delete_my_account() $$, '42501', null, 'anon cannot delete an account');

-- delete_my_account removes the caller and all their rows, nobody else's.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.delete_my_account() $$, 'A deletes their account');
reset role;
select is((select count(*)::int from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 0, 'A is gone');
select is(
  (select count(*)::int from placement_results where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from user_chain_levels where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from workout_sessions where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from user_exercise_types where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from user_languages where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from exercise_test_results where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0, 'all of A''s rows are gone');
select is(
  (select count(*)::int from placement_results where user_id = 'bbbbbbbb-0000-0000-0000-000000000002')
  + (select count(*)::int from sets where user_id = 'bbbbbbbb-0000-0000-0000-000000000002')
  + (select count(*)::int from user_exercise_types where user_id = 'bbbbbbbb-0000-0000-0000-000000000002')
  + (select count(*)::int from user_languages where user_id = 'bbbbbbbb-0000-0000-0000-000000000002')
  + (select count(*)::int from exercise_test_results where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'),
  5, 'B''s rows are untouched');

select * from finish();
rollback;
