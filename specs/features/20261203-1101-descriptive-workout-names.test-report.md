# Test report: descriptive workout names

Spec: [20261203-1101-descriptive-workout-names.md](20261203-1101-descriptive-workout-names.md). Branch `feature/workout-names` at `f8b19c2` (`5e2fe43` plus the docs hook), with uncommitted E2E changes. Run on 2026-12-03.

**Verdict: pass.** Every acceptance criterion is covered by at least one passing test.

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit + component + integration | `npm test` (Vitest) | 140 passed, 0 failed (20 files) |
| Database (pgTAP) | `npm run test:db` (after `npm run db:reset` loaded the new seed) | 21 passed, 0 failed |
| E2E | `npm run test:e2e` (Playwright, mobile Chrome, production build) | 32 passed, 0 failed (6 new in `workout-names.spec.ts`, 23 in `onboarding.spec.ts`, 3 smoke) |

Before the E2E update, the same suite ran 18 passed and 8 failed. All 8 failures were assertions on the old names.

## Acceptance criteria

| AC | Covering test(s) | Status |
|---|---|---|
| AC1 six names in the catalog | `catalog.test.ts` › names each workout by what it trains | pass |
| AC2 catalog matches the seed | `catalog.test.ts` › matches `supabase/seed.sql` | pass |
| AC3 beginner headings | E2E `AC3, AC5, AC9`; `PlacementResultScreen.test.tsx`; `program.test.ts` | pass |
| AC4 intermediate and advanced headings | E2E `AC4` ×2; `PlacementResultScreen.test.tsx` (intermediate); `program.test.ts` (advanced) | pass |
| AC5 alternation line, between results and lists | E2E `AC3, AC5, AC9` (text and on-screen order); `PlacementResultScreen.test.tsx` (DOM order) | pass |
| AC6 home label | E2E `AC6, AC9`; `HomeScreen.test.tsx`; `router.test.tsx` | pass |
| AC7 existing user sees the new names | E2E `AC7` (reload after saving); `router.test.tsx` saved-program tests | pass, see Gaps |
| AC8 offline | E2E `AC8` (whole flow offline, result and home) | pass |
| AC9 no "Full Body A/B" anywhere | E2E `AC3, AC5, AC9`, `AC6, AC9` (no match on result or home); `catalog.test.ts` (no catalog name starts with "Full Body") | pass |

## Expected values changed in `e2e/onboarding.spec.ts`

These are assertion changes, made because this spec replaces the labels the onboarding spec set (its AC26–AC30). Each new value is the exact text from this spec's UI contract. They weren't changed to match the code.

| Line | Old | New | Spec source |
|---|---|---|---|
| 171, 434, 483, 520 | `'Next workout: Full Body A'` | `'Next workout: Workout A: Push, legs and hips'` | AC6 |
| 410, 472, 501 | region `'Full Body A'` | region `'Workout A: Push, legs and hips'` | AC3, AC4 |
| 417 | region `'Full Body B'` | region `'Workout B: Push, legs and core'` | AC3 (beginner) |

## Locator changes

None, beyond the region names in the table above, which change with the expected headings.

## Failures

None.

## Gaps

- **AC7 with a real app update.** The E2E test can't install the old build, save a program, and then update to the new build. It shows the saved program reads the new names after a reload. The mechanism is sound: saved data holds only the program slug and day code, and names come from the bundled catalog (`router.test.tsx`).
- **Hosted catalog.** None exists yet (milestone 5). Only the local seed was re-applied (`npm run db:reset`).
- **Docs:** the hook commit `f8b19c2` updated `docs/flows/onboarding-placement.md` to "Next workout: Workout A: Push, legs and hips". Nothing is stale.
