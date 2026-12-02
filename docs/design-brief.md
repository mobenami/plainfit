# Design Brief

UI direction for PlainFit. Read this before building or changing any screen.

> **Draft.** Written from `SPEC.md` and the starting tokens, before any real screens exist. You own this file: edit it to match the look you want. The docs hook never changes it.

**Source of truth for values is the code.** Colors, spacing, type sizes, radii and the minimum tap size live in `src/styles/tokens.css` and reach components through CSS Modules (`var(--color-accent)`, `var(--space-4)`). This document contains no values. If a token you need is missing, add it to `tokens.css` first.

## Principles

1. **Usable mid-workout.** The user is sweaty, out of breath, maybe holding a plank, with the phone on the floor a metre away. Big text for the one number that matters (target, rest countdown), big tap targets, one obvious next action. No precise taps, no typing during a set.
2. **One thing at a time.** The workout player shows one exercise and one set. Secondary information (cues, the rest of the workout) is a tap away, not on screen.
3. **Calm and plain.** Dark background, one accent color. The accent marks the primary action and progress, not decoration.
4. **Honest progress.** Show real numbers from history (reps, seconds, levels, streak). No fake celebration; a level-up is worth one clear, short moment.
5. **Safe by default.** Health-check and "Too hard / pain" paths are always visible and never shamed. Stopping is a normal action.
6. **Offline is normal.** Never block on the network. Sync status is quiet and never interrupts a workout.
7. **Accessible.** Every control has a visible focus ring and an accessible name. Timers don't rely on sound alone (sound plus vibration plus visual). Respect `prefers-reduced-motion`.

## Layout patterns

- **Phone first, portrait.** Single column, padding from tokens, safe-area insets respected (already in `global.css`).
- **Thumb zone.** The primary action sits at the bottom of the screen, full width. Navigation and destructive actions sit away from it.
- **Screen header.** One `h1` per screen. Back navigation is a top-left control with an accessible name.
- **Workout player.** From top to bottom: progress (exercise x of y, set x of y), exercise name and level, the target as the largest text on screen, cues collapsed, result input, primary "Log set" action. Rest is a full-screen countdown with skip and +15 s.
- **Lists** (history, program days): stacked cards with consistent gaps.
- **Larger screens.** Center a width-capped column. No separate desktop layout in v1.

## Components

Not built yet. When the first ones land, document each here: purpose, variants, when to use it, accessibility notes. Expected early components:
- **Button**: primary (one per screen, full width at the bottom), secondary, danger. Async actions show a busy state and can't be double-tapped.
- **Stepper** for logging a result: large − and + buttons around the number, prefilled with the target, so a typical set is logged with a single tap.
- **Rating** (easy / good / hard): a three-option toggle group (`aria-pressed`).
- **Timer** for rest and timed holds: a large countdown, sound plus vibration at the end, keeps the screen awake.
- **ConfirmDialog** for quitting a workout or deleting data. Focus starts on the safe option.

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

## Open decisions

- Brand: name styling, accent color and icon (the current icon is a placeholder "P").
- Light theme: wanted or not (only dark exists now).
- Sound set for the rest timer.
- How a level-up is presented.
