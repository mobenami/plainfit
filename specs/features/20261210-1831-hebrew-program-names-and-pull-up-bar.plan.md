# Plan: Hebrew program names and a pull-up bar option

Spec: `specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md`

## Approach

**Hebrew names.** A text change in `src/i18n/catalog/he.ts` plus the tests that assert the old text.

**Pull-up bar.** The model is general but small:

1. **Catalog.** `exercises` gets a nullable `equipment` column (`'pull_up_bar'` or null). The three new Pull exercises (levels 6–8) are seeded with `equipment = 'pull_up_bar'`. An invariant, tested in the seed tests and pgTAP, says equipment levels sit at the top of their chain, above every level that needs none. So "the levels I can do" is always levels 1..n.
2. **User setting.** The selection row that already holds exercise types gets `equipment: Equipment[]`. A missing value means `[]`. The setting syncs on the same row and the same `user_exercise_types` table, in a new `equipment text[]` column, so AC17's "syncs with the exercise types, later change wins" comes for free. Per-row LWW applies to the whole selection, the same as types today. `text[]` instead of a boolean costs nothing and leaves room for more equipment without another migration. The UI exposes only the bar.
3. **Domain: shown level.** The stored chain level never changes because of equipment. A new pure helper `shownLevel(catalog, chain, level, equipment)` returns the highest level ≤ the stored level whose exercise the user can do. `availableTopLevel(catalog, chain, equipment)` returns that chain's top. Everything that resolves a level to an exercise uses the shown level: home's day list, the workout plan, the end-of-session level-up check. Then:
   - AC10 and AC12 (unchecked, level 5 is the top → +1 set) follow from `availableTopLevel`.
   - The AC12 drop to 4 follows from the existing rules, which already step down from the exercise in the plan (`switchToEasier`, `endOfSessionChanges`). Neither needs a change for that.
4. **AC13 (variant restarts at target_min after a toggle): tied to the toggle, stored on the selection.** The selection row gets `equipmentChangedAt` (ISO time or null). `saveExerciseTypes` and `saveOnboarding` set it only when `equipment` actually differs from what was saved. Counting history for a slot then starts at:
   - `max(level.updatedAt, equipmentChangedAt)` when the chain's stored-level exercise needs equipment (`exerciseAt(chain, level).equipment !== null`, so Pull at 6–8);
   - otherwise `level.updatedAt`, as today.

   This is exact with one kind of equipment. If the stored level needs the bar and hasn't changed since the toggle, the toggle flipped the shown exercise, so the restart is right. If the level changed after the toggle, `level.updatedAt` is later and wins. Toggling at Pull 1–5 never restarts anything.

   The rule works with no workout between the toggles and on both days, because the cutoff is per chain, not per day. `startSession` computes the cutoff (it already reads the selection), and `lastSlotSession` keeps its signature with this `since` value.

   **No level row is written** by a toggle. A settings change therefore can't overwrite a level change made offline on another device, and the selection stays its own sync record (`account-and-sync.md`). `level_updated_at` keeps its meaning.

   The cutoff also feeds `placementValueFor`'s basis check. Pull has no placement rule, so that check is unaffected.
5. **AC14: the end of a session uses the equipment it started with.** Each plan entry gets an optional `topLevel`: the chain's available top level at session start. `planSession` writes it. `endOfSessionChanges` decides level-up versus extra set from `entry.topLevel`, without reading the current setting. A legacy plan without the field uses `availableTopLevel(catalog, chain, [])`. That's correct because those sessions predate the bar, and it keeps old Pull-at-5 plans from levelling into a bar exercise. This fixes both failure cases:
   - stored 7, unchecked at start, checked mid-workout, level 5 maxed → +1 set, and the level stays 7;
   - checked at start, unchecked mid-workout, level 5 maxed → level up to 6, as planned.

   `endSession` reads no new table, so `END_TABLES`, `rateAndEnd`, `skipAndEnd` and the sync engine's `endSession` call are unchanged. `plan` is `jsonb`, and `rowMapping` passes entries through with only `position` and `target` checked. So the field syncs with no migration, and older clients keep it as they copy the plan.

**Tradeoff to note:** an older cached app version that receives a synced Pull level 6–8 will throw `No exercise for chain pull at level 6` until it reloads to the new build. The spec accepts this (Out of scope, like exercise types). An old client that upserts the selection sends only `types`. On conflict PostgREST updates only the sent columns, so it doesn't wipe `equipment`.

## Coverage

| Spec item | Change |
|---|---|
| AC1 | `he.ts` program names → "כל הגוף …"; update `catalog.test.ts`, `HomeScreen.test.tsx` assertions |
| AC2 | English untouched (seed names unchanged); existing catalog test |
| AC3 | Seed: 3 rows with `equipment`; `he.ts` names + cues; cues in English in seed; figures in `exerciseFigures/pull.ts` |
| AC4 | `equipment` column + `shownLevel` / `availableTopLevel` in `src/domain/equipment.ts`; top-of-chain invariant tests |
| AC5 | `ExerciseTypesScreen`: `h2` "Equipment", line, `Checkbox` "Pull-up bar"; `en.ts`/`he.ts` messages |
| AC6 | Missing row / missing `equipment` → `[]` (`selectionIn`); draft default `[]` on onboarding; "Start placement test" resets draft |
| AC7 | Validity still `isValidSelection(types)` only; `tests` unaffected by equipment; bar allowed with Pull unchecked |
| AC8 | `saveExerciseTypes({ types, equipment, ... })` writes both in the existing transaction; existing error path |
| AC9, AC10, AC11 | `planSession` / `endOfSessionChanges` take `equipment`; use `shownLevel` and `availableTopLevel` |
| AC12 | `shownLevel` in plan, home, placement result and retest result (`dayExercises` takes `equipment`, required); stored level untouched; drop from shown level (existing code); recheck → target_min via the toggle cutoff (Approach 4) |
| AC13 | Selection `equipmentChangedAt`; `startSession` cutoff `max(level.updatedAt, equipmentChangedAt)` for a chain whose stored-level exercise needs equipment (Approach 4) |
| AC14 | Plan fixed at start (existing); plan entries carry `topLevel` and the end check uses it (Approach 5) |
| AC15 | History reads stored sets and slugs; no change. The chart is per chain, so bar exercises show there |
| AC16 | All local; no network in the path |
| AC17, AC18 | Migration column + RLS already owner-only; `rowMapping`, `syncRepository` carry `equipment`; pgTAP |
| UI labels | `en.ts` / `he.ts` `exerciseTypesScreen.equipmentHeading`, `equipmentLine`, `equipment.pull_up_bar` |
| Assumed test data | No app change; the seeded-state E2E uses existing Dexie tables plus the `equipment` field |

## Files to change

**Database**
- `supabase/migrations/<new>_pull_up_bar.sql` (via `npm run db:new pull_up_bar`): the `exercises.equipment` and `user_exercise_types.equipment` columns.
- `supabase/seed.sql`: a second `insert into exercises (…, equipment)` for the three bar exercises, plus a header note on equipment.
- `supabase/tests/catalog.test.sql`: equipment values are known; equipment levels are above every no-equipment level in their chain.
- `supabase/tests/user_data.test.sql`: A writes and reads own `equipment`; an unknown equipment value is rejected. Cross-user and anon cases already cover the table.

**Catalog data**
- `src/data/catalog/types.ts`: `Equipment = 'pull_up_bar'`; `Exercise.equipment: Equipment | null`.
- `src/data/catalog/parseSeed.ts`: read `equipment` (a missing column = null; values checked with `oneOf`).
- `src/data/catalog/catalog.json`: regenerated.

**Domain**
- `src/domain/equipment.ts` (new): `EQUIPMENT` list, `isEquipment`, `normalizeEquipment`, `canDo(exercise, equipment)`, `shownLevel`, `availableTopLevel`.
- `src/domain/workout.ts`: `SessionPlanEntry.topLevel?: number` (the available top at start; Approach 5).
- `src/domain/progression.ts`: `planSession` options gain `equipment`; it resolves exercises by shown level, prescribes with `availableTopLevel` and writes `topLevel` into each entry. `endOfSessionChanges` uses `entry.topLevel ?? availableTopLevel(catalog, chain, [])` and takes no equipment.
- `src/domain/equipment.ts` also gets `historySince(catalog, chain, level, levelUpdatedAt, equipmentChangedAt)`: the counting-history cutoff (Approach 4).
- `src/domain/program.ts`: `dayExercises(..., types, equipment)` resolves by shown level.

**Data**
- `src/data/db.ts`: `UserExerciseTypesRow.equipment?: Equipment[]` and `equipmentChangedAt?: string | null` (unindexed; no new version, see Migrations).
- `src/data/exerciseTypesRepository.ts`: `selectionIn` returns `{ types, equipment }` (or a sibling `equipmentIn`). `saveExerciseTypes` takes and writes `equipment`. It sets `equipmentChangedAt = now` only when `equipment` differs from the saved value, else keeps the old value. It writes no level rows (Approach 4). `getExerciseTypes` follows.
- `src/data/onboardingRepository.ts`: `saveOnboarding` takes `equipment`. It writes the row when types aren't all, or equipment isn't empty, or a row exists. `SavedProgram.equipment`.
- `src/data/workoutRepository.ts`: `startSession` reads the selection's `equipment` and `equipmentChangedAt` (the table is already in its transaction). It resolves the shown exercise and the `historySince` cutoff for `lastSlotSession` and `placementValueFor`, and passes `equipment` to `planSession`. `endSession` is unchanged apart from the domain using `entry.topLevel`.
- `src/data/syncRepository.ts`: the outgoing record and incoming apply carry `equipment` and `equipmentChangedAt`.

**Sync**
- `src/sync/rowMapping.ts`: `equipment` to and from the server, validated (`equipmentOf`: array of known ids; null or missing → `[]`). `equipment_changed_at` ↔ `equipmentChangedAt` (null allowed). The plan entry check also accepts `topLevel` only as undefined or a number.

**App / UI**
- `src/app/parsePlacementForm.ts`: `SELECTION_FIELDS.equipment`, required like `types`. Missing or unknown → invalid form, so a stray form can never silently uncheck the bar. Every form, the retest's included, renders `PlacementForm`, which always sends it.
- `src/app/useOnboardingDraft.ts`, `OnboardingLayout.tsx`, `ExercisesLayout.tsx`: draft and context `equipment` (default `[]`, or the saved value on `/exercises`).
- `src/app/exercisesRoute.ts`: loader returns `equipment`; action passes it.
- `src/app/loaders.ts`: onboarding action passes `form.equipment`; home and result loaders pass `saved.equipment` to `dayExercises`.
- `src/app/retestRoute.ts`: `retestResultLoader` passes `saved.equipment` to `dayExercises`. `retestLoader` (`RetestData`) adds `equipment`.
- `src/app/RetestLayout.tsx`: passes `defaultEquipment` from `RetestData` to `OnboardingLayout`, so the retest steps' `PlacementForm` sends it (`saveRetest` ignores it). `OnboardingLayout` takes `defaultEquipment` (default `[]`).
- `src/screens/placement/PlacementForm.tsx`: a hidden `equipment` field (required prop).
- `src/screens/ExerciseTypesScreen.tsx` (+ `.module.css` if a section gap is needed, using existing tokens): the Equipment section and state.
- `src/screens/PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`: pass `equipment` from context to `PlacementForm`.
- `src/i18n/en.ts`, `src/i18n/he.ts`: the new labels; an `equipment` record keyed by `Equipment`.
- `src/i18n/catalog/he.ts`: program renames; the 3 exercise names and cues.
- `src/components/exerciseFigures/pull.ts`: poses for the 3 exercises with a bar prop.

**Docs and rules**
- `SPEC.md`: a short "Pull-up bar" subsection under "Exercise types" (spec open question 5). Add `topLevel` to the `workout_sessions.plan` field list and the bar setting to the selection line in Data. Extend the "Variant change" rule: a bar toggle that changes the shown exercise also restarts the slot at target_min. `docs/` is left to the post-commit hook.

## Migrations

**Supabase** `<timestamp>_pull_up_bar.sql`:
```sql
alter table exercises add column equipment text check (equipment in ('pull_up_bar'));
alter table user_exercise_types add column equipment text[] not null default '{}'
  check (equipment <@ array['pull_up_bar']);
alter table user_exercise_types add column equipment_changed_at timestamptz;
```
- RLS: no change. Both tables keep their policies: catalog read-only for clients, `user_exercise_types` owner-only. Grants are table-level, so the new columns are covered.
- Rollback (in the file's comment): first clamp synced levels the old build can't show, `update user_chain_levels set level = 5, modified_at = now() where chain = 'pull' and level > 5;`. Then `alter table user_exercise_types drop column equipment_changed_at, drop column equipment; delete from exercises where equipment is not null; alter table exercises drop column equipment;`. Also roll back the client: an app build without the bar exercises throws on a local Pull level above 5.

**Dexie:** none. `equipment` is an unindexed optional field on the existing `userExerciseTypes` row, and the store's schema string (`'key'`) is unchanged. A missing field reads as `[]`, so existing rows need no upgrade and nothing is queued. This follows the precedent of `retestDismissedAt` and `addedType`, which were added the same way.

## Tests to add

**Unit (Vitest)**
- `src/domain/equipment.test.ts` (new), table cases:
  - `shownLevel`: Pull 3/5/6/8 with and without the bar; a chain with no equipment levels; a chain without the exercise → throws.
  - `availableTopLevel`: pull with the bar 8, without it 5; push unchanged.
  - `normalizeEquipment` drops duplicates and keeps order. (AC4, AC10, AC12)
- `src/domain/progression.test.ts`, added rows:
  - `planSession` at stored 7 without the bar → `table_inverted_row`.
  - `planSession` writes `topLevel` 8 with the bar, 5 without.
  - At level 5 without the bar, maxed → +1 set (AC10). With the bar → `endOfSessionChanges` `up` to `scapular_pull_up` (AC9).
  - An entry with `topLevel` 5 maxed at level 5 → `extra-set` even though the chain goes to 8. An entry with `topLevel` 8 maxed at 5 → `up` (AC14).
  - A legacy entry without `topLevel` at Pull 5 → `extra-set` (no bar assumed).
  - Level 8 maxed → `extra-set` (AC11).
  - Missed by 3 at target_min on level 6 → `down` to 5 (AC11).
  - At stored 7 without the bar on shown 5, drop → level 4 (AC12).
- `src/domain/program.test.ts`: `dayExercises` shows level 5 for stored 7 without the bar, level 7 with it (AC12).
- `src/domain/equipment.test.ts`: `historySince` table:
  - Pull 7, toggled after the level change → toggle time;
  - Pull 7, level changed after the toggle → level time;
  - Pull 5 or 3, toggled → level time;
  - no toggle (null) → level time;
  - another chain → level time.
- `src/domain/history.test.ts`: pass the new required `equipment` argument to `dayExercises` (signature change only).
- `src/data/catalog/parseSeed.test.ts`: the `equipment` column parses, missing = null, unknown → throws.
- `src/data/catalog/catalog.test.ts`:
  - pull levels 1–8 with equipment only on 6–8;
  - the equipment-at-top invariant for every chain;
  - Hebrew `beginner_3x` = "כל הגוף למתחילים" (AC1, AC3, AC4).
- `src/i18n/catalog.test.ts`: the existing slug-coverage test covers the 3 new Hebrew entries; update the program-name assertion.
- `src/app/parsePlacementForm.test.ts`: `equipment` parsed; `""` → `[]`; missing → null; unknown id → null.
- `src/i18n/messages.test.ts`: exact spec strings "Equipment" / "ציוד", "Check what you have at home." / "סמן מה יש לך בבית.", "Pull-up bar" / "מוט מתח".
- `src/sync/rowMapping.test.ts`: `equipment` and `equipment_changed_at` round trip; null or missing equipment → `[]`; unknown → throws; plan entry with a non-number `topLevel` → throws.
- `src/screens/ExerciseTypesScreen.test.tsx`:
  - heading, line and checkbox render, unchecked by default (AC5, AC6);
  - only the bar checked → the alert (AC7);
  - checking the bar keeps "Save" (no test step) (AC7, AC8).
- `src/components/exerciseFigures/exerciseFigures.test.ts`: existing tests cover the new slugs (each drawn, all different).
- `src/screens/HomeScreen.test.tsx`: update the Hebrew program name assertions (AC1).

**Integration (Vitest + fake-indexeddb, real Dexie)**
- `src/data/exerciseTypesRepository.test.ts`: save with the bar persists `equipment` and survives a fresh db instance; changing only equipment saves and queues one outbox entry; an old row without `equipment` reads `[]` (AC6, AC8, AC16).
- `src/data/onboardingRepository.test.ts`: all types plus the bar writes a row; all types and no bar writes none (AC6).
- `src/data/workoutRepository.test.ts`:
  - stored 7 without the bar → plan `table_inverted_row` at target_min (AC12).
  - Toggle cutoff (AC12, AC13). Start from an ended Negative Pull-up session on Day A, then:
    - uncheck and check again with **no workout in between** → the next Day A plan is `negative_pull_up` at target_min;
    - across days: Day A on Negative, uncheck, Day B on Table Inverted Row, check again → Day A at target_min;
    - no level row is written by a toggle (level 7 and its `updatedAt` unchanged; nothing queued for `userChainLevels`);
    - toggling at Pull level 3 doesn't restart a Pull slot's target;
    - saving with unchanged equipment keeps the old `equipmentChangedAt`.
  - Bar checked at 5, ended session 12×4 → level 6 (AC9).
  - Not checked → +1 set and level stays (AC10).
  - "Too hard" on shown 5 at stored 7 → level 4 (AC12).
  - Toggling mid-workout doesn't change the active plan (AC14).
  - End after a mid-workout toggle (AC14):
    - stored 7, unchecked at start, checked mid-workout, 12×4 at level 5 → +1 set, level stays 7;
    - checked at start, unchecked mid-workout, level 5 maxed → level 6;
    - same through `rateAndEnd` (the nested transaction).
- `src/data/syncRepository.test.ts`: the outgoing selection record includes `equipment`; an incoming row with equipment applies; a later pending local change wins (AC17).

**Database (pgTAP)**
- `catalog.test.sql`: equipment values known; equipment levels at the chain top.
- `user_data.test.sql`: owner writes and reads `equipment`; an unknown value is rejected. The existing cross-user and anon assertions cover the table (AC18).

E2E belongs to `/qa`.

## Risks and assumptions
- **Assumption:** the cues proposed in the spec and the stick-figure drawings (spec open questions 1–2) go in as written. I'll draw a hanging figure with a horizontal bar prop. Advanced users start at 5 and the section always shows (open questions 3–4, defaults).
- **The toggle cutoff lives on the selection row** (Approach 4). A selection sync carries `equipment` and `equipmentChangedAt` together, so LWW never pairs one device's equipment with another's cutoff. The rule is exact while there is one equipment kind. With more kinds it would need a per-equipment cutoff, which is out of scope.
- **Extra set lost on checking the bar** (not covered by the spec): after AC10 the slot is at level 5 with 5 sets, and the bar is unchecked. Checking it makes the next plan's `topLevel` 8. Nothing restarts the history (level 5 needs no equipment), but `prescribeSlot`'s `max` branch sees level 5 < top 8 and assumes a level-up followed, so it returns target_min with `slot.sets`. The level stays 5, and the user must max out level 5 again to reach the bar. This matches the existing `max`-below-top rule. A one-line note for `/product` if it matters.
- **Plan entry gains a field** (`topLevel`). It's optional and jsonb, so legacy rows are handled by the fallback. Older clients copy it through untouched.
- **Production catalog tables:** the app reads the bundled JSON, and user tables don't reference `exercises`. So a production database without the new seed rows doesn't break sync. The migration adds only the column.
- **Old cached clients** may throw on synced levels 6–8 until they reload. The spec accepts this.
- Spec says "drawing like the other exercises". Pose tuning is visual and is checked by eye with `npm run dev`, not by tests beyond "drawn and distinct".
