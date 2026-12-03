# Workout player, rest timer, logging and progression (milestone 3)

## Summary
The user starts their next workout from home, and the player guides them through it one exercise and one set at a time. Each set shows its target. The user logs reps or seconds, rests between sets on a countdown, and rates each exercise easy, good or hard. Every set is saved on the device as it is logged, so an interrupted workout resumes. When the workout ends, the app applies the progression rules from `SPEC.md`: it changes chain levels where the rules say so and shows a summary. The next session's targets are computed from this history.

**Change from `SPEC.md` milestones:** by product decision (2026-12-03), the progression rules (milestone 4 in `SPEC.md`) move into this milestone. Milestone 4 keeps the full home screen, the history screen and the 5-week placement retest prompt. `SPEC.md` (Milestones) and `docs/architecture.md` are updated for this on the implementation branch.

Rules in `SPEC.md` that were underspecified are decided here (2026-12-03):
- "Missed by" uses the worst set: target − the lowest logged result.
- Percentage targets (~65% initial, 85% after a break) round down, then clamp to [target_min, target_max].
- An exercise that wasn't finished (the workout ended early) is judged on the sets that were logged. A slot with no logged sets doesn't change. A slot where "Too hard / pain" was used gets no other progression that session.

## User stories
- As a guest with a program, I want to start my next workout with one tap so that I can begin training straight away.
- As a guest mid-workout, I want to see one exercise, the set I'm on and my target in large text so that I can follow along from a metre away.
- As a guest, I want to log a typical set with a single tap (the result is prefilled with the target) so that logging doesn't interrupt my workout.
- As a guest doing a plank or another timed exercise, I want the app to count down my target time so that I don't need a separate clock.
- As a guest, I want a rest countdown between sets, with a sound and a vibration at the end and a way to skip it or add time, so that I rest the right amount.
- As a guest, I want my targets and exercise variants to go up when I hit them and down when I struggle so that the program keeps fitting me.
- As a guest who feels pain or finds an exercise too hard, I want a visible way to switch to an easier variant without being made to feel bad.
- As a guest, I want a summary at the end that shows what I did and any level change so that I can see my progress honestly.
- Edge: as a guest whose phone locks, or who closes the app mid-workout, I want to resume at the next set without losing the sets I already logged.
- Edge: as a guest with no network, I want to do and save a whole workout offline.
- Edge: as a guest back after 7 or more days off, I want lighter targets so that I ease back in.
- Edge: as a guest on my first workout (no history), I want sensible starting targets from my placement test.
- Edge: as a guest who needs to stop early, I want to end the workout and keep what I did.

Signed-in users don't exist until milestone 5. Everything here is guest-only and on this device only.

## Acceptance criteria

Test fixtures used in the examples below (all guests):
- **P1 (beginner):** placement push-ups 3, squats 15, plank 25 s. This gives Beginner Full Body with push level 3 (Knee Push-up), squat level 2 (Bodyweight Squat) and plank level 2 (Plank). Other chains are at the slot's `default_level`: hinge 1 (Glute Bridge), pull 1 (Superman), calves 1 (Calf Raise), core_front 1 (Dead Bug), side_plank 1 (Knee Side Plank).
- **P2 (intermediate):** push-ups 10, squats 35, plank 60 s. This gives Intermediate Full Body with push 4 (Push-up), squat 3 (Split Squat, per side) and plank 3 (Plank with Shoulder Taps). Other chains: shoulder 1 (Pike Push-up), pull 3 (Prone Y-T-W), hinge 2 (Single-leg Glute Bridge, per side), calves 2 (Single-leg Calf Raise, per side), core_front 2 (Tuck Hollow Hold), side_plank 2 (Side Plank, per side), climbers 1 (Mountain Climbers), burpee 1 (Half Burpee).

### Home and starting a workout
- **AC1** With a saved program and no workout in progress, home (`/`) shows the existing program name and "Next workout: <label>" line, plus a primary button "Start workout".
- **AC2** Tapping "Start workout" creates a session for the next day, fixes the session's exercises, set counts and targets (AC30–AC40), and opens `/workout` at exercise 1, set 1. The tap also unlocks audio for the rest tone (iOS).
- **AC3** With a workout in progress (started, not ended), home shows "Workout in progress" and the primary button "Resume workout" instead of "Start workout". "Resume workout" opens `/workout` at the first set not yet logged (AC22).
- **AC4** Opening `/workout` with no saved program redirects to `/onboarding`. With a program but no workout in progress, it redirects to `/`.
- **AC5** Home shows at most one of these notes under the next workout, with the deload note first if both apply:
  - in a deload week (AC38): "Deload week: one set fewer per exercise."
  - after 7 or more days off (AC37): "Welcome back. Today's targets are a bit lighter."

### Set screen (`/workout`)
- **AC6** The set screen shows:
  - "Exercise <x> of <y>" and "Set <n> of <m>"
  - the exercise name as the heading (`h1`) and "Level <n>"
  - the label "Target" with the target, in the formats "<n> reps", "<n> reps each side", "<n> s" or "<n> s each side"
  - a "Show cues" button that expands to the exercise's cue from the catalog (`aria-expanded`)
  - a "Too hard / pain" button
  - an "End workout" button at the top, away from the primary action
  
  Example: P1 starts Workout A and sees "Exercise 1 of 5", "Set 1 of 2", "Bodyweight Squat", "Level 2", "Target" "9 reps".
- **AC7** The screen stays awake for the whole workout, from start to summary, where the browser supports the Wake Lock API.
- **AC8** Reps exercise: a stepper labelled "Reps done" ("Reps done each side" when per side) is prefilled with the target, and the primary button is "Log set". It accepts whole numbers 0–999, the same as the existing Stepper. Tapping "Log set" saves the set (AC21) and moves on (AC12).
- **AC9** Seconds exercise: the screen shows "Start". "Start" runs a countdown named "Time left" from the target ("20 s") with a "Stop" button. At 0 s: one short tone (unless sound is off, AC20), a vibration where supported, and "Time's up". "Stop" ends it early with no tone. Then a stepper labelled "Seconds held" appears. It is prefilled with the target if the countdown reached 0, or with the whole seconds done if stopped (stopped after 12.6 s of a 20 s target → 12). The screen also shows "Restart" (resets the countdown and starts it again) and the primary "Log set". The countdown counts real elapsed time: a locked phone or hidden tab loses no time.
- **AC10** Per-side seconds exercise (for example P2 Workout B, Side Plank, target "20 s each side"): the screen shows "Left side" and "Start". When the left countdown ends or is stopped, it shows "Right side" and "Start" for the second countdown. After the right side ends, the "Seconds held each side" stepper is prefilled with the lower of the two sides (left 20, right 15 → 15). The stepper, "Restart" (back to the left side) and "Log set" then behave as in AC9.
- **AC11** Per-side reps exercises have no timer. The logged number is reps per side.

### Moving through the workout
- **AC12** After "Log set":
  - not the exercise's last set → the rest screen (AC15), then the next set of the same exercise
  - the exercise's last set → the rating step (AC13)
- **AC13** Rating step: the heading "How did <exercise name> feel?" and three toggle buttons, "Easy", "Good" and "Hard" (`aria-pressed`), with "Good" preselected. The primary button is "Next exercise", or "Finish workout" after the last exercise. The rating is saved for all of that exercise's sets in this session.
- **AC14** "Next exercise" goes to the rest screen (rest of the slot just finished), then set 1 of the next exercise. "Finish workout" ends the session (AC23) and opens the summary (AC26).
- **AC15** Rest screen: the heading "Rest" and a countdown named "Time left", starting at the slot's `rest_sec` (P1 squats: "60 s"; P1 plank: "45 s"). It also shows "Up next: <exercise name>, set <n> of <m>", a "Skip rest" button, a button "+15 s" (accessible name "Add 15 seconds") that adds 15 s to the remaining time, and the sound switch (AC20).
- **AC16** When rest reaches 0 s: one short tone (unless sound is off), a vibration where supported, and the app goes straight to the next set screen. "Skip rest" goes to the next set screen with no tone. Rest counts real elapsed time: if the phone is locked past 0 s, the user returns to the next set screen.
- **AC17** There is no rest screen after the last set of the workout.

### Too hard / pain
- **AC18** "Too hard / pain" opens a dialog. Focus starts on "Cancel", and "Cancel" closes the dialog with nothing changed.
  - Chain above level 1. Title "Switch to an easier variant?", the text "If something hurts, stop. Sharp or lasting pain is a reason to rest." and "Next: <easier exercise name>.", and the button "Switch to easier". It lowers the chain level by 1 on the device straight away. The current set and the slot's remaining sets switch to the easier variant at its `target_min`. Example: P1 Workout A, Knee Push-up set 1 → Incline Push-up, "Set 1 of 2", "Target" "6 reps". The rating step for the slot still appears after its last set.
  - Chain at level 1. Title "Skip this exercise?", the same pain text, and "This is the easiest variant.", with the button "Skip exercise". The chain level stays at 1. The slot's remaining sets are skipped and there is no rating step: it goes to the rest screen and then the next exercise, or ends the workout (AC23) if it was the last exercise.
- **AC19** In either case the slot gets no other progression this session (AC34). Sets already logged in the slot stay saved.

### Sound
- **AC20** A switch named "Sound" (`role="switch"`) on the rest screen turns the end-of-timer tone on or off. It is on by default, and the setting is saved on the device and survives reloads. With sound off, the vibration and the visual change still happen. It covers every countdown in the player (rest and seconds sets).

### Saving and resuming
- **AC21** Each set is saved on the device as soon as "Log set" is tapped, with the exercise, set number, target, result and time. If saving fails, the set screen stays with the entered value and shows "Couldn't save this set on this device. Try again." (`role="alert"`), and "Log set" retries. A raw error is never shown.
- **AC21a** Other failed writes on the device show a message near the action, with `role="alert"`. The action stays on screen to retry, and the user's input is kept. A raw error is never shown (decided 2026-12-03).
  - "Start workout" on home: "Couldn't start the workout on this device. Try again."
  - rating, "Switch to easier", "Skip exercise", "End workout" and "Finish workout": "Couldn't save your workout on this device. Try again."
- **AC22** Reloading, closing and reopening the app, or opening `/workout` in a new tab during a workout resumes it at the first set not yet logged, with the same targets and set counts as when the session started. If all of an exercise's sets are logged but it has no rating yet, the app resumes at its rating step. A countdown that was running (seconds set or rest) is not restored: the user lands on the set screen ready to "Start", or on the next set after a rest.
- **AC23** "End workout" opens a dialog titled "End workout?". Focus starts on "Keep going", which closes the dialog. With at least one set logged, the text is "Sets you've logged are saved.", and confirming "End workout" ends the session, applies progression to the logged sets (AC30–AC36), advances the next day (AC25) and opens the summary. With no set logged, the text is "Nothing is logged yet.", and confirming deletes the session and returns to `/` with "Start workout" and the same next workout. Exception (decided 2026-12-03): if "Too hard / pain" switched an exercise in this session (AC18), confirming instead ends the session with no sets and opens the summary, so the level drop stays on record. The next workout stays the same (AC25) and no other progression is applied.
- **AC24** A finished or ended session can't be reopened in the player. Back navigation from the summary goes to `/`.
- **AC25** Ending a session with at least one logged set switches the next workout: A → B, B → A. Home then shows "Next workout: Workout B: Push, legs and core" for P1 after Workout A.

### Summary (`/workout/summary`)
- **AC26** The summary shows the heading "Workout done", the workout label ("Workout A: Push, legs and hips"), and one line per exercise with logged sets, in slot order: "<exercise name>: <results joined by ', '> <unit>". The unit is "reps", "reps each side", "s" or "s each side". Example: "Bodyweight Squat: 9, 8 reps". Exercises that were skipped or not reached don't appear. With no set logged (the AC23 exception), it shows "No sets logged." instead of the lines. A slot changed with "Too hard / pain" lists each variant's sets on its own line.
- **AC27** Below that, one card per level change from this session, in slot order:
  - level up (accent): "Level up: <old> → <new>" and the new variant's cue. Example: "Level up: Knee Push-up → Push-up" and "Body rigid, chest to fist height from floor, full lockout."
  - level down, from the rules or from "Too hard / pain" (neutral): "Next time: <new exercise name>"
  - extra set at the top level (accent): "Next time: <n> sets of <exercise name>"
  
  A short vibration plays once when the summary shows at least one level-up card.
- **AC28** "Done" (primary) goes to `/`. Opening `/workout/summary` shows the most recently ended session. With none, it redirects to `/`.

### Offline and persistence
- **AC29** After the first online load, with the network off, a whole workout works offline: start, log, rest, rate, finish and summary. Its sets, the level changes and the next day are still there after a reload.

### Progression: targets and set counts at session start
Terms: a slot is (program, day, position). Its **counting history** is its logged sets in ended sessions at the chain's current level, logged after the chain's level last changed. Its **last session** is the most recent ended session in that counting history.

- **AC30** **Initial target.** If the slot has no counting history:
  - chains with a placement test (push, squat, plank), when the level has not changed since placement: floor(65% × the placement result for that chain), clamped to [target_min, target_max]
  - otherwise: target_min
  
  P1 Workout A: Bodyweight Squat floor(0.65 × 15) = 9 → 9 reps. Knee Push-up floor(0.65 × 3) = 1 → 6 reps. Glute Bridge → 10 reps. Superman → 8 reps. Plank floor(0.65 × 25) = 16 → 20 s.
  P2 Workout A: Push-up floor(6.5) = 6 → 8 reps. Split Squat floor(22.75) = 22 → 12 reps each side. Plank with Shoulder Taps floor(39) = 39 → 39 s. Mountain Climbers → 30 s.
- **AC31** **After the last session** (T = that session's target, results r₁…rₙ, its rating), in this order:

  | Case | Next target |
  |---|---|
  | every rᵢ ≥ target_max | level change (AC32); target_min |
  | every rᵢ ≥ T, rated "Easy" | T + 2, capped at target_max |
  | every rᵢ ≥ T, rated "Hard" | T |
  | every rᵢ ≥ T, otherwise | T + 1, capped at target_max |
  | T − min(rᵢ) is 1 or 2 | T |
  | T − min(rᵢ) ≥ 3, T − 2 ≥ target_min | T − 2 |
  | T − min(rᵢ) ≥ 3, T − 2 < target_min, T > target_min | target_min |
  | T − min(rᵢ) ≥ 3, T = target_min | level down (AC33); target_min |

  P1 Knee Push-up slot (range 6–10):
  - T 6, sets 6, 6, Good → 7
  - T 6, sets 6, 7, Easy → 8
  - T 9, sets 9, 9, Easy → 10
  - T 8, sets 8, 8, Hard → 8
  - T 8, sets 8, 6 → 8
  - T 8, sets 8, 5 → 6
  - T 7, sets 7, 4 → 6
  
  Seconds work the same way: P1 Plank (20–30 s), T 20, sets 20, 21, Good → 21 s.
- **AC32** **Level up.** All logged sets ≥ target_max:
  - a next level exists: the chain moves up 1 when the session ends. Every slot on that chain, on both days, restarts at target_min at the new variant. P1 Knee Push-up T 9, sets 10, 10 → Push-up, 6 reps, on Workout A and Workout B.
  - the chain is at its top level: the slot gets one more set, up to 5, and restarts at target_min. Example: an advanced user on Elevated Single-leg Hip Thrust (hinge, top level 3; Workout A, 3 sets, 8–12) logs 12, 12, 12 each side → next Workout A has 4 sets at 8 reps each side. The extra sets stay for that slot until the chain's level changes.
- **AC33** **Level down from the rules.** All logged sets missed by 3 or more at T = target_min, and the chain is above level 1 → the chain moves down 1 when the session ends, and every slot on that chain restarts at target_min. P1 Knee Push-up T 6, sets 6, 3 → Incline Push-up, 6 reps. At level 1 the level and target stay the same: Superman T 8, sets 8, 4 → Superman, 8 reps.
- **AC34** **Too hard / pain** (AC18) lowers the level when it is used. The slot's next target comes from the sets logged at the easier variant after the switch, using the same rules. The sets logged before the switch don't count. Because that session makes no level change (AC19), its outcome only sets the target: every post-switch set ≥ target_max → next target target_max; missed by 3 or more at target_min → target_min, at the same level (decided 2026-12-03). If none were logged after the switch, the next target is target_min. "Skip exercise" at level 1 changes nothing: this session's sets for that slot are ignored, and the next target comes from the slot's previous last session.
- **AC35** **Partial exercise.** An exercise ended early is judged on its logged sets with the same rules (2 of 3 sets logged, both ≥ T, Good → T + 1). A slot with no logged sets keeps its last session as-is.
- **AC36** **Per side and finishers.** The target and results are per side. Finisher slots follow the same rules.
- **AC37** **Back after a break.** If the most recently ended session with at least one logged set ended 7 or more calendar days (local time) before the new session starts, every slot's target this session is floor(85% × the target computed above), clamped to [target_min, target_max]. Example: last workout ended Dec 1, new session starts Dec 8; Bodyweight Squat computed 11 → floor(9.35) = 9; Knee Push-up computed 6 → 5 → 6. The next session progresses from the reduced target that was actually shown. A first workout is never a break.
- **AC38** **Deload.** Week 1 starts on the day the program was assigned (`started_at`, local date). In weeks 5, 10, 15 and so on, every slot has one set fewer, minimum 1. P1 with the program assigned Dec 1 starts a workout on Dec 30 (week 5) → every Workout A exercise shows "Set 1 of 1". Deload doesn't reduce the set counts of later weeks, and progression applies to deload sessions as usual.
- **AC39** **Shared level.** One level per chain is shared by both days. A level change from either day (rules or "Too hard / pain") restarts every slot on that chain at target_min. Each slot otherwise keeps its own target history. P1: a level up on Workout A's push slot → the next Workout B shows Push-up at 6 reps.
- **AC40** Targets and set counts are fixed when the session starts and stored with each set. A later reload, resume or level change from another source doesn't change them for that session, except for "Too hard / pain" in the same slot (AC18).

## UI contract

### Routes
| Route | Guest with program | No program | Offline |
|---|---|---|---|
| `/` (home) | Next workout plus "Start workout" or "Resume workout" | redirect `/onboarding` (unchanged) | works |
| `/workout` (player: set, rating and rest steps) | the workout in progress; with none, redirect `/` | redirect `/onboarding` | works |
| `/workout/summary` | the most recently ended session; with none, redirect `/` | redirect `/onboarding` | works |

If local data can't be read in a loader, the existing load error shows: "Couldn't load your data on this device. Reload to try again." (`role="alert"`) with "Reload".

These screens are new. Their labels come from this spec and `docs/design-brief.md`, not existing code. The home text "Next workout: …" and the onboarding labels already exist.

### Labels (exact)
- Home: "Start workout", "Resume workout", "Workout in progress", "Deload week: one set fewer per exercise.", "Welcome back. Today's targets are a bit lighter."
- Set screen:
  - "Exercise <x> of <y>", "Set <n> of <m>", heading = exercise name, "Level <n>", "Target"
  - target values "<n> reps", "<n> reps each side", "<n> s", "<n> s each side"
  - buttons "Show cues" (`aria-expanded`), "Too hard / pain", "End workout", "Log set", "Start", "Stop", "Restart"
  - stepper labels "Reps done", "Reps done each side", "Seconds held", "Seconds held each side"
  - timer name "Time left", texts "Time's up", "Left side", "Right side"
- Rating step: heading "How did <exercise name> feel?"; toggle buttons "Easy", "Good", "Hard" (`aria-pressed`; "Good" pressed by default); "Next exercise" or "Finish workout".
- Rest screen: heading "Rest"; timer "Time left"; "Up next: <exercise name>, set <n> of <m>"; buttons "Skip rest" and "+15 s" (accessible name "Add 15 seconds"); switch "Sound".
- Too hard dialog:
  - level above 1: title "Switch to an easier variant?", text "If something hurts, stop. Sharp or lasting pain is a reason to rest." and "Next: <easier name>.", buttons "Switch to easier" and "Cancel"
  - level 1: title "Skip this exercise?", the same pain text and "This is the easiest variant.", buttons "Skip exercise" and "Cancel"
  - focus starts on "Cancel"
- End dialog: title "End workout?", text "Sets you've logged are saved." or "Nothing is logged yet.", buttons "End workout" and "Keep going" (focus starts here).
- Save errors (`role="alert"`): "Couldn't save this set on this device. Try again." (AC21); "Couldn't start the workout on this device. Try again." (home); "Couldn't save your workout on this device. Try again." (other player writes, AC21a).
- Summary:
  - heading "Workout done" and the workout label
  - lines "<exercise>: <r1>, <r2> <unit>"
  - cards "Level up: <old> → <new>" (with the new cue), "Next time: <name>", "Next time: <n> sets of <name>"
  - button "Done"

Dialogs use `role="dialog"` named by their title. Both the set screen and the dialog have an "End workout" button. Tests scope to the dialog.

### `data-testid`
- `set-target`: the target value on the set screen (text such as "9 reps"). It is the largest text, and no role names it.
- `level-change`: each summary card (count and text are asserted).

### Key states
- **Empty:** home with a program and no history shows "Start workout". `/workout` and `/workout/summary` with no session redirect (see Routes).
- **Error:** the save errors (AC21, AC21a) and the existing loader error.
- **Success:** the summary.
- **Loading:** local data loads fast, so there is no spinner and no loading state to wait on.

### Assumed test data
- Fresh browser context (empty IndexedDB). Each test onboards through the UI with P1 or P2 (AC fixtures), or seeds the same state through the app's repositories in unit tests.
- History-based tests (progression, break, deload) build history by playing workouts through the UI, using Playwright's clock to set dates. Examples: assign the program Dec 1 2026, play Workout A Dec 1, then Workout B Dec 3. For a break, play the next one Dec 10. For deload, play on Dec 30.
- Guest, online, unless the test switches offline with `context.setOffline(true)` after the first load.
- Vibration, wake lock and the tone are stubbed and counted the way `e2e/onboarding.spec.ts` does.

## Out of scope
- Full home (streak, last session summary, the "New" tag on a changed variant) and the history screen with per-exercise charts: milestone 4.
- The placement retest and the 5-week retest prompt: milestone 4.
- Sync, signed-in users and multi-device: milestone 5. Data stays on this device. iOS may evict it, and onboarding then runs again (known limitation, unchanged).
- Editing or deleting a logged set, and undoing the last set.
- Choosing which day to do, skipping a day, or reordering exercises.
- Restoring a running countdown after a reload (AC22 lands on the set or next set instead).
- A settings screen. The sound switch lives on the rest screen.
- Countdown beeps, music or a custom sound (the design brief allows one tone only).
- Install prompt and Lighthouse audit: milestone 6.

## Open questions
1. **Stale in-progress workout.** A session left in progress for days still resumes, and its targets stay as they were at start (AC22, AC40). Suggested default: keep it in v1. The user can tap "End workout". Should a session older than, say, 24 hours end itself automatically instead?
2. **Hard rating vs. level up.** AC31 checks "every rᵢ ≥ target_max" first, so a slot that hits target_max levels up even when rated "Hard". Suggested default: keep this, following `SPEC.md`'s rule order.
3. **Rating preselected.** "Good" is preselected to keep logging to one tap. Suggested default: keep it. The alternative is no preselection, with "Next exercise" explaining that a rating is needed.
4. **Break measure.** "7+ days off" counts calendar days in local time between the last ended session and the new session's start. Suggested default: keep it.
5. **Deload and set count.** In a deload week, a 1-set slot stays at 1 set (minimum 1). Suggested default: keep it.
