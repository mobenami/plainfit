# Placement retest and 5-week prompt (milestone 4, part 2)

## Summary
Every 5 weeks home prompts the user to retake the placement test. The retest can also be taken at any time from the history screen. It is the same three timed tests as onboarding. The results can move the user up to a harder program and raise the starting levels of their chains, but never lower anything they have earned. This keeps the program fitting a user who has outgrown it, which the per-slot progression alone can't do.

This is part 2 of milestone 4. Part 1 is `specs/features/20261203-1615-full-home-and-history.md`. This spec adds one link to part 1's history screen (AC2).

Decisions made for this spec (2026-12-03):
- **Prompt:** on home from the first day of week 5, 10, 15… until the user retests or taps "Not now". Either one hides it until the next 5-week mark.
- **Entry:** from the prompt, or at any time from a "Retake placement test" link on `/history`. The flow has the same three steps as onboarding, then a result screen that lists what changed. It isn't available while a workout is in progress.
- **Program** moves only up, never down. On a move, each chain gets the higher of its current level and its starting level in the new program.
- **Levels never drop.** Push, squat and plank take the higher of their current level and the new placement level.
- **Targets** start fresh only where something changed, as on onboarding. Everything else keeps its history.
- If the program changes, the next workout is Workout A and the program's weeks start again (deload, prompt and streak weeks).

## User stories
- As a guest five weeks into my program, I want a reminder to retest so that my program keeps up with me.
- As a guest who feels much stronger, I want to retake the test whenever I like so that I don't have to wait for the reminder.
- As a guest, I want a retest to move me up to a harder program when my results earn it so that I keep progressing.
- As a guest, I want a retest never to undo levels I earned in my workouts so that a bad day doesn't cost me progress.
- As a guest, I want to see my new results next to my old ones, and exactly what changed, so that my progress is honest and clear.
- As a guest who isn't ready, I want to dismiss the reminder so that it doesn't nag me until the next one is due.
- Edge (workout in progress): as a guest mid-workout, I want the retest kept out of the way until I finish so that my workout's plan stays intact.
- Edge (offline): as a guest with no network, I want to take the retest and see the result the same as online.
- Edge (no change): as a guest whose results don't change anything, I want to be told so plainly.
- Edge (worse results, after a break or an injury): as a guest who scores lower than before, I want to keep my program and levels.

Signed-in users arrive in milestone 5. Everything here is guest-only and uses data on this device only.

## Acceptance criteria

Fixtures (guests):
- **P1 (beginner):** placement push-ups 3, squats 15, plank 25 s → Beginner Full Body, assigned **Dec 1 2026**. Levels: squat 2 (Bodyweight Squat), push 3 (Knee Push-up), plank 2 (Plank), hinge 1 (Glute Bridge), pull 1 (Superman), calves 1 (Calf Raise), core_front 1 (Dead Bug), side_plank 1 (Knee Side Plank).
- **P2 (intermediate):** push-ups 10, squats 35, plank 60 s → Intermediate Full Body (see the workout player spec).
- Program weeks for P1: week 5 starts Dec 29 2026, week 9 starts Jan 26 2027 and week 10 starts Feb 2 2027.
- "Played as prescribed" means every set is logged at its prefilled target and rated "Good".

### Prompt on home
- **AC1** Home shows the retest prompt when all of these hold:
  - the current program week is 5 or later
  - no retest was taken and "Not now" wasn't tapped on or after the first day of the latest 5-week mark (week 5, 10, 15…) that has started
  - no workout is in progress
  
  The prompt has the heading "Time for a placement retest" (`h2`), the text "Three quick tests check that your program still fits. Your levels won't go down.", a link "Retake test" that opens `/retest`, and a button "Not now". The primary action stays "Start workout". In a deload week the deload note shows as well.

  | P1 history | Home on | Prompt |
  |---|---|---|
  | nothing | Dec 28 (week 4) | no |
  | nothing | Dec 29 (week 5) | yes |
  | nothing | Jan 12 2027 (week 7) | yes, still |
  | "Not now" on Dec 29 | Dec 29 after the tap, after a reload, and on Jan 26 2027 (week 9) | no |
  | "Not now" on Dec 29 | Feb 2 2027 (week 10) | yes |
  | retest on Dec 10 (week 2), program unchanged | Dec 29 | yes |
  | retest on Dec 30, program unchanged | Dec 30 to Feb 1 2027 | no; yes from Feb 2 2027 |
- **AC2** `/history` shows a link "Retake placement test" that opens `/retest`. It is there whether or not there are any workouts, which changes part 1's empty state (part 1 AC13): it now shows that link as well.

### Retest flow
- **AC3** `/retest` (intro) shows the heading "Placement retest" (`h1`) with a "Back" link to `/`, the text "The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold.", and the primary "Start retest", which opens `/retest/push-ups`.
- **AC4** The three steps behave exactly like onboarding's (`docs/flows/onboarding-placement.md`, steps 2–4), with the same headings, instructions, cues, steppers, timers, tone, vibration and wake lock:
  - `/retest/push-ups`: "Push-ups", "Push-ups done", "Next"
  - `/retest/squats`: "Squats in 60 seconds", "Start timer", "Time left", "Time's up", "Squats done", "Restart timer", "Next"
  - `/retest/plank`: "Plank hold", "Start", "Time held", "Stop", "Seconds held", "Restart"
  
  The differences: "Back" moves within `/retest` (push-ups → intro, squats → push-ups, plank → squats, with values kept), and the plank step's submit button is "See my results". Answers in progress live in memory only, as in onboarding. A reload on squats or plank returns to `/retest` with nothing saved, and so does opening either one without the earlier answers.
- **AC5** "See my results" saves the retest results, applies AC7–AC12 in one step (all of it or nothing) and opens `/retest/result`. If saving fails, the plank step keeps its values and shows "Couldn't save your results on this device. Try again." (`role="alert"`), and the button becomes "Try again". This is the same as onboarding, and nothing is changed.
- **AC6** A workout in progress blocks the retest:
  - `/retest` shows "Finish or end your workout first. Then you can retake the test." and the primary "Resume workout" (opens `/workout`) instead of "Start retest"
  - `/retest/push-ups`, `/retest/squats` and `/retest/plank` redirect to `/retest`
  - if a workout was started in another tab before "See my results" is tapped, nothing is saved and the plank step shows "Finish or end your workout first. Then you can retake the test." (`role="alert"`)

### What a retest changes
The new program level comes from the new results by the `SPEC.md` thresholds; call it the **assigned level**. The **placement level** of push, squat and plank comes from `placement_rules` with the new results.

- **AC7** **Program.** If the assigned level is higher than the current program's (beginner < intermediate < advanced), the program changes to the assigned one. Otherwise it stays, even if the results are lower. P2 retesting push-ups 3, squats 15, plank 25 s stays on Intermediate Full Body.
- **AC8** **Levels, same program.** Push, squat and plank each take the higher of their current level and their placement level. Every other chain keeps its level. Examples for P1:
  - push-ups 14, squats 18, plank 30 s → beginner (squats < 20), same program; push 3 → 4 (Push-up); squat stays 2 and plank stays 2
  - after a level up to Push-up in a workout, push-ups 3 → push stays at 4
- **AC9** **Levels, program change.** Each chain of the new program takes the higher of:
  - its current level (if the user has one)
  - its starting level in the new program: the placement level for push, squat and plank, else the slot's `default_level`
  
  Example: P1 retests with push-ups 10, squats 35, plank 60 s → Intermediate Full Body with push 4 (Push-up), squat 3 (Split Squat), plank 3 (Plank with Shoulder Taps), hinge 2 (Single-leg Glute Bridge), pull 3 (Prone Y-T-W), calves 2 (Single-leg Calf Raise), core_front 2 (Tuck Hollow Hold), side_plank 2 (Side Plank), shoulder 1 (Pike Push-up), climbers 1 (Mountain Climbers), burpee 1 (Half Burpee). A chain the user had at a higher level keeps it: with pull at 4 (Towel Door Row) before the retest, pull stays 4.
- **AC10** **Program change: day and weeks.** The next workout becomes Workout A, and the program's week 1 starts on the retest day. Deload weeks, the prompt (AC1) and the streak's weeks (part 1 AC2) all count from it. Example: P1 changes program by a retest on Dec 29 2026 (week 5). Home that day shows no deload note and no prompt, and "Next workout: Workout A: Push, legs and hips". The next deload week and prompt start on Jan 26 2027.
- **AC11** **Targets.** A slot starts fresh, as on onboarding (workout player spec AC30), when its chain's level was raised by the retest or when the program changed. Its target is floor(65% × the new result) clamped to the slot's range for push, squat and plank at their placement level, else `target_min`. Every other slot keeps its targets exactly as they would have been without the retest. That includes a slot with no history yet, which still uses the earlier test's 65%. Examples:
  - P1 plays Workout A on Dec 1 as prescribed, then retests on Dec 3 with push-ups 14, squats 18, plank 30 s (AC8).
  - The next workout (Workout B) shows Bodyweight Squat 9 reps (unchanged: 65% of the first test's 15) and Push-up 9 reps (floor(0.65 × 14) = 9, range 6–10).
  - The Workout A after that shows Bodyweight Squat 10 reps (history: 9, 9 Good → 10) and Push-up 9 reps.
  - Program change (AC9), next Workout A: Push-up 8 reps (floor(6.5) = 6 → min 8), Split Squat 12 reps each side, Prone Y-T-W 10 reps, Single-leg Glute Bridge 8 reps each side, Plank with Shoulder Taps 39 s, Mountain Climbers 30 s.
- **AC12** A retest doesn't touch workout history, the break rule, the sound setting or a workout's saved plan. Without a program change, the next day and the program's weeks stay the same. For the "New" tag (part 1 AC5), "the variant its chain started at after the placement test" means the onboarding test. Variants a retest moves the user to are tagged "New" until a set of them is logged. Example: after AC8's first example, home lists "Push-up New".

### Result (`/retest/result`)
- **AC13** The result screen shows the heading "Retest results" (`h1`), then the three results with the previous test's in brackets: "Push-ups: 14 (was 3)", "Squats in 60 s: 18 (was 15)", "Plank: 30 s (was 25 s)". Then a section "What changed" (`h2`) with one item per change:
  - program change: "New program: <program name>", then the program's description and "<n> days a week · about <n> min" as on onboarding
  - each chain whose level went up, in the program's slot order (Workout A, then Workout B): "<old exercise> → <new exercise>". Example: "Knee Push-up → Push-up". A chain new to the program isn't listed; the program change covers it.
  - nothing changed: the single item "Your program and levels stay the same."
- **AC14** Below that, the result screen shows the onboarding result's line "You alternate the two workouts: A, B, A one week, then B, A, B the next." It also shows two regions headed "Workout A: <name>" and "Workout B: <name>", listing each day's exercises at the new levels in slot order. The primary "Go to home" opens `/`.
- **AC15** `/retest/result` always shows the most recent retest, including after a reload or in a new tab. With no retest taken yet, it redirects to `/`.

### Persistence, offline, routing, errors
- **AC16** The retest results, the new program and levels, the next day, the new week start and a "Not now" tap are saved on the device and survive a reload and a new tab.
- **AC17** After the first online load, with the network off, the prompt, "Not now", the whole retest and the result screen work the same as online.
- **AC18** Every `/retest` route redirects to `/onboarding` without a saved program. If local data can't be read, the existing load error "Couldn't load your data on this device. Reload to try again." (`role="alert"`) with "Reload" shows. If saving "Not now" fails, the prompt stays and shows "Couldn't save this on this device. Try again." (`role="alert"`), with "Not now" still there to retry. A raw error is never shown.
- **AC19** Onboarding routes keep redirecting to `/` with a saved program. Onboarding is never shown again by a retest.

## UI contract

### Routes
| Route | Guest with program | Workout in progress | No program | Offline |
|---|---|---|---|---|
| `/` | home, plus the prompt per AC1 | no prompt | redirect `/onboarding` | works |
| `/history` | adds "Retake placement test" | the link is there; `/retest` explains | redirect `/onboarding` | works |
| `/retest` | intro, "Start retest" | blocked message, "Resume workout" | redirect `/onboarding` | works |
| `/retest/push-ups`, `/retest/squats`, `/retest/plank` | the steps; squats or plank without earlier answers → `/retest` | redirect `/retest` | redirect `/onboarding` | works |
| `/retest/result` | the most recent retest; none → redirect `/` | shows it | redirect `/onboarding` | works |

`/retest` and `/retest/result` are new screens with labels from this spec. The three step screens reuse onboarding's labels from the code (`PushUpsScreen`, `SquatsScreen`, `PlankScreen`); only the plank submit text differs.

### Labels (exact)
- Home prompt: heading "Time for a placement retest" (`h2`); text "Three quick tests check that your program still fits. Your levels won't go down."; link "Retake test"; button "Not now"; error "Couldn't save this on this device. Try again."
- History: link "Retake placement test".
- Intro: heading "Placement retest" (`h1`); link "Back"; text "The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold."; button "Start retest".
- Blocked: "Finish or end your workout first. Then you can retake the test."; button "Resume workout".
- Steps: as onboarding (AC4); plank submit "See my results" (or "Try again" after a failure); error "Couldn't save your results on this device. Try again."
- Result:
  - heading "Retest results" (`h1`)
  - result lines "Push-ups: <n> (was <n>)", "Squats in 60 s: <n> (was <n>)", "Plank: <n> s (was <n> s)"
  - section "What changed" (`h2`) with items "New program: <name>", "<old> → <new>" and "Your program and levels stay the same."
  - the program description and "<n> days a week · about <n> min" (program change only)
  - the line "You alternate the two workouts: A, B, A one week, then B, A, B the next."
  - regions "Workout A: <name>" and "Workout B: <name>"
  - button "Go to home"
- Existing load error: "Couldn't load your data on this device. Reload to try again." with "Reload".

### `data-testid`
None. Everything is reachable by role, name or text.

### Key states
- **Empty:** no retest yet. `/retest/result` redirects to `/`, and the prompt is hidden before week 5.
- **Error:** the save errors in AC5, AC6 and AC18, and the existing loader error.
- **Success:** the result screen.
- **Blocked:** a workout in progress (AC6).
- **Loading:** local data, no spinner and nothing to wait on.

### Assumed test data
- Fresh browser context (empty IndexedDB), guest, online unless a test switches offline with `context.setOffline(true)` after the first load.
- Playwright's clock in UTC. Onboard as P1 (or P2) through the UI on Dec 1 2026, then move the clock to the dates in each AC. Play workouts through the UI where an AC needs history (Workout A on Dec 1 for AC11; Knee Push-up 10, 10 for a level up).
- Timers run on Playwright's clock. Vibration, wake lock and the tone are stubbed and counted the way `e2e/onboarding.spec.ts` does.
- Save failures are forced the way the existing E2E tests force IndexedDB write failures.
- AC6's two-tab case: start a workout in a second page of the same context while the first is on `/retest/plank`.

## Out of scope
- Moving down to an easier program, or lowering any level, by a retest. "Too hard / pain" and the progression rules still lower levels as before.
- Choosing a program by hand (custom programs are a `SPEC.md` non-goal).
- Retests in the history list or the progress charts. A retest isn't a workout.
- Retaking only one of the three tests.
- Reminders outside the app (push notifications are a `SPEC.md` non-goal).
- Sync, signed-in users and other devices: milestone 5. Data stays on this device, and iOS may evict it (known limitation, unchanged).
- Saving a retest in progress across reloads (same as onboarding).

## Open questions
1. **Streak after a program change.** AC10 restarts the program's weeks, so the streak starts again at 0 and "this week" counts only workouts since the retest. Suggested default: keep it, for one clear week rule. The alternative keeps the streak running across the change, which needs a separate week grid for the streak.
2. **Early retest and the prompt.** A retest taken before the latest 5-week mark doesn't count for that mark (AC1: a retest in week 2 still shows the prompt in week 5). Suggested default: keep it. The alternative counts any retest in the last 5 weeks.
3. **Prompt copy.** The prompt has no week number ("Three quick tests check…") because "It's been 5 weeks" is off by a week at the start of week 5. Suggested default: keep it.
4. **Results shown as "was".** Only the previous test is compared, not the first one. Suggested default: keep it.
5. **Retest on a deload week.** A program change in a deload week ends that deload, because week 1 starts again (AC10). Suggested default: keep it, because the new program starts fresh.
6. **Advanced users.** An advanced user's retest can only raise push, squat or plank levels; there is no higher program. Suggested default: keep the prompt for them too.
