# Choose individual exercises

## Summary
The exercises screens (onboarding's "Choose your exercises" and the later "Your exercises") stop using type checkboxes. Each type becomes a labeled group that lists "Automatic" and then every catalog exercise of that type, each with its thumbnail. The user checks the exercises they want. A type with nothing checked is left out of workouts. "Automatic" keeps today's behavior: the app picks the variant from the chain level and moves it up and down. A picked exercise is fixed. The first time it is picked, the user does a short max test of it, and the exercise starts at 65% of the result. From then on it progresses only by reps or seconds per set, with no cap, no extra sets and no variant changes. The program line's "about <n> min" is now calculated from the number of exercises in the workout. `SPEC.md` must be updated to match ("Exercise types", "Progression logic", the user flow, and the non-goal "picking individual exercises").

## User stories
- As a guest on first run who is happy with the full program, I want "Start placement test" to work as it does today, with every type on "Automatic".
- As a guest on first run, I want to choose the exact exercises I'll do, with a drawing next to each, so my workouts contain only what I picked.
- As a guest, I want to keep "Automatic" for some types and pick exact exercises for others.
- As a guest who picks a new exercise, I want a quick max test of it, so its first target fits me.
- As a guest, I want a picked exercise to get harder by adding reps or seconds, not by switching to another exercise.
- As a guest, I want to change my picks later from home, and to pick an exercise again without repeating its test or losing its progress.
- As a guest without a pull-up bar, I want the bar exercises to be unavailable until I say I have one.
- As a guest who finds a picked exercise too hard or painful mid-workout, I want to stop it for today without losing it.
- As a guest, I want the workout length estimate to reflect the exercises I actually do.
- As a signed-in user, I want my picks and their test results to sync to my other devices.
- As an existing user (data saved before this feature), I want my selected types shown as "Automatic" and my workouts unchanged.
- As a user offline, I want to pick exercises, take their tests and save, with no connection.

## Definitions
- **Types**, in this order: Push, Shoulders, Squat, Hips, Calves, Pull, Plank, Front core, Side plank, Finishers (as in `specs/features/20261207-1422-choose-exercise-types.md`).
- **Type exercises**: every catalog exercise of the type's chain, in level order. Finishers lists its three chains in order (`jacks`, `climbers`, `burpee`), each in level order: Jumping Jacks, Mountain Climbers, Half Burpee, Burpee. That gives 40 in all: Push 7, Shoulders 2, Squat 5, Hips 3, Calves 2, Pull 8, Plank 4, Front core 3, Side plank 2, Finishers 4.
- A type is **Automatic** when its "Automatic" box is checked, **picked** when at least one of its exercises is checked, and **left out** when nothing in its group is checked. A type that is Automatic or picked is **selected**. This is the type selection that every exercise-types rule already uses (adapted workouts, the empty-day rule, retest).
- **Picked slot**: a workout slot for one picked exercise (AC12).
- **Placement exercises**: Push-up (push-ups test), Bodyweight Squat (squats in 60 s test) and Plank (plank test).
- **Exercise test**: the new max test of one picked exercise (AC8).

## Acceptance criteria

### The exercises screens
- **AC1** `/onboarding/exercises` and `/exercises` no longer have type checkboxes. Each type is a group (`role="group"`) named by its type label ("Push", "Shoulders", …, "Finishers"), in type order. The group lists the checkbox "Automatic" followed by one checkbox per type exercise, in the order from Definitions. Each exercise row shows that exercise's thumbnail before its name. The "Equipment" section stays below the groups, unchanged.
- **AC2** Defaults:
  - On `/onboarding/exercises`, opened from the intro's "Choose exercise types" link, nothing is checked.
  - "Start placement test" on the intro skips the screen and selects "Automatic" for every type, as today.
  - On `/exercises`, the screen shows what is saved. For users from before this feature, each selected type shows "Automatic" checked, and each unselected type shows nothing checked.
- **AC3** In a group, "Automatic" and the exercises exclude each other:
  - Checking an exercise unchecks "Automatic".
  - Checking "Automatic" unchecks every exercise in the group.
  - Unchecking "Automatic", or the last checked exercise, leaves the group empty, and the type is left out.
  Any number of exercises in a group can be checked.
- **AC4** Validity: at least one type other than Finishers must be selected. With nothing checked, or only Finishers items checked, the primary doesn't move on. It shows "Choose at least one exercise besides Finishers." (`role="alert"`), and the alert hides once the selection is valid again. The Equipment checkbox never counts.
- **AC5** Pull-up bar exercises (Scapular Pull-up, Negative Pull-up, Pull-up) are listed in the Pull group. While "Pull-up bar" is unchecked, their checkboxes are disabled and each row shows "Needs a pull-up bar". Checking "Pull-up bar" enables them. Unchecking the bar again disables them but keeps any picks, and those picks are left out of workouts. If every Pull pick needs the bar and the bar is unchecked, Pull is left out of workouts until the bar is checked again.
- **AC6** The screen lines change to "Your workouts include only the exercises you pick. You can change this later." (onboarding) and "Your workouts include only the exercises you pick. Changes apply from your next workout." (`/exercises`). The headings ("Choose your exercises", "Your exercises") and "Back" stay as they are.

### Tests after choosing
- **AC7** After the exercises screen, the steps are:
  1. the placement tests needed, in test order (push-ups, squats, plank);
  2. then one exercise test for each picked exercise that needs one, in screen order.

  A placement test is needed for:
  - a tested type (Push, Squat, Plank) that is Automatic, as today. On `/exercises`, only when that chain has no level yet;
  - a picked placement exercise (Push-up → "Push-ups", Bodyweight Squat → "Squats in 60 seconds", Plank → "Plank hold") that has no test result yet. That placement test is that exercise's test, so it never runs twice.

  An exercise test is needed for every other picked exercise that has never been tested on this device or account. Picking it again later never repeats its test. The primary is "Next" on every step but the last, which is "See my program" (onboarding) or "Save" (`/exercises`). With no step needed, the exercises screen itself submits with that label. Example: Push picked as Knee Push-up and Push-up, Squat Automatic, Plank left out → push-ups → squats → Knee Push-up test → "See my program".
- **AC8** An exercise test step (`/onboarding/test/<exercise-slug>`, `/exercises/test/<exercise-slug>`) shows "Back", the exercise name (`h1`), its demo ("How to do <exercise>") and its first cue:
  - **Reps:** "Do as many reps as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0." Below it, a "Reps done" stepper starting at 0. For per-side exercises the stepper is "Reps done each side", with the line "Test your weaker side."
  - **Seconds:** "Hold as long as you can with good form. Tap Stop when your form breaks." Below it, "Start", a "Time held" stopwatch and "Stop", then a "Seconds held" stepper, as on the plank test. For per-side exercises the stepper is "Seconds held each side", with the line "Test your weaker side."

  Timers, tone, vibration and wake lock behave as on the plank step. "Back" goes to the previous step with its values kept.
- **AC9** A reload on any test step, or opening one directly without this visit's selection, returns to `/onboarding` (onboarding) or `/exercises`, with nothing saved. A step for an exercise that isn't picked in this visit, or that doesn't need a test, redirects the same way.
- **AC10** Program level (onboarding) uses the placement-test rule in `SPEC.md` on the placement tests taken, whether they ran through Automatic or through a picked placement exercise. Exercise tests never count. With no placement test taken, the program is Beginner. On `/exercises`, the program never changes.
- **AC11** The result screen (`/onboarding/result`) lists the placement tests taken, as today ("Push-ups: 14"), followed by one line per exercise test: "<Exercise>: <n> reps", "<n> reps each side", "<n> s" or "<n> s each side" (e.g. "Knee Push-up: 20 reps"). The two day regions list the workouts with picks (AC12).

### Workouts
- **AC12** A left-out type's slots are dropped, as for an unselected type today. An Automatic type's slots work as today. Each slot of a picked type, in a catalog or added slot, is replaced by one picked slot per available pick, in group order. A picked slot copies that slot's sets, target range, rest and finisher status. The empty-day rule (exercise-types AC11) applies to selected types, so picked types are added to an empty day the same way. Example: Intermediate with every type Automatic except Push, picked as Knee Push-up and Diamond Push-up. Workout A is Knee Push-up 3 × 8–12, 90 s, then Diamond Push-up 3 × 8–12, 90 s, then Squat, Pull, Hips, Plank and Mountain Climbers as in the catalog. Workout B (no Push slot) is unchanged.
- **AC13** Finishers: picks replace each day's finisher slot with one picked slot per picked finisher, using that slot's sets, range and rest. Example: Intermediate with Finishers picked as Jumping Jacks and Burpee. Both workouts end with Jumping Jacks 2 × 30–40 s, then Burpee 2 × 30–40 s.
- **AC14** Home's "Next workout exercises", "Start workout" (the plan fixed at start), the player, the summary, history and the progress charts show picked slots as ordinary exercises, with thumbnails. The set screen's "Level <n>" shows the picked exercise's catalog level (Diamond Push-up: "Level 6"). Deload (sets −1, minimum 1) and the 7-day break rule (85% of the target) apply to picked slots.
- **AC15** Workout length: the program line "<d> days a week · about <n> min" on the result screens uses the next workout. n is the program's catalog minutes × (exercises in that workout ÷ exercises in the catalog day), rounded to the nearest 5, minimum 5. Finishers count as exercises. Catalog exercise counts: Beginner A 5 / B 6, Intermediate A 6 / B 7, Advanced A 6 / B 8. Examples, for Intermediate (30 min) with next workout A:
  | Workout A | Exercises | Shown |
  |---|---|---|
  | as in the catalog | 6 | about 30 min |
  | Push picked as 2 exercises | 7 | about 35 min |
  | Push left out | 5 | about 25 min |
  | Push picked as 3, Finishers left out | 7 | about 35 min |
  | only Push, Automatic, no Finishers | 1 | about 5 min |

### Progression of picked slots
- **AC16** A picked slot's history is the same exercise on the same program, day and type. Removing a pick and picking it again later continues from that history. A picked slot never changes the chain's stored level, and picking doesn't change it either.
- **AC17** Initial target (no history): floor(65% × the exercise's latest test result), at least `target_min` and with no upper limit. For a placement exercise, its latest placement test counts. For a per-side exercise, the result is per side. Examples: Knee Push-up tested at 20, range 8–12 → 13. Tested at 6, range 8–12 → 8. Squats in 60 s at 30 for a picked Bodyweight Squat, range 8–12 → 19. Side Plank at 25 s each side, range 20–30 → 20 s each side (16 raised to `target_min`).
- **AC18** After each session, with T the slot's target, the worst set's result, and the rating ("Good" if none). The set count never changes, and `target_max` is not a ceiling:
  | Range | T | Sets logged | Rating | Next target |
  |---|---|---|---|---|
  | 8–12 | 8 | 8, 8, 8 | Good | 9 |
  | 8–12 | 12 | 12, 12, 12 | Good | 13 (no level up, no extra set) |
  | 8–12 | 12 | 13, 12, 12 | Easy | 14 |
  | 8–12 | 15 | 15, 15, 15 | Hard | 15 |
  | 8–12 | 15 | 15, 14, 13 | Good | 15 (missed by 2) |
  | 8–12 | 15 | 15, 15, 12 | Good | 13 (missed by 3) |
  | 8–12 | 9 | 9, 6, 6 | Good | 8 (9 − 2 = 7, raised to `target_min`) |
  | 8–12 | 8 | 5, 5, 5 | Good | 8 (no level down) |
  | 30–40 s | 40 | 40, 40 s | Good | 41 s |
  Per-side targets are per side. A partial exercise is judged on its logged sets, and a slot with no logged sets doesn't change.
- **AC19** "Too hard / pain" on a picked slot opens a dialog with focus on "Cancel": "Skip this exercise?", the existing pain text, "Next time it starts lighter.", and the button "Skip exercise". Confirming skips the rest of that slot with no rating, then goes to rest and the next exercise (or the workout ends if it was the last). It never switches exercise or changes a level. Next time:
  - the target is `target_min`;
  - if the target was already `target_min`, that next session also has one set fewer (minimum 1), and the session after it has the normal set count again.
  Sets logged before the skip show in the summary and history, but they don't count for AC18.
- **AC20** Picked slots produce no "Level up", "Next time" or extra-set cards in the summary. Automatic slots in the same workout keep theirs.
- **AC21** Switching a type from picked back to "Automatic" uses the chain's stored level (or its `default_level`, or a placement test when needed, AC7), with targets from the automatic slot's own history.

### Other rules
- **AC22** On `/exercises`, saving is allowed with a workout in progress. That workout keeps its plan, and the change applies from the next start. If saving fails, every checkbox (or the step's values) stays, and the screen shows "Couldn't save your exercises on this device. Try again." (`role="alert"`) with the primary "Try again". Nothing changes.
- **AC23** Retest: runs the placement tests for tested types that are Automatic, plus the placement test of a picked placement exercise. It never runs exercise tests. A placement test taken in a retest becomes that placement exercise's latest result (AC17), but it never changes a picked slot that already has history. A program change keeps the picks and applies them to the new program's slots. Those slots have no history in the new program, so they start from AC17.
- **AC24** Picks, the Automatic state and exercise test results persist after a reload, in a new tab and in an offline relaunch. Everything in this spec works offline.
- **AC25** For a signed-in user, picks sync with the selection and equipment, and the later change wins for the whole selection. Exercise test results sync too. Another device signed in to the same account shows the same groups, workouts and initial targets after a sync. The first sign-in merge treats them like the rest of the selection and placement results. Another account's picks and results never appear.
- **AC26** Hebrew: every new label appears in Hebrew when the language is Hebrew. Exercise names use the existing catalog translations.

## UI contract

### Routes
| Route | Guest | Signed in | Offline | Otherwise |
|---|---|---|---|---|
| `/onboarding/exercises` | yes, without a program | same | yes | with a program → `/` |
| `/onboarding/push-ups`, `/squats`, `/plank` | when needed (AC7) | same | yes | as today; not needed in this visit's selection → `/onboarding` |
| `/onboarding/test/:exercise` (new) | when that exercise needs a test (AC7) | same | yes | reload, no selection this visit, or not needed → `/onboarding`; with a program → `/` |
| `/exercises` | yes, with a program | same | yes | without a program → `/onboarding` |
| `/exercises/push-ups`, `/squats`, `/plank` | when needed (AC7) | same | yes | otherwise → `/exercises` |
| `/exercises/test/:exercise` (new) | when that exercise needs a test (AC7) | same | yes | reload, no selection this visit, or not needed → `/exercises`; without a program → `/onboarding` |

`:exercise` is the catalog slug (e.g. `knee_push_up`, as in the catalog JSON).

### Labels and messages (exact, English)
- Groups (`role="group"`), named "Push", "Shoulders", "Squat", "Hips", "Calves", "Pull", "Plank", "Front core", "Side plank", "Finishers". Inside each: the checkbox "Automatic", then checkboxes named by catalog exercise name ("Wall Push-up", "Knee Push-up", …).
- Bar exercises without the bar: disabled, with "Needs a pull-up bar".
- Lines: AC6. Invalid selection: "Choose at least one exercise besides Finishers." (`role="alert"`).
- Exercise test: AC8 ("Reps done", "Reps done each side", "Seconds held", "Seconds held each side", "Time held", "Start", "Stop", "Test your weaker side.").
- Result lines: AC11. Minutes: AC15.
- Too-hard dialog on a picked slot: "Skip this exercise?", "Next time it starts lighter.", "Cancel" (focused), "Skip exercise".
- Save error: unchanged (AC22).
- Note for test authors: the group "Plank" contains the exercise checkbox "Plank", and every group has an "Automatic" box. Locate checkboxes inside their group (`getByRole('group', { name: 'Push' }).getByRole('checkbox', { name: 'Automatic' })`).

### States
- Empty: `/onboarding/exercises` from the link starts with nothing checked. The primary then shows AC4's alert.
- Error: AC4, AC22, and the existing load error.
- Success: `/onboarding/result` (AC11, AC15), then home with the picked exercises in "Next workout exercises".

### Assumed test data
- Onboarding, fresh install, guest, online (offline for AC24):
  - Push picked as Knee Push-up and Push-up; Squat, Hips, Pull and Plank Automatic; the rest left out.
  - Steps: push-ups 14 → squats 30 → plank 45 → Knee Push-up 20 → Intermediate.
  - Push-up's initial target is floor(0.65 × 14) = 9 and Knee Push-up's is 13, both on Workout A.
- `/exercises`, existing data: Intermediate, next workout A, all types Automatic, push level 4, squat 3, plank 3, no workouts, no pull-up bar, no exercise tests.
- Progression (AC18, AC19): Intermediate, Push picked as Knee Push-up only (tested at 12 → initial 8). Ended Workout A sessions 2–3 days apart, using Playwright's clock (no break, no deload week), logging the AC18 rows.
- Sync (AC25): two browser contexts on one test account against the local Supabase, as in the existing sync E2E.
- No `data-testid` needed. Thumbnails already carry `data-testid="exercise-thumbnail"` and `data-exercise="<slug>"`.

## Out of scope
- Building programs: days, set counts, ranges, rest, exercise order, or adding a type to a day the program doesn't train it on.
- Exercises outside the catalog, or under another type.
- Re-testing a picked exercise on request, or including exercise tests in the 5-week retest.
- Showing minutes on home (only the result screens show them today).
- Existing known limitations (iOS eviction, onboarding state lost on reload, a selected type no workout uses).

## Open questions
1. **No upper limit on the initial target** (AC17): a strong tester starts above `target_max` (Knee Push-up tested at 30 → 19 on an 8–12 range). Suggested default: as written, consistent with "no cap".
2. **Long screen:** 10 groups and 40 rows with no collapsing. Suggested default: accept for v1. The primary stays pinned at the bottom.
3. **Hebrew copy** for the new labels: dev drafts it in the style of `he.ts`, and you review it in the plan (already agreed).
4. **Test result lines on `/exercises`:** after a test from `/exercises`, the user goes straight to `/` with no result screen, as today for added types. Suggested default: keep it.
