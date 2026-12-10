# Exercise types: choosing what the program trains

The user picks which exercise types (one per progression chain, plus Finishers) are in their program. This is optional during onboarding and can be changed any time later from `/exercises`. Workouts drop the slots of unselected types, and a day left empty gets the selected types added. Placement and retests run only the selected tested types. The program itself never changes from here. The same screens hold an "Equipment" section with one option, "Pull-up bar", which lets the Pull chain continue to bar exercises. Rules: `SPEC.md` ("Exercise types", "Pull-up bar"), `specs/features/20261207-1422-choose-exercise-types.md` and `specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md`. See [architecture](../architecture.md).

## Who
- Guests and signed-in users. Onboarding's selection screen needs no program; `/exercises` needs one. For a signed-in user the selection and any extra test sync to the account (see [account and sync](account-and-sync.md)).
- Works fully offline: everything is local.

## User-visible steps
The ten **types**, in this order: Push (`push`), Shoulders (`shoulder`), Squat (`squat`), Hips (`hinge`), Calves (`calves`), Pull (`pull`), Plank (`plank`), Front core (`core_front`), Side plank (`side_plank`), Finishers (every `is_finisher` chain: `jacks`, `climbers`, `burpee`). The **tested types** are Push, Squat and Plank (push-ups, squats in 60 s, plank hold). A valid selection has at least one type besides Finishers. All ten are selected by default, including for users from before this feature.

1. **In onboarding** (`/onboarding/exercises`). The intro's link "Choose exercise types" opens "Choose your exercises" (`h1`). The screen has "Back" to `/onboarding`, "Your workouts include only the types you pick. You can change this later." and ten checkboxes labeled by type, all checked. "Start placement test" on the intro skips this screen and runs all three tests with all types. The checked tested types' tests follow in test order (see [onboarding](onboarding-placement.md)). The primary is "Next", or "See my program" when no tested type is checked: it then submits from this screen with no test.
2. **Invalid selection.** With nothing checked, or only Finishers, the primary doesn't move on. Instead it shows "Choose at least one exercise type besides Finishers." (`role="alert"`), and the alert hides once the selection is valid again.
3. **Later** (`/exercises`). Home's "Exercises" link opens "Your exercises" (`h1`). The screen has "Back" to `/`, "Your workouts include only the types you pick. Changes apply from your next workout.", the checkboxes as saved, and the primary "Save".
   - **No new test needed:** "Save" saves in one step and opens `/`, whose "Next workout exercises" shows the adapted workout. The program, next workout, weeks, streak, other levels and history stay.
   - **A tested type checked that has no level yet** (it was never selected): the primary reads "Next" and opens that test under `/exercises` (`/exercises/push-ups`, `/squats`, `/plank`), one step per such type. The steps are the same as in onboarding, and the last one's primary is "Save". It saves the selection and the results together and opens `/`. The result sets only that chain's starting level (from `placement_rules`) and its 65% initial target; the program doesn't change. A reload on a step, or opening one directly, returns to `/exercises` with nothing saved.
   - **Unchecking** a type keeps its level and history. **Checking it again** restores them with no test, even for a tested type. An untested type that gets checked and has no level takes its slot's `default_level`, but only once the workouts actually use it.
   - **Save error:** the checkboxes (or the step's values) stay, and the screen shows "Couldn't save your exercises on this device. Try again." (`role="alert"`) with the primary "Try again". Nothing changes.
   - Saving is allowed with a workout in progress. That workout keeps its plan, and the change applies from the next start.

## Adapted workouts
- Each day (Workout A or B of the assigned program) drops the slots of unselected types. Remaining slots keep their catalog order and settings. A type the catalog doesn't use on a day is not added to that day, as long as the day still has another non-finisher slot.
- **Empty day:** if a day is left with no non-finisher slot, every selected non-finisher type is added to it in type order, before the finisher (if Finishers is selected). An added slot copies sets, target range, rest and `default_level` from a source slot:
  - first choice: the same chain's slot on the program's other day;
  - otherwise: the first slot of that chain (A before B) in the nearest program by level. Intermediate is nearest to both others; between beginner and advanced, the lower one wins.
  - Examples: Intermediate with only Push copies A's Push onto B. Beginner with only Shoulders gets Pike Push-up from Intermediate B on both days.
- An added slot has the fixed position `100 + the type's index` (Push 100 … Side plank 108). Its history (program, day, position) therefore continues when it is removed and added again. A stored plan can also be resolved from its positions whatever the current selection is.
- Workout order is the plan's array order, not position order, so an added slot comes before a lower-numbered finisher. Home, the result screens, start, the player, the summary, deload, the break rule, "Too hard / pain" and progression all use the adapted days (see [workout player](workout-player.md)).
- Charts and workout history still show types that are now unchecked.

Routing rules:
- `/onboarding/exercises` redirects to `/` with a program.
- `/exercises` and its steps redirect to `/onboarding` without a program. A step opened without a selection from this visit, or for a type that doesn't need a test, returns to `/exercises`.
- With no tested type selected, home never shows the retest prompt, `/history` hides "Retake placement test" and every `/retest` route redirects to `/` (see [placement retest](placement-retest.md)).

## Files
- Routes: `src/app/router.tsx` (`/onboarding/exercises` with `onboardingAction`; `/exercises`, route id `exercises`, with index and three steps, each with `exercisesAction`); `src/app/exercisesRoute.ts` (`exercisesLoader`: the saved `types` and `chainsWithLevel`; `exercisesAction`); `src/app/ExercisesLayout.tsx` (`OnboardingLayout` with no default tests and Back to `/exercises`); `src/app/OnboardingLayout.tsx` + `useOnboardingDraft.ts` (draft `types`, `tests`, `viaSelection`; context `types`, `tests`, `firstBackTo`, `resetDraft`); `src/app/parsePlacementForm.ts` (the `types` and `tests` fields and the results of exactly those tests).
- Screens: `src/screens/ExerciseTypesScreen.tsx` (`mode` `onboarding` or `settings`); `src/screens/placement/PlacementForm.tsx` (the hidden-field form shared by every screen that submits), `steps.ts` (next, previous and last step from `tests`), `usePlacementSubmit.ts`, `PlacementAlerts.tsx`, `types.ts` (the `submitLabel` and `saveError` message keys; `/exercises` steps pass `saveError="exercises"`); `HomeScreen.tsx` (the "Exercises" link); `OnboardingIntroScreen.tsx` (the link; "Start placement test" resets the draft).
- Components: `src/components/Checkbox.tsx` (a native checkbox whose whole labeled row is the tap target; `--checkbox-size`).
- Domain: `src/domain/exerciseTypes.ts` (`EXERCISE_TYPES` (ids only; the labels are `exerciseTypes` in `src/i18n/en.ts` / `he.ts`), `ALL_TYPES`, `isValidSelection`, `normalizeSelection`, `typeOfSlot`, `PLACEMENT_STEPS`, `orderSteps`, `testsFor`, `adaptedDaySlots`, `slotFor`, `programSlots`, `programChains`, `testsNeeded`, `levelsForSelection`). The retest's test list is `TextFormats.testList` in `src/i18n/formats.ts` (see [language](language.md)).
- Data: `src/data/exerciseTypesRepository.ts` (`saveExerciseTypes`, `getExerciseTypes`, `selectionIn`, `StaleSelectionError`); `src/data/onboardingRepository.ts` (`saveOnboarding` takes `types`; `getSavedProgram` returns `exerciseTypes`).
- Tests: `src/domain/exerciseTypes.test.ts` (table cases for every spec example, positions, `slotFor`, `testsNeeded`, `levelsForSelection`), `exerciseTypesRepository.test.ts`, the selection cases in `onboardingRepository.test.ts`, `workoutRepository.test.ts`, `retestRepository.test.ts`, `syncRepository.test.ts` and `syncTracking.test.ts`, `parsePlacementForm.test.ts`, `steps.test.ts`, `Checkbox.test.tsx` and `ExerciseTypesScreen.test.tsx`. pgTAP: `user_exercise_types` in `supabase/tests/user_data.test.sql` and `table_grants.test.sql`. E2E: `e2e/exercise-types.spec.ts` (onboarding with a selection, `/exercises` save, added test, failed save, workout in progress, offline, retest with a selection) and `e2e/exercise-types-sync.spec.ts` (two devices on one account against the local Supabase: a change syncs and the later one wins; another account's selection never appears). Not covered by E2E, only by unit and repository tests: added slots in the player, and the redirect for a step whose type was unchecked in the same visit.

## Data
- **Dexie version 4** adds `userExerciseTypes` (key `key`), with one row `{ key: 'selection', types }`. No row means all ten types, so the upgrade has nothing to migrate and queues nothing.
  - Onboarding through "Start placement test" writes no row. Choosing types writes one.
  - The row is never deleted, only replaced: a later default onboarding over an earlier selection puts all types instead.
- **Version 3 upgrade fix:** that upgrade now loops over a pinned `V3_SYNCED_TABLES` list (the original five tables). Without the pin, a version 2 database upgrading straight to 4 would try to queue a store that version 3 doesn't have.
- `saveExerciseTypes` is one `rw` transaction over `userPrograms`, `userChainLevels`, `placementResults` and `userExerciseTypes`. Inside it, the function:
  1. checks that the submitted tests are exactly `testsNeeded` for the levels stored now; a stale form throws `StaleSelectionError` and writes nothing;
  2. adds the new chain levels (`levelsForSelection`);
  3. adds a placement row marked `addedType: true` if tests were taken;
  4. puts the selection.

  It never touches `userPrograms`.
- `placementResults` rows have nullable `pushUpsMax`, `squats60s` and `plankSec` (null = not taken, always written) and an optional, unindexed `addedType`. An `addedType` row never decides the program and is never the "New" basis. It is still a chain's 65% basis, and it counts for a retest's "was".
- **Supabase** (`*_exercise_types.sql`): `user_exercise_types` has one row per user (PK `user_id`, `user_exercise_types_owner_fkey` cascading from `auth.users`) and `types text[]`, checked against the ten known ids and required to be non-empty. It has the standard sync columns, triggers, owner-only RLS (no delete) and explicit grants. The same migration changes `placement_results`:
  - adds `added_type boolean not null default false`;
  - replaces the "all three results" check with `placement_results_tests_taken`, so a row can now hold any subset of the results. An onboarding row may have none (no tested type selected), but an `added_type` row needs at least one.

## Known limitations
- A selected type that no workout uses (e.g. Shoulders on Beginner while other types remain) has no effect and no note says so.
- "about <n> min" stays the catalog value even when workouts are shorter.
- The selection made on `/onboarding/exercises` lives in memory like the answers. A reload on push-ups continues with all types and all three tests. Types can be changed later on `/exercises`.
- After a failed save the address bar shows `/exercises?index`. React Router adds `?index` when a form posts to an index route. The screen and its state are unaffected.
- No choosing individual exercises, variants or the finisher, and no building programs. `/exercises` never changes the program level.
- An older app version shows the full program, and may fail on partial placement rows or added-slot positions, until it updates on the next load.
