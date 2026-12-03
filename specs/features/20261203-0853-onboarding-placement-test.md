# Onboarding: placement test and program assignment (milestone 2)

## Summary
A new user takes a short timed placement test: max push-ups, squats in 60 seconds, plank hold. The app then assigns a program and a starting level for each chain, using the rules in `SPEC.md` and the seed. The results are saved on the device, so a reload or relaunch goes to a basic home screen and not back into onboarding. The catalog (exercises, programs, days, slots, placement rules) ships with the app as JSON generated from `supabase/seed.sql`, so all of this works offline.

**Change from `SPEC.md`:** the health check (onboarding step 1 in "User flow") is removed by product decision (2026-12-03). Onboarding starts straight at the placement test. Local storage, which `CLAUDE.md` places in milestone 3, moves forward to this milestone for the onboarding data. `SPEC.md`, `docs/design-brief.md` (principle 5) and `docs/architecture.md` are updated for both changes on the implementation branch.

## User stories
- As a guest opening the app for the first time, I want a short test that finds my level so that I start on a program that fits me.
- As a guest, I want the app to time the squats and the plank for me so that I can focus on the exercise, not a clock.
- As a guest, I want to see which program I got and which exercise variants I start on so that I know what to expect.
- As a guest who has finished onboarding, I want to open the app later (even after closing it) and land on home so that I don't redo the test.
- Edge: as a guest with no network after the first load, I want to take the whole test and get my program so that I can start without being online.
- Edge: as a guest who can't do a single full push-up, I want to enter 0 and still get a sensible starting variant so that the test doesn't shut me out.
- Edge: as a guest who reloads in the middle of the test, I want to start the test cleanly again and not land on a broken step.

Signed-in users don't exist until milestone 5. Everything here is guest-only and on this device only.

## Acceptance criteria

### Catalog
- **AC1** The app contains the full catalog from `supabase/seed.sql`: 37 exercises, 3 programs, 6 program days, 38 program slots and 14 placement rules, with the same values as the seed.
- **AC2** The catalog is available offline. After the first online visit, with the network off, onboarding and program assignment work end to end (see AC24).
- **AC3** If `supabase/seed.sql` changes and the bundled catalog JSON is not regenerated, `npm run check` fails.

### Routing and first run
- **AC4** Fresh install (no saved program): opening `/` redirects to `/onboarding`.
- **AC5** `/onboarding` shows the heading "PlainFit", the line "Bodyweight workouts at home.", the text "Three quick tests set your program and where you start: push-ups, squats in 60 seconds and a plank hold." and the button "Start placement test". Tapping it goes to `/onboarding/push-ups`.
- **AC6** Opening `/onboarding/squats`, `/onboarding/plank` or `/onboarding/result` directly, without the earlier steps' answers in this visit and with no saved program, redirects to `/onboarding`.
- **AC7** With a saved program, opening `/onboarding`, `/onboarding/push-ups`, `/onboarding/squats` or `/onboarding/plank` redirects to `/`.
- **AC8** Answers from steps not yet submitted are not saved. Reloading on the squats or plank step (before "See my program") returns to `/onboarding` with nothing saved, and the test starts from zero. Reloading on the push-ups step stays on the push-ups step, with the stepper back at 0.

### Push-ups step (`/onboarding/push-ups`)
- **AC9** It shows the heading "Push-ups", the instruction "Do as many full push-ups as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0.", and the Push-up cue from the catalog ("Body rigid, chest to fist height from floor, full lockout.").
- **AC10** A stepper labelled "Push-ups done" starts at 0. "Increase" adds 1 and "Decrease" subtracts 1. The value can also be typed. It accepts whole numbers from 0 to 999 only: "Decrease" does nothing at 0, "Increase" does nothing at 999, and a typed value outside that range is clamped to it.
- **AC11** "Next" goes to `/onboarding/squats` and keeps the value. A "Back" control (top left) returns to `/onboarding`.

### Squats step (`/onboarding/squats`)
- **AC12** It shows the heading "Squats in 60 seconds", the instruction "Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps running.", the Bodyweight Squat cue ("Feet shoulder width, hips below knees if comfortable, heels down.") and the button "Start timer".
- **AC13** "Start timer" shows a countdown timer named "Time left" that starts at "60 s" and counts down once per second, plus a "Stop" button. The screen stays awake while it runs, where the browser supports it.
- **AC14** At 0 s the countdown ends with one short tone, a vibration where supported, and the visible text "Time's up". "Stop" before 0 s also ends the countdown, without the tone. The tone always plays; there is no sound setting before milestone 3.
- **AC15** After the countdown ends or is stopped, a stepper labelled "Squats done" appears at 0 (same behavior as AC10), with the buttons "Restart timer" and "Next". "Restart timer" sets the countdown back to "60 s" and starts it again. "Next" goes to `/onboarding/plank`.
- **AC16** "Back" returns to `/onboarding/push-ups` with the push-up value kept.

### Plank step (`/onboarding/plank`)
- **AC17** It shows the heading "Plank hold", the instruction "Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you need to rest.", the Plank cue ("Forearms and toes, squeeze glutes, ribs down.") and the button "Start".
- **AC18** "Start" shows a stopwatch timer named "Time held" that starts at "0 s" and counts up once per second, plus a "Stop" button. The screen stays awake while it runs, where supported.
- **AC18a** Both timers count real elapsed time. If the tab is hidden or the phone locks for 20 s while a timer runs, it shows 20 s more (the stopwatch) or 20 s less (the countdown) when the user comes back. A countdown that passed 0 s meanwhile shows "Time's up".
- **AC19** "Stop" stops the stopwatch and shows a stepper labelled "Seconds held", filled in with the whole seconds elapsed (47.8 s → 47), adjustable as in AC10. It also shows "Restart" (resets to "0 s" and starts again) and "See my program".
- **AC20** "See my program" saves the results (AC23) and goes to `/onboarding/result`. "Back" returns to `/onboarding/squats` with the earlier values kept.

### Program assignment
Rules from `SPEC.md` and the seed header: beginner if push-ups < 6 OR squats < 20 OR plank < 30; advanced if push-ups ≥ 25 AND squats ≥ 45 AND plank ≥ 90; otherwise intermediate. Starting level: from `placement_rules` for push, squat and plank; otherwise the slot's `default_level`. A level is set for every chain used by the assigned program.

- **AC21** Assignment and starting levels, by example:

  | Push-ups | Squats | Plank (s) | Program | Starting variants |
  |---|---|---|---|---|
  | 0 | 0 | 0 | Beginner Full Body | push 2 Incline Push-up, squat 1 Chair-assisted Squat, plank 1 Knee Plank, hinge 1 Glute Bridge, pull 1 Superman, calves 1 Calf Raise, core_front 1 Dead Bug, side_plank 1 Knee Side Plank |
  | 3 | 25 | 40 | Beginner Full Body | push 3 Knee Push-up, squat 2 Bodyweight Squat, plank 2 Plank, others as row 1 |
  | 5 | 45 | 90 | Beginner Full Body (push-ups < 6) | push 3 Knee Push-up, squat 4 Bulgarian Split Squat, plank 4 Long-lever Plank, others as row 1 |
  | 6 | 20 | 30 | Intermediate Full Body (all at the beginner boundary) | push 4 Push-up, squat 2 Bodyweight Squat, plank 2 Plank, pull 3 Prone Y-T-W, hinge 2 Single-leg Glute Bridge, climbers 1 Mountain Climbers, shoulder 1 Pike Push-up, calves 2 Single-leg Calf Raise, core_front 2 Tuck Hollow Hold, side_plank 2 Side Plank, burpee 1 Half Burpee |
  | 10 | 30 | 60 | Intermediate Full Body | push 4 Push-up, squat 3 Split Squat, plank 3 Plank with Shoulder Taps, others as row 4 |
  | 24 | 45 | 90 | Intermediate Full Body (push-ups < 25) | push 5 Decline Push-up, squat 4 Bulgarian Split Squat, plank 4 Long-lever Plank, others as row 4 |
  | 25 | 45 | 90 | Advanced Full Body | push 5 Decline Push-up, squat 4 Bulgarian Split Squat, plank 4 Long-lever Plank, pull 5 Table Inverted Row, hinge 3 Elevated Single-leg Hip Thrust, burpee 2 Burpee, shoulder 2 Elevated Pike Push-up, calves 2 Single-leg Calf Raise, core_front 3 Hollow Hold, side_plank 2 Side Plank, climbers 1 Mountain Climbers |
  | 41 | 100 | 200 | Advanced Full Body | push 7 Archer Push-up, squat 4 Bulgarian Split Squat, plank 4 Long-lever Plank, others as row 7 |

- **AC22** Assignment is a pure function of the three results and the catalog, with table-style unit tests covering every row of AC21 and every placement-rule boundary (push-ups 0/1, 5/6, 15/16, 25/26, 40/41; squats 9/10, 29/30, 44/45; plank 19/20, 44/45, 89/90).

### Saving
- **AC23** "See my program" saves on the device, in one atomic write: the placement result (push-ups, squats, plank seconds, time taken); the assigned program with its start time and next day "A"; and one level per chain of that program, as in AC21. If the write fails, nothing is saved.
- **AC24** Everything in AC4–AC23 works offline after the first online visit.
- **AC25** If saving fails, the plank step stays on screen with its values kept and shows "Couldn't save your results on this device. Try again." (`role="alert"`) and a "Try again" button that retries the save. No raw error text is shown.

### Result screen (`/onboarding/result`)
- **AC26** It shows the heading "Your program", the program name (for example "Beginner Full Body"), its catalog description, and "3 days a week · about 20 min" (minutes from the program's `est_minutes`: 20, 30 or 40).
- **AC27** It shows the results as "Push-ups: 3", "Squats in 60 s: 25" and "Plank: 40 s".
- **AC28** It shows two lists headed "Full Body A" and "Full Body B", each naming that day's exercises in slot order at the user's starting levels. For push-ups 3, squats 25, plank 40: Full Body A is Bodyweight Squat, Knee Push-up, Glute Bridge, Superman, Plank. Full Body B is Bodyweight Squat, Knee Push-up, Calf Raise, Superman, Dead Bug, Knee Side Plank.
- **AC29** "Go to home" goes to `/`. With a saved program, reloading `/onboarding/result` shows the same saved data. With no saved program it redirects to `/onboarding` (AC6).

### Home (basic, until milestone 4)
- **AC30** With a saved program, `/` shows the heading "PlainFit", the program name (for example "Intermediate Full Body") and "Next workout: Full Body A". It has no workout button yet (milestone 3).
- **AC31** After onboarding, a reload, a closed and reopened tab, or a relaunch while offline all open `/` with the same program. The test is not shown again.

## UI contract

### Routes
| Route | Guest, no program | Guest, program saved | Offline |
|---|---|---|---|
| `/` | redirect to `/onboarding` | basic home | same as online |
| `/onboarding` | intro | redirect to `/` | same |
| `/onboarding/push-ups` | push-ups step | redirect to `/` | same |
| `/onboarding/squats` | squats step if push-ups answered this visit, else redirect to `/onboarding` | redirect to `/` | same |
| `/onboarding/plank` | plank step if squats answered this visit, else redirect to `/onboarding` | redirect to `/` | same |
| `/onboarding/result` | redirect to `/onboarding` | result screen | same |

Signed-in users: not applicable until milestone 5.

### Labels (exact)
- Intro: heading "PlainFit"; "Bodyweight workouts at home."; "Three quick tests set your program and where you start: push-ups, squats in 60 seconds and a plank hold."; button "Start placement test".
- All steps: back control with accessible name "Back".
- Push-ups: heading "Push-ups"; instruction from AC9; cue; spinbutton "Push-ups done"; buttons "Decrease", "Increase", "Next".
- Squats: heading "Squats in 60 seconds"; instruction from AC12; cue; buttons "Start timer", "Stop", "Restart timer", "Next"; timer "Time left" showing "<n> s"; text "Time's up"; spinbutton "Squats done"; "Decrease", "Increase".
- Plank: heading "Plank hold"; instruction from AC17; cue; buttons "Start", "Stop", "Restart", "See my program"; timer "Time held" showing "<n> s"; spinbutton "Seconds held"; "Decrease", "Increase".
- Save error: "Couldn't save your results on this device. Try again." (`role="alert"`); button "Try again".
- Result: heading "Your program"; program name; description; "3 days a week · about <n> min"; "Push-ups: <n>", "Squats in 60 s: <n>", "Plank: <n> s"; headings "Full Body A", "Full Body B"; button "Go to home".
- Home: heading "PlainFit"; program name; "Next workout: Full Body A".

### Element roles
- Timers use `role="timer"` with the accessible names "Time left" (squats) and "Time held" (plank). No `data-testid` is needed.
- Steppers are spinbuttons labelled as above. Each screen has only one, so "Decrease" and "Increase" are unambiguous.

### Key states
- Empty: fresh install → intro (AC4, AC5).
- Running timer: countdown or stopwatch visible, "Stop" shown, stepper hidden.
- Success: result screen (AC26–AC28), then home (AC30).
- Error: save failure on the plank step (AC25).
- Loading: none expected (local data). If shown, a skeleton, never a spinner.

### Assumed test data
- Fresh browser context (empty IndexedDB), guest, online for the first load. Offline tests go offline with `context.setOffline(true)` after the first load.
- Timers driven by Playwright's clock (install the clock before starting a timer, then fast-forward 60 s for squats and N s for the plank).
- Main path: push-ups 3, squats 25, plank 40 → Beginner Full Body, lists as in AC28. Other rows of AC21 as needed.
- Already-onboarded state is set up by running the onboarding flow in the test, not by writing to IndexedDB directly.
- Note: `e2e/smoke.spec.ts` checks the heading "PlainFit" and "Bodyweight workouts at home." at `/`. On a fresh install `/` now redirects to the intro, which keeps both, so the smoke test should still pass.

## Out of scope
- The health check (removed, see Summary).
- Initial targets (about 65% of the placement max) and all progression: milestone 4.
- Workout player, starting a workout, rest timer sound setting: milestone 3.
- Full home screen (streak, last session, "New" tag) and history: milestone 4.
- Retaking the placement test, and the 5-week retest prompt: milestone 4.
- Changing the assigned program by hand (custom programs are a v1 non-goal).
- Accounts and sync: milestone 5. Data lives only on this device; iOS may evict it (`docs/architecture.md`), and onboarding then runs again.
- Saving a test in progress across reloads (AC8).
- Entering a squat count without running the countdown. Tapping "Stop" right after "Start timer" is the workaround.
- A safety line on the intro. The health check is gone, and no replacement copy is added.

## Open questions
None. All were resolved on 2026-12-03 and folded into the Summary, AC10, AC14, AC18a and Out of scope.
