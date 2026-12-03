# Test report: workout player, rest timer, logging and progression (milestone 3)

Spec: [20261203-1242-workout-player.md](20261203-1242-workout-player.md) · Plan: [20261203-1242-workout-player.plan.md](20261203-1242-workout-player.plan.md)
Commits under test: `b0e4c40`, `62e6aa9` (branch `feature/m3-workout-player`) · Date: 2026-12-03

**Verdict: pass.** Every acceptance criterion passes. The one older E2E test that failed asserted the milestone 2 home screen. With the user's approval, `/dev` updated it for this spec's AC1, and the whole suite now passes.

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit + integration (Vitest, Dexie on fake-indexeddb) | `npm test` | **301 passed, 0 failed** (9 of 10 sequential runs). One run failed 1 test; see Flakiness. |
| E2E, this feature (Playwright, production build, mobile Chrome) | `npx playwright test e2e/workout-player.spec.ts --repeat-each=2` | **44 passed** (22 tests × 2) |
| E2E, whole suite | `npm run test:e2e` | **57 passed, 0 failed**, after updating `e2e/onboarding.spec.ts:435` (first run: 56 passed, 1 failed; see Failures) |
| Database (pgTAP) | `npm run test:db` | **21 passed** (`catalog.test.sql`). This feature changes no Supabase schema. |

## Acceptance criteria

E2E tests are in `e2e/workout-player.spec.ts`, and each test title cites its ACs. Unit tests are listed where they carry the boundary cases.

| AC | Covering test(s) | Status |
|---|---|---|
| AC1 | E2E "AC1, AC4, AC28 …"; `HomeScreen.test.tsx` | Pass |
| AC2 | E2E "AC2, AC3 …"; `HomeScreen.test.tsx` (audio unlock) | Pass |
| AC3 | E2E "AC2, AC3 …" | Pass |
| AC4 | E2E "AC4: /workout redirects …", "AC1, AC4, AC28 …" | Pass |
| AC5 | E2E "AC5, AC37 …", "AC5, AC38 …"; `HomeScreen.test.tsx` (order when both apply) | Pass |
| AC6–AC8 | E2E "AC6-AC9, AC12-AC17, AC26 …" | Pass |
| AC9 | E2E full workout (finished 20 → 20; stopped at 12.6 s → 12), "AC9: Restart …"; `WorkoutScreen.test.tsx` (between ticks 13.1 s → 13) | Pass |
| AC10 | E2E "AC10: a per-side seconds set …" (left 15, right 10.4 → 10) | Pass |
| AC11 | E2E "AC11, AC30 …" | Pass |
| AC12–AC17 | E2E full workout (rest 60 s, +15 s → 75 s, tone and vibration at 0, Skip rest without tone, rating with Good preselected, no rest after the last set) | Pass |
| AC18 | E2E "AC18: above level 1 …", "AC18: at level 1 …"; `WorkoutScreen.test.tsx` (skipping the last exercise) | Pass |
| AC19 | E2E "AC18: above level 1 …" (only the drop card); `progression.test.ts`, `workoutRepository.test.ts` | Pass |
| AC20 | E2E "AC20: with sound off …" (no tone, still vibrates, survives reload) | Pass |
| AC21 | E2E "AC21: a failed save …" | Pass |
| AC21a | E2E "AC21a: a failed start …", "AC21a: a failed rating …"; `WorkoutScreen.test.tsx` (too hard, end, end after skip) | Pass |
| AC22 | E2E "AC22, AC40 …" (reload at the next set, reload at the rating, new tab) | Pass |
| AC23 | E2E "AC23: ending with nothing logged …", "AC23-AC25 …" | Pass |
| AC24 | E2E "AC23-AC25 …" (Back and `/workout` don't reopen the player) | Pass |
| AC25 | E2E full workout, "AC23-AC25 …" | Pass |
| AC26 | E2E full workout; `WorkoutSummaryScreen.test.tsx` (switched slot split into two lines) | Pass |
| AC27 | E2E "AC27, AC32, AC39 …" (card, cue, vibration), "AC33 …", "AC18 …"; `WorkoutSummaryScreen.test.tsx` (extra-set card) | Pass |
| AC28 | E2E full workout ("Done" → home), "AC1, AC4, AC28 …" | Pass |
| AC29 | E2E "AC29: a whole workout works offline …" | Pass |
| AC30 | E2E "AC11, AC30 …" (P2: Push-up 8, Split Squat 12 each side), full workout (P1: 9, 6, 20 s); `progression.test.ts` (every fixture value) | Pass |
| AC31 | E2E "AC31, AC35 …" (Easy → +2); `progression.test.ts` (whole table at every boundary) | Pass |
| AC32 | E2E "AC27, AC32, AC39 …"; `workoutRepository.test.ts` (extra set at top level kept) | Pass |
| AC33 | E2E "AC33: missing by 3 at target_min …" | Pass |
| AC34 | `workoutRepository.test.ts` (post-switch sets, skip falls back); `progression.test.ts` | Pass (unit/integration only) |
| AC35 | E2E "AC31, AC35 …"; `progression.test.ts` | Pass |
| AC36 | E2E "AC10 …", "AC11, AC30 …" (per side); `progression.test.ts` (finisher) | Pass |
| AC37 | E2E "AC5, AC37 …" (11 → 9 after Dec 3 → Dec 10); `progression.test.ts` (6 vs 7 days, calendar days) | Pass |
| AC38 | E2E "AC5, AC38 …" (Dec 30, "Set 1 of 1"); `workoutRepository.test.ts` (week 6 back to 2 sets) | Pass |
| AC39 | E2E "AC27, AC32, AC39 …" (Workout B shows Push-up 6 reps) | Pass |
| AC40 | E2E "AC22, AC40 …"; `workoutRepository.test.ts`, `WorkoutScreen.test.tsx` (level changed mid-session) | Pass |

## Locator changes

None. The E2E file is new and was written from the spec. While writing it I fixed one setup race in my own test: AC37 changed the clock before "End workout" had finished saving. The fix waits for "Workout done" first. No assertion changed.

## Failures

| Criterion | Test | Cause |
|---|---|---|
| Milestone 2 onboarding spec AC30 ("No workout button yet") | `e2e/onboarding.spec.ts:390` "AC20, AC23, AC26–AC30: 3/25/40 gets Beginner Full Body …" | Line 435 expects home to have no buttons (`getByRole('button')` count 0). This spec's AC1 adds "Start workout" to home, which supersedes M2 AC30. The test was out of date; the app was not wrong. **Resolved:** with the user's OK, `/dev` changed the assertion to expect exactly one button, "Start workout". |

## Flakiness

- One of 10 sequential `npm test` runs had 1 failed test, which I didn't capture. Nine more sequential runs passed 301/301.
- With 4 `vitest run` processes in parallel, 20–28 tests time out at Vitest's 5 s default. These include milestone 2 tests this feature didn't touch (`PlankScreen`, `SquatsScreen`, `Stepper`, `router.test.tsx`).
- On an idle machine the slowest test takes 0.87 s (`WorkoutScreen.test.tsx`, the full workout).
- The single failure most likely came from CPU contention: the post-commit docs hook may have been running. No logic failure was reproduced.

## Gaps

- AC34 (too-hard history, and the skip fallback across sessions) is covered at unit and integration level only. An E2E version would need several workouts played after a switch.
- The real tone, vibration and Wake Lock are stubbed and counted, not checked on a device. iOS audio unlock is not testable in Playwright's Chrome.
- Lighthouse and install checks are milestone 6.
