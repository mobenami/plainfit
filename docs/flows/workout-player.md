# Workout player: logging, rest and progression

The user starts their next workout from home and plays it one set at a time: target, reps or a countdown, a rating per exercise and a rest countdown between sets. Each set is saved on the device as it is logged, so a reload resumes. When the workout ends, progression changes chain levels where the rules say so, the next day flips (A ↔ B) and a summary shows what was logged and each level change. Rules: `SPEC.md` ("Progression logic") as decided in `specs/features/20261203-1242-workout-player.md` (AC30–AC40). See [architecture](../architecture.md).

## Who
- Guests with a saved program (signed-in users arrive in milestone 5). Data stays on this device.
- Works fully offline after the first visit: nothing in the flow touches the network.

## User-visible steps
1. **Home** (`/`). Shows the program, "Next workout: <label>" and the primary "Start workout". At most one note under it, deload first: "Deload week: one set fewer per exercise." (weeks 5, 10, 15… counted from the program's `startedAt`) or "Welcome back. Today's targets are a bit lighter." (last workout ended 7+ calendar days ago). With a workout in progress, home shows "Workout in progress" and "Resume workout" instead, and no note. Both buttons unlock audio for the tone (iOS). If starting fails: "Couldn't start the workout on this device. Try again." (`role="alert"`), and "Start workout" stays.
2. **Start.** "Start workout" creates a session for the next day and fixes its plan (exercise, set count and target per slot) from history, then opens `/workout`. A second start while one is active returns the existing session.
3. **Set screen** (`/workout`). "Exercise <x> of <y>", "Set <n> of <m>", the exercise name (`h1`), "Level <n>", "Target" with the value ("9 reps", "12 reps each side", "20 s", "20 s each side"; `data-testid="set-target"`), "Show cues" (`aria-expanded`), "Too hard / pain" and "End workout" at the top.
   - Reps: a "Reps done" / "Reps done each side" stepper prefilled with the target, and "Log set".
   - Seconds: "Start" runs a "Time left" countdown from the target with "Stop". At 0 s: tone (if sound is on), vibration, "Time's up". Then a "Seconds held" stepper, prefilled with the target, or the whole seconds done at the moment of the "Stop" tap if stopped (12.6 s → 12, 13.1 s → 13), plus "Restart" and "Log set".
   - Per-side seconds: "Left side" then "Right side", each with its own countdown; the stepper ("Seconds held each side") is prefilled with the lower side. "Restart" goes back to the left side.
4. **After "Log set".** Not the exercise's last set → rest, then the next set. Last set → the rating step.
5. **Rating step.** "How did <exercise> feel?" with "Easy", "Good" (preselected) and "Hard" (`aria-pressed`). "Next exercise" saves the rating on all that exercise's sets and goes to rest, then set 1 of the next exercise. On the last exercise the button is "Finish workout", which rates, ends the session and opens the summary (no rest after the last set).
6. **Rest.** "Rest", a "Time left" countdown from the slot's `rest_sec`, "Up next: <exercise>, set <n> of <m>", "Skip rest" (no tone), "+15 s" (name "Add 15 seconds") and a "Sound" switch (`role="switch"`, on by default, saved on the device, covers every countdown in the player). At 0 s: tone if sound is on, vibration, and straight to the next set.
7. **Too hard / pain.** A dialog with focus on "Cancel". Dialogs make the page behind them inert, and Escape cancels except while the action is saving.
   - Above level 1: "Switch to an easier variant?", the pain text and "Next: <easier>.", button "Switch to easier". The chain level drops by 1 at once; the current and remaining sets of the slot switch to the easier variant at its `target_min`, with set numbers carrying on. The rating step still follows.
   - At level 1: "Skip this exercise?", "This is the easiest variant.", button "Skip exercise". The rest of the slot is skipped with no rating; rest, then the next exercise, or the workout ends if it was the last.
8. **End workout.** A dialog "End workout?" with focus on "Keep going". With sets logged ("Sets you've logged are saved."), "End workout" (danger) applies progression to the logged sets, flips the next day and opens the summary. With none ("Nothing is logged yet."), it deletes the session and returns home with the same next workout.
9. **Summary** (`/workout/summary`). "Workout done", the workout label, and one line per exercise with logged sets in slot order ("Bodyweight Squat: 9, 8 reps"); a switched slot gets one line per variant; skipped and unreached exercises are omitted. Then one card per change (`data-testid="level-change"`): "Level up: <old> → <new>" with the new cue (accent), "Next time: <name>" for a level down or a too-hard switch (neutral), "Next time: <n> sets of <name>" for an extra set at the top level (accent). One short vibration if there is a level up. "Done" goes to `/`. It always shows the most recently ended session.

The screen stays awake (Wake Lock) on the player and the summary.

Routing rules:
- `/workout` and `/workout/summary` redirect to `/onboarding` without a program. `/workout` redirects to `/` with no workout in progress; `/workout/summary` redirects to `/` with no ended workout.
- An ended session can't be reopened: ending replaces the history entry, so Back from the summary lands on `/`.
- Resume: reloading, reopening or opening `/workout` in another tab lands on the first set not yet logged, or on the rating step of an exercise that is logged but unrated, with the targets fixed at start. If every slot is rated or skipped but the session hasn't ended (ending failed, or the app closed in between), it shows a finish step: the workout label (`h1`) and "Finish workout", which retries the end. A running countdown (seconds set or rest) is not restored.
- Save errors (`role="alert"`, input kept, action stays for a retry): "Couldn't save this set on this device. Try again." for "Log set"; "Couldn't save your workout on this device. Try again." for rating, the too-hard dialogs and ending (the dialog stays open). If ending fails right after the last rating or a skip of the last exercise, the finish step shows that alert above "Finish workout". A failed sound save reverts the switch. Load errors show the shared "Couldn't load your data on this device. Reload to try again." with "Reload".

## Progression
Computed when a session starts (targets and set counts) and when it ends (level changes); never stored as a "next target".
- **Counting history** of a slot (program, day, position): logged sets in ended sessions that didn't skip the slot, at the chain's current exercise, logged since the chain's level last changed (`userChainLevels.updatedAt`). The **last session** is the newest of these.
- **Initial target** (no history): for push, squat and plank while the level is still the placement one (`updatedAt === takenAt`), floor(65% × the placement result) clamped to the slot range; otherwise `target_min`.
- **After the last session** (target T, worst result, rating; no rating counts as "Good"): all sets ≥ `target_max` → level up; all ≥ T → T+2 (Easy), T (Hard) or T+1, capped at `target_max`; missed by 1–2 → T; missed by 3+ → T−2, at least `target_min`; missed by 3+ at `target_min` → level down.
- **Level up** moves the chain up 1 at the end of the session; every slot on the chain (both days) restarts at `target_min`. At the top level the slot instead gets one more set (up to 5) at `target_min`, kept until the level changes. **Level down** moves the chain down 1 (not below level 1).
- **Too hard / pain** lowers the level immediately and the slot gets no other progression that session. Next time the slot is judged only on the post-switch sets: all at `target_max` → `target_max`, a bad miss → `target_min`, same level. A level-1 skip is ignored, and the slot falls back to its previous session.
- **Partial exercises** are judged on their logged sets; slots with none don't change. Per-side and finisher slots use the same rules.
- **Break:** if the last ended session ended 7+ local calendar days ago, every target this session is floor(85%), clamped. The reduced target is what's stored and progressed from.
- **Deload:** in weeks 5, 10, 15… every slot has one set fewer (minimum 1). The plan keeps the undeloaded `baseSets` for later sessions.

## Files
- Routes: `src/app/router.tsx` (`/` with `homeAction`, `/workout`, `/workout/summary`); `src/app/loaders.ts` (`homeLoader` with `inProgress` and `note`, `homeAction`); `src/app/workoutRoute.ts` (`workoutLoader`, `workoutAction` with intents `log-set`, `rate`, `too-hard`, `skip`, `end`, `sound`, `summaryLoader`).
- Screens: `src/screens/HomeScreen.tsx`, `WorkoutScreen.tsx` (derives the step from saved data; holds only rest, dialog and input state), `WorkoutSummaryScreen.tsx`; steps in `src/screens/workout/` (`SetStep.tsx`, `useTimedSet.ts`, `RatingStep.tsx`, `FinishStep.tsx`, `RestStep.tsx`, `CuesToggle.tsx`, `Workout.module.css`).
- Components: `src/components/ConfirmDialog.tsx` (portal at the end of `<body>`, siblings set `inert`), `RatingGroup.tsx`, `Switch.tsx`, `Button.tsx` (`danger` variant), plus `Stepper`, `Timer`, `Screen`.
- Hooks and platform: `src/hooks/useCountdown.ts` (`addSeconds` for "+15 s"; `stop` returns the milliseconds run), `useWakeLock.ts`; `src/platform/feedback.ts`.
- Domain: `src/domain/progression.ts` (`initialTarget`, `slotOutcome`, `prescribeSlot`, `planSession`, `isBreak`, `applyBreak`, `programWeek`, `isDeloadWeek`, `applyDeload`, `endOfSessionChanges`, `topLevel`); `src/domain/workout.ts` (`currentStep`, `isLastSlot`, `formatAmount`, `formatUnit`, `summaryLines`, `nextDayCode`, and the `SessionPlanEntry`, `LoggedSet`, `LevelChange`, `Rating` types).
- Data: `src/data/db.ts` (version 2), `src/data/workoutRepository.ts` (`startSession`, `logSet`, `rateExercise`, `switchToEasier`, `skipExercise`, `endSession`, `getActiveSession`, `getLatestEndedSession`, `getHomeStatus`), `src/data/settingsRepository.ts` (`getSoundOn`, `setSoundOn`), `src/data/catalog/index.ts` (`daySlots`, `slotAt`).
- Tests: `*.test.ts(x)` next to each of the above. `workoutRepository.test.ts` covers progression across sessions through real Dexie; `WorkoutScreen.test.tsx` plays whole workouts through the route; `router.test.tsx` covers the load error on the new routes. `e2e/workout-player.spec.ts` runs the flow on the production build in UTC with Playwright's clock: routing and redirects, a whole workout to the summary, seconds and per-side sets, rest and the sound switch, too hard / pain, save errors with retries (forced IndexedDB write failures), resume after a reload and in a new tab, ending, a whole workout offline, and progression (level up and down, Easy +2, 7+ days off, deload week). It stubs vibration and wake lock and counts tone, vibration and wake-lock calls.

## Data
- IndexedDB `plainfit`, Dexie version 2 (adds tables; version 1 is unchanged, and the upgrade is a no-op):
  - `workoutSessions` (`id, status, endedAt`): `programSlug`, `dayCode`, `status` (`active` | `ended`), `startedAt`, `endedAt`, `plan` (per slot: `position`, `chain`, `exerciseSlug`, `baseSets`, `sets`, `target`; fixed at start except a too-hard switch), `skipped` (positions), `levelChanges` (too-hard switches, then end-of-session `up`, `down` and `extra-set` changes, in slot order).
  - `sets` (`id, sessionId, createdAt`): `sessionId`, `slotPosition`, `exerciseSlug`, `setNumber`, `target`, `result`, `rating` (null until rated), `createdAt`.
  - `settings` (`key`): `{ key: 'sound', value }`.
- `status` is indexed instead of a null `completedAt`, because IndexedDB can't index null; M5 maps `endedAt` to `completed_at`. `SPEC.md` lists `plan`, `skipped` and `level_changes` on `workout_sessions` so sync carries what progression reads.
- Every multi-row write is one `rw` transaction. The writes are idempotent: `logSet` ignores a set that already exists and refuses one that isn't the current step, `switchToEasier` and `skipExercise` ignore a repeat, `endSession` does nothing on an ended session. Ending also updates `userChainLevels` and flips `userPrograms.nextDayCode`.

## Known limitations
- A running countdown isn't restored after a reload. A session left in progress for days still resumes with its original targets.
- No editing, deleting or undoing a logged set; no choosing, skipping or reordering days or exercises.
- No full home (streak, last session), history screen or placement retest (milestone 4).
- The sound switch lives only on the rest screen. iOS plays the tone only after a start or resume tap unlocks audio, and has no vibration.
- Data is on this device only; iOS may evict IndexedDB, and onboarding then runs again (sync in milestone 5). Calendar-day rules (break, deload) use the device's time zone.
