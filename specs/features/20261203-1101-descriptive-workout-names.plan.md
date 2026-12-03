# Plan: descriptive workout names

Spec: [20261203-1101-descriptive-workout-names.md](20261203-1101-descriptive-workout-names.md)

## Approach

The names live in the catalog, so the change is mostly data:
1. Edit the six `program_days.name` values in `supabase/seed.sql`, then regenerate `src/data/catalog/catalog.json` with `npm run catalog:generate`. Saved user data holds only the program slug and day code, never the day name, so existing users see the new names after the app updates (AC7). The catalog ships in the precached bundle, so the names work offline (AC8).
2. Build the label "Workout <code>: <name>" in one pure function, `workoutLabel(dayCode, dayName)` in `src/domain/program.ts`. `dayExercises` returns it as `label` on each `DayPlan`, and `homeLoader` uses it for the next workout. Screens don't assemble the string themselves, so the result screen and home can't drift apart.
3. The result screen renders `day.label` as each list's heading, and the alternation line between the results and the lists.

**Tradeoff for the reviewer:**
- **Seed edit, not a migration.** `program_days.name` is data, and `CLAUDE.md` puts catalog data in `supabase/seed.sql`. The schema doesn't change, so there's no migration. Local Supabase picks the names up with `npm run db:reset`. No hosted database exists yet (milestone 5).

**Branch (needs your call).** PR #2 (`feature/m2-onboarding`) is open and not merged. I suggest a new branch, `feature/workout-names`, from `feature/m2-onboarding`, opened as its own PR once #2 merges, so #2's review isn't reopened. The alternative is adding this to `feature/m2-onboarding`, so it ships with #2.

## Coverage

| Item | Change |
|---|---|
| AC1 names in the catalog | `supabase/seed.sql` `program_days` rows; `catalog.json` regenerated |
| AC2 catalog matches the seed | the existing `catalog.test.ts` check, plus a new assertion on the six names |
| AC3, AC4 result headings | `DayPlan.label` from `workoutLabel`; `PlacementResultScreen` renders it |
| AC5 alternation line | `PlacementResultScreen`: new paragraph between the results list and the day sections |
| AC6 home label | `homeLoader` returns `nextWorkout: workoutLabel(code, name)`; `HomeScreen` renders "Next workout: {nextWorkout}" |
| AC7 existing users | no change needed: names are read from the catalog at load time (Dexie stores slug and day code only). Covered by a test that saves a program and then renders home and result |
| AC8 offline | catalog is in the precached bundle (unchanged mechanism) |
| AC9 no old names | seed and catalog no longer contain them; a unit test asserts no catalog day name starts with "Full Body" |
| UI contract: regions named by heading | the section stays `aria-labelledby` its heading, so its name is the full label |

## Files to change

### Database (seed only)
- `supabase/seed.sql`: the six `program_days` names (AC1).

### Data
- `src/data/catalog/catalog.json`: regenerated, not hand-edited.

### Domain
- `src/domain/program.ts`: add `workoutLabel(dayCode, dayName)`; add `label` to `DayPlan`.

### UI
- `src/app/loaders.ts`: `HomeData.nextDayName` becomes `nextWorkout` (the full label).
- `src/screens/HomeScreen.tsx`: render "Next workout: {nextWorkout}".
- `src/screens/PlacementResultScreen.tsx`: heading `day.label`; the alternation line "You alternate the two workouts: A, B, A one week, then B, A, B the next."
- `src/screens/PlacementResultScreen.module.css`: style for the alternation line, using existing tokens.

### Docs
- None by hand. The post-commit hook updates `docs/flows/onboarding-placement.md`, which quotes "Next workout: Full Body A". I check it after the commit.

## Migrations
- Supabase: none (data-only seed change; re-apply locally with `npm run db:reset`).
- Dexie: none.

## Tests to add or change

The old names appear in existing assertions. These are changed tests for changed behavior, not backfill.

| File | Level | Change, criteria |
|---|---|---|
| `src/data/catalog/catalog.test.ts` | unit | new: the six names per program and day (AC1); no name starts with "Full Body" (AC9). The existing seed-vs-JSON check covers AC2 |
| `src/domain/program.test.ts` | unit | new `workoutLabel` cases ("A" + name → "Workout A: name"); update `dayExercises` expectations to the new names and labels (AC3, AC4) |
| `src/screens/PlacementResultScreen.test.tsx` | component | regions "Workout A: Push, legs and hips" and "Workout B: Push, legs and core" (AC3); intermediate headings (AC4); the alternation line (AC5) |
| `src/screens/HomeScreen.test.tsx` | component | "Next workout: Workout A: Push, legs and hips" (AC6) |
| `src/app/router.test.tsx` | integration | update the home text in the redirect and full-flow tests (AC6); the saved-program tests double as AC7 (names come from the catalog, not from storage) |

**E2E:** `e2e/onboarding.spec.ts` asserts "Full Body A" and "Next workout: Full Body A" and will fail after this change. Updating it belongs to `/qa` (the dev skill doesn't write E2E tests). I'll run it and report the expected failures.

## Risks and assumptions
- **E2E red until `/qa`.** The E2E suite fails on the old names between `/dev` and `/qa`, and that's expected.
- **Seed and JSON drift.** If someone edits the seed without regenerating, `npm run check` fails, as designed.
- **Two colons on home** ("Next workout: Workout A: …") is accepted as decided in the spec (open question 1).
