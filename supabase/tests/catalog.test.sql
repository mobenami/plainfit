-- Catalog tables: seeded, readable by every client, writable by none.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Seed loaded
select is((select count(*)::int from exercises),       37, 'seed: 37 exercises');
select is((select count(*)::int from programs),         3, 'seed: 3 programs');
select is((select count(*)::int from program_days),     6, 'seed: 6 program days');
select is((select count(*)::int from program_slots),   38, 'seed: 38 program slots');
select is((select count(*)::int from placement_rules), 14, 'seed: 14 placement rules');

-- Data rules the progression logic relies on
select is_empty(
  $$ select chain from exercises group by chain having count(distinct measure) > 1 $$,
  'every chain uses a single measure (reps or seconds)');
select is_empty(
  $$ select program_slug, day_code, chain from program_slots
     group by program_slug, day_code, chain having count(*) > 1 $$,
  'a chain appears at most once per program day');

-- RLS enabled on every catalog table
select ok(
  (select bool_and(relrowsecurity) from pg_class
   where relnamespace = 'public'::regnamespace
     and relname in ('exercises','programs','program_days','program_slots','placement_rules')),
  'RLS enabled on all catalog tables');

-- Guest (anon) can read
set local role anon;
select ok((select count(*) from exercises) > 0,       'anon can read exercises');
select ok((select count(*) from program_slots) > 0,   'anon can read program_slots');
select ok((select count(*) from placement_rules) > 0, 'anon can read placement_rules');

-- Guest cannot write
select throws_ok(
  $$ insert into programs (slug, name, level, days_per_week, est_minutes) values ('x', 'X', 'beginner', 3, 20) $$,
  '42501', null, 'anon cannot insert into programs');
select throws_ok($$ update exercises set name = 'hacked' returning slug $$, '42501', null, 'anon cannot update exercises');
select throws_ok($$ delete from placement_rules returning test $$, '42501', null, 'anon cannot delete placement_rules');

-- Signed-in user can read but not write
reset role;
set local role authenticated;
select ok((select count(*) from exercises) > 0, 'authenticated can read exercises');
select ok((select count(*) from programs) > 0,  'authenticated can read programs');
select throws_ok(
  $$ insert into exercises (slug, name, chain, level, category, measure) values ('x', 'X', 'push', 99, 'push', 'reps') $$,
  '42501', null, 'authenticated cannot insert into exercises');
select throws_ok($$ update programs set name = 'hacked' returning slug $$, '42501', null, 'authenticated cannot update programs');
select throws_ok($$ update program_slots set sets = 6 returning position $$, '42501', null, 'authenticated cannot update program_slots');
select throws_ok($$ delete from program_days returning day_code $$, '42501', null, 'authenticated cannot delete program_days');
select throws_ok($$ delete from exercises returning slug $$, '42501', null, 'authenticated cannot delete exercises');

select * from finish();
rollback;
