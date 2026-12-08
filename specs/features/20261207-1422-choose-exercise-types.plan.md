# Plan: choose exercise types

Spec: `specs/features/20261207-1422-choose-exercise-types.md`.

## Approach

One new pure module, `src/domain/exerciseTypes.ts`, holds the rules: the ten types, a valid selection, the adapted day (dropped and added slots), resolving a slot by position, and the levels a selection needs. Everything that today reads catalog slots directly reads the adapted slots instead: home, result screens, workout start and end, "Too hard / pain", and assignment and retest.

Key decisions for the reviewer:

1. **The selection is stored in its own synced table** (decided 2026-12-07). The program row would have been overwritten by any device that ended a workout offline (plan review, issue 4).
   - **Local:** a Dexie store `userExerciseTypes` (version 4) with one row, keyed `'selection'`: `{ key: 'selection', types: ExerciseType[] }`.
   - **Server:** table `user_exercise_types`, one row per user, keyed by `user_id`, with the standard sync columns.
   - **No row means all ten types,** so existing users, accounts and devices need no data migration (AC28). Onboarding through "Start placement test" writes no row; choosing types writes one.
   - **Sync** treats it like the program: one record per user under a constant key (`SELECTION_KEY`), collapsed outbox entries, the later change wins per row. Only a selection change touches this row, so a workout end can't undo it and a selection change can't reset the next workout (AC29).
   - **First sign-in merge:** if the account has a program, the account's selection wins. The local selection row and its pending change are dropped together with the local program and levels, and the account's row (or no row = all) applies. If the account has no program, the device's selection uploads with the rest (AC29; account-and-sync merge rule).
   - **The selection row is never deleted, only replaced.** A fresh onboarding on the default path with an earlier selection row puts `ALL_TYPES` instead of deleting it. Sign-out and the merge clear it through the untracked connection, which queues nothing. So, like the program, a missing local row is never pushed: `getPendingChanges` sends nothing for it. A pulled tombstone is ignored, as for the program. No tombstone mapping is needed for this table.
2. **Added slots get a fixed, chain-specific position:** `100 + the type's index` (Push = 100 … Side plank = 108). It never clashes with catalog positions (1–8), and it depends only on program, day and chain, so:
   - its history (program, day, position) continues across selection changes (AC14);
   - `slotFor(program, day, position)` can rebuild an added slot without knowing the current selection, so a workout in progress still ends correctly after the selection changes (AC21).
3. **Workout order is the plan's array order, not position order.** An added slot (position 100+) must come before the finisher (position 6–8), so sorting by position would be wrong. `planSession` keeps the order of the adapted slots it is given. The player (`currentStep`, `isLastSlot`, `WorkoutScreen`), the summary lines (`summaryLines`, used by the summary, home's "Last workout" and `/history/<id>`), and `endOfSessionChanges` / `endSession` all follow the array order instead of sorting by `position`. After this change `byPosition` in `workout.ts` has no users and is removed. Saved plans were stored in position order, so their array order is the same and existing sessions behave as before.
4. **Placement results become partial.** `pushUpsMax`, `squats60s` and `plankSec` are `number | null`, null meaning not tested. Server: a migration replaces the "all three not null" check with "at least one not null". No Dexie version is needed: the fields aren't indexed, as with `retest` in M4.
5. **A test taken for a newly added type (AC17) is marked `addedType: true`** (column `added_type boolean not null default false`). It is never the "current" onboarding test (`currentPlacement`), never the "New" tag basis (`firstPlacementFor`), and never re-run through assignment. It does serve as a chain's 65% basis, because the level's `updatedAt` equals its `takenAt`, which `placementValueFor` already uses. It also serves as a retest's "(was n)" (AC25).
6. **Retest "(was n)" becomes per test:** the latest earlier non-null value of that test across all placement rows, by `takenAt`. Previously it was the whole current-program test. With one device's data this is the same; after a merge it may now take a value from another device's test. The spec (AC25) asks for exactly this.
7. **The placement step screens become sequence-driven.** The in-memory draft gets `types`, `tests` (the ordered test steps to run) and `viaSelection` (the user came through the exercises screen).
   - When the draft has no `tests`, each layout supplies a default:
     - onboarding: all three tests and all types, so "Start placement test", and a reload on push-ups, behave exactly as today (spec AC1, AC6);
     - `/exercises`: none, so a reload on a step returns to `/exercises`;
     - retest: the saved selection's tests, from its loader.
   - The first step's Back goes to `/onboarding/exercises` when `viaSelection`, else to the layout's default Back target (`/onboarding`, `/retest` or `/exercises`) (AC5).
   - "Start placement test" resets the draft to all types, the three tests and `viaSelection: false` before opening push-ups. Otherwise a selection made and then abandoned by going Back would leak into the default path (AC1, AC5, AC6).
   - Any step can be the last one, so every step route that can submit gets the route's action. For the retest, every step route also gets `retestStepShouldRevalidate` (today's `retestPlankShouldRevalidate`, generalized). The "blocked" alert ("Finish or end your workout first. Then you can retake the test.") moves into the shared submit area, so a blocked save from push-ups or squats shows it as plank does today. Each step computes its next step, its Back target and whether it is last from `tests`. The last step (or the exercises screen when there are no tests) submits a shared hidden-field form. The route action is attached to every route that can be last. The same screens serve `/onboarding`, `/retest` and the new `/exercises`, with props for the base path, the first step's Back target, the submit label and the save-error message.

**Deviation from `CLAUDE.md`: one, in an existing Dexie version.** The version 3 upgrade loops over the shared `SYNCED_TABLES`. Once the new table is in that list, a version 2 database upgrading straight to 4 runs the version 3 upgrade against the version 3 schema, which has no `userExerciseTypes` store. Dexie then throws and the database never opens. Milestone 5 hasn't shipped, so every production user takes exactly that path.
- **Fix:** the version 3 upgrade loops over a frozen constant, `V3_SYNCED_TABLES`, holding the original five tables, instead of the shared list. Its behavior is unchanged for every database it already ran on; only the list it reads is pinned.
- This edits code inside an existing version, which `CLAUDE.md` forbids. No schema change is involved, and the alternative is a database that can't open. I need your OK on this deviation.

Not a deviation: the design brief has no checkbox component, so I add `Checkbox` to `src/components/`. The design brief has no checkbox component, so I add `Checkbox` to `src/components/`. The brief is human-owned, so I won't edit it; you may want to add the component to it.

## Coverage

| Spec item | Change |
|---|---|
| AC1 intro unchanged: "Start placement test" → push-ups with all types; link "Choose exercise types"; ten checkboxes, all checked, in order | `OnboardingIntroScreen` adds the link only; onboarding layout default draft (all types, three tests); `ExerciseTypesScreen` (mode `onboarding`), `EXERCISE_TYPES` |
| AC2 validation and alert | `isValidSelection`; `ExerciseTypesScreen` shows the alert on the primary tap and hides it once valid |
| AC3 checked tested types only, in order | `testsFor(types)`; draft `tests`; step screens use `nextStep` from `tests` |
| AC4 "Next" vs "See my program"; submit from the exercises screen with no tests | step screens' `isLast`; `ExerciseTypesScreen` submits `PlacementForm` when `tests` is empty |
| AC5 Back targets | first step: `/onboarding/exercises` if `draft.viaSelection`, else the layout's default (`/onboarding`); later steps: previous step from `tests` |
| AC6 no selection = all types; push-ups reload stays as today; squats and plank need earlier answers; unchecked step redirects | layout default `tests`; step guard: the step is in the effective `tests` and the earlier tests have values, else `Navigate` to `basePath` |
| AC7 program level on tests taken | `programLevelFor` with nullable results; table tests |
| AC8 starting levels; unselected chains get no level | `assignProgram(results, catalog, types)` over `programChains(adapted)`; added slot's `defaultLevel` from its source |
| AC9 result screen lists only tests taken; adapted days | `PlacementResultScreen` renders non-null results only; `resultLoader` passes types to `dayExercises` |
| AC10 drop unselected slots | `adaptedDaySlots` |
| AC11 add types to an empty day; copy rule | `adaptedDaySlots`, `addedSlot` (source: other day, then nearest program) |
| AC12 examples | `exerciseTypes.test.ts` table cases, one per example |
| AC13 home, start, player, summary, retest days use adapted workouts; deload, break, too-hard on added slots | `homeLoader`, `startSession`, `endSession`, `markTooHard` use `adaptedDaySlots` / `slotFor`; `planSession` order; `retestResultLoader` |
| AC14 added slot history continues | position `100 + type index`; `lastSlotSession` unchanged (matches on position) |
| AC15 "Exercises" link; `/exercises` screen | `HomeScreen` link; route `/exercises` with `exercisesLoader`; `ExerciseTypesScreen` (mode `settings`) |
| AC16 save without tests | `exercisesAction` → `saveExerciseTypes`; redirect `/` |
| AC17 tests for newly added tested types | `testsNeeded(types, levels)` in the loader; steps under `/exercises`; `saveExerciseTypes` stores an `addedType` placement row and that chain's level, and leaves the program alone |
| AC18 unchecking keeps level; re-checking restores it, no test | level rows are never deleted; `testsNeeded` skips chains with a level |
| AC19 untested type with no level gets its default level, only when it is in the workouts | `levelsForSelection` |
| AC20 save error, "Try again" | `exercisesAction` returns `{ error: 'save-failed' }`; screens show the AC20 message |
| AC21 save allowed during a workout; plan kept | no blocking check; the plan is fixed; `slotFor` resolves positions without the selection |
| AC22 charts and history keep unchecked types | no change (history reads sessions, not the selection); pinned by a `history.test.ts` case |
| AC23 retest tests only selected types; AC7 rule; levels for selected chains only | retest layout's draft `tests` from `retestLoader`; `applyRetest` takes `types` |
| AC24 retest copy by count | `retestTestsText(tests)`; `RetestIntroScreen`; `HomeScreen` prompt body from `testCount` |
| AC25 result lines; "(was n)" per test | `saveRetest` builds `previous` per test; `RetestResultScreen` renders non-null only |
| AC26 no tested types: no prompt, no history link, `/retest` → `/` | `homeLoader` (`retestDue` false), `historyLoader` `canRetest`, `retestLoader` redirect |
| AC27 persistence and offline | stored in Dexie; everything local |
| AC28 existing users = all types | no `userExerciseTypes` row reads as `ALL_TYPES` (`getExerciseTypes`) |
| AC29 sync; later change wins; merge like the program; no cross-account leak | new synced table `user_exercise_types` (RLS, grants, pgTAP); `SYNCED_TABLES`, `syncRepository` (single-row record, merge drop), `rowMapping`; the existing account guard and clear-on-sign-out cover the new table through `SYNCED_TABLES` |
| UI: routes table | `router.tsx`: `/onboarding/exercises`, `/exercises` (layout plus index and three steps), redirects in loaders and step guards |
| UI: intro text and button unchanged, plus the "Choose exercise types" link for everyone | `OnboardingIntroScreen` |
| UI: labels and messages | `ExerciseTypesScreen`, step screens (`submitLabel`, `saveErrorMessage`), `HomeScreen` "Exercises" |
| UI: onboarding save error on whichever screen submits | shared `PlacementForm` and alert in step screens and `ExerciseTypesScreen` |

## Files to change

**UI: screens and components**
- `src/components/Checkbox.tsx` (+ `.module.css`, test): a labelled native checkbox at least `--tap-target-min` tall.
- `src/screens/ExerciseTypesScreen.tsx` (+ `.module.css`): the shared selection screen; `mode: 'onboarding' | 'settings'` sets the heading, line, Back and primary label.
- `src/screens/placement/PlacementForm.tsx`: hidden fields (`type` × n, the tested values from the draft plus the current step) and the submit; shared by the last step and the exercises screen.
- `src/screens/placement/steps.ts`: `nextStepPath`, `previousStepPath`, `isLastStep` from `tests` (no React).
- `src/screens/placement/types.ts`: `PlacementStepProps` adds `firstBackTo`, `submitLabel`, `saveErrorMessage`.
- `PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`: guard, Back and next from `tests`; submit with `PlacementForm` when last; alerts as today plus the configurable save message.
- `OnboardingIntroScreen.tsx`: adds the link "Choose exercise types" → `/onboarding/exercises`; text and "Start placement test" → `/onboarding/push-ups` unchanged.
- `PlacementResultScreen.tsx`, `RetestResultScreen.tsx`: render only the tests taken; "(was n)" only when there is one.
- `RetestIntroScreen.tsx`: copy from `retestTestsText`; "Start retest" opens the first test.
- `HomeScreen.tsx`: "Exercises" link; prompt body by test count.
- `HistoryScreen.tsx`: hide "Retake placement test" when `canRetest` is false.
- `WorkoutScreen.tsx`: plan in array order; rest from `slotFor`.

**App: routes, loaders, actions**
- `src/app/router.tsx`: add `/onboarding/exercises`; actions on every onboarding step; `/exercises` layout (id `exercises`) with index and three steps; retest layout gets its tests from the loader.
- `src/app/OnboardingLayout.tsx`, `useOnboardingDraft.ts`: draft adds `types`, `tests`, `viaSelection`; layout props `defaultTests` and `defaultBackTo` (onboarding: all three and `/onboarding`; `/exercises`: none and `/exercises`; retest: from the loader and `/retest`).
- `src/app/parsePlacementForm.ts`: reads the `type` values and a `test` value per test step from the draft's `tests`. The form posts both, since `/exercises` tests can't be derived from `types` alone. It requires exactly those result fields and returns `{ types, tests, results }` with nullable results, or null when invalid. The repository re-checks `tests` against the stored levels.
- `src/app/loaders.ts`: `homeLoader` uses the adapted day and adds `testCount` and `retestDue` only with tests. The "New" tag's starting levels become `assignProgram(firstPlacement, catalog, types)`, with the current selection, so an added slot's chain has its starting (copied default) level and isn't tagged from the first workout (AC8; home-and-history step 1). `resultLoader` passes types; `onboardingAction` (renamed from `plankAction`) passes types to `assignProgram` and `saveOnboarding`.
- `src/app/exercisesRoute.ts` (new): `exercisesLoader` (redirects to `/onboarding` without a program; returns types and `chainsWithLevel`), `exercisesAction`.
- `src/app/retestRoute.ts`: `retestLoader` redirects to `/` with no tested types and returns `tests` and `testsText`; `retestAction` with partial results; `retestResultLoader` passes types.
- `src/app/historyRoute.ts`: `canRetest`.

**Domain**
- `src/domain/exerciseTypes.ts` (new): `EXERCISE_TYPES`, `ALL_TYPES`, `typeOfSlot`, `isValidSelection`, `testsFor`, `adaptedDaySlots`, `slotFor`, `programChains`, `testsNeeded`, `levelsForSelection`, `retestTestsText`.
- `src/domain/placement.ts`: nullable `PlacementResults`; `programLevelFor` on tests taken; `placementLevel` returns null for an untested chain; `assignProgram(results, catalog, types = ALL_TYPES)`; `currentPlacement` and `firstPlacementFor` skip `addedType` rows.
- `src/domain/program.ts`: `dayExercises(programSlug, levels, catalog, types = ALL_TYPES)` over adapted slots.
- `src/domain/retest.ts`: `applyRetest` takes `types`; candidates are selected chains only; `raised` is sorted by the adapted program's chain order (`programChains(programSlug, types)`), so a chain that exists only as an added slot isn't listed first. Adds `previousResults(rows, before)` (per-test latest).
- `src/domain/progression.ts`: `planSession` keeps input order; `endOfSessionChanges` walks plan order and finds slots by position in the given list.
- `src/domain/workout.ts`: `currentStep`, `isLastSlot` and `summaryLines` use array order.
- `src/domain/history.ts`: no change. The "New" tag's starting levels are computed in `homeLoader` (below).

**Data**
- `src/data/db.ts`:
  - `PlacementResultRow` fields `number | null`, always written, with `null` for an untested test so local rows equal pulled rows in `sameRow`; `addedType?: true`;
  - `RetestRecord.previous` nullable fields;
  - new `UserExerciseTypesRow` and store `userExerciseTypes` in **version 4**;
  - the version 3 upgrade reads `V3_SYNCED_TABLES` (the deviation above).
- `src/data/syncTracking.ts`: add `'userExerciseTypes'` to `SYNCED_TABLES`, so the middleware queues its writes and sign-out clears it.
- `src/data/onboardingRepository.ts`: `saveOnboarding` takes `types` and writes the selection row only when it isn't all types, in the same transaction. A fresh onboarding on the default path with an earlier selection row puts `ALL_TYPES` (never a delete; Approach 1). `getSavedProgram` returns `exerciseTypes` (no row → all) and nullable results.
- `src/data/exerciseTypesRepository.ts` (new): `saveExerciseTypes({ types, results, now })`, one transaction. It validates the selection and checks, against the levels read inside the transaction, that the submitted results are exactly `testsNeeded(types, levels)`. Otherwise it throws, so a stale form can't overwrite an existing level (AC18). It then adds the new levels, adds the `addedType` placement row if tests were taken, and puts the selection row. It never touches `userPrograms`. Also `getExerciseTypes()` (no row → `ALL_TYPES`).
- `src/data/retestRepository.ts`: `saveRetest` reads the selection in its transaction and uses `previousResults`. The program row write is unchanged, and still drops `retestDismissedAt` on a program change, as the flow documents.
- `src/data/workoutRepository.ts`: `startSession` uses `adaptedDaySlots`; `endSession` and `switchToEasier` use `slotFor`; `levelChanges` sorted by plan order. `PLACEMENT_FIELD`'s key type also omits `addedType`.
- `src/data/syncRepository.ts`:
  - `SyncRowByTable.userExerciseTypes = { types }`; `SELECTION_KEY`;
  - `getPendingChanges` collapses its entries into one record (as for the program; a missing row sends nothing). Its switch isn't exhaustive, so the dedicated test guards against entries being silently dropped and then cleared by `markPushed`;
  - `applyRecord` puts the single row with the pending-later-wins check and ignores a pulled tombstone (as for the program);
  - `applyRemote`'s `dropLocalProgram` also clears `userExerciseTypes` and its outbox entries;
  - `syncTables` includes it.
- `src/data/catalog/index.ts`: `daySlots` / `slotAt` stay for catalog-only callers (none left in the workout path).

**Sync**
- `src/sync/rowMapping.ts`:
  - `SERVER_TABLE` / `SERVER_KEY` entries for `user_exercise_types` (key `user_id`; local key `SELECTION_KEY`);
  - `localRow` / `toServer` for it, checking `types` is a non-empty array of known ids at the boundary;
  - `added_type` (a placement tombstone also sends `added_type: false`, because the upsert uses `defaultToNull` and the column is `not null`); nullable result columns (`optionalNum`).
- `src/sync/syncEngine.ts`: no change expected. Pull and push iterate `SYNCED_TABLES`, and `accountHasProgram` still decides the merge. I'll confirm while implementing.

**Database**
- `supabase/migrations/<ts>_exercise_types.sql` (new, via `npm run db:new exercise_types`).
- `supabase/seed.sql`: header comment on choosing the program (tests taken only). Comment only; `npm run catalog:generate` should leave `catalog.json` unchanged, and `catalog.test.ts` confirms it.

## Migrations

**Supabase `*_exercise_types.sql`:**
- `create table user_exercise_types`:
  - `user_id uuid primary key default auth.uid()`, with the foreign key named `user_exercise_types_owner_fkey`, `references auth.users (id) on delete cascade`;
  - `types text[]`, `modified_at timestamptz not null`, `server_updated_at timestamptz not null default now()`, `deleted boolean not null default false`;
  - `check (deleted or (types is not null and cardinality(types) > 0 and types <@ array['push','shoulder','squat','hinge','calves','pull','plank','core_front','side_plank','finishers']))`.
  - The "at least one non-finisher" rule is enforced in the client (domain), not the database.
  - The same triggers as the other user tables: `set_server_updated_at` before insert, `skip_stale_update` before update.
  - RLS enabled, with policies "own rows: select / insert / update" for `authenticated` on `user_id = (select auth.uid())` and no delete policy (soft delete), as in `*_user_data.sql`.
  - `revoke all … from anon, authenticated`; `grant select, insert, update … to authenticated`, as in `*_table_grants.sql`.
  - Account deletion cascades through the foreign key, so `delete_my_account()` needs no change.
- `alter table placement_results add column added_type boolean not null default false`.
- `alter table placement_results drop constraint placement_results_check` (the unnamed check from `*_user_data.sql`; Postgres names it `placement_results_check`, which I'll verify on the local DB before writing it), and add `check (deleted or (taken_at is not null and (push_ups_max is not null or squats_60s is not null or plank_sec is not null)))`.
- On `placement_results`, the existing policies and table grants cover the new column and check.
- Rollback (in a comment): `drop table user_exercise_types; alter table placement_results drop column added_type;` drop the new check and re-add the old one. Re-adding the old check fails while partial rows exist; the comment says to delete or fill them first.

**Dexie version 4:**
- `this.version(4).stores({ userExerciseTypes: 'key' }).upgrade(() => { /* comment: nothing to migrate */ })`. Nothing to migrate: the store starts empty, and no row means all types. Nothing is queued in the outbox either, since there is no row to queue.
- The version 3 upgrade switches to `V3_SYNCED_TABLES` (see the deviation in Approach).
- Roll back with a later version that sets the store to null; earlier data is untouched.
- The new `placementResults` fields stay optional and unindexed, so they need no version (the same precedent as `retest`).

## Tests to add

Unit (Vitest, next to the code):
- `src/domain/exerciseTypes.test.ts`:
  - `isValidSelection`: empty, Finishers only, one non-finisher (AC2).
  - `testsFor` order (AC3).
  - `adaptedDaySlots` table, with every AC12 example plus: everything but Push on Intermediate (AC10); Push only on Intermediate (B copies A); Shoulders only on Beginner (nearest program); Hips + Finishers on Advanced (finisher after the added slot); a full selection equal to the catalog; Finishers unselected removes them; positions `100 + index` (AC11, AC12, AC14).
  - `slotFor` for catalog and added positions, independent of the selection (AC21).
  - `programChains`.
  - `testsNeeded`: a new tested type without a level, a re-added type with a level (AC17, AC18).
  - `levelsForSelection`: an untested type in or out of the workouts; a tested type from a result (AC19).
  - `retestTestsText` for 1, 2 and 3 tests (AC24).
- `src/domain/placement.test.ts`: `programLevelFor`, one row per AC7 table row plus the boundary of each line with a single test; `placementLevel` null for an untested chain; `assignProgram` with a selection gives levels only for selected, adapted chains, with the added slot's default level (AC8); `currentPlacement` and `firstPlacementFor` skip `addedType` rows.
- `src/domain/program.test.ts`: `dayExercises` with a selection (AC9, AC13).
- `src/domain/retest.test.ts`: `applyRetest` with partial results and a selection (program up only, unselected chains untouched) (AC23); `previousResults` per test, including an added-type row and a never-taken test (AC25).
- `src/domain/progression.test.ts`: `planSession` keeps the input order, with an added slot before a finisher; `endOfSessionChanges` on a plan with an added slot (AC13).
- `src/domain/workout.test.ts`: `currentStep`, `isLastSlot` and `summaryLines` follow array order, with an added slot before a finisher (AC13).
- `src/domain/history.test.ts`: `progressSeries` still includes a chain that is no longer selected (no selection input; pins AC22).
- `src/domain/retest.test.ts` (also): `raised` order with an added-slot-only chain.
- `src/app/loaders` via `HomeScreen`/`router.test.tsx`: on Beginner with only Shoulders, Pike Push-up has no "New" tag before its first workout (AC8).
- `router.test.tsx` (also): after choosing types without Push and going Back to the intro, "Start placement test" runs push-ups → squats → plank (AC1, AC6). A blocked retest save on a push-ups-only retest shows the blocked alert (retest flow step 5).
- `exerciseTypesRepository.test.ts` (also): a stale submission whose tests don't match `testsNeeded` throws and writes nothing (AC18).
- `src/app/parsePlacementForm.test.ts`: types plus a subset of fields; a missing field for a listed test; an invalid selection (AC3, AC4).
- `src/screens/placement/steps.test.ts`: next, previous and last for each test subset; the first step's Back with and without `viaSelection` (AC3–AC5).
- `OnboardingIntroScreen.test.tsx`: the link is shown to guests and signed-in users, and "Start placement test" still opens push-ups (AC1).
- Component: `Checkbox.test.tsx`; `ExerciseTypesScreen.test.tsx` (all checked, alert and recovery, "Next" vs "See my program" vs "Save", Back) (AC1, AC2, AC4, AC15, AC17, AC20); changes to `PushUpsScreen`, `SquatsScreen`, `PlankScreen`, `PlacementResultScreen`, `RetestResultScreen`, `RetestIntroScreen`, `HomeScreen`, `HistoryScreen` tests for the new behavior only (AC5, AC6, AC9, AC24–AC26).
- `src/app/router.test.tsx`: new routes and redirects (`/onboarding/exercises` with a program; a step for an unchecked type; `/exercises` without a program; `/exercises/<step>` without a selection in memory; `/retest` with no tested types) the onboarding flow with only Pull; the default flow without the link saves all types and all three results; a reload on push-ups after choosing types continues with all three tests (AC1, AC6, AC26).

Integration (Vitest + fake-indexeddb, real Dexie repositories):
- `exerciseTypesRepository.test.ts`: save without tests (survives reopening the DB; program, next day and levels unchanged) (AC16, AC27); with a test (an `addedType` row, the chain's level and its 65% target at the next start) (AC17); re-adding keeps the level (AC18); a failure writes nothing (AC20); the write is queued in the outbox (AC29).
- `onboardingRepository.test.ts`: saves the types and partial results; all types writes no selection row; a fresh onboarding clears an earlier one; no row reads as all (AC28).
- `syncTracking.test.ts`, next to the existing "the version 3 upgrade queues every existing row" test, which must keep passing unchanged:
  - a version 2 database with a program, levels, a session and sets upgrades straight to 4. It opens, keeps its data, and queues the original five tables' rows. There is no selection row and no outbox entry for it (AC28);
  - a version 3 database upgrades to 4 with its data and outbox intact (AC28).
- `syncRepository.test.ts`:
  - the selection's outbox entries collapse into one `SELECTION_KEY` record;
  - a pulled selection applies unless a later local change is pending; a pulled tombstone is ignored;
  - a fresh default onboarding over an earlier selection queues an `ALL_TYPES` record, not a delete;
  - `dropLocalProgram` clears the local selection and its pending change;
  - `clearAccountData` clears it (AC29).
- `syncTracking.test.ts`: a write to `userExerciseTypes` is queued (AC29).
- `workoutRepository.test.ts`: start with an adapted day (the added slot's target, order before the finisher); end of a session whose plan has an added slot after the selection changed (AC13, AC14, AC21).
- `retestRepository.test.ts`: partial retest with a selection; `previous` per test; a program change leaves the selection row untouched (AC23, AC25).
- `src/sync/rowMapping.test.ts`: `user_exercise_types` round-trip; a malformed `types` rejected; `added_type`, including `false` on a placement tombstone; null results (AC29).
- `src/sync/syncEngine.test.ts` (fake server):
  - two devices: device B ends a workout offline after device A changed the selection; after both sync, A's selection survives and B's next day survives (the review's scenario; AC29);
  - first sign-in onto an account with a program and a selection: the account's selection wins;
  - onto an account without a program: the device's selection uploads (AC29).

Database (pgTAP, `supabase/tests/user_data.test.sql`; update `select plan(69)` to the new count):
- `user_exercise_types`:
  - A can insert, read and update their own row;
  - B can't read, update or insert a row as A;
  - `anon` gets nothing and can't write;
  - delete is refused (no policy);
  - an unknown type or an empty array is rejected;
  - a stale update (older `modified_at`) is skipped;
  - account deletion cascades: `user_exercise_types` joins the "all of A's rows are gone" sum.
- Add `user_exercise_types` to the "RLS enabled on all user tables" list.
- `placement_results`: a row with one test is accepted, with none it is rejected; `added_type` defaults to false.
- `supabase/tests/table_grants.test.sql`: add `user_exercise_types` to its table lists (`select`/`insert`/`update` for `authenticated` only) and update its plan count.

E2E: not here (`/qa`).

## Risks and assumptions

- **Old app versions:** an older client breaks on new data in two ways:
  - it fails its pull at `num()` on a partial placement row;
  - it throws on a session whose plan has positions 100+: `slotAt` / `daySlots` in its player and `endSession`, including when sync ends a second in-progress workout with `endSession` ("No slot at position 10x"). The PWA updates itself on the next load (`autoUpdate`), and the server migration ships with this client, so the window is one load. Acceptable for v1.
- **The new synced table** adds a fifth sync pattern case (a single row per user, like the program). The most likely bugs are in the merge (`dropLocalProgram`) and the collapsed outbox record; both have dedicated tests above.
- **Old app versions and the new table:** an older client doesn't know `user_exercise_types`, so it ignores it. It shows the full program until it updates (one load).
- **The plan order change** touches the player's core loop. Mitigation: saved plans are already in position order, and the existing player tests keep passing unchanged.
- **The constraint name** `placement_results_check` is assumed; I'll verify it before writing the migration.
- **Progression is unchanged** (confirmed 2026-12-07). Every slot's reps or seconds target, added slots included, follows today's rules: 65% start, +1 or +2, level up at `target_max`, missed-by rules, 7-day break and deload. No progression rule changes. Only the slot list and its order are new.
- **Added-slot copies keep their source's set count** (e.g. Beginner Shoulders gets Intermediate's 3 sets), as the spec says.
- **The "New" tag basis** for a chain first added after onboarding has no starting level, so that chain shows "New" until a set is logged. This matches the existing rule for a chain with no starting level.
- **Spec open questions 1–4** are implemented with their suggested defaults (3: the selection is lost on a push-ups reload, and the flow continues with all types).
