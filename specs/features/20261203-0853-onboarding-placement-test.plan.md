# Plan: onboarding, placement test and program assignment (milestone 2)

Spec: [20261203-0853-onboarding-placement-test.md](20261203-0853-onboarding-placement-test.md)

## Approach

Four layers, each following `CLAUDE.md`:

1. **Catalog.** `scripts/generate-catalog.ts` parses the `insert ... values` statements in `supabase/seed.sql` and writes `src/data/catalog/catalog.json`, which is committed and uses camelCase keys. The parser is a pure module (`src/data/catalog/parseSeed.ts`) shared by the script and a Vitest test. The test reads the seed with Vite's `?raw` import (`import seedSql from '../../../supabase/seed.sql?raw'`), regenerates the catalog in memory and compares it to the committed JSON, so a stale JSON fails `npm run check` (AC3). `tsconfig.app.json` has no Node types, so the test can't import `node:fs`. The JSON is imported into the bundle, so the Workbox precache already covers it and nothing needs fetching at runtime (AC2).
2. **Domain.** Pure functions in `src/domain/`:
   - `assignProgram(results, catalog)`: program level from the `SPEC.md` thresholds, then the program of that level, then a starting level for every chain in that program (the placement rule for push, squat and plank, otherwise the slot's `default_level`).
   - `dayExercises(programSlug, chainLevels, catalog)`: each day's exercises in slot order, at the user's levels.

   They take no time and no randomness.
3. **Data.** Dexie arrives now, not in milestone 3 (spec decision). `src/data/db.ts` is `db.version(1)` with three tables. `onboardingRepository` saves the placement result, the program and the chain levels in one `rw` transaction (AC23) and reads them back. IDs come from `crypto.randomUUID()`. Screens use only the repository.
4. **UI.** Routing uses React Router data-router loaders and an action:
   - Redirects that depend on saved data run in loaders (AC4, AC7, AC29, AC31).
   - In-progress answers live in memory in an `OnboardingLayout` route, shared through `<Outlet context>`. Steps redirect to `/onboarding` when an earlier answer is missing (AC6, AC8).
   - Saving is a route action on `/onboarding/plank`. `PlankScreen` submits a form with the three values as fields (`pushUps` and `squats` from the draft, `plankSec` from its stepper). The action validates them with `parsePlacementForm`: each field must be present and a whole number from 0 to 999, otherwise it returns `{ error: 'save-failed' }` and nothing reaches `assignProgram` or IndexedDB. Valid values are assigned and saved, then the action returns `redirect('/onboarding/result')`. A failed write also returns `{ error: 'save-failed' }` (AC25). The action gives the busy state and blocks a double tap.
   - On the error state, the bottom primary button becomes "Try again" (it re-submits the same form) in place of "See my program", so the screen keeps one primary action.
   - Timers measure elapsed time from timestamps (`Date.now()` on start). The interval only triggers re-renders, so a hidden tab or a locked phone loses no time (AC18a). Playwright's clock controls both. The countdown shows `ceil(remaining)`, so it reads "60 s" at start and "0 s" only when finished. The stopwatch shows `floor(elapsed)` (AC19: 47.8 s → 47).

New shared building blocks for M3 to reuse: `Button`, `Stepper`, `Timer`, `ScreenHeader`, `useCountdown`, `useStopwatch`, `useWakeLock`, `playTone` and `vibrate`.

**Decisions recorded with the user (2026-12-03):**
- **Node 22.18 minimum.** The generator is TypeScript run by plain `node` (type stripping is unflagged from 22.18). The floor moves from 22.12 to 22.18 in `package.json` `engines`, the `package-lock.json` root entry (via `npm install --package-lock-only`), `CLAUDE.md` line 13, `README.md` line 7 and `docs/architecture.md` line 35. `.node-version` stays 24.
- **Load-error copy (approved).** If IndexedDB can't be read during a loader, a route `errorElement` shows "Couldn't load your data on this device. Reload to try again." (`role="alert"`) with a "Reload" button. No raw error text.
- **Reload on the push-ups step** stays on that step (spec AC8, revised).

**Tradeoff for the reviewer:**
- **No `userId` on local rows.** Guests have no user. Milestone 5 attaches `user_id` when it uploads. `userPrograms` is a single row and `userChainLevels` is keyed by `chain`, matching the one-per-user model in `SPEC.md`. A save clears both tables before writing, so no chain from an earlier program survives.

## Coverage

| Item | Change |
|---|---|
| AC1 catalog contents | `catalog.json` generated from the seed; `catalog.test.ts` checks the counts 37/3/6/38/14 and sample rows |
| AC2 catalog offline | JSON imported into the JS bundle, which is precached by the existing Workbox config |
| AC3 stale JSON fails check | `catalog.test.ts` compares `parseSeed(seed.sql)` with `catalog.json` |
| AC4 `/` → `/onboarding` on fresh install | `homeLoader`: no saved program → `redirect('/onboarding')` |
| AC5 intro | `OnboardingIntroScreen` |
| AC6 deep link without earlier answers | `useOnboardingDraft` + `<Navigate to="/onboarding" replace>` in the squats and plank screens; `resultLoader` redirects when nothing is saved |
| AC7 onboarded → `/` | `requireNoProgramLoader` on the `/onboarding` layout route |
| AC8 nothing saved mid-test | draft only in `OnboardingLayout` state; the only write is the plank action. A reload on squats or plank loses the draft, so the AC6 guard sends the user to `/onboarding`. A reload on push-ups re-renders the step with the stepper at 0 |
| AC9–AC11 push-ups | `PushUpsScreen`, with the cue from the catalog (`push_up`); `Stepper`; `ScreenHeader` back to `/onboarding` |
| AC10 stepper 0–999 | `Stepper` clamps typed values and button presses |
| AC12–AC16 squats | `SquatsScreen` + `useCountdown(60)` + `Timer` ("Time left"); cue `bodyweight_squat`; `playTone` and `vibrate` on natural end only; returning from plank shows the stepper with the saved count |
| AC13, AC18 screen awake | `useWakeLock(active)` while a timer runs |
| AC14 tone always | `playTone()`; audio context unlocked on the "Start timer" tap (iOS) |
| AC17–AC20 plank | `PlankScreen` + `useStopwatch` + `Timer` ("Time held"); stepper prefilled with `floor(elapsed)`; cue `plank` |
| AC18a real elapsed time | timestamp-based hooks; recompute on `visibilitychange` and on every tick |
| AC20, AC23 save | form fields → `plankAction` → `parsePlacementForm` (present, whole, 0–999) → `assignProgram` → `onboardingRepository.saveOnboarding` (one transaction) → `redirect('/onboarding/result')` |
| AC21, AC22 assignment | `src/domain/placement.ts`, table tests |
| AC24 offline | nothing in the flow touches the network; the E2E is `/qa`'s |
| AC25 save error | action returns `{ error: 'save-failed' }` for invalid input or a failed write; `PlankScreen` shows the alert, swaps "See my program" for "Try again" (re-submits), and keeps its values |
| AC26–AC28 result | `resultLoader` + `PlacementResultScreen`; `dayExercises` builds the lists |
| AC29 result reload | `resultLoader` reads saved data; none → `/onboarding` |
| AC30 basic home | `HomeScreen` reads `homeLoader` data: program name, "Next workout: " + the day name for `nextDayCode` |
| AC31 persistence | Dexie (IndexedDB) + loaders |
| UI contract: routes table | `src/app/router.tsx` |
| UI contract: labels | verbatim in the screens; copy lives in each screen file |
| UI contract: timer roles | `Timer` renders `role="timer"` with `aria-label`, sized with the new `--font-size-timer` token so it is larger than the `h1` |
| UI contract: one spinbutton per screen | `Stepper` renders `<input type="number">` with a label, plus "Decrease" and "Increase" buttons |
| Key state: loading | router `hydrateFallbackElement`: an empty screen shell, no spinner |
| Spec Summary: doc updates | `SPEC.md`, `CLAUDE.md`, `README.md`, `docs/design-brief.md` and `docs/architecture.md` edited by hand (see Docs). `docs/flows/` is left to the post-commit hook; after the commit I check it and hand-fix anything it missed |

## Files to change

### UI: app shell and routes
- `src/app/router.tsx`: new route tree. `/` with loader; `/onboarding/result` with loader; `/onboarding` layout with loader, plus children index, `push-ups`, `squats` and `plank` (with action); `errorElement`; `hydrateFallbackElement`.
- `src/app/loaders.ts`: `homeLoader`, `requireNoProgramLoader`, `resultLoader`, `plankAction`. They call only repositories and domain code.
- `src/app/parsePlacementForm.ts`: `FormData` → `PlacementResults | null`. Every field must be present and a whole number from 0 to 999.
- `src/app/OnboardingLayout.tsx`: holds the draft `{ pushUps?, squats? }` in state and exposes it through the outlet context.
- `src/app/useOnboardingDraft.ts`: typed `useOutletContext` wrapper.
- `src/app/RouteError.tsx` (+ `.module.css`): load-error state (copy pending approval, see Approach).

### UI: screens
- `src/screens/HomeScreen.tsx` / `.module.css`: basic home from loader data.
- `src/screens/OnboardingIntroScreen.tsx` / `.module.css`
- `src/screens/PushUpsScreen.tsx` / `.module.css`
- `src/screens/SquatsScreen.tsx` / `.module.css`
- `src/screens/PlankScreen.tsx` / `.module.css`
- `src/screens/PlacementResultScreen.tsx` / `.module.css`

### UI: components and hooks
- `src/components/Button.tsx` / `.module.css`: primary (full width, bottom) and secondary variants, with a `busy` prop (`aria-busy`, ignores taps while busy).
- `src/components/Stepper.tsx` / `.module.css`: labelled number input with "Decrease" and "Increase"; whole numbers, clamped to [min, max] (0–999 here).
- `src/components/Timer.tsx` / `.module.css`: `role="timer"`, `aria-label`, text "`<n> s`", the largest text on screen.
- `src/components/ScreenHeader.tsx` / `.module.css`: top-left "Back" link and the `h1`.
- `src/hooks/useCountdown.ts`: `start`, `stop`, `restart`, `remaining`, `status` (`idle`, `running`, `stopped`, `finished`) and an `onFinish` callback; timestamp-based.
- `src/hooks/useStopwatch.ts`: `start`, `stop`, `restart`, `elapsedSec`, `status`; timestamp-based.
- `src/hooks/useWakeLock.ts`: requests `navigator.wakeLock` while active, re-requests when the page becomes visible, releases on stop or unmount. If the API is missing or the request is rejected, it marks itself unsupported; this is handled explicitly, never with an empty catch.
- `src/platform/feedback.ts`: `unlockAudio()` (called on the start tap), `playTone()` (one short Web Audio oscillator beep), `vibrate()` (no-op when unsupported).

### Styling tokens
- `src/styles/tokens.css`, added before use:
  - `--font-size-3xl: 2.5rem` for the stepper's number
  - `--font-size-timer: 4.5rem` for the timer, the largest text on screen
  - `--color-danger-surface` (a dark red tint) and `--border-width: 2px` for the alert box
  - `--content-max-width: 32rem` for the centered column on larger screens

  The full-width bottom button uses the existing spacing tokens.

A new `src/hooks/` folder holds reusable React hooks. A new `src/platform/` folder holds browser-API wrappers, so screens and hooks stay testable with simple mocks.

### Domain
- `src/domain/placement.ts`: `PlacementResults` type, `programLevelFor(results)`, `startingLevel(test, value, rules)`, `assignProgram(results, catalog) → { programSlug, chainLevels: { chain, level }[] }`.
- `src/domain/program.ts`: `dayExercises(programSlug, chainLevels, catalog) → { dayCode, dayName, exercises: Exercise[] }[]`.

### Data
- `src/data/catalog/parseSeed.ts`: parses the `insert into <table> (...) values (...), ...;` statements. Handles `--` comments, `'...'` strings with `''` escapes, `null`, `true`/`false` and integers, then maps to camelCase catalog types.
- `src/data/catalog/types.ts`: `Exercise`, `Program`, `ProgramDay`, `ProgramSlot`, `PlacementRule`, `Catalog`.
- `src/data/catalog/catalog.json`: generated, committed.
- `src/vite-env.d.ts` (only if `vite/client` types don't already cover `?raw`): type for the `?raw` import.
- `src/data/catalog/index.ts`: `catalog: Catalog`. It imports the JSON; the `as Catalog` cast carries a comment explaining why it is safe (the file is generated by `parseSeed` and checked against the seed by `catalog.test.ts`). Also lookup helpers `exerciseAt(chain, level)` and `exerciseBySlug(slug)`.
- `src/data/db.ts`: Dexie `PlainFitDb`, version 1.
- `src/data/onboardingRepository.ts`: `saveOnboarding({ results, assignment, now })` and `getSavedProgram() → { program, placementResult, chainLevels, nextDayCode } | null`.

### Tooling and config
- `scripts/generate-catalog.ts`: reads `supabase/seed.sql`, writes `src/data/catalog/catalog.json` (formatted, stable key order).
- `package.json`: script `"catalog:generate": "node scripts/generate-catalog.ts"`; dependency `dexie`; dev dependency `fake-indexeddb`; `engines.node` `>=22.18`.
- `package-lock.json`: root `engines` updated by `npm install --package-lock-only`.
- `tsconfig.node.json`: add `scripts` to `include`.
- `src/test/setup.ts`: `import 'fake-indexeddb/auto'`; delete the Dexie database after each test.

### Docs (Spec Summary, open question 1, Node decision)
- `SPEC.md`: remove the health check from "User flow" step 1; milestone 2 includes local storage for onboarding data.
- `CLAUDE.md`: Node 22.18 (line 13); Dexie "from milestone 2"; the data-layer testing line says milestone 2; `npm run catalog:generate` under Commands; `src/hooks/` and `src/platform/` under Layout.
- `README.md`: "Requires Node.js 22.18+ (24 recommended)."
- `docs/design-brief.md`: principle 5 drops the health-check mention. The Components section documents Button, Stepper, Timer and ScreenHeader (purpose, variants, when to use, accessibility notes), replacing "Not built yet".
- `docs/architecture.md`: Node 22.18 (line 35); Dexie M2, not M3 (lines 35 and 68); planned routes without the health check (line 104). The hook updates the rest (built status, routes); I check it after the commit.

### Database
- None. The catalog schema and seed are unchanged.

## Migrations

- **Supabase:** none.
- **Dexie:** `db.version(1)`, the first version, so it has no upgrade function:
  - `placementResults`: `'id, takenAt'`, with rows `{ id, pushUpsMax, squats60s, plankSec, takenAt }`
  - `userPrograms`: `'id'`, with rows `{ id, programSlug, startedAt, nextDayCode }`. One row; saving clears the table first.
  - `userChainLevels`: `'chain'`, with rows `{ chain, level, updatedAt }`

  Timestamps are ISO strings. Rollback while unreleased: delete the database. Once released, any change goes in a `version(2)` with an upgrade function.

## Tests to add

All Vitest, next to the code.

| File | Level | Covers |
|---|---|---|
| `src/data/catalog/parseSeed.test.ts` | unit | AC1, AC3 (parser correctness): strings with `''`, `null`, booleans, comments between rows, several tables, a malformed statement throws |
| `src/data/catalog/catalog.test.ts` | unit | AC1 (counts and sample rows such as `archer_push_up` per_side, `beginner_3x` est 20); AC3 (JSON equals the seed parsed in memory) |
| `src/domain/placement.test.ts` | unit, table | AC21 every row; AC22 program thresholds (push 5/6 and 24/25, squats 19/20 and 44/45, plank 29/30 and 89/90) and every placement-rule boundary from AC22; chains with no rule use `default_level`; one level per chain |
| `src/domain/program.test.ts` | unit | AC28 lists for 3/25/40; an advanced example; slot order |
| `src/data/onboardingRepository.test.ts` | integration (`fake-indexeddb`, real Dexie) | AC23 all three tables written; survives closing and reopening the db (AC31); a failure mid-transaction saves nothing; `getSavedProgram` returns null when empty; a second save with a different program leaves one program row and only the new program's chains |
| `src/app/parsePlacementForm.test.ts` | unit | AC10, AC23: valid values parse; a missing field, a decimal, −1, 1000 or letters → null |
| `src/components/Stepper.test.tsx` | component | AC10: increase, decrease, no-op at 0 and 999, typed 1500 → 999, typed −3 or letters → 0, decimals dropped |
| `src/components/Timer.test.tsx` | component | role, name, "`<n> s`" text |
| `src/hooks/useCountdown.test.ts` | unit (fake timers) | AC13, AC14, AC18a: "60" at start and at 0.5 s (ceil), "59" at 1 s, "0" and finished at 60 s, finish callback once, stop with no callback, restart, a 20 s jump while hidden (AC18a), a jump past 0 → finished |
| `src/hooks/useStopwatch.test.ts` | unit (fake timers) | AC18, AC19, AC18a: counts up, stop freezes, restart, 47.8 s → 47, a 20 s hidden jump |
| `src/hooks/useWakeLock.test.ts` | unit | AC13, AC18: requests while active, releases, unsupported is a no-op, a rejected request does not throw, re-requests on visible |
| `src/platform/feedback.test.ts` | unit | AC14: `vibrate` calls the API when present and is a no-op otherwise; `playTone` creates an oscillator after unlock; no AudioContext → no throw |
| `src/screens/OnboardingIntroScreen.test.tsx` | component (memory router) | AC5 labels and navigation |
| `src/screens/PushUpsScreen.test.tsx` | component | AC9 copy and cue, AC11 Next keeps the value, Back |
| `src/screens/SquatsScreen.test.tsx` | component (fake timers) | AC12–AC16: start, countdown text, "Time's up" and tone at 0, Stop with no tone, stepper after the end, Restart timer, Next, Back keeps push-ups |
| `src/screens/PlankScreen.test.tsx` | component | AC17–AC20, AC25: stopwatch, prefill, Restart, "See my program" saves and navigates, a failed save shows the alert, keeps values, replaces "See my program" with "Try again", and "Try again" retries |
| `src/screens/PlacementResultScreen.test.tsx` | component | AC26–AC28 for 3/25/40 |
| `src/screens/HomeScreen.test.tsx` (changed) | component | AC30 |
| `src/app/router.test.tsx` | integration (memory router, real loaders, `fake-indexeddb`) | AC4, AC6, AC7, AC8, AC29 redirects; the full flow 3/25/40 to home; `errorElement` shows the alert copy when the repository rejects |

The E2E tests (AC2, AC24, AC31 offline/relaunch, Playwright clock) belong to `/qa`.

## Risks and assumptions

- **Node 22.18 floor.** Anyone on Node 22.12–22.17 must upgrade. CI and deploys (24) are unaffected.
- **Seed parser scope.** It handles only the SQL forms used in `seed.sql`. A new SQL form makes it throw loudly, and the catalog test fails. That's acceptable for a seed under our control.
- **Playwright clock and `Date.now()`.** The timer hooks use `Date.now()` and `setInterval`, both controlled by `page.clock`. `performance.now()` isn't used, so it can't drift.
- **Tone in tests.** jsdom has no AudioContext. `feedback.ts` treats a missing AudioContext as "no sound" (explicit branch), and screen tests mock `playTone` to assert calls.
- **iOS storage eviction** can drop the saved program, and onboarding then runs again. This is known and out of scope.
- **Smoke E2E.** `/` now redirects to `/onboarding`, which keeps the heading "PlainFit" and the tagline, so `e2e/smoke.spec.ts` should pass unchanged. The offline smoke test reloads at `/onboarding` after the redirect, which the SW navigation fallback covers.
- **`react/only-export-components`.** Loaders live in `loaders.ts`, not in component files, to keep the lint rule clean.
