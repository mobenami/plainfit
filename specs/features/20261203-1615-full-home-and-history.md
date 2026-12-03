# Full home and history (milestone 4, part 1)

## Summary
The home screen grows from "next workout plus a button" into the full home in `SPEC.md`. It shows a weekly streak, the next workout's exercises with a "New" tag on a changed variant, and the last workout's results. A new history screen lists every ended workout, opens any one of them, and shows a progress chart per exercise chain. Everything is computed from workout history already stored on the device, so this feature adds no new writes.

**Milestone split (decided 2026-12-03):** milestone 4 is delivered as two specs. This one covers the full home and the history screens. The placement retest and the 5-week retest prompt get their own spec next, because they change the program and the chain levels.

Decisions made for this spec (2026-12-03):
- **Streak** counts consecutive program weeks with at least 3 workouts. These are the same weeks as the deload rule: week 1 starts on the program's start date.
- **Last workout** on home shows the label, the date and the same per-exercise lines as the summary, and links to that workout in history.
- **"New" tag:** home lists the next workout's exercises, and a variant the user hasn't done yet since a level change is tagged "New".
- **History** is one screen (`/history`) with per-chain progress charts and the workout list, plus a detail screen per workout (`/history/<id>`).
- **Progress chart:** one per chain, the best set per workout, with the variant named on each point, so a chain's progress across variants stays in one view.

## User stories
- As a guest, I want to see my weekly streak on home so that I know whether I'm keeping up with the program.
- As a guest, I want to see which exercises my next workout has, and which one is new, so that I know what's coming.
- As a guest, I want to see what I did last time on home so that I can remember how it went without digging.
- As a guest, I want a list of every workout I've done, and to open any of them, so that I can look back at my results.
- As a guest, I want a chart per exercise chain so that I can see that I'm getting stronger, even across variant changes.
- Edge (first run): as a guest who has never finished a workout, I want home and history to tell me plainly that there's nothing yet and how to start.
- Edge (offline): as a guest with no network, I want home and history to work the same as online.
- Edge (back after a break): as a guest who missed a week, I want the streak to show honestly that it restarted, without blame.
- Edge (level change): as a guest whose push-up variant just went up, I want home to mark the new variant once, and stop marking it after I've done it.

Signed-in users arrive in milestone 5. Everything here is guest-only and uses data on this device only.

## Acceptance criteria

Fixture used in the examples below (guest): **P1 (beginner)**. Placement push-ups 3, squats 15, plank 25 s → Beginner Full Body, assigned **Dec 1 2026**. Starting levels: squat 2 (Bodyweight Squat), push 3 (Knee Push-up), plank 2 (Plank), hinge 1 (Glute Bridge), pull 1 (Superman), calves 1 (Calf Raise), core_front 1 (Dead Bug), side_plank 1 (Knee Side Plank).
- Workout A, in slot order: Bodyweight Squat (target 9 reps), Knee Push-up (6 reps), Glute Bridge (10 reps), Superman (8 reps), Plank (20 s).
- Workout B, in slot order: Bodyweight Squat, Knee Push-up, Calf Raise, Superman, Dead Bug, Knee Side Plank.

"Played as prescribed" means every set is logged at its prefilled target and rated "Good".

A **counted workout** is an ended workout with at least one logged set. Workouts in progress, and ended workouts with no sets (kept only for a "Too hard / pain" switch), are not counted workouts. Dates are local calendar dates on the device, the same as the break and deload rules. A workout's date is the date it ended.

### Home: streak
- **AC1** Home shows a streak line under the program name: "<n>-week streak · <k> of <d> this week". The parts are:
  - k: the number of counted workouts in the current program week
  - d: the program's workouts per week (3 for every program today)
  - n: the streak (AC2)
  
  When n is 0, the line is only "<k> of <d> this week".
- **AC2** Program weeks are 7-day blocks counted from the program's start date (week 1 is Dec 1–7 for P1, week 2 is Dec 8–14, and so on). A week is **complete** when it has at least d counted workouts. The streak is the number of complete weeks in a row ending with the current week, if the current week is complete, or else ending with the week before. Examples for P1, with each workout played as prescribed and ended on the given date:

  | Counted workouts | Home on | Streak line |
  |---|---|---|
  | none | Dec 1 | "0 of 3 this week" |
  | Dec 1, Dec 3 | Dec 3 | "2 of 3 this week" |
  | Dec 1, Dec 3, Dec 5 | Dec 5 | "1-week streak · 3 of 3 this week" |
  | Dec 1, Dec 3, Dec 5 | Dec 8 | "1-week streak · 0 of 3 this week" |
  | Dec 1, 3, 5, 8, 10, 12 | Dec 12 | "2-week streak · 3 of 3 this week" |
  | Dec 1, 3, 5, 8, 10 | Dec 15 | "0 of 3 this week" |
  | Dec 1, 3, 5, 8, 10, 12, 13 | Dec 13 | "2-week streak · 4 of 3 this week" |
- **AC3** A workout in progress, and an ended workout with no logged sets, don't count toward k or the streak. Two counted workouts on the same day both count.

### Home: next workout
- **AC4** The existing "Next workout: <label>" line stays. Under it, home lists the next workout's exercises in slot order at the current chain levels, one list item per exercise, named by the exercise name. P1 on a fresh program: "Bodyweight Squat", "Knee Push-up", "Glute Bridge", "Superman", "Plank".
- **AC5** An exercise in that list shows a "New" tag when both of these hold:
  - it isn't the variant its chain started at after the placement test
  - no set of it has been logged in an ended workout
  
  Example: P1 plays Workout A on Dec 1 with Knee Push-up sets 10, 10, which levels push up to Push-up. Home then lists Workout B as "Bodyweight Squat", "Push-up New", "Calf Raise", "Superman", "Dead Bug", "Knee Side Plank". After Workout B with at least one Push-up set logged ends, home lists Workout A with "Push-up" and no "New" tag. No exercise is tagged "New" before the first level change.
- **AC6** A "Too hard / pain" switch counts as a level change for AC5. After a switch from Knee Push-up to Incline Push-up:
  - if at least one Incline Push-up set was logged, Incline Push-up has no "New" tag
  - if the workout was ended before any Incline Push-up set was logged, Incline Push-up shows "New"
- **AC7** With a workout in progress, home keeps showing "Workout in progress" and "Resume workout" as today, and the list shows that same day's exercises at the current chain levels. The deload and welcome-back notes keep their current rules (shown only when no workout is in progress, deload first).

### Home: last workout
- **AC8** With at least one ended workout, home shows a section headed "Last workout" (`h2`). It contains a link named "<label> · <date>" to that workout's detail (AC14), then one line per exercise in the format of the summary screen. It always shows the most recently ended workout, including one with no logged sets, which shows "No sets logged." instead of the lines. Example: P1 plays Workout A as prescribed on Dec 1 → link "Workout A: Push, legs and hips · Dec 1", lines "Bodyweight Squat: 9, 9 reps", "Knee Push-up: 6, 6 reps", "Glute Bridge: 10, 10 reps", "Superman: 8, 8 reps", "Plank: 20, 20 s".
- **AC9** Dates show as the English month abbreviation and day ("Dec 1"), plus ", <year>" when the year isn't the current year ("Dec 30, 2025"). They don't depend on the device's language.
- **AC10** With no ended workout, home shows "No workouts yet. Start your first one." in place of the "Last workout" section, with "Start workout" as the primary action, as today.
- **AC11** Home has a link "History" that opens `/history`. It is shown whether or not there are any workouts. It sits away from the primary button, which stays "Start workout" or "Resume workout" at the bottom.

### History list (`/history`)
- **AC12** `/history` has the heading "History" (`h1`) and a "Back" link to `/`. With at least one ended workout, it has two sections, in this order:
  - "Progress" (`h2`), with the charts (AC15–AC17)
  - "Workouts" (`h2`), with a list of every ended workout, newest first. Each item is a link named "<label> · <date>" (AC9) that opens `/history/<id>`. Ended workouts with no logged sets are listed too.
- **AC13** With no ended workout, `/history` shows "History", "Back" and "No workouts yet. Start your first one.", and neither section. A workout in progress isn't listed.

### Workout detail (`/history/<id>`)
- **AC14** The detail screen shows:
  - the workout label as the heading (`h1`) and the date (AC9)
  - the same lines as the summary screen ("Bodyweight Squat: 9, 9 reps"; one line per variant for a switched slot; "No sets logged." when there are none)
  - the same level-change cards as the summary ("Level up: <old> → <new>" with the new cue, "Next time: <name>", "Next time: <n> sets of <name>"; `data-testid="level-change"`)
  - a "Back" link to `/history`
  
  There is no "Done" button, no vibration and no wake lock. An unknown id, or the id of the workout in progress, redirects to `/history`.

### Progress charts
- **AC15** "Progress" has one chart per chain with at least one logged set in an ended workout. Charts follow the order chains first appear in the current program (Workout A's slots, then Workout B's). Any other chain comes after them, in alphabetical order of its title. P1 after Workout A and Workout B, both played as prescribed: Bodyweight Squat, Knee Push-up, Glute Bridge, Superman, Plank, Calf Raise, Dead Bug, Knee Side Plank (titles per AC16).
- **AC16** Each chart is a figure named "<title> progress". The title is the name of the most recently logged exercise in that chain. The figure holds:
  - the chart itself (`role="img"`), named "<title>: best set per workout"
  - a table with the columns "Date", "Exercise" and "Best set", with one row per point, oldest first
- **AC17** A chain has one point per counted workout that logged sets in that chain. The point is the highest result logged in that chain in that workout, with that set's exercise and unit: "Dec 1", "Knee Push-up", "6 reps"; per side "12 reps each side"; seconds "20 s". If two variants tie for the highest result in one workout, the later variant is used. The chart marks each point where the exercise differs from the previous point, labelling it with the new exercise's name. Example: P1 Workout A Dec 1 with Knee Push-up 10, 10 (level up), then Workout B Dec 3 with Push-up 6, 5 → Push-up chart rows "Dec 1 · Knee Push-up · 10 reps" and "Dec 3 · Push-up · 6 reps"; the title is "Push-up".

### Persistence, offline, errors
- **AC18** Home and history are computed from saved workouts every time they load: after a reload they show the same streak, list, tags, charts and details. Nothing new is written by this feature.
- **AC19** After the first online load, with the network off, home, `/history` and `/history/<id>` work and show the same content as online.
- **AC20** `/history` and `/history/<id>` redirect to `/onboarding` without a saved program, like home. If local data can't be read, they show the existing load error "Couldn't load your data on this device. Reload to try again." (`role="alert"`) with "Reload". A raw error is never shown.

## UI contract

### Routes
| Route | Guest with program | No program | Offline |
|---|---|---|---|
| `/` (home) | Full home (AC1–AC11) | redirect `/onboarding` (unchanged) | works |
| `/history` | History list and charts, or the empty state | redirect `/onboarding` | works |
| `/history/<id>` | Workout detail; unknown or in-progress id → redirect `/history` | redirect `/onboarding` | works |

`/workout` and `/workout/summary` don't change. The summary's "Done" still goes to `/`.

`/history` and `/history/<id>` are new screens. Their labels come from this spec, the decisions above and `docs/design-brief.md`. Home's existing labels ("PlainFit", program name, "Next workout: …", "Start workout", "Resume workout", "Workout in progress", the two notes and the start error) stay unchanged.

### Labels (exact)
- Home:
  - streak line "<n>-week streak · <k> of <d> this week", or "<k> of <d> this week" (the separator is " · ")
  - next-workout list: a list named "Next workout exercises", one item per exercise name, with "New" after the name where AC5 applies (the item's text is "Push-up New")
  - section heading "Last workout" (`h2`), link "<label> · <date>", summary-format lines, "No sets logged."
  - empty: "No workouts yet. Start your first one."
  - link "History"
- History list: heading "History" (`h1`), link "Back"; section headings "Progress" and "Workouts" (`h2`); workout links "<label> · <date>"; empty text "No workouts yet. Start your first one."
- Charts: figure "<title> progress"; image "<title>: best set per workout"; table columns "Date", "Exercise", "Best set"; cell values like "Dec 1", "Knee Push-up", "6 reps", "12 reps each side", "20 s".
- Workout detail: heading = workout label (`h1`), date text, summary-format lines, "No sets logged.", level-change cards with the summary's texts, link "Back".
- Dates: "Dec 1", or "Dec 30, 2025" outside the current year.
- Load error (existing): "Couldn't load your data on this device. Reload to try again." with "Reload".

### `data-testid`
- `level-change`: reused on the detail screen's cards, the same as on the summary.

No other test ids. Everything else is reachable by role, name or text.

### Key states
- **Empty:** no ended workout. Home shows "No workouts yet. Start your first one." and "0 of 3 this week". `/history` shows the same sentence with no sections.
- **Error:** the existing loader error on all three routes.
- **Success:** the populated home, list, charts and detail.
- **Loading:** local data, no spinner and nothing to wait on.

### Assumed test data
- Fresh browser context (empty IndexedDB), guest, online unless a test switches offline with `context.setOffline(true)` after the first load.
- Each test onboards as P1 through the UI, with Playwright's clock (timezone UTC) set to Dec 1 2026, then plays workouts through the UI on the dates in each AC by moving the clock. P2 from the workout player spec can be used for per-side values.
- Year formatting (AC9): assign the program on Dec 30 2025, play a workout that day, then view home on Jan 2 2026 → "… · Dec 30, 2025".
- Vibration, wake lock and the tone are stubbed and counted the way `e2e/workout-player.spec.ts` does. This is needed to assert that the detail screen doesn't vibrate or hold a wake lock.

## Out of scope
- The placement retest and the 5-week retest prompt: the next milestone 4 spec. That spec decides how a retest affects the streak's weeks and the "New" tag's starting variants.
- Sync, signed-in users and other devices: milestone 5. Data stays on this device, and iOS may evict it (known limitation, unchanged).
- Editing, deleting or exporting workouts or sets.
- Paging, filtering or searching the history list. All ended workouts are listed.
- Interactive charts (zoom, tap a point for details), charts per slot or per target, volume totals, and personal-record badges.
- Streak goals, reminders or notifications (push notifications are a `SPEC.md` non-goal).
- A bottom navigation bar or account screen. Home links to history, and history links back.
- Celebration on streak milestones (the design brief asks for honest progress, no fake celebration).

## Open questions
1. **Chart titles.** The catalog has no display name for a chain, so a chart is titled with the chain's most recently logged variant ("Push-up"). Suggested default: keep it. The alternative is a chain name in the seed ("Push-ups", "Squats"), which would need a catalog change.
2. **More than d workouts in a week.** The streak line shows the real count ("4 of 3 this week"). Suggested default: keep it, as honest progress. The alternative is to cap at "3 of 3".
3. **Empty history action.** Empty `/history` has only "Back", no "Start workout". Suggested default: keep it, since home holds the start action one tap away.
4. **Empty sessions in history.** Ended workouts with no sets (kept for a too-hard switch) appear in the list and as "Last workout", with "No sets logged.", but don't count toward the streak. Suggested default: keep them, because they carry a level change.
5. **Date language.** Dates are always English ("Dec 1") to match the English-only UI, whatever the device's language. Suggested default: keep it until the app is localized.
6. **Week boundaries.** Weeks are counted from the program's start date, not Monday to Sunday, so they match deload. Suggested default: keep it. The retest spec decides what happens to them when a retest changes the program.
