# Home and history: streak, last workout and progress charts

Home shows a weekly streak, the next workout's exercises with a "New" tag on a changed variant, and the last workout's results. `/history` lists every ended workout with a progress chart per chain, and `/history/<id>` shows one workout read-only. Everything is computed from data already on the device on every load; the flow writes nothing (the retest prompt's "Not now" belongs to the [placement retest](placement-retest.md)). Rules: `specs/features/20261203-1615-full-home-and-history.md` (milestone 4, part 1). See [architecture](../architecture.md).

## Who
- Guests and signed-in users with a saved program. For a signed-in user, other devices' workouts appear after a sync (see [account and sync](account-and-sync.md)).
- Works fully offline after the first visit: every read is local.

## User-visible steps
A **counted workout** is an ended workout with at least one logged set. Workouts in progress and ended workouts with no sets (kept only for a "Too hard / pain" switch) don't count. A workout's date is the local calendar date it ended.

1. **Home** (`/`). Under "PlainFit" and the program name:
   - **Streak line:** "<n>-week streak · <k> of <d> this week", or just "<k> of <d> this week" when n is 0. Program weeks are 7-day blocks from the program's `startedAt` (the same weeks as deload). k is the counted workouts in the current week (two on one day both count; it can exceed d, e.g. "4 of 3"); d is the program's `daysPerWeek`. A week is complete with at least d counted workouts; the streak is the run of complete weeks ending with the current week if it is complete, else with the week before.
   - **Next workout:** "Next workout: <label>", then a list named "Next workout exercises" with the day's exercises at the current chain levels, each with its exercise thumbnail before the name (decorative, hidden from assistive technology). The day is adapted to the selected exercise types and listed in workout order (see [exercise types](exercise-types.md)). An exercise gets a "New" tag when it isn't the variant its chain started at after the onboarding placement test and no set of it has been logged in an ended workout. A too-hard switch counts as a level change. A chain with no starting level is tagged until logged. The deload / welcome-back notes and "Workout in progress" keep their rules (see [workout player](workout-player.md)); with a workout in progress the list still shows, at the current levels.
   - **Last workout** (`h2`): a link "<label> · <date>" to `/history/<id>` and the summary's per-exercise lines ("Bodyweight Squat: 9, 9 reps"), without thumbnails, or "No sets logged." for a kept empty workout. It is always the most recently ended workout. With none: "No workouts yet. Start your first one."
   - From week 5, the **retest prompt** "Time for a placement retest" with "Retake test" and "Not now". It never shows when no tested type is selected (see [placement retest](placement-retest.md)).
   - An "Exercises" link to `/exercises` (see [exercise types](exercise-types.md)), a "History" link to `/history` and an "Account" link to `/account` (see [account and sync](account-and-sync.md)), always shown, away from the primary "Start workout" / "Resume workout" at the bottom.
2. **History** (`/history`). Heading "History" (`h1`) with "Back" to `/`. With at least one ended workout, two sections in order:
   - **Progress** (`h2`): one chart per chain with a logged set in an ended workout, ordered by first appearance in the current program (Workout A's slots, then B's), other chains after by title. Chains of types that are now unchecked still get their chart. Each is a figure "<title> progress", titled by the most recently logged exercise in the chain. It holds an image "<title>: best set per workout" (a line with one point per counted workout that logged that chain: the highest result, the later variant on a tie; labels on the first and last values and the exercise name where the variant changes) and a visually hidden table "Date", "Exercise", "Best set" ("Dec 1", "Knee Push-up", "6 reps" / "12 reps each side" / "20 s"), oldest first.
   - **Workouts** (`h2`): every ended workout newest first, including kept empty ones, as links "<label> · <date>" to `/history/<id>`.
   
   With no ended workout: "No workouts yet. Start your first one." A workout in progress is never listed. In both states a "Retake placement test" link to `/retest` follows, unless no tested type is selected (see [placement retest](placement-retest.md)).
3. **Workout detail** (`/history/<id>`). The workout label (`h1`), the date, the summary's lines (or "No sets logged.") and the summary's level-change cards (`data-testid="level-change"`), both with exercise thumbnails as on the summary, with "Back" to `/history`. No "Done", no vibration, no wake lock.

Dates read "Dec 1", plus ", <year>" outside the current year ("Dec 30, 2025"), always in English whatever the device language.

Routing rules:
- `/history` and `/history/<id>` redirect to `/onboarding` without a saved program. An unknown id, or the id of the workout in progress, redirects to `/history`.
- If local data can't be read, the shared "Couldn't load your data on this device. Reload to try again." with "Reload" shows.

## Files
- Routes: `src/app/router.tsx` (`/history`, `/history/:id`); `src/app/historyRoute.ts` (`historyLoader` with `canRetest`, `historyWorkoutLoader`); `src/app/loaders.ts` (`homeLoader` adds `streak`, `perWeek`, `nextExercises` (from the adapted day), `lastWorkout`; `workoutTitle` builds "<label> · <date>"). Loaders do all formatting, so screens render strings only.
- Screens: `src/screens/HomeScreen.tsx`, `HistoryScreen.tsx`, `HistoryWorkoutScreen.tsx` (reuses `src/screens/summary/LevelChangeCard.tsx`), `src/screens/history/ProgressChart.tsx` (no chart library: an SVG polyline stretched to the box with `non-scaling-stroke`, with HTML points and labels positioned in percent so text keeps token sizes).
- Components: `src/components/WorkoutLines.tsx` (the lines or "No sets logged."; `thumbnails` on the detail and summary, off on home), shared with the summary; `ExerciseThumbnail.tsx` (see [workout player](workout-player.md) for the drawings).
- Domain: `src/domain/history.ts` (`streak`, `newVariantSlugs`, `progressSeries`, `formatWorkoutDate`; plain `HistorySession` shapes, no data-layer types); `src/domain/workout.ts` (`formatSummaryLines`, returning `FormattedLine` `{ exerciseSlug, text }`); `src/domain/program.ts` (`dayLabel`, throws for a day missing from the catalog); `programWeek` from `progression.ts`.
- Data: `src/data/historyRepository.ts` (`getHistory`: ended sessions with their sets newest first plus the onboarding placement result from `firstPlacementFor`, in one read transaction; `getEndedSession`: null if unknown or active); `src/data/onboardingRepository.ts` (`getSavedProgram` returns `startedAt`).
- Styles: `src/styles/tokens.css` (`--chart-height`, `--chart-stroke-width`, `--chart-point-size`); `src/styles/global.css` (`.visually-hidden`).
- Tests: `src/domain/history.test.ts` (table tests for the streak, "New" tag, series and dates), `historyRepository.test.ts`, `WorkoutLines.test.tsx`, `ProgressChart.test.tsx`, `HomeScreen.test.tsx`, `HistoryScreen.test.tsx`, `HistoryWorkoutScreen.test.tsx`; `router.test.tsx` covers the redirects and load error on the new routes. E2E: `e2e/home-history.spec.ts` (empty state and routing, streak across weeks and after a reload, in-progress and empty kept workouts, last workout and detail, chart order and rows, "New" tag after a level up and a too-hard switch, offline). The in-progress id redirect and the load error are covered only by the unit tests above.

## Data
- Read-only (apart from the retest prompt's "Not now"; the "Exercises" link leads to [exercise types](exercise-types.md)): no new tables, no Dexie version, no migration. Reads `workoutSessions` (the `endedAt` index lists ended sessions newest first and leaves out the active one), `sets`, `userPrograms.startedAt`, `userChainLevels` the `placementResults` rows and the selection (`userExerciseTypes`).
- The "New" tag's starting variants are recomputed with `assignProgram` of the basis test and the current selection, so an added slot's chain has its copied starting level. The basis test is the earliest onboarding test (never a retest or a test for an added type) assigned to the current program, else the earliest such test (`firstPlacementFor` in `src/domain/placement.ts`). With one device's data that is the first test; after a sync merge it skips another device's test for another program.
- Home and history read every ended session and its sets on each load (fine at v1 volumes).

## Known limitations
- No editing, deleting or exporting workouts; no paging, filtering or search; charts aren't interactive.
- Chart titles use the chain's most recently logged variant, because the catalog has no chain display name.
- A retest that changes the program restarts the program weeks, so the streak starts again at 0. The "New" tag always compares with the onboarding test (see [placement retest](placement-retest.md)).
- Weeks and dates use the device's time zone. A guest's data is on this device only; iOS may evict IndexedDB. Another device's changes show only after a reload, foreground or reconnect.
