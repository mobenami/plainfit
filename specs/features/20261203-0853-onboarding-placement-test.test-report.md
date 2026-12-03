# Test report: onboarding, placement test and program assignment (milestone 2)

Spec: [20261203-0853-onboarding-placement-test.md](20261203-0853-onboarding-placement-test.md). Branch `feature/m2-onboarding` at `8ab1286`, plus the new E2E file `e2e/onboarding.spec.ts` (uncommitted). Run on 2026-12-03.

**Verdict: pass.** Every acceptance criterion is covered by at least one passing test.

## Results per level

| Level | Command | Result |
|---|---|---|
| Unit + component | `npm test` (Vitest) | 136 passed, 0 failed (20 files) |
| Integration (data layer: real Dexie on `fake-indexeddb`; real route tree) | `npm test` (same Vitest run) | included in the 136 above |
| Database (pgTAP) | `npm run test:db` | 21 passed, 0 failed (`catalog.test.sql`); no schema change in this feature |
| E2E | `npm run test:e2e` (Playwright, mobile Chrome, production build) | 26 passed, 0 failed (23 in `onboarding.spec.ts`, 3 in `smoke.spec.ts`) |

Note: the E2E tests were written after the implementation (QA Phase 1 was skipped), so they were never seen failing before the feature existed. They were written from the spec only. Two of them prove their own instrumentation works: AC25's forced write failure shows the alert, and AC14 counts exactly one tone.

## Acceptance criteria

| AC | Covering test(s) | Status |
|---|---|---|
| AC1 catalog contents | `src/data/catalog/catalog.test.ts` (counts, sample rows), `parseSeed.test.ts` | pass |
| AC2 catalog offline | E2E `offline › AC2, AC24` | pass |
| AC3 stale JSON fails check | `catalog.test.ts` › matches `supabase/seed.sql` | pass |
| AC4 `/` → `/onboarding` | E2E `AC4, AC5`; `router.test.tsx` | pass |
| AC5 intro | E2E `AC4, AC5`; `OnboardingIntroScreen.test.tsx` | pass |
| AC6 deep links redirect | E2E `AC6` ×3; `router.test.tsx` | pass |
| AC7 onboarded → `/` | E2E `AC7`; `router.test.tsx` | pass |
| AC8 reload mid-test | E2E `AC8` ×2 (squats/plank → intro with nothing saved; push-ups stays at 0); `router.test.tsx` | pass |
| AC9 push-ups copy and cue | E2E `AC9, AC11`; `PushUpsScreen.test.tsx` | pass |
| AC10 stepper 0–999 | E2E `AC10`; `Stepper.test.tsx`; `parsePlacementForm.test.ts` | pass |
| AC11 Next and Back | E2E `AC9, AC11`; `PushUpsScreen.test.tsx` | pass |
| AC12 squats copy and cue | E2E `AC12–AC15`; `SquatsScreen.test.tsx` | pass |
| AC13 countdown, Stop, screen awake | E2E `AC12–AC15` (timer text, Stop, a wake-lock request); `useCountdown.test.ts`, `useWakeLock.test.ts` | pass |
| AC14 tone and vibration at 0, none on Stop | E2E `AC12–AC15` (1 tone, 1 vibration), `AC14` (0 tones); `useCountdown.test.ts` (once only), `feedback.test.ts` | pass |
| AC15 count, Restart timer, Next | E2E `AC12–AC15`, `AC15, AC16, AC20`; `SquatsScreen.test.tsx` | pass |
| AC16 Back keeps push-ups | E2E `AC15, AC16, AC20` | pass |
| AC17 plank copy and cue | E2E `AC17–AC19`; `PlankScreen.test.tsx` | pass |
| AC18 stopwatch, Stop, screen awake | E2E `AC17–AC19` (a wake-lock request); `useStopwatch.test.ts` | pass |
| AC18a real elapsed time | E2E `AC18a` ×2 (`clock.fastForward`); hook tests with hidden-tab jumps | pass |
| AC19 whole seconds, Restart | E2E `AC17–AC19` (47.8 s → 47) | pass |
| AC20 save and navigate, Back | E2E `AC20, AC23, AC26–AC30`, `AC15, AC16, AC20` | pass |
| AC21 assignment table | E2E `AC21` for 0/0/0, 3/25/40, 6/20/30, 25/45/90; `placement.test.ts` for all 8 rows | pass |
| AC22 boundary unit tests | `placement.test.ts` (every threshold and placement-rule boundary) | pass |
| AC23 atomic save | `onboardingRepository.test.ts` (all three tables, rollback); E2E `AC20, AC23, …` | pass |
| AC24 offline flow | E2E `offline › AC2, AC24` | pass |
| AC25 save error and retry | E2E `AC25` (forced IndexedDB write failure); `PlankScreen.test.tsx` | pass |
| AC26 program, description, days and minutes | E2E `AC20, AC23, AC26–AC30`, `AC21` (20/30/40 min) | pass |
| AC27 results lines | E2E `AC20, AC23, AC26–AC30` | pass |
| AC28 day lists | E2E `AC20, AC23, AC26–AC30` (both days), `AC21` (Day A per program) | pass |
| AC29 result reload, Go to home | E2E `AC20, AC23, AC26–AC30`; `router.test.tsx` | pass |
| AC30 basic home | E2E `AC20, AC23, AC26–AC30` (no buttons); `HomeScreen.test.tsx` | pass |
| AC31 persistence, relaunch offline | E2E `AC31` new tab, `offline › AC31`; `router.test.tsx` (second app instance), `onboardingRepository.test.ts` (reopen) | pass |

## Locator changes

None. No test was changed after its first run, apart from one type fix in the new E2E file: `onboard(page, ...row.input)` became explicit arguments, because a readonly tuple can't be spread.

## Failures

None.

## Gaps

- **Load-error screen** ("Couldn't load your data on this device. Reload to try again."). This copy was approved in the plan but isn't in the spec's UI contract, so it has no E2E test. `router.test.tsx` covers the message. The "Reload" click is untested at every level.
- **Real hidden tab or locked phone (AC18a).** The E2E test models it with `page.clock.fastForward`, which fires due timers at most once, like a throttled tab. Playwright can't truly hide a tab.
- **Real audio, vibration and wake lock (AC13, AC14, AC18).** The E2E tests stub `navigator.vibrate` and `navigator.wakeLock` and count `AudioContext.createOscillator` calls. They check the app makes the calls, not what the device does.
- **iOS Safari.** Only mobile Chrome (Pixel 7) runs. iOS audio unlock and the lack of the Vibration API there are untested.
