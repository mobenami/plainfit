# Test report: Placement retest and 5-week prompt (milestone 4, part 2)

Spec: `specs/features/20261203-1627-placement-retest.md`
Code: branch `feature/m4-home-history` at `5eb3db6`. The new E2E file `e2e/placement-retest.spec.ts` is uncommitted.

**Verdict: pass.** Every acceptance criterion is covered and passing. One example is covered below E2E only (see Gaps).

## Results per level
| Level | Command | Result |
|---|---|---|
| Unit + component (Vitest, jsdom) | `npm test` | 39 files, 422 passed, 0 failed |
| Integration (data layer, Vitest + fake-indexeddb) | `npm test` (same run: `src/data/*.test.ts`) | included above, all passed |
| Database (pgTAP) | `npm run test:db` | not run: the feature has no schema, policy or seed change |
| E2E (Playwright, production build, mobile Chrome) | `npx playwright test` | 88 passed, 0 failed (18 new in `e2e/placement-retest.spec.ts`, 70 existing, including the onboarding steps that the retest now shares) |

`npm run lint` and `npm run typecheck` (which includes `e2e/`) are clean. Port 4173 was free, so the E2E run built and served a fresh build.

The E2E tests were written after implementation, because `/qa` phase 1 didn't run for this spec. They were written from the spec's acceptance criteria and UI contract only.

## Acceptance criteria
| AC | Covering tests | Status |
|---|---|---|
| AC1 | E2E (all in "prompt on home"):<br>"AC1: hidden in week 4, shown from week 5 …" (text, link, "Not now", the deload note together, week 7)<br>"AC1, AC16: 'Not now' …" (hidden after the tap, after a reload and in week 9; back in week 10)<br>"… a retest in week 2 …", "… a retest in week 5 …" (hidden until Feb 1, back Feb 2)<br>"… no prompt while a workout is in progress"<br>Unit: `retest.test.ts` (every table row), `retestRepository.test.ts`, `HomeScreen.test.tsx` | pass |
| AC2 | E2E "AC2: /history links to the retest …" (both states); `HistoryScreen.test.tsx` | pass |
| AC3 | E2E "AC3, AC4: the intro and the three steps …"; `RetestIntroScreen.test.tsx` | pass |
| AC4 | E2E "AC3, AC4 …" (labels, timers, "See my results", Back with values kept), "AC4: a reload on squats …"; `router.test.tsx` | pass |
| AC5 | E2E "AC5: a failed save …" (forced IndexedDB write failure, alert, "Try again", value kept, retry saves); `retestRepository.test.ts` (rollback) | pass |
| AC6 | E2E "AC6: with a workout in progress …" (intro message, step redirects, "Resume workout"), "AC6: a workout started in another tab …" (second page in the same context; alert on `/retest/plank`; nothing saved); `router.test.tsx` | pass |
| AC7 | E2E "AC7: lower results keep the program …" (P2 + P1's results); `retest.test.ts` | pass |
| AC8 | E2E "AC8, AC11-AC15 …" (push raised; squat and plank targets unchanged); `retest.test.ts` (an earned level is kept) | pass |
| AC9 | E2E "AC9, AC10, AC11 …" ("New program: Intermediate Full Body", raised chains, new chains not listed); `retest.test.ts` (full level list, pull 4 kept) | pass |
| AC10 | E2E "AC9, AC10, AC11 …" (Workout A, no deload note or prompt on Dec 29; prompt and deload from Jan 26 2027, not Jan 25); `HomeScreen.test.tsx` | pass |
| AC11 | E2E "AC8, AC11-AC15 …" (Workout B squat 9 and Push-up 9; the next A squat 10 and Push-up 9), "AC9, AC10, AC11 …" (Push-up 8, Split Squat 12 reps each side); `workoutRepository.test.ts` (all six intermediate targets; a level kept above its placement level → target_min) | pass |
| AC12 | E2E "AC8, AC11-AC15 …" (home lists "Push-up New"); `HomeScreen.test.tsx` | pass |
| AC13 | E2E "AC8, AC11-AC15 …" (three "was" lines, "What changed", "Knee Push-up → Push-up"), "AC7 …" ("Your program and levels stay the same."), "AC9 …" (program change item); `RetestResultScreen.test.tsx` | pass |
| AC14 | E2E "AC8 …" (rotation line, both day regions), "AC9 …" ("Workout B: Shoulders, legs and core"); `RetestResultScreen.test.tsx` (lists in slot order) | pass |
| AC15 | E2E "AC8 …" (same after a reload), "AC4: … reload …" (`/retest/result` → `/` before any retest) | pass |
| AC16 | E2E "AC1, AC16 …" ("Not now" survives a reload), "AC8 …" (retest survives a reload); `retestRepository.test.ts` | pass |
| AC17 | E2E "AC17: the prompt, 'Not now' and a whole retest work offline" | pass |
| AC18 | E2E "AC18: every /retest route redirects to onboarding …", "AC18: a failed 'Not now' …"; `router.test.tsx` (load error on `/retest` and `/retest/result`) | pass |
| AC19 | E2E "AC19: onboarding stays closed after a retest" | pass |

## Locator changes
None.

## Failures
None.

## Uncovered criteria and gaps
- **AC9, a chain kept above its new starting level** (pull at 4 stays 4): not in E2E, because reaching pull 4 through the UI takes many level-ups. Covered by `retest.test.ts` and `workoutRepository.test.ts`.
- **AC18, the load error:** not in E2E, because the E2E helpers can't force an IndexedDB read failure. Covered by `router.test.tsx`.
- **Not covered by this spec:** `/onboarding/result` still opens with a program and shows the latest test's numbers after a retest. The plan notes this as existing behavior and leaves it for a follow-up.
- **An earlier flake:** one intermittent failure was seen during `/dev`, in an untouched summary-screen unit test (1 in 18 full runs). It didn't recur in this run.
