# Plan: Choose individual exercises

Spec: `specs/features/20261214-2113-choose-individual-exercises.md`.

## Approach

The selection keeps its one row (`userExerciseTypes` / `user_exercise_types`). That row gains `picks`: the picked exercise slugs. From the row, a type is:
- **left out**: not in `types`;
- **Automatic**: in `types`, with no pick of that type;
- **picked**: in `types`, with at least one pick.

Old clients keep reading `types` and see their usual automatic workouts. Every rule that reads the selection derives these three states with pure functions in `src/domain/exerciseTypes.ts`.

**Picked slots.** `adaptedDaySlots` gets the available picks: picks that the user's equipment allows. After dropping and adding slots as today, it replaces each slot of a picked type with one slot per available pick, in group order. Each picked slot has a fixed position, `1000 + chainIndex × 10 + level`, over a pinned chain list (`push … side_plank, jacks, climbers, burpee`), e.g. Knee Push-up = 1003. A position names exactly one exercise, so:
- `slotFor` can rebuild a picked slot from its position alone. It copies the type's catalog slot on that day: the chain's slot, the day's finisher slot for Finishers, or else the added slot for that type. A workout in progress therefore keeps working after the selection changes.
- The slot's history key (program, day, position) is AC16's (program, day, type, exercise). No new field is needed on plan entries or sets, and the plan syncs unchanged.

**Progression.** Picked slots get their own pure functions in `progression.ts`:
- `pickedInitialTarget`: floor(65%), at least `target_min`, no cap.
- `pickedOutcome`: the AC18 table.
- `prescribePickedSlot`: also covers AC19's lighter session.
- `applyPickedBreak`: 85%, at least `target_min`, no cap.

`planSession` takes a union input: a chain slot as today, or a picked slot with its exercise, test value and last session. `endOfSessionChanges` passes over picked positions, so they produce no level changes and no cards.

**Exercise tests** are a new synced table: Dexie `exerciseTestResults` (version 6) and Supabase `exercise_test_results`. Each row holds the exercise slug, the result and `takenAt`. Picked placement exercises reuse `placementResults`.

**Steps.** A visit's steps become a list of path segments: the placement steps (`push-ups`, `squats`, `plank`) followed by `test/<slug>`. `steps.ts` works on that list. The squats and plank screens can now be followed by another step, so plank can show "Next".

Tradeoffs and decisions for review:
1. **Positions ≥ 1000 in synced plans.** An older client that reads such a plan throws in `slotFor` until it updates on the next load. The same limitation was accepted for added slots and Pull levels above 5.
2. **A picked tested chain gets a level only if its placement test was taken.** Push picked as Push-up runs the push-ups test, which also sets the push level. Push picked as Knee Push-up gives push no level, so switching Push to "Automatic" later runs the push-ups test (AC7, AC21). The same applies on onboarding, on `/exercises` and in the retest.
3. **A session with no sets but a "Too hard / pain" skip on a picked slot is kept as ended,** like a too-hard switch today. Otherwise "End workout" would delete it, and the AC19 "starts lighter" rule would be lost. The summary shows "No sets logged.", and the next workout stays the same.
4. **"New" tag on picked exercises (decided with the user).** When the user adds exercises later, home's next workout tags each added one "New" until it is logged once. Rule in `newVariantSlugs`: a picked exercise is tagged when it has never been logged in an ended workout and the user has at least one ended workout with logged sets. So the exercises picked before the first workout, like the starting variants, aren't tagged. Automatic exercises keep today's rule.
5. **Validity counts available items only.** A selection whose only non-finisher items are bar picks with the bar unchecked fails AC4 with the same alert. Otherwise the user could save workouts with no exercises.
6. **AC19's one-set-fewer rule** is computed when the next session starts, from the last session: the slot was skipped and its target was ≤ `target_min`. It lowers `sets`, not `baseSets`, so the session after that is back to normal. Deload stacks with it, minimum 1.
7. **Picks are validated on the server** by a trigger against `exercises`, not by a literal list, so a seed change needs no migration edit.
8. **SPEC.md** is updated by this change, as the spec asks: "Core principles" 4 (slots point at chains, or at a picked exercise), "Data" (`picks` on the selection, `exercise_test_results`), "User flow", "Exercise types", "Progression logic" and "Non-goals". Changing it is a product doc change, and I'll show the diff in the report.
9. **The server enforces the rules too, not only the screen.** `parsePlacementForm`, `saveOnboarding` and `saveExerciseTypes` check validity on the available items (`workoutTypes`, decision 5). `switchToEasier` refuses a picked position, and the `too-hard` intent then returns the save error, so a stale tab can't change a level through a picked slot (AC16, AC19).
11. **The retest never changes a picked type's chain level (decided with the user).** `applyRetest` raises or sets levels only for Automatic types. A picked placement exercise's retest result becomes only that exercise's latest test (its basis under AC17), and "What changed" never lists a picked type. Decision 2 still applies to onboarding and `/exercises`.
10. **Unavailable picks need no test.** `selectionSteps` asks for an exercise test only for available picks. A bar pick kept while the bar is unchecked gets its test when the bar is checked and the selection is saved.

## Coverage

| Item | Change |
|---|---|
| AC1 groups, thumbnails, order, Equipment kept | `ExerciseTypesScreen` rewrite: one `<fieldset>`/`<legend>` per type (role group, named by the type label); `typeExercises(type, catalog)`; `Checkbox` gains `leading` (thumbnail) |
| AC2 defaults | `OnboardingIntroScreen`'s "Choose exercise types" link resets the draft to `{ types: [], picks: [] }` before navigating, so the screen starts empty; "Start placement test" resets the draft to all types (unchanged); `/exercises` shows the saved row (Automatic = in `types` with no picks) |
| AC3 exclusion | `toggleAutomatic` / `togglePick` in the screen over pure `setAutomatic`, `setPick` in `exerciseTypes.ts` |
| AC4 validity, alert copy | `isValidSelection(workoutTypes(types, picks, equipment, catalog))`; message `exerciseTypesScreen.invalid` changes to the new copy |
| AC5 bar exercises | `Checkbox` gains `disabled` and `hint`; `availablePicks`, `workoutTypes` drop unavailable picks and types left with none |
| AC6 lines | `onboardingLine`, `settingsLine` in `en.ts` / `he.ts` |
| AC7 step list, labels | `selectionSteps(...)` in `exerciseTypes.ts` (placement tests: Automatic tested types without a level, plus picked placement exercises without a result; then `test/<slug>` for untested picks); `steps.ts` over path segments; the screens' primary label as today |
| AC8 exercise test step | New `ExerciseTestScreen.tsx` (reps: `Stepper`; seconds: `useStopwatch` + `Timer` + `Stepper`, as `PlankScreen`); new messages |
| AC9 reload / direct open | `ExerciseTestScreen` redirects to `basePath` unless `:exercise` is in the draft's exercise tests with earlier answers in. Only exercise-test steps have no default: onboarding's default placement steps stay all three, so a reload on `/onboarding/push-ups` behaves as today |
| AC10 program level | `assignProgram(results, catalog, types, picks)` uses the placement results (a picked placement exercise fills the same field); exercise tests aren't passed in |
| AC11 result lines | `resultLoader` reads the onboarding's exercise tests (same `takenAt`); `PlacementResultScreen` renders them via `formatAmount` |
| AC12 picked slots, empty day | `adaptedDaySlots(..., picks)` expansion; `slotFor` for positions ≥ 1000; `dayExercises` passes picks |
| AC13 finishers | Same expansion; a finisher pick copies the day's finisher slot |
| AC14 everywhere, Level n, deload, break | Home / result / retest loaders pass picks to `dayExercises`; `planSession` deload and `applyPickedBreak`; the set screen already shows the plan exercise's level |
| AC15 minutes | `estimatedMinutes(program, dayCode, slotCount, catalog)` in `program.ts`; `resultLoader` and `retestResultLoader` pass it for the next workout; `PlacementResultScreen` and `RetestResultScreen` use it |
| AC16 history identity, no level change | Position = exercise; `lastPickedSession` in `workoutRepository` with no level cutoff; `endOfSessionChanges` passes over picked positions |
| AC17 initial target | `pickedInitialTarget`; `testValueFor(slug)` in the repository (latest placement field for placement exercises, else the latest `exerciseTestResults` row) |
| AC18 table | `pickedOutcome` + `prescribePickedSlot` |
| AC19 too hard on a picked slot | `WorkoutScreen` shows the skip dialog with `workout.pickedSkipLine` for picked positions (intent `skip`); `switchToEasier` refuses picked positions (decision 9); `prescribePickedSlot` handles a skipped last session; `endSession` keeps a session that only has a picked skip (decision 3) |
| AC20 no cards | `endOfSessionChanges` passes over picked positions |
| AC21 back to Automatic | Levels only for Automatic or tested-with-result chains (decision 2); a test is needed for an Automatic tested type with no level |
| AC22 save, in progress, error | `saveExerciseTypes` extended in its one transaction; the workout plan is fixed at start (unchanged); same error path |
| AC23 retest | `retestLoader`, `saveRetest`, home's retest prompt (`homeLoader` test count and due check) and `/history`'s "Retake placement test" (`historyRoute` `canRetest`) all use `retestTests(types, picks)`; `applyRetest` passes picks so levels follow decision 2; picked slots ignore new results once they have history (AC17 reads history first) |
| AC24 persistence, offline | Dexie row field `picks` and table `exerciseTestResults`; all local |
| AC25 sync | `picks` column, `exercise_test_results` table, `rowMapping`, `SYNCED_TABLES`, the merge in `syncRepository` (tests are unioned like placement results) |
| AC26 Hebrew | `he.ts` entries for every new message |
| UI contract: routes | `router.tsx`: `test/:exercise` under `/onboarding` and `/exercises` |
| UI contract: labels | Messages above, used verbatim |
| UI contract: states | Empty start (AC2), errors (AC4, AC22), success (AC11, AC15) |

## Files to change

**UI: screens and components**
- `src/screens/ExerciseTypesScreen.tsx` (+ `.module.css`): rewritten as groups of "Automatic" and exercise checkboxes, with the bar hint and the new validity rule. It builds the step list and stores `types`, `picks`, `equipment` and the steps in the draft.
- `src/screens/ExerciseTestScreen.tsx` (new, + reuse of `Onboarding.module.css`): the AC8 step, with props `basePath`, `submitLabel` and `saveError`.
- `src/screens/PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`: next and previous steps from the combined list. Plank can now show "Next" and saves `plankSec` in the draft.
- `src/screens/placement/steps.ts`: works on path segments (`PlacementStep | test/<slug>`).
- `src/screens/placement/PlacementForm.tsx`: also sends `picks`, `exerciseTests` and one `test.<slug>` field per exercise test.
- `src/screens/PlacementResultScreen.tsx`: the exercise-test lines and the computed minutes.
- `src/screens/RetestResultScreen.tsx`: the computed minutes for the next workout (AC15).
- `src/screens/OnboardingIntroScreen.tsx`: the "Choose exercise types" link resets the draft to an empty selection (AC2).
- `src/screens/WorkoutScreen.tsx`: the picked-slot skip dialog (AC19).
- `src/screens/placement/ProgramDays.tsx`: no change expected. It gets picked exercises through `dayExercises`.
- `src/components/Checkbox.tsx` (+ `.module.css`): optional `leading`, `disabled` and `hint` (the hint is linked with `aria-describedby`).

**App: routes, loaders, draft**
- `src/app/router.tsx`: the `test/:exercise` children under `/onboarding` (action `onboardingAction`) and `/exercises` (action `exercisesAction`).
- `src/app/useOnboardingDraft.ts`, `OnboardingLayout.tsx`: the draft gains `picks`, `exerciseTests`, `plankSec` and `exerciseResults`, and the context gains `picks` and `exerciseTests`. Defaults stay unchanged.
- `src/app/ExercisesLayout.tsx`, `RetestLayout.tsx`: pass the saved picks.
- `src/app/parsePlacementForm.ts`: parses `picks` (known slugs whose type is in `types`), `exerciseTests` (a subset of the picks, no placement exercises) and a whole number 0–999 per exercise test.
- `src/app/loaders.ts`:
  - `onboardingAction` checks the steps against `selectionSteps` and passes picks and exercise results;
  - the home loader's retest prompt counts `retestTests(types, picks)`;
  - the home loader passes picks to `dayExercises` and passes `pickedSlugs` and "has trained" to `newVariantSlugs` (decision 4);
  - `resultLoader` adds the exercise lines and the minutes.
- `src/app/exercisesRoute.ts`: the loader adds `picks` and `testedExercises` (slugs with a result); the action passes picks and exercise results.
- `src/app/retestRoute.ts`: tests from `retestTests`, picks for the day lists, and the minutes in `retestResultLoader`.
- `src/app/historyRoute.ts`: `canRetest` from `retestTests`.
- `src/app/workoutRoute.ts`: the `too-hard` intent returns the save error when `switchToEasier` refuses a picked position.

**Domain (pure)**
- `src/domain/exerciseTypes.ts`:
  - pinned `PICK_CHAINS` and `FINISHER_CHAINS`;
  - `typeOfExercise`, `typeExercises`;
  - `pickedPosition`, `isPickedPosition`, `pickedExerciseAt`;
  - `normalizePicks` (known, de-duplicated, in group order, only for types in `types`);
  - `pickedTypes`, `automaticTypes`, `availablePicks`, `workoutTypes`;
  - `setAutomatic`, `setPick`;
  - `selectionSteps`, `retestTests`;
  - `adaptedDaySlots`, `programSlots`, `programChains`, `slotFor` and `levelsForSelection` take picks, with levels following decision 2.
- `src/domain/progression.ts`: `pickedInitialTarget`, `pickedOutcome`, `prescribePickedSlot`, `applyPickedBreak`; `planSession` takes the union input; `endOfSessionChanges` passes over picked positions.
- `src/domain/placement.ts`: `assignProgram(results, catalog, types, picks = [])` with decision 2.
- `src/domain/retest.ts`: `applyRetest` takes `picks`.
- `src/domain/history.ts`: `newVariantSlugs` takes `pickedSlugs` and `hasTrained` (decision 4).
- `src/domain/program.ts`: `dayExercises` takes picks, and `DayPlan` gains `pickedSlugs`; new `estimatedMinutes`.

**Data (Dexie and repositories)**
- `src/data/db.ts`: `UserExerciseTypesRow.picks?: string[]`; new `ExerciseTestResultRow`; version 6 adds `exerciseTestResults: 'id, exerciseSlug, takenAt'`.
- `src/data/syncTracking.ts`: `exerciseTestResults` added to `SYNCED_TABLES`.
- `src/data/exerciseTypesRepository.ts`:
  - `picksIn`;
  - `saveExerciseTypes` takes `picks`, `exerciseTests` and `exerciseResults`. It checks the steps against `selectionSteps` with the stored levels and results (else `StaleSelectionError`), adds levels per decision 2, the placement row when needed and one `exerciseTestResults` row per test, and puts the row with picks;
  - `testedExercisesIn`.
- `src/data/onboardingRepository.ts`: `saveOnboarding` takes `picks` and `exerciseResults` and writes them in the same transaction (a row with picks is always written); `getSavedProgram` returns `picks`.
- `src/data/workoutRepository.ts`:
  - `startSession` builds picked inputs (`lastPickedSession`, `testValueFor`) and requires a level only for chain slots. Its transaction adds `exerciseTestResults`;
  - `switchToEasier` throws for a picked position (decision 9);
  - `endSession` keeps a session with only a picked skip (decision 3);
  - `skipExercise` is unchanged.
- `src/data/retestRepository.ts`: tests from `retestTests`; picks passed to `applyRetest`.
- `src/data/onboardingRepository.ts` also gets `getOnboardingExerciseTests`: the exercise tests saved with the current placement (same `takenAt`), for the result screen.
- `src/data/syncRepository.ts`: the new table in the records, apply, merge (union, like placement results), `hasLocalData`, sign-out clear and account switch; `picks` on the selection record.
- `src/test/fakeServer.ts`: the new table and the `picks` column.

**Sync**
- `src/sync/rowMapping.ts`: `exerciseTestResults` ↔ `exercise_test_results` (`exercise_slug`, `result`, `taken_at`); `picks` on `user_exercise_types` (missing on the server row → `[]`).
- `src/sync/supabaseRemote.ts`: nothing expected beyond the table maps in `rowMapping` (to verify).

**i18n**
- `src/i18n/en.ts`, `he.ts`, `messages.ts`: `exerciseTypesScreen.automatic`, `needsBar`, new `invalid`, `onboardingLine`, `settingsLine`; `exerciseTest.repsText`, `secondsText`, `weakerSide`; `result.exerciseTest`; `workout.pickedSkipLine`. "Reps done", "Reps done each side", "Seconds held" and "Seconds held each side" reuse the existing messages.

**Database**
- `supabase/migrations/<ts>_choose_exercises.sql` (via `npm run db:new choose_exercises`), see Migrations.
- `supabase/tests/user_data.test.sql`, `table_grants.test.sql`: the new table and column.

**Docs**
- `SPEC.md`: the sections listed in decision 8.

## Migrations

**Supabase `<ts>_choose_exercises.sql`**
- `alter table user_exercise_types add column picks text[] not null default '{}'`.
- A `before insert or update` trigger, `check_exercise_picks`, raises if any element of `picks` is not an `exercises.slug`.
- `create table exercise_test_results`:
  - `id uuid primary key`;
  - `user_id uuid not null default auth.uid()`, with constraint `exercise_test_results_owner_fkey` referencing `auth.users (id) on delete cascade`. Sync recognizes a deleted account by that exact constraint name;
  - `exercise_slug text not null references exercises (slug)`;
  - `result integer`, checked 0–999 unless deleted;
  - `taken_at timestamptz`, not null unless deleted;
  - `modified_at timestamptz not null`, `server_updated_at timestamptz not null default now()`, `deleted boolean not null default false`;
  - the existing `set_server_updated_at` and `skip_stale_update` triggers;
  - RLS enabled, with "own rows" select, insert and update policies for `authenticated` on `user_id = auth.uid()` and no delete policy;
  - `revoke all … from anon, authenticated; grant select, insert, update … to authenticated`.
- Rollback (in the file's comment): `drop table exercise_test_results; drop trigger check_exercise_picks on user_exercise_types; drop function check_exercise_picks(); alter table user_exercise_types drop column picks;`. Roll the client back first, because a build without picks shows the automatic program. Before rolling back, end any active session whose `plan` has a position ≥ 1000 (`update workout_sessions set status = 'ended', ended_at = now(), modified_at = now() where status = 'active' and plan @? '$[*] ? (@.position >= 1000)'`). Ended sessions with picked positions stay as history. An old client shows their sets but throws if it tries to plan from them, so the client must not be rolled back past this feature while such history exists, or those sessions must be deleted.

**Dexie version 6**: `exerciseTestResults: 'id, exerciseSlug, takenAt'`. The upgrade has nothing to migrate: the table starts empty, and a missing `picks` field on the selection row means no picks. Roll back with a later version that sets the store to null.

## Tests to add (unit and integration; E2E belongs to /qa)

- `src/domain/exerciseTypes.test.ts`:
  - `typeExercises` order and counts (AC1: the 40 exercises and the per-type numbers);
  - `PICK_CHAINS` and `FINISHER_CHAINS` against the catalog;
  - `pickedPosition` round trip;
  - `setAutomatic` / `setPick` (AC3);
  - `workoutTypes` / `availablePicks` with and without the bar (AC5, decision 5);
  - validity (AC4);
  - `selectionSteps` table: the spec example, a picked placement exercise, a tested pick reusing its result, an Automatic tested type with and without a level, no steps (AC7);
  - `adaptedDaySlots` with picks: the AC12, AC13 and AC10 examples, and the empty-day rule with a picked type;
  - `slotFor` for picked positions, catalog, finisher and added (AC12, AC13);
  - `levelsForSelection` and decision 2 (AC21);
  - `retestTests` (AC23).
- `src/domain/progression.test.ts`:
  - `pickedInitialTarget` (all four AC17 examples, no test value → `target_min`);
  - `pickedOutcome` / `prescribePickedSlot` with every AC18 row, plus easy at a high target and the AC19 cases (skipped at target, skipped at `target_min` → sets − 1, then back to normal, stacked with deload, minimum 1);
  - `applyPickedBreak` above `target_max`;
  - `planSession` with mixed inputs;
  - `endOfSessionChanges` passing over picked positions (AC20).
- `src/domain/placement.test.ts`: `assignProgram` with picks (AC10, decision 2).
- `src/domain/program.test.ts`: `dayExercises` with picks and `pickedSlugs`; the whole AC15 `estimatedMinutes` table, plus Beginner and Advanced counts.
- `src/domain/retest.test.ts`: `applyRetest` with picks. A picked Push-up retested above its rule leaves the push level unchanged and isn't in `raised`; Automatic chains are raised as today (decision 11).
- `src/domain/history.test.ts`: `newVariantSlugs` for picked exercises: added after training and never logged → tagged; logged → not tagged; before the first workout → not tagged; the Automatic rule unchanged (decision 4).
- `src/app/parsePlacementForm.test.ts`: valid picks and exercise tests; rejects unknown slugs, picks of an unselected type, a placement exercise in `exerciseTests`, missing or out-of-range values.
- `src/screens/placement/steps.test.ts`: next and previous over mixed segments.
- `src/data/exerciseTypesRepository.test.ts` (fake-indexeddb):
  - saving picks and exercise tests in one transaction;
  - a stale step list writes nothing;
  - re-picking needs no test (AC7);
  - switching to Automatic with and without a level (AC21);
  - persistence after reopening the db (AC24);
  - outbox entries for the row and the test rows.
- `src/data/onboardingRepository.test.ts`: onboarding with picks and exercise tests; `getSavedProgram` returns picks.
- `src/data/workoutRepository.test.ts` (fake-indexeddb, through real sessions):
  - picked plan from the AC12 example;
  - initial target from an exercise test and from a placement result (AC17);
  - progression across sessions through the AC18 rows;
  - history continuing after un-pick and re-pick (AC16);
  - a picked skip and the next two sessions (AC19);
  - end with only a picked skip keeps the session (decision 3);
  - chain levels untouched (AC16);
  - a selection change mid-workout keeps the plan, and `slotFor` resolves it (AC22).
- `src/data/retestRepository.test.ts`: the retest runs `retestTests` with picks (AC23).
- `switchToEasier` on a picked position throws and writes nothing (`workoutRepository.test.ts`, decision 9). A form or repository save with only unavailable bar picks is refused (`parsePlacementForm.test.ts`, `exerciseTypesRepository.test.ts`, `onboardingRepository.test.ts`, decision 5).
- `HomeScreen.test.tsx` / `router.test.tsx`: no retest prompt when only non-placement picks are selected, and the "A quick test…" wording counts a picked placement exercise; `HistoryScreen.test.tsx`: "Retake placement test" follows `retestTests` (AC23).
- `RetestResultScreen.test.tsx`: the minutes after a program change (AC15).
- `OnboardingIntroScreen.test.tsx`: the link opens an empty selection, and "Start placement test" still runs all three tests (AC2).
- `src/data/syncRepository.test.ts`, `syncTracking.test.ts`, `src/sync/rowMapping.test.ts`: the new table and `picks` round trip, apply, first sign-in merge (union of tests), sign-out clear (AC25).
- `src/data/db.test.ts` (or the existing upgrade test): version 5 → 6 keeps data.
- Components:
  - `ExerciseTypesScreen.test.tsx`: groups, order, thumbnails, the AC2 defaults, AC3 exclusion, the bar hint and disabled state, the AC4 alert, the step list and primary label, the AC22 error;
  - `ExerciseTestScreen.test.tsx`: reps and seconds, per-side copy, Back, redirects (AC8, AC9);
  - `PlankScreen.test.tsx`: shows "Next" when an exercise test follows;
  - `WorkoutScreen.test.tsx`: the picked skip dialog (AC19);
  - `PlacementResultScreen.test.tsx`: the exercise lines and minutes (AC11, AC15);
  - `Checkbox.test.tsx`: `disabled` and `hint`;
  - `router.test.tsx`: the new routes' redirects.
- `src/i18n/messages.test.ts` (existing key-parity test): it covers the new Hebrew keys (AC26).
- pgTAP:
  - `user_data.test.sql`: `exercise_test_results` (A reads and writes own rows; A can't read, update or insert B's; anon gets nothing), and `picks` with an unknown slug rejected;
  - `table_grants.test.sql`: the new table's grants.

## Risks and assumptions
- **Scope is large.** About 35 files change, so the code-review step matters. The riskiest pieces are the `adaptedDaySlots` expansion and the step-list check in two actions.
- **Old clients:** decision 1.
- **Picked placement exercises read `placementResults`,** including retests and added-type rows (the newest row with that field). A retest therefore updates a picked exercise's basis, but only for a slot with no history (AC23).
- **Per-side tests store one number per side** (the weaker side), like per-side targets.
- **Per-slot history:** an exercise test from `/exercises` affects only slots with no history. Picking an exercise again that already has history continues from that history (AC16 over AC17).
- **The empty-day added slot for a picked type** is expanded like any other slot. Its picked positions are the same as on a catalog day, so its history is shared by (program, day, exercise). That is what AC16 asks.
- **The workout-length estimate counts the slots in the workout as planned,** after the bar check, including finishers.
- **Progress charts are per chain,** so two picks in one chain (Knee and Diamond Push-up) share one chart with the best set of either. This matches today's per-chain rule, and I'll add it to the known limitations.
- The Hebrew copy is drafted by me in the style of `he.ts`. Please review the strings in the diff (spec open question 3).
