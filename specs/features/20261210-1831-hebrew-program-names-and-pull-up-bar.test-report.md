# Test report: Hebrew program names and a pull-up bar option

Spec: `specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md`. Branch `feature/pull-up-bar` at `609f1e0`, plus the new E2E files (uncommitted).

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit + integration (Vitest, fake-indexeddb) | `npm test` | 1244 passed, 0 failed. One test failed once while the E2E build ran at the same time and passed on two reruns; the run did not show its name. |
| Database (pgTAP) | `npm run test:db` | 158 passed, 0 failed |
| E2E (Playwright, mobile Chrome) | `npx playwright test` (the same suite as `npm run test:e2e`), built with `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` set to the local Supabase | 217 run: 205 passed, 12 failed. See Failures. |

The new E2E files are `e2e/pull-up-bar.spec.ts` (15 tests) and `e2e/pull-up-bar-sync.spec.ts` (2 tests). All 17 pass. In the full run, 16 passed and one failed on test timing (see Locator changes). Rerun 3 times after the fix, together with the sync tests: 9 of 9 passed.

## Acceptance criteria

| AC | Covering E2E test(s) | Status |
|---|---|---|
| AC1 | "AC1, AC2: … reads "כל הגוף …" in Hebrew and never "גוף מלא"" (beginner, intermediate, advanced) | Pass |
| AC2 | Same three tests (the English name before switching) | Pass |
| AC3 | AC9 and AC12 tests show Scapular Pull-up, Negative Pull-up; Pull-up (level 8) only in unit tests | Pass (partial E2E) |
| AC4 | AC10, AC12 tests (bar levels shown only with the bar) | Pass |
| AC5 | "AC5, AC6: onboarding shows the Equipment section…", "AC5, AC6: /exercises … Hebrew labels" | Pass |
| AC6 | Same two tests (unchecked in onboarding and after "Start placement test") | Pass |
| AC7 | "AC7: only the bar checked…", "AC7: the bar adds no test and is allowed with Pull unchecked" | Pass |
| AC8 | "AC8: … saves in one step…", "AC8: a failed save…" | Pass |
| AC9 | "AC9: with the bar, maxing Table Inverted Row levels up to Scapular Pull-up; Day B starts at 8" | Pass |
| AC10 | "AC10: without the bar, maxing Table Inverted Row adds a set…" | Pass |
| AC11 | Not in E2E (needs level 8 or a miss at level 6); covered by unit tests in `progression.test.ts` | Unit only |
| AC12 | "AC12, AC13: … unchecking shows Table Inverted Row…", "AC12: … "Too hard / pain" drops to Towel Door Row", "AC12, AC14: …" | Pass |
| AC13 | "AC12, AC13: … checking again resumes Negative Pull-up at target_min" | Pass |
| AC14 | "AC12, AC14: checking the bar mid-workout keeps the plan; maxing the shown level 5 adds a set and keeps level 7" | Pass |
| AC15 | No E2E; history reads stored sets unchanged (unit and integration only) | Gap |
| AC16 | "AC16: the bar can be changed offline…" | Pass |
| AC17 | "AC17: the bar syncs to another device, and the later of two changes wins" (local Supabase) | Pass |
| AC18 | "AC18: another account's bar setting never appears" | Pass |

Test data: the contract assumes an Advanced guest with all types. The workout tests pick only Push and Pull, with push-ups 30, to keep the workouts short. That gives Advanced with Pull at 5, and both workouts are Push then Pull. Levels 6 and 7 are reached through the app, so no local data is seeded.

## Locator changes

None to existing tests. In my new test "AC5, AC6: /exercises … Hebrew labels", I added a wait for the "English" button after switching to Hebrew, before navigating. The test had opened `/exercises` before the switch was saved; it failed once in the full run and passes 3 of 3 since. No assertion changed.

## Failures

The criterion here is the older spec's.

| Criterion | Test | Cause |
|---|---|---|
| Hebrew language spec AC9, AC10, AC12 | `hebrew-language.spec.ts:186` (line 219) | Expects "גוף מלא לבינוניים"; this spec's AC1 renames it to "כל הגוף לבינוניים". |
| Hebrew language spec AC6, AC17 | `hebrew-language.spec.ts:230` (line 243) | Same old program name. |
| Exercise types spec AC1 | `exercise-types.spec.ts:152` (line 160) | Expects exactly 10 checkboxes; this spec's AC5 adds an 11th, "Pull-up bar". |
| Email link spec AC1, AC2, AC4, AC12, AC15-AC18 | 8 tests in `auth-sync.spec.ts` ("email link sign-in") | Not caused by this feature: the same 8 fail on `origin/main` in this environment. The email text and the cross-device dialog differ from the tests. |

Update, with the user's approval: the first three assertions now match this spec. `hebrew-language.spec.ts` lines 219 and 243 expect "כל הגוף לבינוניים", and `exercise-types.spec.ts` line 161 expects 11 checkboxes. After that, `hebrew-language.spec.ts` and `exercise-types.spec.ts` pass 43 of 43. The suite now has only the 8 email-link failures, which also fail on `origin/main`.

## Gaps

- AC11 and AC15 have no E2E test (unit and integration only).
- Level 8 (Pull-up) never appears in an E2E test.
- Not checked by eye: the three stick-figure drawings.
