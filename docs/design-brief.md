# Design Brief

UI direction for PlainFit. Read this before building or changing any screen.

> Written from `SPEC.md` before any real screens exist; the decisions at the bottom are confirmed. You own this file: edit it to match the look you want. The docs hook never changes it.

**Source of truth for values is the code.** Colors, spacing, type sizes, radii and the minimum tap size live in `src/styles/tokens.css` and reach components through CSS Modules (`var(--color-accent)`, `var(--space-4)`). This document contains no values. If a token you need is missing, add it to `tokens.css` first.

## Principles

1. **Usable mid-workout.** The user is sweaty, out of breath, maybe holding a plank, with the phone on the floor a metre away. Big text for the one number that matters (target, rest countdown), big tap targets, one obvious next action. No precise taps, no typing during a set.
2. **One thing at a time.** The workout player shows one exercise and one set. Secondary information (cues, the rest of the workout) is a tap away, not on screen. The exception is the exercise demo: a small looping drawing is always shown, because it is how a new variant is learned.
3. **Calm and plain.** Dark theme only, one accent color. The accent marks the primary action and progress, not decoration.
4. **Honest progress.** Show real numbers from history (reps, seconds, levels, streak). No fake celebration; a level-up is worth one clear, short moment.
5. **Safe by default.** The "Too hard / pain" path is always visible and never shamed. Stopping is a normal action.
6. **Offline is normal.** Never block on the network. Sync status is quiet and never interrupts a workout.
7. **Accessible.** Every control has a visible focus ring and an accessible name. Timers don't rely on sound alone (sound plus vibration plus visual). Respect `prefers-reduced-motion`.

## Layout patterns

- **Phone first, portrait.** Single column, padding from tokens, safe-area insets respected (already in `global.css`).
- **Thumb zone.** The primary action sits at the bottom of the screen, full width. Navigation and destructive actions sit away from it. The bottom actions stay pinned while the content above them scrolls, so the primary action is always reachable on a short screen.
- **Screen header.** One `h1` per screen. Back navigation is a top-left control with an accessible name.
- **Workout player.** From top to bottom: progress (exercise x of y, set x of y), exercise name and level, the exercise demo, the target as the largest text on screen, cues collapsed, result input, primary "Log set" action. When a timed set's countdown starts, it scrolls into view above the pinned actions. Rest is a full-screen countdown with skip and +15 s; its "Up next" line shows the next exercise's thumbnail.
- **Placement test steps.** The intro text and cue, then the demo of the tested movement, then the timer or input.
- **Lists** (history, program days): stacked cards with consistent gaps. Wherever exercises are listed (home's next workout, the program days, summary and history lines, level-change cards), each one has a thumbnail before its name.
- **Larger screens.** Center a width-capped column. No separate desktop layout in v1.

## Components

Each component lives in `src/components/`. Built:
- **Screen**: the page frame. A single centered column (capped at `--content-max-width`) with an `actions` slot pinned to the bottom (thumb zone). The actions are sticky: longer content scrolls under them, over a background-colored band. Use it for every screen.
- **ScreenHeader**: the screen's single `h1`, with an optional top-left "Back" link (accessible name "Back", arrow hidden from screen readers). Use it on every step that has somewhere to go back to.
- **Button**: `primary` (accent fill, full width) and `secondary` (outlined). One primary per screen, in the `Screen` actions. `busy` sets `aria-busy` and ignores taps, so an async action can't be double-submitted. Visible focus ring.
- **Stepper**: a labelled whole-number input (role `spinbutton`) between large "Decrease" and "Increase" buttons (accessible names; − and + shown). Clamps to `min`/`max` (default 0–999); typed values outside the range are clamped. Focusing the field selects the number, so typing replaces it (no need to delete the 0 first). While editing, the field may be empty, so backspace works; an empty field counts as `min` and shows it again when the field loses focus. One per screen, so the button names stay unambiguous. In the workout player it is prefilled with the target, so a typical set is logged with a single tap.
- **Timer**: the large readout for countdowns and stopwatches, `role="timer"` with an `aria-label` ("Time left", "Time held"), text "`<n> s`", sized with `--font-size-timer` so it is the largest text on screen. Timing comes from the `useCountdown` and `useStopwatch` hooks (timestamp-based, so a locked phone loses no time). `useWakeLock` keeps the screen awake while a timer runs. At the end of a countdown: one short tone (`playTone`), vibration where supported (`vibrate`) and a visual change.
- **Button** `danger` variant for stop and delete.
- **Rating** (easy / good / hard): a three-option toggle group (`aria-pressed`).
- **ConfirmDialog** for quitting a workout or deleting data. Focus starts on the safe option.
- **ExerciseFigure**: the stick-figure drawing of one exercise. It is inline SVG built from pose data (`src/components/exerciseFigures/`), in a 3:2 frame, colored only by tokens. Near limbs use the text color and far limbs the muted color; a front or top-down view draws both sides in the text color. A drawing that doesn't exist renders an empty box of the same size.
- **ExerciseThumbnail**: a still drawing, `--thumbnail-size` high, placed before an exercise's name. It is decorative and hidden from assistive technology, because the name sits beside it.
- **ExerciseDemo**: the looping drawing on the set screen and the placement test steps, `--demo-height` high. It is an image named "How to do <exercise>", with a "Pause demo" / "Play demo" toggle on its corner. Under reduced motion it is a still picture with no toggle. Each new set screen starts it playing again.

## Tone of UI copy

- Short, plain, encouraging without hype. Sentence case everywhere ("Start workout", "Log set").
- Buttons are verbs.
- Numbers carry their unit ("12 reps", "30 s", "12 reps each side").
- Health and pain copy is direct and caring, never playful.
- Errors say what happened and what to do, with no technical detail. While offline, say that progress is saved on this device.
- Empty states: one sentence plus the action that fixes it ("No workouts yet. Start your first one.").

## States

| State | Pattern |
|---|---|
| **Loading** | Data is local, so loads should be instant. If something takes time, show a skeleton shaped like the content, never a full-screen spinner. |
| **Empty** | One sentence plus the primary action. |
| **Error** | Message near what failed, `role="alert"`, keep the user's input, offer a retry. |
| **Offline** | Everything works. At most a small, quiet indicator outside the workout player. |
| **Syncing** (M5) | Quiet and non-blocking. Surface a sync failure only if it persists. |
| **Disabled** | Prefer explaining why over a silent disabled control. |

## Decisions

### Brand
- **Accent:** the green in `tokens.css` (`--color-accent`) on the dark slate background. It reads well in dim rooms and means "go / progress". Inside the app, use red (`--color-danger`) only for pain, stop and delete. The icon's orange-to-pink gradient is for the icon only; it doesn't become a UI color.
- **Wordmark:** "PlainFit" in the system font, bold. No custom logo font, which keeps the "plain" in the name and loads instantly offline.
- **Icon:** a white house roof over a figure doing a jumping jack, on a rounded square with an orange-to-pink gradient (`public/favicon.svg`), is the v1 icon. Keep it legible at 48 px and as a maskable icon. The manifest's theme and background color stay the dark slate (`#0f172a`), matching the app, not the icon.

### Theme
- **Dark theme only** in v1. No light theme and no theme toggle. `color-scheme: dark` is set in `global.css`.

### Rest timer sound
- **One short tone when rest ends.** No countdown beeps and no music.
- Generated with the Web Audio API, not an audio file, so it works offline and has no licensing.
- Always paired with vibration (where supported) and a visual change (the screen switches to the next set), so muted phones and iOS (no vibration API) still get a cue.
- iOS only plays audio after a user gesture: unlock audio on the "Start workout" tap.
- A sound on/off setting, on by default.

### Exercise illustrations
- **Drawn for PlainFit, not sourced.** Plain stick figures in the app's own style: no photos, video, GIFs or third-party image sets. They ship in the app's code, so they work offline and need no licenses.
- **Silent loop.** The demo moves between 2 to 4 key positions, with a short hold on each, and loops; holds (planks, hollow holds) move from setup into the hold and stay there. There is no sound.
- **Accent sparingly.** The accent marks only a meaningful detail, such as the diamond hand position or the towel in a door row. Floors and props (wall, chair, bench, door, table) use the muted color.
- **Calm by default.** Respect `prefers-reduced-motion` from the first frame. The demo never pushes the target or the primary action off screen: its height is a token that shrinks on short screens.

### Level-up
- **Shown in the end-of-workout summary, not mid-workout.** The new level applies from the next session, so there is no reason to interrupt a set.
- One card per change, in accent color: "Level up: Knee Push-up → Push-up", with the new variant's first cue. A short vibration, no confetti or animation.
- A level-down (from progression or "Too hard / pain") shows in the same summary in neutral color and wording ("Next time: Incline Push-up"), never as failure.
- On the home screen, the next workout marks the new variant once with a small "New" tag.
