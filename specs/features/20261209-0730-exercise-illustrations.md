# Exercise illustrations

## Summary
Every exercise in the catalog gets an illustration in PlainFit's own line-art style. It shows as a thumbnail wherever the app lists exercises, and as a short looping demo on the workout set screen. Today exercises appear by name only. A user meeting a new variant such as "Pike Push-up" or "Prone YTW" has only a one-line cue to go on, so the demo shows them how to do the movement. The illustrations ship with the app, so they work offline like everything else.

Decisions from the user (2026-12-09):
- Illustrations are drawn in-house as SVG: one per exercise, made for PlainFit, with no third-party assets or licenses.
- The set screen shows a short silent looping animation of the movement. It is not a video or GIF.
- The demo is always visible on the set screen. It is not behind "Show cues".
- Thumbnails appear in the home next-workout list, the placement and retest day lists, rest "Up next", the summary and history detail lines, and the level-change cards.
- The placement test steps (push-ups, squats, plank) show the same demo of the movement being tested, in onboarding and in the retest (decided 2026-12-09).

Amended 2026-12-09, during `/dev` (plan revision 2 and implementation):
- **Pinned actions.** Measured on a production build, the set screen already overflowed a 360 × 640 viewport by 22 px before any demo was added. Each screen's bottom actions now stay pinned to the bottom, and the content above them scrolls (AC12, AC17b, AC21).
- **Timed sets.** On a timed workout set, the running countdown scrolls into view when it starts, because with the demo above it the timer otherwise sits behind the pinned actions (AC12).
- **Inline drawings.** The illustrations are drawn inline in the page, not loaded as image files. The offline check uses visibility, not image size (Assumed test data).
- **Resolved open questions.** The drawings were made during `/dev` as stick-figure line art. Each has 2 to 4 key positions. The demo height is capped by a token.

## User stories
- As a guest, I want to see what each exercise in my next workout looks like on home, so that I know what's coming before I start.
- As a guest, I want a moving demo of the exercise on the set screen, so that I can check my form without leaving the workout.
- As a guest, during rest I want to see a picture of the next exercise, so that I can get into position before the countdown ends.
- As a signed-in user, I want the same illustrations on every device, so that the app looks the same wherever I sign in.
- As a guest who levels up, I want the level-up card to show the new variant, so that I recognise it next session.
- As a guest on first run taking the placement test, I want a demo of the movement before I count it, so that my result reflects proper form and my starting level is right.
- As a guest training offline (edge case), I want every illustration and demo to show with no connection after the app's first load, so that a workout never shows broken images.
- As a user who has reduced motion turned on in the system (edge case), I want a still picture instead of a moving demo, so that the screen doesn't animate.
- As a screen-reader user (edge case), I want the demo described once and the list thumbnails skipped, so that exercise names aren't read twice.

## Acceptance criteria

### Coverage
- **AC1** Every exercise in the catalog has an illustration: all 37 slugs in `supabase/seed.sql`, for example `wall_push_up`, `prone_ytw`, `towel_door_row` and `burpee`. A unit test fails if any catalog exercise has no illustration. Adding an exercise to the seed without one fails the checks.
- **AC2** Each illustration shows that variant specifically. "Knee Push-up" and "Push-up" are visibly different drawings, not one shared push-up picture. For a per-side exercise (for example "Split Squat" or "Side Plank"), the drawing shows one side.
- **AC3** Illustrations follow the dark theme and use only colors from the design tokens (line color plus the accent for highlights). They stay legible at thumbnail size and at set-screen size.

### Lists (thumbnails)
- **AC4** Home: each item in the "Next workout exercises" list shows its exercise's thumbnail before the name, at the current chain level. Example: a fresh beginner whose push chain is level 2 sees the "Incline Push-up" thumbnail beside "Incline Push-up". The "New" tag stays after the name.
- **AC5** The placement result (`/onboarding/result`) and the retest result (`/retest/result`): each exercise in the "Workout A" and "Workout B" day lists shows its thumbnail before its name.
- **AC6** Rest: the "Up next: <exercise>, set <n> of <m>" line shows the thumbnail of that next exercise. Between sets of the same exercise, it shows that same exercise.
- **AC7** The summary (`/workout/summary`) and history detail (`/history/<id>`): each result line ("Bodyweight Squat: 9, 8 reps") shows the thumbnail of that line's exercise. A slot switched by "Too hard / pain" has one line per variant, and each line shows its own variant. "No sets logged." shows no thumbnail.
- **AC8** Level-change cards (`data-testid="level-change"`) show a thumbnail of the variant the user moves to next time:
  - "Level up: Knee Push-up → Push-up" shows "Push-up".
  - "Next time: Incline Push-up" shows "Incline Push-up".
  - "Next time: 4 sets of Archer Push-up" shows "Archer Push-up".
- **AC9** Thumbnails are decorative because the exercise name sits beside them. They are hidden from assistive technology, so a screen reader reads each list item exactly as it does today. The accessible name of every existing list item, line and card is unchanged.

### Workout set screen (demo)
- **AC10** On the set screen (`/workout`), a demo of the current exercise shows below the exercise name and "Level <n>" and above the target, without any tap. Example: set 1 of "Bodyweight Squat" shows the Bodyweight Squat demo. After "Too hard / pain" switches it to "Chair-assisted Squat", the demo shows "Chair-assisted Squat".
- **AC11** The demo is an image with the accessible name "How to do <exercise name>", for example "How to do Bodyweight Squat".
- **AC12** At 360 × 640 CSS pixels, the target (`data-testid="set-target"`) stays the largest text on screen and is visible without scrolling. The primary action, "Log set" for reps or "Start" / "Stop" for a timed set, is pinned and always visible (AC21). The content between them (cues, the input) may scroll under the pinned actions. On short screens the demo shrinks; the target and the primary action don't.
  - When a timed set's countdown starts, on each side of a per-side set and after "Restart", the page scrolls so the "Time left" timer is fully visible above the pinned actions. The scroll is instant under reduced motion and smooth otherwise.
- **AC13** The demo loops: a short, silent movement between the exercise's key positions (for example down and up for a squat), repeating while the set screen is open. It plays no sound and has no controls to tap mid-set besides AC14's.
- **AC14** A "Pause demo" button (`aria-pressed` false) next to the demo stops the animation on its current frame. The button then reads "Play demo" and resumes it. The choice applies only while the set screen is open: each new set screen starts playing again, unless AC15 applies.
- **AC15** With `prefers-reduced-motion: reduce`, the demo is a still image of the exercise's main position. It never animates, and the "Pause demo" button is not shown.
- **AC16** The demo shows on every set screen state: before a timed set starts, while its countdown runs, after "Time's up", and on each side of a per-side exercise. It does not show on the rating step, rest (rest has the AC6 thumbnail), "Finish workout" or the summary.
- **AC17** Showing the demo has no effect on the wake lock, the timer, the rest tone or vibration. A timed set keeps exact time while the demo animates.

### Placement test steps (demo)
- **AC17a** Each placement test step shows the AC10 demo of the exercise it tests, in onboarding and in the retest:
  - "Push-ups" (`/onboarding/push-ups`, `/retest/push-ups`, `/exercises/push-ups`) shows "How to do Push-up".
  - "Squats in 60 seconds" (`…/squats`) shows "How to do Bodyweight Squat".
  - "Plank hold" (`…/plank`) shows "How to do Plank".
  
  The demo sits below the step's intro text and cue, and above the timer and input. It has the same "Pause demo" / "Play demo" button (AC14) and the same reduced-motion still (AC15).
- **AC17b** The demo shows in every state of the step: before the timer starts, while "Time left" or "Time held" runs, after "Time's up" or "Stop", and while the result is entered. While a timer runs, the timer stays the largest text on screen. At 360 × 640, the timer and the pinned primary action ("Stop") are both visible without scrolling.
- **AC17c** The demo has no effect on test timing, the wake lock, the end-of-countdown tone or vibration. Every existing label, button and alert on these steps is unchanged.

### Offline, persistence, sync
- **AC18** After the app's first load online, every illustration and demo for all 37 exercises shows offline (`context.setOffline(true)`). This includes exercises the user hasn't reached yet, such as the next variant after a level up. No broken-image icon or empty box ever shows.
- **AC19** Illustrations are part of the app, not user data. Nothing is saved to the device or synced. A guest and a signed-in user see the same illustrations, and sign-in, sign-out and sync don't change them.
- **AC20** An exercise with no illustration shows an empty space of the same size, with no error text. The exercise name, the target and logging all keep working. The drawings ship inside the app's code, so they can't fail to load separately from the app.

### Layout
- **AC21** On every screen with bottom actions, the actions stay pinned to the bottom of the viewport. Content taller than the viewport scrolls under them, and the area behind the actions takes the background color, so scrolled content doesn't show through. Dialogs still appear above them. On screens whose content fits, nothing visibly changes.

## UI contract

### Routes
No new routes. Changed screens, all of which work for a guest, a signed-in user and offline, as today:
- `/`: home next-workout list (AC4).
- `/onboarding/result` and `/retest/result`: day lists (AC5).
- `/workout`: set screen demo (AC10–AC17), rest thumbnail (AC6).
- `/workout/summary`, `/history/<id>`: line and card thumbnails (AC7, AC8).
- `/onboarding/push-ups`, `/onboarding/squats`, `/onboarding/plank`, the same steps under `/retest/…` and `/exercises/…`: test demo (AC17a–AC17c).
- Every screen with bottom actions: actions pinned to the bottom (AC21).

### Labels (exact)
- Demo image accessible name: `How to do <exercise name>`, for example `How to do Bodyweight Squat`, `How to do Knee Side Plank`. On the test steps: `How to do Push-up`, `How to do Bodyweight Squat`, `How to do Plank`.
- Demo toggle button: `Pause demo` while playing (`aria-pressed="false"`); `Play demo` while paused (`aria-pressed="true"`). Not rendered under reduced motion.
- No other new text. Every existing label, heading, message and list name is unchanged ("Next workout exercises", "Level changes", "Up next: …", "Target", "Show cues", and so on).

### States
- **Normal:** a thumbnail on each list item, line and card listed above; the demo animating on the set screen.
- **Reduced motion:** a still demo and no toggle.
- **Paused:** the demo frozen and the button reading "Play demo".
- **No illustration for an exercise:** a blank space of the same size, no alert, no text (AC20).
- **Timed set running:** the "Time left" timer scrolled into view above the pinned actions (AC12).
- **Offline:** identical to online (AC18).

### Test identifiers
- `data-testid="exercise-thumbnail"` on each list thumbnail. Thumbnails have no accessible name (AC9), so tests find them inside a list item, line or card. Each one also carries `data-exercise="<slug>"`, so a test can check which exercise it shows (for example `data-exercise="incline_push_up"`).
- The set-screen demo needs no test id. Find it by role `img` and name `How to do <exercise>`.

### Assumed test data
- **Lists and summary:** a fresh browser context (guest, online). Placement with all types selected: push-ups 3, squats 10, plank 15 → beginner program, push chain at its placement level. Next day A. Then one workout ended with sets logged. For AC7, one exercise is switched with "Too hard / pain" mid-workout. For AC8, history includes a session whose sets cause a level up.
- **Demo:** the same beginner guest, on set 1 of Workout A's first exercise. For AC15, a context with `reducedMotion: 'reduce'`. For AC16, a timed exercise (plank chain) and a per-side exercise.
- **Test steps (AC17a–AC17c):** a fresh browser context (guest) at `/onboarding`, "Start placement test" (all types), then each step in turn. For the retest, the existing retest E2E setup (beginner program started 5+ weeks earlier via Playwright's clock). One run with `reducedMotion: 'reduce'`.
- **Offline (AC18):** load the app online once (service worker installed), then `context.setOffline(true)` and reload. Walk home → set screen → rest → summary, and check that every thumbnail (`data-testid="exercise-thumbnail"`) and the demo (role `img`, name `How to do …`) are visible. The drawings are inline SVG, not image files, so `naturalWidth` doesn't apply (approved by the user 2026-12-09).
- **Layout (AC12, AC17b, AC21):** viewport 360 × 640. On a reps set, the target and "Log set" are inside the viewport. On a timed set after "Start", the timer's bottom edge sits above the top of the pinned actions. On a test step with a running timer, the timer and "Stop" are inside the viewport.
- **Signed-in (AC19):** no extra setup beyond the existing auth E2E fixtures; visually identical, no sync assertions needed.

## Out of scope
- Real video, recorded footage or third-party GIF/image libraries.
- Sound, voice-over or step-by-step narrated instructions. The cue text stays as it is, behind "Show cues".
- Illustrations on the "Choose your exercises" and "Your exercises" type checkboxes, and history progress charts (see Open questions).
- Full-screen or zoomed demo views, and choosing the left or right side in per-side demos.
- A light theme, or user-uploaded or custom images.
- Changing which exercises exist, their names or cues.

## Open questions
1. **Exercise type checkboxes.** Should each type on "Choose your exercises" or "Your exercises" show a representative thumbnail, such as the chain's level-1 exercise? *Default: no. Types aren't single exercises, and one picture could mislead.*

Resolved 2026-12-09:
- **Who draws:** drawn during `/dev` as stick-figure line art. A designer can replace any drawing later without code changes.
- **Demo frames:** 2 to 4 key positions per exercise, with a hold time on each; holds (planks, hollow holds) move from setup into the hold and stay there.
- **Demo size:** the height is capped by a token, `min(8rem, 15dvh)`, so it shrinks on short screens.
