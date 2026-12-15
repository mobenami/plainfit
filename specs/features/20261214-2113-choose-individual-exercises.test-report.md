# Test report: choose individual exercises

Spec: `20261214-2113-choose-individual-exercises.md`. Branch `feature/choose-exercises` (commits `8d48a9b`, `a524f78`, `ee9c9d6`). Run on 2026-12-15.

**Verdict:** the feature passes. Every E2E test (243, including the 26 new ones), every unit test and every database test pass. 30 older E2E tests that still used the replaced type checkboxes and wording were updated to the new spec, with the user's approval (see Updated older tests).

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit and component | `npm run check` (lint + typecheck + Vitest) | 74 files, 1390 passed, 0 failed (exit 0) |
| Integration (database) | `npm run test:db` (pgTAP) | 3 files, 177 passed, `Result: PASS` |
| Integration (data layer) | part of `npm run check` (fake-indexeddb) | included above |
| E2E, this feature | `npx playwright test e2e/choose-exercises.spec.ts e2e/choose-exercises-sync.spec.ts`, built against the local Supabase | 26 passed, 0 failed |
| E2E, whole suite (final) | `npx playwright test`, built against the local Supabase | 243 passed, 0 failed |
| E2E, whole suite (first run) | same | 243 run: 203 passed, 40 failed. 9 failures were in the new tests, before the locator and flow fixes below. 30 were the older tests in Updated older tests. 1 was the flaky `exercise-illustrations-sync` AC19, which passed in the final run. |

Environment notes:
- The repo has no `.env.local`, so a plain `npm run test:e2e` builds without Supabase. That first run had 71 failures, and every sign-in fails with "Couldn't send the email. Try again." Every E2E result above therefore comes from a build with `VITE_SUPABASE_URL=http://127.0.0.1:54321` and the local anon key, as in the previous report.
- One `npm run check` run during the E2E run had 2 timeouts (`ExerciseTypesScreen` AC15, `WorkoutSummaryScreen` vibration) because the machine was busy. The run with nothing else running passed. It is the result reported above.

## Acceptance criteria

Unless a row names another file, tests are in `e2e/choose-exercises.spec.ts`.

| AC | Covering test(s) | Status |
|---|---|---|
| AC1 | "AC1, AC2, AC6: from the intro link, ten groups…"; "AC1: each thumbnail shows its own exercise" | Pass |
| AC2 | the same first test (nothing checked from the link); "AC2, AC6: Start placement test selects Automatic…" | Pass. The case of a user from before this feature is not covered by E2E: see Gaps. |
| AC3 | "AC3: Automatic and the exercises exclude each other…" | Pass |
| AC4 | "AC4: nothing checked, or only Finishers…"; AC5 test (the only pick needs the bar) | Pass |
| AC5 | "AC5: bar exercises are disabled…"; "AC5: without the bar, a bar pick is left out of workouts…" | Pass |
| AC6 | the AC1 and AC2 tests (both lines, heading, Back) | Pass |
| AC7 | contract onboarding test (push-ups → squats → plank → Knee Push-up); "AC7, AC15, AC17: a picked placement exercise runs its placement test once…"; "AC7, AC16: a new pick runs its test…" | Pass |
| AC8 | "AC8: the reps test step…"; "AC8: a per-side reps test…"; "AC8, AC10, AC11, AC15: a per-side seconds test…" | Pass. A seconds test that isn't per side is not covered separately. |
| AC9 | "AC9: a reload on a test step…"; "AC9: with a program, /onboarding/test goes home…" | Pass |
| AC10 | contract test (Intermediate); Side Plank test (no placement test, so Beginner) | Pass |
| AC11 | contract test ("Knee Push-up: 20 reps"); "Split Squat: 10 reps each side"; "Side Plank: 25 s each side" | Pass |
| AC12 | contract test (Workout A region: Knee Push-up, Push-up in place of Push, 6 items) | Pass |
| AC13 | none in E2E (unit: `adaptedDaySlots` finishers) | Not covered by E2E |
| AC14 | contract test (home and player, "Level 3"/"Level 4"); "AC7, AC16…" ("Level 6", Diamond Push-up) | Pass. Deload and the 7-day break are covered by unit tests only. |
| AC15 | 30 min (contract), 35 min (Push as 2 picks + Finishers), 5 min (one exercise) | Pass. The rows "Push left out → 25" and "only Push → 5" are covered by unit tests only. |
| AC16 | "AC7, AC16…" (picked again: no test, slot back) | Pass |
| AC17 | 13 and 9 (contract), 19 (Bodyweight Squat from squats 30), 8 (Diamond 65% of 10, raised to `target_min`), 13 and 19 after the retest | Pass |
| AC18 | progression test: 8,8,8 → 9; 9,6,6 → 8; 5,5,5 → 8 | Pass. The other rows are covered by unit tests. |
| AC19 | progression test: dialog text, focus on Cancel, skip, then 8 reps × 2 sets, then 9 × 3 | Pass |
| AC20 | progression test: no level-change cards after a picked session or a skip | Pass |
| AC21 | "AC21: switching back to Automatic uses the chain level"; sync test (no level yet, so the push-ups test runs) | Pass |
| AC22 | "AC22: saving works with a workout in progress…"; "AC22: a failed save keeps the checkboxes…" | Pass |
| AC23 | "AC23: runs only placement tests; a program change keeps the pick…" | Pass |
| AC24 | "AC24: picks, Automatic and the test result survive a reload and a new tab"; "AC24: offline, onboarding with a pick…" | Pass |
| AC25 | `choose-exercises-sync.spec.ts`: picks and test sync, later change wins, re-pick needs no test; another account's picks never appear | Pass |
| AC26 | "AC26: the new labels appear in Hebrew" | Pass |

## Changes to my new tests between runs

There were no assertion changes to earlier tests: these are the tests I wrote in this run, fixed after their first run. Each is a mistake in my test, not in the app.

| Test | Old | New | Why |
|---|---|---|---|
| AC4, AC5 (invalid selection) | `button 'Next'` | `button 'See my program'` | With no step needed, the screen's primary is the final label (AC7). |
| contract, AC5, AC7/AC16 | reading home's list right away | `nextExercises` waits for "Start/Resume workout" first | Home hadn't loaded yet. |
| AC8 seconds test | `timer 'Time held'` before "Start" | after "Start" | As on the plank test, the stopwatch shows once started. |
| AC7/AC16 | `endWorkout` expects "Workout done" | expects home | Ending with nothing logged returns home (workout player AC23). |
| AC21 | second `/exercises` opened right after "Save" | waits for `/` first | The test raced the first save. |
| progression | ended a skip-only session | logs one Squat set before ending | A skip-only session keeps the same next workout (workout player AC23), so the day didn't advance. |
| AC24 offline | reload right after "Go to home" | waits for home first | The reload raced the navigation. |
| sync AC25 | "Save" after switching Push to Automatic | "Next" → push-ups 14 → "Save" | Push had no level (it was picked at onboarding), so its test is needed (AC7, AC21). |
| AC8 reps test | also asserted the test value kept after Back then Next | removed | That assertion went beyond the spec. AC8 only promises the previous step's values, and that check stays. See Gaps. |

## Failures

None in the final run.

## Updated older tests

On the first run, 30 older tests failed because they used the type checkboxes and wording this spec replaced (AC1, AC2, AC6). With the user's approval they were updated to the new spec:

| File | Change |
|---|---|
| `exercise-types.spec.ts`, `exercise-types-sync.spec.ts`, `pull-up-bar.spec.ts` | The `checkbox(type)` helper now finds the "Automatic" box in the type's group, so "type checked" means "type Automatic". The line and alert texts are the AC4/AC6 wording ("…the exercises you pick…", "Choose at least one exercise besides Finishers."). |
| `exercise-types.spec.ts` AC1 | It expected ten type checkboxes, all checked. It now expects ten groups in type order with nothing checked (AC1, AC2). |
| `exercise-types-sync.spec.ts` AC29 (other account) | It expected Push checked on a new account, as proof that account A's selection (Push left out) did not leak. With the new default of nothing checked, it now asserts that no checkbox is checked. |
| `pull-up-bar.spec.ts` AC5, AC6 | It expected 11 checkboxes with the bar 11th. It now expects the bar to be the last checkbox. |
| `exercise-illustrations.spec.ts` AC17a | It unchecked Push from an all-checked screen. It now checks Squat and Plank Automatic, then Push Automatic on `/exercises`. |
| `hebrew-language.spec.ts` AC9, AC10 | It found the checkbox "דחיקה"; it now finds the group "דחיקה". |

## Gaps

- **AC2, user from before this feature:** E2E can't create pre-feature data through the app. It is covered by unit tests (`selectionIn`, the v5 → v6 upgrade).
- **AC13 finishers, AC14 deload and break, AC15 "left out" rows, AC18 remaining rows:** covered by unit tests only.
- **Spec gap (AC8):** after "Back" from a test step and "Next" again, the step starts from 0 again. The spec doesn't say whether it should keep its value. Suggest deciding it in `/product` if it matters.
