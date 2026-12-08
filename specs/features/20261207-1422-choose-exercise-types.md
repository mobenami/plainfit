# Choose exercise types

## Summary
The user can pick which exercise types (progression chains) are in their program: optionally during onboarding, through a link on the intro, and later from a new "Your exercises" screen. The default stays as today: every type, all three tests. Placement only tests the selected types that have a test (push-ups, squats, plank). The program level comes from the tests taken, and the workouts drop the types left out. A workout left with no exercises gets the selected types added. This narrows the v1 non-goal "custom programs": users still get a catalog program and can only leave out types. They can't build programs or pick exercises. `SPEC.md` is updated to match (user flow, program assignment, "Exercise types", non-goals).

## User stories
- As a guest on first run who is happy with the full program, I want to start the placement test straight away, as today, without choosing anything.
- As a guest on first run, I want to switch off exercise types I can't or don't want to do, so my workouts contain only what I'll train.
- As a guest, I want placement to test only the types I kept, so I don't do a push-up test when I left out push-ups.
- As a guest, I want to change my exercise types later from home, so my program follows what I can do now.
- As a guest who adds push-ups later, I want a quick push-up test then, so I start at the right variant.
- As a guest who switches a type off and back on, I want to pick up where I left off, so I don't lose my progress.
- As a guest who keeps only one or two types, I want both workouts to still have exercises, so no workout day is empty.
- As a signed-in user, I want my exercise types to sync, so my other devices give me the same workouts.
- As an existing user (data saved before this feature), I want my program unchanged until I edit my types.
- As a user offline, I want to choose and change my exercise types with no connection.

## Definitions
- **Exercise types**, in this order, with their chain: Push (`push`), Shoulders (`shoulder`), Squat (`squat`), Hips (`hinge`), Calves (`calves`), Pull (`pull`), Plank (`plank`), Front core (`core_front`), Side plank (`side_plank`), Finishers (every `is_finisher` chain: `jacks`, `climbers`, `burpee`).
- **Tested types**: Push (push-ups test), Squat (squats in 60 s test), Plank (plank test). The other seven have no test.
- **Adapted workout**: a catalog day (Workout A or B of the assigned program) with the slots of unselected types removed, plus added slots when needed (AC10–AC12).

## Acceptance criteria

### Choosing types in onboarding
- **AC1** The intro (`/onboarding`) keeps its text and its primary button "Start placement test". That button opens `/onboarding/push-ups`, and onboarding runs exactly as today with all ten types selected: push-ups → squats → plank → "See my program". The intro also shows a link "Choose exercise types" for guests and signed-in users, which opens `/onboarding/exercises`. That screen lists the ten types as checkboxes, all checked, in the order above.
- **AC2** A valid selection has at least one type other than Finishers. With no type, or only Finishers, checked, the primary button doesn't move on. It shows "Choose at least one exercise type besides Finishers." (`role="alert"`) and keeps the checkboxes as they were. The message hides once the selection is valid again.
- **AC3** After the exercises screen, the steps that follow are the tested types that are checked, in the order push-ups, squats, plank. E.g. Push and Plank checked, Squat unchecked → exercises → push-ups → plank. Each step is the same as today (headings, cues, steppers, timers, tone, vibration, wake lock).
- **AC4** The primary button is "Next" on every step except the last, which is "See my program" and submits. With no tested type checked, the exercises screen itself shows "See my program" and submits with no test.
- **AC5** "Back" from the exercises screen goes to `/onboarding`. "Back" from the first test step goes to `/onboarding/exercises` with the checkboxes kept if the user came through it, else to `/onboarding` as today. Later steps go back to the previous checked step with values kept.
- **AC6** Selection and answers live in memory until submit, as today. With no selection in memory (the "Start placement test" path, or after a reload), all ten types count as selected. So a reload on push-ups stays there with the stepper at 0 and continues with all three tests, as today. A reload on squats or plank, or opening either without the earlier answers from this visit, returns to `/onboarding` with nothing saved, as today. Opening a test step for a type unchecked in this visit's selection redirects to `/onboarding`.

### Program level and starting levels
- **AC7** The program level uses the thresholds in `SPEC.md` on the tests taken only: beginner if any test taken is below its beginner line (push < 6, squats < 20, plank < 30); advanced if every test taken meets its advanced line (push ≥ 25, squats ≥ 45, plank ≥ 90); otherwise intermediate. With no test taken: beginner. Examples:
  | Tests taken | Program |
  |---|---|
  | push 5 | beginner |
  | push 6 | intermediate |
  | squats 19 | beginner |
  | squats 45 | advanced |
  | push 25, plank 90 | advanced |
  | push 25, plank 89 | intermediate |
  | push 24, squats 45, plank 90 | intermediate |
  | push 3, squats 50, plank 100 | beginner |
  | none | beginner |
  | all three | the current rule, unchanged |
- **AC8** Starting levels: a tested type that was tested starts from `placement_rules` and its initial target is ~65% of its result, clamped (unchanged rule). Every other selected type starts at the `default_level` of its slot (for an added slot, the source slot's `default_level`, AC11) and at `target_min`. Unselected types get no level.
- **AC9** The result screen (`/onboarding/result`) lists only the tests taken ("Push-ups: 14", "Squats in 60 s: 30", "Plank: 45 s"). With no test taken, there is no results list. The two day regions list the adapted workouts.

### Adapted workouts
- **AC10** Slots of unselected types are removed from both workouts. The remaining slots keep their catalog order and settings. A type the catalog doesn't use on a day is not added to it, unless AC11 applies. E.g. Intermediate with everything but Push: Workout A is Squat, Pull, Hips, Plank, then the Climbers finisher; Workout B is unchanged.
- **AC11** If a workout is left with no non-finisher slot, every selected non-finisher type is added to it, in type order, after any remaining non-finisher slots and before its finisher (if Finishers is selected). An added slot copies its sets, target range, rest and `default_level` from the source slot:
  - the same chain's slot in the other workout of the same program;
  - otherwise, the first slot of that chain (Workout A before B) in the nearest program by level that has one. Intermediate is nearest to both others; between beginner and advanced, prefer the lower.
- **AC12** Examples:
  - Intermediate, only Push (Push-up level from the test): A = Push 3 × 8–12, 90 s; B = Push copied from A: 3 × 8–12, 90 s.
  - Beginner, only Shoulders: A and B each = Pike Push-up 3 × 6–10, 90 s, level 1 (copied from Intermediate B).
  - Advanced, Hips + Finishers: A = Hips (Elevated Single-leg Hip Thrust) 3 × 8–12, 90 s, then Burpee finisher; B = Hips copied from A, then Mountain Climbers finisher.
  - Every type selected: both workouts exactly as in the catalog.
- **AC13** Home's "Next workout exercises", "Start workout" (the plan fixed at start), the workout player, the summary and the retest result's day regions all use the adapted workouts. Deload (sets −1), the 7-day break rule, "Too hard / pain" and progression apply to added slots as to any slot.
- **AC14** Each slot's target comes from its own history, as today. An added slot's history is the same added slot on the same workout (program, day and chain), so if it is removed and added again, its target continues from where it was.

### Changing types later
- **AC15** Home shows an "Exercises" link to `/exercises`, always visible, with "History" and "Account". `/exercises` shows "Your exercises" (`h1`), "Back" to `/`, the line "Your workouts include only the types you pick. Changes apply from your next workout.", the ten checkboxes checked as saved, and the primary "Save". AC2's validation applies.
- **AC16** Saving with no newly checked tested type that lacks a level saves in one step and opens `/`. Home's "Next workout exercises" shows the adapted next workout. Nothing else changes: program, next workout code, week count, streak, other levels and history stay.
- **AC17** If the user checks a tested type that has no level yet (never selected before), the primary button reads "Next" and opens that type's test step under `/exercises` (`/exercises/push-ups`, `/exercises/squats`, `/exercises/plank`), one step per such type, in test order. The last step's primary is "Save", which saves the selection and the test results together and opens `/`. The result sets only that chain's starting level (from `placement_rules`) and initial target (~65%). The program does not change. "Back" moves within `/exercises`. A reload on a test step, or leaving, saves nothing and returns to `/exercises`.
- **AC18** Unchecking a type keeps its level and history. Checking it again later restores that level with no test, even for a tested type. Targets continue from history (AC14).
- **AC19** Checking a non-tested type that has no level sets it to its slot's `default_level` (AC8). If the current workouts don't include that type (AC10), it stays unused, and still gets no level, until it is.
- **AC20** If saving fails, the screen keeps its checkboxes (or the test step its values) and shows "Couldn't save your exercises on this device. Try again." (`role="alert"`). The primary becomes "Try again". Nothing changes.
- **AC21** With a workout in progress, saving is allowed. The workout in progress keeps its plan. The change applies from the next workout started.
- **AC22** Progress charts and workout history still show types that are now unchecked.

### Retest
- **AC23** The retest tests only the selected tested types, in test order. "Start retest" opens the first one, and the last step's "See my results" submits. The program rule is AC7 on the tests taken, still moving the program only up. A program change gives selected chains their starting level as today; unselected chains keep their rows unchanged.
- **AC24** Copy adapts to the number of tested types selected. With all three, the existing copy is unchanged. With fewer:
  - Intro: "Tests for the exercise types you train: <list>." The list joins "push-ups", "squats in 60 seconds" and "a plank hold" with commas and a final "and", e.g. "push-ups and a plank hold".
  - Home prompt body: "Two quick tests check that your program still fits. Your levels won't go down." or "A quick test checks that your program still fits. Your levels won't go down."
- **AC25** Retest result lines list only the tests taken. "(was n)" uses the latest earlier result of that test, including one from AC17, and is left out if that test was never taken before ("Push-ups: 14").
- **AC26** With no tested type selected, the home retest prompt never shows, `/history` hides "Retake placement test", and every `/retest` route redirects to `/`.

### Persistence, offline, sync, existing data
- **AC27** The selection persists after a reload, a new tab and an offline relaunch. Onboarding, `/exercises` and the extra tests work fully offline.
- **AC28** Existing users with a program saved before this feature have all ten types selected, and their workouts are unchanged.
- **AC29** For a signed-in user, a selection change and any AC17 test results sync. Another device signed in to the same account shows the same selection and adapted workouts after a sync. If two devices change the selection, the later change wins. The first sign-in merge treats the selection like the rest of the program. Another account's selection never appears.

## UI contract

### Routes
| Route | Guest | Signed in | Offline | Otherwise |
|---|---|---|---|---|
| `/onboarding/exercises` (new) | yes, without a program | same | yes | with a program → `/` |
| `/onboarding/push-ups`, `/squats`, `/plank` | as today; with a selection, only for checked types | same | yes | type unchecked in this visit's selection, or (squats, plank) no earlier answers this visit → `/onboarding`; with a program → `/` |
| `/exercises` (new) | yes, with a program | same | yes | without a program → `/onboarding` |
| `/exercises/push-ups`, `/exercises/squats`, `/exercises/plank` (new) | yes, for a newly checked tested type with no level | same | yes | otherwise, or reload / no selection in memory → `/exercises`; without a program → `/onboarding` |
| `/retest/*` | as today | same | yes | no tested type selected → `/`; step for an unselected type → `/retest` |

### Labels and messages (exact)
- Intro (`/onboarding`): text and primary "Start placement test" unchanged. New link "Choose exercise types" (to `/onboarding/exercises`), shown to everyone. "Already have an account? Sign in" is unchanged (guests only).
- `/onboarding/exercises`: `h1` "Choose your exercises", "Back" to `/onboarding`, the line "Your workouts include only the types you pick. You can change this later.", checkboxes with accessible names "Push", "Shoulders", "Squat", "Hips", "Calves", "Pull", "Plank", "Front core", "Side plank", "Finishers", and the primary "Next" or "See my program" (AC4).
- `/exercises`: `h1` "Your exercises", "Back", the line from AC15, the same checkboxes, and the primary "Save", or "Next" when AC17 applies. Test steps under it end with "Save".
- Home: link "Exercises".
- Error (selection): "Choose at least one exercise type besides Finishers." (`role="alert"`).
- Error (saving `/exercises`): "Couldn't save your exercises on this device. Try again." (`role="alert"`), primary "Try again".
- Onboarding save error: unchanged ("Couldn't save your results on this device. Try again."), shown on whichever screen submits (the last test step, or the exercises screen with no test).
- Retest copy: AC24.

### States
- Empty: none (at least one non-finisher type is always selected).
- Error: AC2, AC20, and the existing load error ("Couldn't load your data on this device. Reload to try again.").
- Success: `/onboarding/result` (AC9), then home with the adapted next workout (AC16).

### Assumed test data
- Fresh install, guest, online (offline for AC27). Placement values chosen per AC7 row, e.g. push 14 / squats 30 / plank 45 → intermediate.
- Existing data for `/exercises`: Intermediate program, next workout A, all types selected, push level 4, squat 3, plank 3, no workouts. Variants: Push unchecked at onboarding (no push level) for AC17; one ended workout with Push logged for AC18 and AC22.
- No-test case: only Pull checked at onboarding → beginner, both workouts Superman 2 × 8–12.
- Sync (AC29): two browser contexts signed in to the same test account against local Supabase, as in the auth E2E setup.
- No `data-testid` needed. Checkboxes are found by label.

## Out of scope
- Choosing individual exercises or variants, or building custom programs (the v1 non-goal stays for that).
- Adding a type to a workout that isn't empty (e.g. Shoulders on Beginner when other types remain; see open question 1).
- Changing the program level from `/exercises`. Only onboarding and retest set it.
- Recomputing "about <n> min" for shorter workouts.
- Choosing which finisher.
- Known limitations in `docs/architecture.md` and the flow docs (iOS eviction, test progress not saved across reloads) stay as they are.

## Open questions
1. **Selected but unused types.** On Beginner, Shoulders is never in a workout unless a day is empty, so checking it has no effect. Suggested default: accept for now. A later option is a note under the checkbox ("Not in your current program").
2. **Estimated minutes.** "about <n> min" stays the catalog value even when workouts are shorter. Suggested default: keep it.
3. **Selection lost on a push-ups reload.** A user who chose types and then reloads on push-ups continues with all types (AC6), because the selection lives only in memory, like the answers. Suggested default: accept, since it matches today's reload behavior. They can change types later on `/exercises`.
4. **Descriptions under checkboxes** (e.g. "Push: push-ups"). Suggested default: none in v1. Names only, as chosen.
