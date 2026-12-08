# Onboarding: placement test and program assignment

A new user takes a timed placement test: max push-ups, squats in 60 seconds and a plank hold, or only the ones for the exercise types they chose (see [exercise types](exercise-types.md)). The app assigns a program and a starting level per chain, saves them on the device, and from then on opens the home screen. Rules: `SPEC.md` ("User flow" step 2) and the seed header. See [architecture](../architecture.md).

## Who
- Anyone without a saved program: a guest, or a signed-in user whose account has no data yet. For a signed-in user the saved results sync to the account (see [account and sync](account-and-sync.md)).
- Works offline after the first visit: the catalog is bundled in the JS and nothing in the flow touches the network.

## User-visible steps
1. **First run.** With no saved program, `/` redirects to `/onboarding`. The intro shows "PlainFit", "Bodyweight workouts at home.", a line explaining the three tests, and "Start placement test", which runs all three tests with all types selected. A link "Choose exercise types" (shown to everyone) opens `/onboarding/exercises`, where the user can uncheck types first (see [exercise types](exercise-types.md)). Only the checked tested types' steps then run, in the order push-ups, squats, plank; with none checked, that screen submits directly. For a guest, a link "Already have an account? Sign in" opens `/account`, so a returning user on a new device can skip the test (see [account and sync](account-and-sync.md)); a signed-in user doesn't see it. There is no health check (removed 2026-12-03).
2. **Push-ups** (`/onboarding/push-ups`). Instruction, the Push-up cue from the catalog, and a stepper "Push-ups done" starting at 0 (whole numbers 0–999; typed values are clamped). "Next" goes to the next step that runs. "Back" returns to `/onboarding/exercises` (checkboxes kept) if the user came through it, else to the intro. On every step, "Back" goes to the previous step that runs, with its values kept. Whichever step is last shows "See my program" instead of "Next" and submits.
3. **Squats** (`/onboarding/squats`). Instruction, the Bodyweight Squat cue and "Start timer". The countdown "Time left" runs from "60 s" with a "Stop" button and keeps the screen awake. At 0 s: one short tone, a vibration where supported, and "Time's up". "Stop" ends it early with no tone. Then a "Squats done" stepper appears with "Restart timer" and "Next". "Back" returns to push-ups with the value kept.
4. **Plank** (`/onboarding/plank`). Instruction, the Plank cue and "Start". The stopwatch "Time held" counts up from "0 s" and keeps the screen awake. "Stop" shows a "Seconds held" stepper prefilled with the whole seconds elapsed (47.8 s → 47), plus "Restart" and "See my program". "Back" returns to squats with values kept.
5. **Save.** "See my program" submits the selection and the values of the tests taken. The program level uses the `SPEC.md` thresholds on the tests taken only:
   - beginner if any test is below its line;
   - advanced if every test meets its line;
   - otherwise intermediate;
   - beginner when no test was taken.

   A tested chain starts from `placement_rules`. Every other chain of the adapted workouts starts from its slot's `default_level` (an added slot's comes from the slot it copies). Unselected chains get no level. Everything is saved in one transaction. If assignment or saving fails, the submitting screen stays with its values, shows "Couldn't save your results on this device. Try again." (`role="alert"`), and the primary button becomes "Try again". Tapping "Restart" hides that error (and the button reads "See my program" again) until the next submission fails.
6. **Result** (`/onboarding/result`). "Your program", the program name, description, "3 days a week · about <n> min", the results of the tests taken only (no list with none), the line "You alternate the two workouts: A, B, A one week, then B, A, B the next.", and two lists naming each adapted day's exercises in workout order at the starting levels. Each list is a region headed "Workout <code>: <name>": "Workout A: Push, legs and hips" for every program, and "Workout B: Push, legs and core" (beginner) or "Workout B: Shoulders, legs and core" (intermediate, advanced). "Go to home" goes to `/`.
7. **Home** (`/`). "PlainFit", the program name and "Next workout: Workout A: Push, legs and hips", and "Start workout" (see [workout player](workout-player.md)), plus the streak, the next workout's exercises and a "History" link (see [home and history](home-and-history.md)). Reloads, reopened tabs and offline relaunches land here; onboarding is not shown again.

Routing rules:
- With a saved program, `/onboarding`, `/onboarding/exercises`, `/onboarding/push-ups`, `/onboarding/squats` and `/onboarding/plank` redirect to `/`.
- Without one, `/onboarding/result` redirects to `/onboarding`. These steps also redirect to `/onboarding`: squats or plank opened without the earlier answers from this visit, and a step for a type unchecked in this visit's selection.
- In-progress answers and the selection live in memory only. With no selection in memory, all ten types count as selected. A reload on squats or plank restarts the test with nothing saved; a reload on push-ups stays there with the stepper at 0 and continues with all three tests.
- If local data can't be read in a loader, every route shows "Couldn't load your data on this device. Reload to try again." (`role="alert"`) with a "Reload" button. Raw errors are never shown.

Timers measure elapsed time from timestamps, so a hidden tab or a locked phone loses no time; a countdown that passed 0 s meanwhile shows "Time's up" on return.

## Files
- Routes and loaders: `src/app/router.tsx` (route tree, `errorElement`, empty-frame `hydrateFallbackElement`), `src/app/loaders.ts` (`homeLoader`, `requireNoProgramLoader`, which returns `{ signedIn }` for the intro's sign-in link on route id `onboarding`, `resultLoader`, `onboardingAction` on the exercises screen and every step, any of which can submit), `src/app/parsePlacementForm.ts` (form → selected types, tests run and results; a whole number 0–999 for each test run, nothing for the others), `src/app/OnboardingLayout.tsx` + `src/app/useOnboardingDraft.ts` (in-memory draft via outlet context: answers, `types`, `tests`, `viaSelection`; the layout supplies default tests, types and the first step's Back target), `src/app/RouteError.tsx`.
- Screens: `src/screens/OnboardingIntroScreen.tsx`, `ExerciseTypesScreen.tsx` (see [exercise types](exercise-types.md)), `PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`. The steps take `basePath` (default `/onboarding`), `submitLabel` (default "See my program") and `saveErrorMessage`, so the retest and `/exercises` reuse them. Their next and previous steps come from `src/screens/placement/steps.ts`; the submitting screen uses `PlacementForm.tsx`, `usePlacementSubmit.ts` and `PlacementAlerts.tsx`. `PlacementResultScreen.tsx` (day lists via `src/screens/placement/ProgramDays.tsx`), `HomeScreen.tsx`; shared step styles in `Onboarding.module.css`.
- Components: `src/components/Screen.tsx`, `ScreenHeader.tsx`, `Button.tsx`, `Stepper.tsx`, `Timer.tsx`.
- Hooks and platform: `src/hooks/useCountdown.ts`, `useStopwatch.ts`, `useWakeLock.ts`; `src/platform/feedback.ts` (`unlockAudio`, `playTone`, `vibrate`).
- Domain: `src/domain/placement.ts` (`programLevelFor` on the tests taken, `placementLevel`, which is null for a test not taken, and `assignProgram` with a selection), `src/domain/exerciseTypes.ts` (adapted days, `testsFor`), `src/domain/program.ts` (`dayExercises` over the adapted days, `workoutLabel`, which builds "Workout <code>: <name>" for both the result screen and home).
- Data: `src/data/catalog/` (`catalog.json`, `parseSeed.ts`, `types.ts`, `index.ts` with `exerciseAt` and `exerciseBySlug`), `src/data/db.ts`, `src/data/onboardingRepository.ts` (`saveOnboarding`, `getSavedProgram`, which also returns the program's `startedAt`).
- Tooling: `scripts/generate-catalog.ts` (`npm run catalog:generate`).
- Tests: `*.test.ts(x)` next to each of the above; `src/app/router.test.tsx` covers redirects, the full flow and the load error; `src/test/renderRoute.tsx` holds the shared route-test helpers. `e2e/onboarding.spec.ts` runs the flow on the production build: routing and redirects, each step, timers on Playwright's clock (including a throttled tab), a forced save failure with "Try again", program assignment per level, persistence across tabs, and the whole flow offline. It stubs vibration and wake lock and counts tone calls.

## Data
- Catalog: `src/data/catalog/catalog.json`, generated from `supabase/seed.sql` and bundled (precached by the service worker). `catalog.test.ts` fails `npm run check` if it is stale. Day names come from the catalog at load time, never from saved data, so a seed rename reaches existing users on the next app update without redoing onboarding.
- IndexedDB database `plainfit`, tables from Dexie version 1 (version 2 adds the workout tables, see [workout player](workout-player.md); no `user_id` on rows; timestamps are ISO strings):
  - `placementResults` (`id, takenAt`): `pushUpsMax`, `squats60s`, `plankSec` (each null for a test not taken), `takenAt`. A retest's row also has an unindexed `retest` (see [placement retest](placement-retest.md)), and a test for a type added later has `addedType` (see [exercise types](exercise-types.md)).
  - `userPrograms` (`id`): one row, `programSlug`, `startedAt`, `nextDayCode` (`"A"`), and later an optional `retestDismissedAt`.
  - `userChainLevels` (`chain`): `level`, `updatedAt`, one row per chain of the assigned program.
- `saveOnboarding` writes all three in one `rw` transaction and clears `userPrograms` and `userChainLevels` first, so no chain from an earlier program survives. In the same transaction it writes the selection to `userExerciseTypes` (Dexie version 4). With all types selected it writes no row, unless an earlier one exists; then it replaces that row with all types.
- `getSavedProgram` returns null without a program. Otherwise it reads the program with its current placement result (`currentPlacement`: the newest test that put the user on this program, skipping `addedType` rows; with one device's data simply the newest) and `exerciseTypes` (all ten without a row).
- Dexie version 3 adds the sync outbox; every write here is recorded for sync (see [account and sync](account-and-sync.md)).

## Known limitations
- A test in progress is not saved across reloads.
- The test can be retaken later from home's 5-week prompt or `/history`; the retest reuses these steps (see [placement retest](placement-retest.md)). The placement results set the first workout's targets (see [workout player](workout-player.md)).
- `/onboarding/result` stays reachable with a program; after a retest it shows the retest's results.
- The squat count can't be entered without running the countdown; tapping "Stop" right after "Start timer" is the workaround.
- The tone always plays during onboarding; the "Sound" switch exists only in the workout player. iOS plays audio only after the "Start timer" tap unlocks it, and has no vibration.
- For a guest, data is on this device only; iOS may evict IndexedDB, and onboarding then runs again. A signed-in user signs in again from the intro's link instead.
