-- =====================================================================
-- PlainFit - starter catalog + programs (data only)
-- Schema: supabase/migrations/*_catalog.sql. Loaded by `npm run db:reset`.
-- =====================================================================
-- Model:
--   exercises          : catalog. Each exercise belongs to a progression
--                        "chain" (e.g. push) and has a level inside it.
--   programs           : beginner / intermediate / advanced templates.
--   program_days       : Day A / Day B, alternated A-B-A, B-A-B ...
--   program_slots      : what to do on a day. A slot points at a CHAIN,
--                        not a fixed exercise; the user's current level in
--                        that chain decides the actual variant.
--                        default_level is the starting level if the
--                        placement test doesn't set it.
--   placement_rules    : map placement-test results to a starting level.
--
-- Choosing the program from the placement test, on the tests taken only
-- (a user who leaves out Push, Squat or Plank skips that test):
--   beginner      : push_ups < 6  OR squats_60s < 20 OR plank_sec < 30
--   advanced      : push_ups >= 25 AND squats_60s >= 45 AND plank_sec >= 90
--   intermediate  : everything else
--   no test taken : beginner
--
-- Some exercises need equipment (exercises.equipment, e.g. 'pull_up_bar').
-- They sit at the top of their chain; a user without that equipment does the
-- highest level they can at or below their chain level.
--
-- Every exercise in a chain uses the same measure (reps or seconds), so a
-- slot's [target_min, target_max] stays valid after a level change.
--
-- Targets and progression rules (initial target, double progression, level
-- per chain, target per slot): see SPEC.md, "Progression logic".
-- =====================================================================

-- ---------------------------------------------------------------------
-- Exercise catalog
-- ---------------------------------------------------------------------
insert into exercises (slug, name, chain, level, category, measure, per_side, cues) values
-- Push (chest / triceps)
('wall_push_up',     'Wall Push-up',     'push', 1, 'push', 'reps', false, 'Hands on wall at shoulder height, body straight, chest to wall.'),
('incline_push_up',  'Incline Push-up',  'push', 2, 'push', 'reps', false, 'Hands on a sturdy table or counter. Lower chest to the edge.'),
('knee_push_up',     'Knee Push-up',     'push', 3, 'push', 'reps', false, 'Straight line from knees to head. Elbows ~45 degrees.'),
('push_up',          'Push-up',          'push', 4, 'push', 'reps', false, 'Body rigid, chest to fist height from floor, full lockout.'),
('decline_push_up',  'Decline Push-up',  'push', 5, 'push', 'reps', false, 'Feet on a chair or sofa. Keep hips from sagging.'),
('diamond_push_up',  'Diamond Push-up',  'push', 6, 'push', 'reps', false, 'Hands together under chest, elbows close to the body.'),
('archer_push_up',   'Archer Push-up',   'push', 7, 'push', 'reps', true,  'Wide hands, shift weight to one arm, other arm straight.'),
-- Shoulders
('pike_push_up',          'Pike Push-up',          'shoulder', 1, 'push', 'reps', false, 'Hips high, inverted V. Lower head toward the floor between hands.'),
('elevated_pike_push_up', 'Elevated Pike Push-up', 'shoulder', 2, 'push', 'reps', false, 'Feet on a chair, hips over shoulders. Controlled descent.'),
-- Squat pattern
('chair_assisted_squat',  'Chair-assisted Squat',  'squat', 1, 'legs', 'reps', false, 'Sit back to touch a chair, stand without using hands if possible.'),
('bodyweight_squat',      'Bodyweight Squat',      'squat', 2, 'legs', 'reps', false, 'Feet shoulder width, hips below knees if comfortable, heels down.'),
('split_squat',           'Split Squat',           'squat', 3, 'legs', 'reps', true,  'Staggered stance, back knee toward floor, front heel planted.'),
('bulgarian_split_squat', 'Bulgarian Split Squat', 'squat', 4, 'legs', 'reps', true,  'Rear foot on a chair. Slow down, drive through front heel.'),
('assisted_pistol_squat', 'Assisted Pistol Squat', 'squat', 5, 'legs', 'reps', true,  'One leg, hold a door frame for balance. Sit to a low chair at first.'),
-- Hinge (glutes / hamstrings)
('glute_bridge',                   'Glute Bridge',                   'hinge', 1, 'legs', 'reps', false, 'Feet flat, squeeze glutes to lift hips, pause at top.'),
('single_leg_glute_bridge',        'Single-leg Glute Bridge',        'hinge', 2, 'legs', 'reps', true,  'One foot down, other leg extended. Keep hips level.'),
('elevated_single_leg_hip_thrust', 'Elevated Single-leg Hip Thrust', 'hinge', 3, 'legs', 'reps', true,  'Upper back on sofa edge, one foot down, full hip extension.'),
-- Calves
('calf_raise',            'Calf Raise',            'calves', 1, 'legs', 'reps', false, 'Rise high on toes, 1 s pause, slow lower. Hold a wall for balance.'),
('single_leg_calf_raise', 'Single-leg Calf Raise', 'calves', 2, 'legs', 'reps', true,  'On a step edge if available for full range.'),
-- Pull (upper back)
('superman',           'Superman',           'pull', 1, 'pull', 'reps', false, 'Face down, lift chest and legs, squeeze shoulder blades, 2 s hold.'),
('reverse_snow_angel', 'Reverse Snow Angel', 'pull', 2, 'pull', 'reps', false, 'Face down, chest slightly lifted, sweep arms from hips to overhead.'),
('prone_ytw',          'Prone Y-T-W',        'pull', 3, 'pull', 'reps', false, 'Face down, lift arms in Y, then T, then W shape = 1 rep.'),
('towel_door_row',     'Towel Door Row',     'pull', 4, 'pull', 'reps', false, 'Towel around both handles of a CLOSED solid door. Stand on the side where the door opens away from you, so pulling presses it shut.'),
('table_inverted_row', 'Table Inverted Row', 'pull', 5, 'pull', 'reps', false, 'Only under a heavy, solid table that cannot tip. Pull chest to the edge.'),
-- Core: plank (anti-extension)
('knee_plank',         'Knee Plank',               'plank', 1, 'core', 'seconds', false, 'Forearms and knees, straight line from knees to head.'),
('plank',              'Plank',                    'plank', 2, 'core', 'seconds', false, 'Forearms and toes, squeeze glutes, ribs down.'),
('plank_shoulder_tap', 'Plank with Shoulder Taps', 'plank', 3, 'core', 'seconds', false, 'High plank, tap opposite shoulder, keep hips still.'),
('long_lever_plank',   'Long-lever Plank',         'plank', 4, 'core', 'seconds', false, 'Elbows further forward than shoulders. Harder than it looks.'),
-- Core: front (flexion / hollow)
('dead_bug',         'Dead Bug',         'core_front', 1, 'core', 'seconds', false, 'Lower back pressed to floor. Extend opposite arm and leg slowly, alternating sides for the whole time.'),
('tuck_hollow_hold', 'Tuck Hollow Hold', 'core_front', 2, 'core', 'seconds', false, 'Lower back down, knees tucked, shoulders off the floor.'),
('hollow_hold',      'Hollow Hold',      'core_front', 3, 'core', 'seconds', false, 'Arms overhead, legs straight and low, lower back glued down.'),
-- Core: side
('knee_side_plank', 'Knee Side Plank', 'side_plank', 1, 'core', 'seconds', true, 'Forearm and knee, hips lifted in a straight line.'),
('side_plank',      'Side Plank',      'side_plank', 2, 'core', 'seconds', true, 'Forearm and feet stacked, hips high.'),
-- Cardio / finishers
('jumping_jacks',     'Jumping Jacks',     'jacks',    1, 'cardio', 'seconds', false, 'Light and rhythmic. Step-jacks for a low-impact option.'),
('mountain_climbers', 'Mountain Climbers', 'climbers', 1, 'cardio', 'seconds', false, 'High plank, drive knees to chest alternately, hips low.'),
('half_burpee',       'Half Burpee',       'burpee',   1, 'cardio', 'seconds', false, 'Squat, hands down, jump or step back to plank, return, stand.'),
('burpee',            'Burpee',            'burpee',   2, 'cardio', 'seconds', false, 'Full burpee with chest to floor and a jump at the top.');

-- Pull with a pull-up bar: only for users who have one (equipment). These sit
-- above every Pull level that needs no equipment, so without a bar the chain
-- tops out at Table Inverted Row.
insert into exercises (slug, name, chain, level, category, measure, per_side, cues, equipment) values
('scapular_pull_up', 'Scapular Pull-up', 'pull', 6, 'pull', 'reps', false, 'Hang from the bar with straight arms. Pull your shoulders down and back to lift your body a little, then lower.', 'pull_up_bar'),
('negative_pull_up', 'Negative Pull-up', 'pull', 7, 'pull', 'reps', false, 'Jump or step up so your chin is over the bar. Lower yourself slowly, about 3-5 s, to straight arms.', 'pull_up_bar'),
('pull_up',          'Pull-up',          'pull', 8, 'pull', 'reps', false, 'Hang with straight arms, palms facing away. Pull until your chin is over the bar, then lower with control.', 'pull_up_bar');

-- ---------------------------------------------------------------------
-- Programs (3 days/week, alternate Day A and Day B)
-- ---------------------------------------------------------------------
insert into programs (slug, name, level, days_per_week, est_minutes, description) values
('beginner_3x',     'Beginner Full Body',     'beginner',     3, 20, '2 sets, moderate reps, 60 s rest. Build the habit and learn the movements.'),
('intermediate_3x', 'Intermediate Full Body', 'intermediate', 3, 30, '3 sets, 8-12 reps, 75-90 s rest, plus a short finisher.'),
('advanced_3x',     'Advanced Full Body',     'advanced',     3, 40, '3-4 sets of hard variants, 90-120 s rest, conditioning finisher.');

insert into program_days (program_slug, day_code, name) values
('beginner_3x',     'A', 'Push, legs and hips'), ('beginner_3x',     'B', 'Push, legs and core'),
('intermediate_3x', 'A', 'Push, legs and hips'), ('intermediate_3x', 'B', 'Shoulders, legs and core'),
('advanced_3x',     'A', 'Push, legs and hips'), ('advanced_3x',     'B', 'Shoulders, legs and core');

insert into program_slots
  (program_slug, day_code, position, chain, default_level, sets, target_min, target_max, rest_sec, is_finisher) values
-- Beginner A
('beginner_3x', 'A', 1, 'squat',      1, 2,  8, 12, 60, false),
('beginner_3x', 'A', 2, 'push',       2, 2,  6, 10, 60, false),
('beginner_3x', 'A', 3, 'hinge',      1, 2, 10, 15, 60, false),
('beginner_3x', 'A', 4, 'pull',       1, 2,  8, 12, 60, false),
('beginner_3x', 'A', 5, 'plank',      1, 2, 20, 30, 45, false),
-- Beginner B
('beginner_3x', 'B', 1, 'squat',      1, 2,  8, 12, 60, false),
('beginner_3x', 'B', 2, 'push',       2, 2,  6, 10, 60, false),
('beginner_3x', 'B', 3, 'calves',     1, 2, 12, 20, 45, false),
('beginner_3x', 'B', 4, 'pull',       1, 2,  8, 12, 60, false),
('beginner_3x', 'B', 5, 'core_front', 1, 2, 20, 30, 45, false),
('beginner_3x', 'B', 6, 'side_plank', 1, 2, 15, 25, 45, false),

-- Intermediate A
('intermediate_3x', 'A', 1, 'push',       4, 3,  8, 12, 90, false),
('intermediate_3x', 'A', 2, 'squat',      3, 3,  8, 12, 90, false),
('intermediate_3x', 'A', 3, 'pull',       3, 3, 10, 15, 75, false),
('intermediate_3x', 'A', 4, 'hinge',      2, 3,  8, 12, 75, false),
('intermediate_3x', 'A', 5, 'plank',      3, 3, 30, 45, 60, false),
('intermediate_3x', 'A', 6, 'climbers',   1, 2, 30, 40, 30, true),
-- Intermediate B
('intermediate_3x', 'B', 1, 'shoulder',   1, 3,  6, 10, 90, false),
('intermediate_3x', 'B', 2, 'squat',      3, 3,  8, 12, 90, false),
('intermediate_3x', 'B', 3, 'pull',       3, 3, 10, 15, 75, false),
('intermediate_3x', 'B', 4, 'calves',     2, 3, 10, 15, 60, false),
('intermediate_3x', 'B', 5, 'core_front', 2, 3, 20, 30, 60, false),
('intermediate_3x', 'B', 6, 'side_plank', 2, 3, 20, 30, 45, false),
('intermediate_3x', 'B', 7, 'burpee',     1, 2, 30, 40, 30, true),

-- Advanced A
('advanced_3x', 'A', 1, 'push',       5, 4,  6, 12, 120, false),
('advanced_3x', 'A', 2, 'squat',      4, 4,  6, 12, 120, false),
('advanced_3x', 'A', 3, 'pull',       5, 4,  6, 12, 120, false),
('advanced_3x', 'A', 4, 'hinge',      3, 3,  8, 12,  90, false),
('advanced_3x', 'A', 5, 'plank',      4, 3, 30, 45,  60, false),
('advanced_3x', 'A', 6, 'burpee',     2, 3, 30, 45,  30, true),
-- Advanced B
('advanced_3x', 'B', 1, 'shoulder',   2, 4,  5, 10, 120, false),
('advanced_3x', 'B', 2, 'squat',      4, 3,  6, 12, 120, false),
('advanced_3x', 'B', 3, 'push',       5, 3,  8, 15,  90, false),
('advanced_3x', 'B', 4, 'pull',       5, 3,  8, 12,  90, false),
('advanced_3x', 'B', 5, 'calves',     2, 3, 12, 20,  60, false),
('advanced_3x', 'B', 6, 'core_front', 3, 3, 20, 40,  60, false),
('advanced_3x', 'B', 7, 'side_plank', 2, 3, 30, 45,  45, false),
('advanced_3x', 'B', 8, 'climbers',   1, 3, 30, 45,  30, true);

-- ---------------------------------------------------------------------
-- Placement test -> starting level per chain
-- (chains not covered here start at the program's default_level)
-- ---------------------------------------------------------------------
insert into placement_rules (test, chain, min_result, max_result, start_level) values
-- Max strict push-ups in one set
('push_ups_max', 'push',   0,    0, 2),   -- incline
('push_ups_max', 'push',   1,    5, 3),   -- knee
('push_ups_max', 'push',   6,   15, 4),   -- full
('push_ups_max', 'push',  16,   25, 5),   -- decline
('push_ups_max', 'push',  26,   40, 6),   -- diamond
('push_ups_max', 'push',  41, null, 7),   -- archer
-- Bodyweight squats in 60 seconds
('squats_60s',   'squat',  0,    9, 1),
('squats_60s',   'squat', 10,   29, 2),
('squats_60s',   'squat', 30,   44, 3),
('squats_60s',   'squat', 45, null, 4),   -- pistol only via progression
-- Plank hold (seconds)
('plank_sec',    'plank',  0,   19, 1),
('plank_sec',    'plank', 20,   44, 2),
('plank_sec',    'plank', 45,   89, 3),
('plank_sec',    'plank', 90, null, 4);
