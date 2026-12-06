# Test report: Full home and history (milestone 4, part 1)

Spec: `specs/features/20261203-1615-full-home-and-history.md`
Code: branch `feature/m4-home-history` at `c1957ea`. The new E2E file `e2e/home-history.spec.ts` is uncommitted.

**Verdict: pass.** Every acceptance criterion is covered and passing. Two criteria are covered below E2E only (see Gaps).

## Results per level
| Level | Command | Result |
|---|---|---|
| Unit + component (Vitest, jsdom) | `npm test` | 35 files, 367 passed, 0 failed |
| Integration (data layer, Vitest + fake-indexeddb) | `npm test` (same run: `src/data/*.test.ts`) | included above, all passed |
| Database (pgTAP) | `npm run test:db` | not run: the feature has no schema, policy or seed change |
| E2E (Playwright, production build, mobile Chrome) | `npx playwright test` | 70 passed, 0 failed (13 new in `e2e/home-history.spec.ts`, 57 existing) |

`npm run lint` and `npm run typecheck` (which includes `e2e/`) are clean. The E2E run built and served a fresh build (port 4173 was free beforehand).

The new E2E tests were written after implementation, because `/qa` phase 1 didn't run for this spec. They were written from the spec's acceptance criteria and UI contract only.

## Acceptance criteria
| AC | Covering tests | Status |
|---|---|---|
| AC1 | E2E "AC1, AC4, AC10, AC11, AC13 …", "AC1, AC2: the streak grows …"; `history.test.ts` streak; `HomeScreen.test.tsx` | pass |
| AC2 | E2E: all seven table rows across "AC1, AC4, AC10 …" (no workouts), "AC1, AC2 …" (five rows) and "AC2: a week that ends short …"; `history.test.ts` (every row) | pass |
| AC3 | E2E "AC3, AC7 …" (in progress), "AC3, AC8, AC12, AC14 …" (empty kept workout); `history.test.ts` (same day twice) | pass |
| AC4 | E2E "AC1, AC4 …"; `HomeScreen.test.tsx` | pass |
| AC5 | E2E "AC5, AC14, AC17 …" ("Push-up New", then untagged after Workout B); `history.test.ts`; `HomeScreen.test.tsx` | pass |
| AC6 | E2E "AC6 … no sets … tagged", "AC6 … easier set logged … not tagged" | pass |
| AC7 | E2E "AC3, AC7 …" (list shows the in-progress day at current levels); `HomeScreen.test.tsx` | pass |
| AC8 | E2E "AC8, AC12, AC14-AC16 …" (link and five lines), "AC3, AC8 …" ("No sets logged.") | pass |
| AC9 | E2E "AC9: a workout from last year …"; `history.test.ts` formatWorkoutDate | pass |
| AC10 | E2E "AC1, AC4, AC10 …" | pass |
| AC11 | E2E "AC1, AC4, AC10, AC11 …" | pass |
| AC12 | E2E "AC8, AC12 …" (sections in order, newest first), "AC3, AC8, AC12 …" (empty workout listed) | pass |
| AC13 | E2E "AC1 … AC13 …" | pass |
| AC14 | E2E "AC8 … AC14 …" (label, date, lines; no Done, vibration or wake lock; Back → `/history`), "AC5, AC14 …" (level-up card), "AC14: an unknown workout id …"; `HistoryWorkoutScreen.test.tsx` (the in-progress id redirect) | pass |
| AC15 | E2E "AC8 … AC15 …" (8 charts in program order); `history.test.ts` | pass |
| AC16 | E2E "AC8 … AC16 …" (figure, img, table headers and rows), "AC5 … AC17" (title from the newest variant) | pass |
| AC17 | E2E "AC5, AC14, AC17 …" (the spec's example rows); `history.test.ts` (tie goes to the later variant); `ProgressChart.test.tsx` (change labels) | pass |
| AC18 | E2E "AC1, AC2 …" (same streak after a reload); every E2E reloads with `page.goto` between days | pass |
| AC19 | E2E "AC19: home, history and a workout detail work offline" | pass |
| AC20 | E2E "AC20: … redirect to onboarding …"; `router.test.tsx` (redirects and the load error on both routes) | pass |

## Locator changes
- `e2e/home-history.spec.ts`, `chartRows()`:
  - old: `page.getByRole('figure', { name: \`${title} progress\` })`
  - new: the same with `exact: true`
  - why: the name matched by substring, so "Plank progress" also matched "Knee Side Plank progress". The assertion and expected rows are unchanged.

## Failures
None.

## Uncovered criteria and gaps
- **AC14, a redirect for the workout in progress:** not in E2E, because the UI never exposes an in-progress workout's id. Covered by `HistoryWorkoutScreen.test.tsx` and `historyRepository.test.ts`.
- **AC20, load error on the new routes:** not in E2E, because forcing an IndexedDB read failure isn't set up in the E2E helpers. Covered by `router.test.tsx`.
- **The chart's visual layout** (variant labels can overlap on consecutive changes; noted in code review as acceptable for v1) isn't asserted. Only the accessible table and the labels' text are.
