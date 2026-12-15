# Home Fitness PWA — Spec

## Goal
A simple bodyweight workout app for training at home. It picks the right exercise variant and rep target for each user, and progresses them automatically based on what they actually did last time.

## Platform & stack
- **PWA** (installable, works offline). One codebase for Android, iOS and desktop.
- **Frontend:** Vite + React + TypeScript, `vite-plugin-pwa` (manifest + service worker), Dexie (IndexedDB) for local data.
- **Backend:** Supabase: Postgres, Auth (Google + email sign-in: one email with a link and a 6-digit code), Row Level Security. No custom server in v1.
- **Hosting:** Cloudflare Workers (static assets), auto-deploy from GitHub `main`, preview deploys per branch.
- Mobile-first UI. Large tap targets, usable mid-workout.

## Core principles
1. **Local-first.** The app works fully without an account. Workouts are saved to IndexedDB.
2. **Optional account = sync.** On sign-in, local history uploads to Supabase. After that, the server is the source of truth and IndexedDB is a cache (iOS may evict PWA storage).
3. **Store raw results, compute targets.** Never store "next target" as truth. Derive it from the history of completed sets.
4. **Slots point at progression chains, not fixed exercises.** The user's current level in a chain decides the variant. The exception is an exercise the user picks (see "Choosing exercises"): its slots are that exercise, fixed.

## Data
- **Catalog & programs:** `fitness_seed.sql` (tables `exercises`, `programs`, `program_days`, `program_slots`, `placement_rules`). Read-only for clients.
- **User data (to add, all with RLS `user_id = auth.uid()`):**
  - `user_programs`: user_id, program_slug, started_at, next_day_code, retest_dismissed_at (last "Not now" on the 5-week retest prompt; null if none)
  - `user_chain_levels`: user_id, chain, level, level_updated_at (when the level last changed; progression reads it)
  - `workout_sessions`: id, user_id, program_slug, day_code, status ('active'|'ended'), started_at, ended_at, plan (per slot: position, chain, exercise_slug, base_sets, sets, target, top_level (the chain's top with the user's equipment); fixed at start), skipped (slot positions), level_changes (too-hard drops and end-of-session changes). Progression reads plan, skipped and level_changes, so sync must carry them.
  - `sets`: id, session_id, slot_position, exercise_slug, set_number, target, result (reps or seconds), rating ('easy'|'good'|'hard'), created_at
  - The user's selected exercise types, picked exercises (`picks`, catalog slugs) and equipment (see "Exercise types", "Choosing exercises" and "Pull-up bar"), on one row synced like the program (later change wins).
  - `exercise_test_results`: id, user_id, exercise_slug, result (reps or seconds, per side for per-side exercises), taken_at. One row per max test of a picked exercise.
  - `placement_results`: user_id, push_ups_max, squats_60s, plank_sec (each null for a test not taken), taken_at, retest (null for the onboarding test; for a retest: previous results, from and to program, raised chains with old and new level). The retest result screen reads it, so sync must carry it.
- Use client-generated UUIDs so offline-created rows sync without conflicts.
- **Sync:** every user table also has `modified_at` (the client's time of the change; the later change wins per row), `server_updated_at` (the pull cursor) and `deleted` (a tombstone). On the device, an outbox records each local change until it is uploaded.

## User flow
1. **Onboarding:** either start the placement test with every type (as before), or choose exercises (see "Choosing exercises"): then the placement tests needed (max push-ups, squats in 60 s, plank hold), then a max test for each picked exercise that needs one. There is no health check (removed 2026-12-03).
2. **Program assignment** (rules in seed header), applied to the tests taken only (decided 2026-12-07):
   - beginner if any test taken is below its line: push < 6, squats < 20, plank < 30
   - advanced if every test taken meets its line: push ≥ 25, squats ≥ 45, plank ≥ 90
   - otherwise intermediate
   - no test taken (none of Push, Squat, Plank selected): beginner
   - exercise tests of picked exercises never count (decided 2026-12-14)

   Starting levels come from `placement_rules` for a tested chain, else the slot's `default_level`. Unselected chains get no level.
3. **Home:** next workout (Day A/B alternating), streak, last session summary.
4. **Workout player:** one exercise at a time. Shows variant, cues and target; the user logs the result per set. Rest timer between sets (`rest_sec`) with sound + vibration (where supported). Rating per exercise. Keep the screen awake (Wake Lock API). "Too hard / pain" button drops to the previous level; on a picked exercise it skips the exercise instead.
5. **History:** past sessions, per-exercise progress chart.

## Exercise types (decided 2026-12-07)
Spec: `specs/features/20261207-1422-choose-exercise-types.md`.
- The user picks which exercise types are in their program, one per chain: Push, Shoulders, Squat, Hips (`hinge`), Calves, Pull, Plank, Front core, Side plank, and Finishers (every `is_finisher` chain). All are selected by default and for users from before this rule. At least one type besides Finishers stays selected.
- The selection is chosen during onboarding and can be changed at any time; a change applies from the next workout and never changes the program.
- **Adapted workouts:** each day drops the slots of unselected types. If a day is left with no non-finisher slot, every selected non-finisher type is added to it (in type order, before the finisher), copying sets, target range, rest and `default_level` from the same chain's slot on the program's other day, else from the nearest program by level that has that chain (intermediate first; lower before higher).
- Placement and retests test only the selected tested types (Push, Squat, Plank). Selecting a tested type later that has no level runs just its test, which sets only that chain's starting level and initial target. Unselecting a type keeps its level and history; selecting it again resumes them with no test.
- An added slot's target history is that same added slot (program, day, chain).

## Choosing exercises (decided 2026-12-14)
Spec: `specs/features/20261214-2113-choose-individual-exercises.md`.
- The exercises screens show one group per exercise type: an "Automatic" checkbox, then every catalog exercise of that type (40 in all, each with its thumbnail). Types are labels only. From the onboarding link nothing is checked.
- Per type: nothing checked → left out of workouts; "Automatic" → the chain behavior in "Exercise types"; one or more exercises picked → those exercises. "Automatic" and picks exclude each other. Pull-up bar exercises can be picked only with the bar; picks the equipment doesn't allow are left out of workouts.
- **Picked slots:** each slot of a picked type (catalog or added) becomes one slot per pick, in group order, copying that slot's sets, target range, rest and finisher status. A picked slot's history is that exercise on the same program and day.
- **Tests:** a picked Push-up, Bodyweight Squat or Plank uses its placement test. Any other picked exercise gets its own max test the first time it is picked (never again). Program level and starting chain levels come from placement tests only.
- Picks never change a chain's stored level, and a retest never changes a picked type's level.
- Workout length on the result screens scales the program's minutes by the next workout's exercise count over the catalog day's.

## Pull-up bar (decided 2026-12-10)
Spec: `specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md`.
- The exercises screens have an "Equipment" section with one checkbox, "Pull-up bar", unchecked by default. It is not an exercise type: it never counts toward a valid selection and never adds a test.
- The Pull chain has three bar levels above Table Inverted Row (5): Scapular Pull-up (6), Negative Pull-up (7), Pull-up (8). Exercises that need equipment sit at the top of their chain.
- A chain shows the highest level at or below the stored level that the user's equipment allows, and that is also its top for progression. Without the bar, Pull tops out at 5 (+1 set). The stored level never changes because of equipment, so a user at 7 who unchecks the bar does Table Inverted Row, and gets Negative Pull-up back when they check it again.
- A workout keeps the top it started with: a toggle during a workout applies from the next start.

## Progression logic (pure TS module, unit-tested)
- **Level per chain, target per slot.** The user has one level per chain, shared by every slot that uses that chain (a level change on Day A also applies on Day B). Each slot has its own target, computed from that slot's own history (same program, day and position) and kept within that slot's [target_min, target_max].
- **Initial target:** ~65% of placement max, clamped to [target_min, target_max]. Chains without a placement test start at target_min.
- **Variant change:** when the chain's level changes (up, down, or "Too hard / pain"), every slot on that chain restarts at its target_min. So does a change of equipment that changes the exercise a chain shows.
- **After each exercise (double progression):**
  - all sets ≥ target_max → level up the chain (if a next level exists, else +1 set up to 5), reset target to target_min
  - all sets hit target → target +1 (+2 if rated "easy")
  - missed by 1–2 → keep target (also keep if rated "hard")
  - missed by more → target −2 (not below target_min; if already at min, level down)
- Per-side exercises: target is per side.
- Finishers (`is_finisher` slots) follow the same rules as every other slot.
- Every exercise in a chain has the same measure (reps or seconds); the seed and its tests enforce this.
- Back after 7+ days off → targets at 85%.
- Every 5th week → deload (sets −1). Prompt a placement retest every 5 weeks.
- **Picked exercises** (see "Choosing exercises") progress by reps or seconds only, never level or sets:
  - initial target: floor(65% × the exercise's latest test), at least target_min, no upper limit;
  - all sets hit target → +1 (+2 if rated "easy", +0 if "hard"); target_max is not a ceiling;
  - missed by 1–2 → keep target; missed by more → target −2, not below target_min;
  - "Too hard / pain" skips it for that workout: next time the target is target_min, and if it already was, that session has one set fewer (minimum 1);
  - the 7-day break and deload rules apply; there are no level-up, next-time or extra-set changes.

## Milestones
1. Project skeleton: Vite/React/TS, PWA manifest + service worker, deploy to Cloudflare.
2. Seed loaded locally (bundle catalog as JSON generated from the seed for offline use); onboarding + placement test; placement result, program and chain levels saved locally (Dexie).
3. Workout player + rest timer + local workout logging (Dexie) + progression module with unit tests (Vitest). Progression moved here from milestone 4 (decided 2026-12-03).
4. Full home (streak, last session) + history screens; placement retest and the 5-week retest prompt.
5. Supabase auth, user tables with RLS, sync (upload local on first login, then two-way).
6. Polish: install prompt / iOS install instructions, offline QA, Lighthouse PWA audit.

## Non-goals (v1)
Push notifications, HealthKit/Google Fit, native app stores, social features, payments, custom programs (leaving out exercise types and picking catalog exercises per type are allowed, see "Exercise types" and "Choosing exercises"; building programs, days, set counts, ranges or exercises outside the catalog is not).

## Quality bar
- TypeScript strict. Progression logic fully unit-tested.
- Works offline after the first load. Lighthouse PWA checks pass.
- RLS enabled on every user table, verified by a test that user A can't read user B.