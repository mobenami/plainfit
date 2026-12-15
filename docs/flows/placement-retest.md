# Placement retest: the 5-week prompt and retaking the test

From week 5 of a program, home prompts the user to retake the placement test; `/history` links to it any time. The retest reuses onboarding's steps, running only the placement tests of the Automatic tested types plus that of a picked placement exercise (Push-up, Bodyweight Squat, Plank), never exercise tests (see [exercise types](exercise-types.md)). Its results can move the program up and raise chain levels, but never lower either, and only slots whose level changed restart their targets. A result screen compares the new results with the previous ones and lists what changed. Rules: `specs/features/20261203-1627-placement-retest.md` (milestone 4, part 2). See [architecture](../architecture.md).

## Who
- Guests and signed-in users with a saved program. A signed-in user's retest and "Not now" sync to the account (see [account and sync](account-and-sync.md)).
- Works fully offline after the first visit: everything is local.

## User-visible steps
1. **Prompt on home** (`/`). A card "Time for a placement retest" (`h2`) with "Three quick tests check that your program still fits. Your levels won't go down." With fewer retest tests (`retestTests`), the body starts "Two quick tests check…" or "A quick test checks…" instead. Then come a link "Retake test" to `/retest` and a secondary button "Not now". It shows when all of these hold:
   - the program week (7-day blocks from `startedAt`, the same weeks as deload) is 5 or later;
   - no retest was taken and "Not now" wasn't tapped in or after the latest 5-week mark that has started (week 5, 10, 15…). A retest before the mark doesn't count: a retest in week 2 still prompts in week 5;
   - no workout is in progress;
   - the selection has at least one retest test: an Automatic tested type (Push, Squat, Plank) or a picked placement exercise.
   
   The primary action stays "Start workout", and in a deload week the deload note shows too. "Not now" hides the prompt until the next mark (a tap in week 5 hides it through week 9). It is submitted without making "Start workout" busy; if saving fails, the prompt stays with "Couldn't save this on this device. Try again." (`role="alert"`) and "Not now" retries.
2. **Link on history.** `/history` shows "Retake placement test" to `/retest`, with or without workouts, unless the selection has no retest test (see [home and history](home-and-history.md)).
3. **Intro** (`/retest`). "Placement retest" (`h1`) with "Back" to `/` and the primary "Start retest", which opens the first selected test. With all three tested types selected, the text reads "The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold." With fewer it reads "Tests for the exercise types you train: <list>." (e.g. "push-ups and a plank hold"). With a workout in progress it shows "Finish or end your workout first. Then you can retake the test." and "Resume workout" (opens `/workout`, unlocking audio) instead.
4. **Steps** (`/retest/push-ups`, `/retest/squats`, `/retest/plank`). Identical to onboarding's steps 2–4 (see [onboarding](onboarding-placement.md)): same headings, cues, exercise demos, steppers, timers, tone, vibration and wake lock. Only the selected tested types' steps run, in test order. "Back" moves within `/retest`: the first step goes back to the intro, each later step to the previous one. The last step's submit reads "See my results".
5. **Save.** "See my results" saves the results and applies them in one transaction, then opens `/retest/result`. If saving fails, the last step keeps its values, shows "Couldn't save your results on this device. Try again." (`role="alert"`) and the button becomes "Try again"; nothing changes. Nothing is saved, and the same save error shows, when the results don't match the current selection's tests (e.g. the selection changed in another tab). If a workout was started in another tab meanwhile, nothing is saved and the last step shows "Finish or end your workout first. Then you can retake the test." (`role="alert"`).
6. **Result** (`/retest/result`). "Retest results" (`h1`), the results of the tests taken, each with that test's latest earlier result ("Push-ups: 14 (was 3)", "Squats in 60 s: 18 (was 15)", "Plank: 30 s (was 25 s)"). "(was n)" is left out for a test never taken before ("Push-ups: 14"). Then comes a "What changed" section (`h2`) with one item per change:
   - a program change: "New program: <name>", its description and "<n> days a week · about <n> min";
   - each chain that went up, in the adapted new program's order (Workout A, then B): "<old exercise> → <new exercise>" ("Knee Push-up → Push-up"). Chains new to the program aren't listed;
   - nothing changed: "Your program and levels stay the same."
   
   Then the rotation line and the two day regions as on the onboarding result, at the current levels with exercise thumbnails (shared `ProgramDays`, headed `h2` here), and the primary "Go to home". It always shows the most recent retest, after a reload or in a new tab.

## What a retest changes
- **Program:** moves only up. The level is assigned from the tests taken only, as in onboarding. If the new results assign a higher level (beginner < intermediate < advanced), the program changes; otherwise it stays, even with lower results.
- **Same program:** each tested chain that was retested takes the higher of its current level and its new placement level. Every other chain keeps its level.
- **Program change:** every chain of the new program's adapted workouts takes the higher of its current level (if any) and its starting level there (placement level for push, squat and plank, else the slot's `default_level`). The next workout becomes Workout A and week 1 restarts on the retest day, so deload weeks, the prompt and the streak's weeks count from it (a program change in a deload week ends that deload; the streak starts again at 0). Chains of the old program that the new one doesn't use, and unselected chains, keep their rows.
- **Targets:** a slot starts fresh (as after onboarding; see [workout player](workout-player.md)) only when the retest set its chain's level: a raised chain, or every chain on a program change. Other slots keep exactly the targets they'd have had without the retest, including a slot with no history, which still uses the earlier test's 65%.
- **Picked types:** a retest never sets or raises a picked type's chain level, and "What changed" never lists one, even when its placement exercise was retested. That retest result becomes the picked exercise's latest test, which matters only for a picked slot with no history yet (its 65% basis). A program change keeps the picks and applies them to the new program's slots, which start from that basis since they have no history there.
- "about <n> min" under a new program is scaled to the next workout's exercise count (see [exercise types](exercise-types.md)).
- **Unchanged:** workout history, saved plans, the break rule and the sound setting. The "New" tag still compares with the onboarding test, so a variant a retest moves the user to is tagged "New" until a set of it is logged.

Routing rules:
- Every `/retest` route redirects to `/onboarding` without a saved program, and to `/` when the selection has no retest test. `/retest/result` redirects to `/` with no retest yet.
- With a workout in progress, the step routes redirect to `/retest`.
- Answers in progress live in memory (onboarding's layout and draft are reused). A reload on a later step, or opening it without the earlier answers, returns to `/retest` with nothing saved. A step for an unselected type does the same.
- If local data can't be read, the shared "Couldn't load your data on this device. Reload to try again." with "Reload" shows. Raw errors are never shown.
- Onboarding routes still redirect to `/` with a saved program; a retest never shows onboarding again.

## Files
- Routes: `src/app/router.tsx` (`/retest` layout with children index, `push-ups`, `squats`, `plank`, each step with `retestAction`; sibling `/retest/result`); `src/app/RetestLayout.tsx` (`OnboardingLayout` with the loader's tests and types, Back to `/retest`); `src/app/retestRoute.ts`:
  - `retestLoader` returns `blocked`, `tests` (from `retestTests`), `types`, `equipment`, `picks` and `testsText`, and redirects without retest tests;
  - `retestStepLoader`, `retestAction`;
  - `retestStepShouldRevalidate`, which skips reloading the submitting step after a failed save so the blocked alert stays;
  - `retestResultLoader` (days and `minutes` via `src/app/savedDays.ts`).

  `src/app/loaders.ts`: `homeLoader` adds `retestDue` and `testCount`; `homeAction` dispatches on `intent`: `dismiss-retest`, otherwise start).
- Screens: `src/screens/RetestIntroScreen.tsx`, `RetestResultScreen.tsx`; `PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx` take `basePath` and `submitLabel` (`src/screens/placement/types.ts`), and any of them can show the `blocked` alert (`PlacementAlerts.tsx`); `src/screens/placement/ProgramDays.tsx` (rotation line and day regions, shared with `PlacementResultScreen.tsx`); `HomeScreen.tsx` (the prompt, "Not now" via `useFetcher`), `HistoryScreen.tsx` (the link).
- Domain: `src/domain/retest.ts`:
  - `applyRetest`: the program, the chain levels to write and the raised chains, for the workout `types` and `picks` (only Automatic types' chains);
  - `retestDue`: the 5-week mark rule;
  - `latestResults`: each test's latest result.

  It reuses `programLevelFor`, `placementLevel` and `assignProgram` from `placement.ts`, `programChains`, `automaticTypes` and `retestTests` from `exerciseTypes.ts`, and `programWeek` from `progression.ts`. The intro's test list comes from `TextFormats.testList` in `src/i18n/formats.ts`, in the app's language (see [language](language.md)).
- Data: `src/data/retestRepository.ts` (`saveRetest`, throwing `RetestBlockedError` with a workout in progress and `StaleSelectionError` when the results don't match the selection's tests; `getLatestRetest`; `dismissRetestPrompt`; `getRetestDue`); `src/data/workoutRepository.ts` (`placementValueFor` finds the placement behind each chain's level).
- Tests: `src/domain/retest.test.ts` (table tests for AC1's prompt dates and the level rules), `src/data/retestRepository.test.ts`, the AC11 target cases in `workoutRepository.test.ts`, `RetestIntroScreen.test.tsx`, `RetestResultScreen.test.tsx`, the prompt cases in `HomeScreen.test.tsx`, the link in `HistoryScreen.test.tsx`, and `router.test.tsx` (full flow, Back links, redirects, save failure, the two-tab blocked save, load errors). E2E: `e2e/placement-retest.spec.ts` (the prompt from week 5 with the deload note, "Not now" until week 10 across reloads, retests before and in week 5, no prompt mid-workout, a failed "Not now"; the history link; the intro and steps with Back keeping values; reload and direct-open redirects; a failed save and "Try again"; the in-progress and other-tab blocks; lower results keeping the program; a raised push chain with untouched targets kept and raised ones fresh; a program change in week 5 restarting Workout A and the deload/prompt weeks; offline; redirects without a program; onboarding closed after a retest). A chain kept above its new starting level and the load error are covered below E2E only.

## Data
- No new table, no Dexie version, no migration: two optional, unindexed fields on existing rows (old rows lack them, which reads as "none"):
  - `placementResults.retest` on a retest's row: `previous` (each test's latest earlier result, null if never taken), `fromProgramSlug`, `toProgramSlug`, `raised` (`chain`, `fromLevel`, `toLevel`). The onboarding row has none. It is stored because the program and levels before a retest can't be derived later.
  - `userPrograms.retestDismissedAt`: the last "Not now". A program change rewrites the row without it.
- `saveRetest` is one `rw` transaction over `workoutSessions` (the in-progress check), `placementResults`, `userPrograms`, `userChainLevels` and `userExerciseTypes` (the selection, read to check the results and pick the chains). The retest's row stores null for each test not taken. It adds the placement row (`takenAt = now`), updates the program on a change (`startedAt = now`, `nextDayCode = 'A'`), and writes `updatedAt = now` only on the chains it set.
- The prompt is due by comparing program weeks of the later of the latest retest's `takenAt` and `retestDismissedAt` with the latest mark.
- The latest retest is the newest placement row with a `retest` field.
- **"was" values** (`latestResults`): per test, the latest non-null value across every earlier placement row by `takenAt`. This includes tests for added types and, after a sync merge, another device's tests.
- **`getSavedProgram`'s result** comes from `currentPlacement`: the newest test that put the user on the current program (an onboarding test assigned to it, or a retest whose `toProgramSlug` is it), else the newest overall, never an `addedType` row. With one device's data that is the newest row, so `/onboarding/result` shows the retest's numbers after a retest. After a sync merge, another device's newer test for another program is skipped.
- Sync carries both fields (`placement_results.retest`, `user_programs.retest_dismissed_at`).

## Known limitations
- `/onboarding/result` stays reachable with a program and shows the latest placement results (the retest's) under "Your program".
- A reopened result screen lists the days at the current levels, so a later level change in a workout shows there; "What changed" always comes from the stored outcome.
- A retest in progress is not saved across reloads. The prompt's weeks use the device's time zone.
- A guest's data is on this device only; iOS may evict IndexedDB.
