# Test report: choose exercise types

Spec: `20261207-1422-choose-exercise-types.md` · Run 2026-12-07 on `feature/m5-auth-sync`, uncommitted working tree.

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit + component | `npm run check` (oxlint, tsc, Vitest) | lint clean, typecheck clean, **770 passed**, 0 failed |
| Integration: data layer | part of `npm test` (fake-indexeddb, real Dexie repositories) | included above, all passed |
| Integration: database | `npm run test:db` | **132 passed** (run after the review fixes, before Docker stopped responding). Not re-run during QA: Docker/Supabase unreachable. |
| E2E | `npx playwright test` (full suite, build without Supabase settings) | 114 passed, 22 failed (sign-in/sync tests: environment, see Failures) |
| E2E, re-run 2026-12-08 | `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npx playwright test e2e/auth-sync.spec.ts e2e/exercise-types-sync.spec.ts` (build pointed at the local Supabase) | **27 passed**, 0 failed: all 22 earlier failures now pass |

New E2E file `e2e/exercise-types.spec.ts`: 21/21 passed, and 42/42 with `--repeat-each=2`.
New E2E file `e2e/exercise-types-sync.spec.ts`: 2/2 passed in the 2026-12-08 re-run.

## Acceptance criteria

| AC | Covering E2E test(s) (`e2e/exercise-types.spec.ts` unless noted) | Status |
|---|---|---|
| AC1 | "AC1: the intro keeps…", "AC1, AC5: Start placement test runs…" | pass |
| AC2 | "AC2: no type, or only Finishers…", "AC2: the settings screen refuses only Finishers" | pass |
| AC3 | "AC3-AC5, AC7, AC9: Squat unchecked skips the squats step…" | pass |
| AC4 | same, and "AC4, AC7, AC9, AC12: only Pull submits…" | pass |
| AC5 | "AC1: …" (Back), "AC1, AC5…", "AC3-AC5…" | pass |
| AC6 | "AC6: after a reload on push-ups…", "AC6: squats or plank opened without earlier answers…" | pass (see gaps) |
| AC7 | "AC3-AC5, AC7…" (push 14 + plank 45 → intermediate), "only Pull" (none → beginner) | pass; the full threshold table is unit-tested |
| AC8 | covered indirectly (AC12 "Push-up" from push 14) | pass; unit-tested in detail |
| AC9 | "AC3-AC5…", "only Pull…" | pass |
| AC10 | "AC3-AC5…" (no Squat in either day) | pass |
| AC11, AC12 | "only Pull…" (Superman in both days), "AC12: Intermediate with only Push…" | pass |
| AC13 | home list in AC15/AC16 tests; added slots in the player not E2E-tested | partial (unit-tested) |
| AC14 | none | gap (unit-tested) |
| AC15, AC16 | "AC15, AC16, AC27: unchecking Push saves in one step…" | pass |
| AC17 | "AC17: checking Push with no level runs the push-ups test…" (includes the reload case) | pass |
| AC18 | "AC18: Push unchecked and checked again…" | pass |
| AC19 | none | gap (unit-tested) |
| AC20 | "AC20: a failed save keeps the checkboxes…" | pass |
| AC21 | "AC21: saving with a workout in progress…" | pass |
| AC22 | none | gap (unit-tested) |
| AC23 | "AC23-AC25: Push and Plank…", "AC23: a retest step for an unselected type…" | pass |
| AC24 | "AC23-AC25…" (two tests), "AC24: one tested type…" | pass |
| AC25 | "AC23-AC25…", "AC25: (was n) uses a test taken on /exercises" | pass |
| AC26 | "AC26: no tested type…" | pass |
| AC27 | "AC15, AC16, AC27…" (reload), "AC27: onboarding with a selection and /exercises work offline" | pass |
| AC28 | the existing onboarding, home-history, workout-player and placement-retest suites (all types selected) | pass |
| AC29 | `exercise-types-sync.spec.ts`: "AC29: a selection change syncs…", "AC29: another account's selection never appears" | pass |

## Locator changes

The new tests were written from the spec in this run, then corrected before the first green run. No existing test was changed.
- `nextExercises()` reads (several tests): added `await expect(button(page, 'Start workout')).toBeVisible()` before reading the list, because `allTextContents()` doesn't auto-wait.
- AC20: `toHaveURL(/\/exercises$/)` became the heading `Your exercises` plus `toHaveURL(/\/exercises(\?index)?$/)`. After a failed save the URL is `/exercises?index`, which React Router adds when the form posts to an index route. The screen and its state are as the spec says.

## Failures

None left after the 2026-12-08 re-run. The first run's failures, for the record:


All 22 failed for the same reason: the environment. They need a local Supabase that answers and a build with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
- 20 are the existing `e2e/auth-sync.spec.ts` tests.
- 2 are the new `e2e/exercise-types-sync.spec.ts` tests (AC29).

There is no `.env.local`, and during QA Docker commands hung and `http://127.0.0.1:54321/auth/v1/health` didn't answer. None of these failures points at this feature.

## Gaps

- Sign-in/sync E2E need a build with the Supabase settings. To run them without `.env.local`:
  1. Restart Docker and run `npm run db:start`.
  2. Stop any server on port 4173.
  3. Run `VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<local anon key> npx playwright test e2e/auth-sync.spec.ts e2e/exercise-types-sync.spec.ts`.
- AC6: the redirect for a step whose type was unchecked in this visit needs in-app navigation with in-memory state, which E2E can't reach without a reload (a reload clears the selection by design). It's covered by a component test.
- AC13 (the player with added slots), AC14, AC19 and AC22 have no E2E test. They're covered by unit and repository tests.
- Observation, not a spec failure: `/exercises?index` shows in the address bar after a failed save.
