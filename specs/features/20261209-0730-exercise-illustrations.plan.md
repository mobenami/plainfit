# Plan: Exercise illustrations

Spec: `specs/features/20261209-0730-exercise-illustrations.md`

Revision 2 (2026-12-09), after the plan-reviewer said "revise" and two decisions from the user:
- **Pinned actions.** At 360 × 640 the set screen already scrolls 22 px today, with no demo (measured; see Risks), so the spec's AC12 can't be met by adding a demo. The user chose to pin the `Screen` actions to the bottom of every screen. The middle content scrolls if needed.
- **Offline check.** The offline E2E check uses visibility, not `naturalWidth`.

Both change spec wording (AC12, AC17b and "Assumed test data → Offline"). They need a `/product` amendment before `/qa`; see "Spec amendments needed".

## Approach

Draw every exercise as **inline SVG generated from pose data**, not as 37 image files.

- Each exercise has a small data record:
  - two to four **key poses**: side-view stick-figure joint coordinates in a shared `0 0 120 80` viewBox;
  - optional static **props**: wall, chair, step, door, table;
  - the index of its **still frame**, the main position used for thumbnails and reduced motion.
- One `ExerciseFigure` component renders a record:
  - a floor line, the props, a head circle and five polylines (torso, near and far arm, near and far leg);
  - far limbs in the muted color.
- **Animation is SMIL:** an `<animate attributeName="points">` on each polyline, plus `cx`/`cy` on the head, cycling through the poses. The browser runs it with no React re-renders, so timers and the wake lock are untouched (AC17, AC17c).
- **Pause:** "Pause demo" calls the SVG's `pauseAnimations()` and "Play demo" calls `unpauseAnimations()`. The button is a 48 px control **overlaid on the demo's bottom-right corner**, so it adds no row (AC14 "next to the demo").
- **Reduced motion:** a `usePrefersReducedMotion` hook, built on `useSyncExternalStore` and read synchronously on the first render, gives the still frame with no `<animate>` and no button from the very first paint (AC15).
- **Colors** come from tokens through CSS Modules, so no hex values sit in the drawings (AC3).
- The figure data lives under `src/components/exerciseFigures/`. It is drawing data for the UI, not catalog data: it doesn't come from the seed and never syncs.

**Layout (AC12, AC17b).** `Screen`'s actions become `position: sticky; bottom: 0` with the background color and the bottom safe-area inset, on every screen:
- The primary action, "Log set", and "Too hard / pain" are always visible.
- The content between the header and the actions scrolls if it is taller than the viewport.
- On screens whose content already fits, nothing visibly changes.

The demo's height is a token, `--demo-height: min(8rem, 15dvh)` (96 px at 640 tall). Estimates from the measured layout at 360 × 640:
- **Set screen:** the target ends at about 436 px, against the pinned actions starting at about 492 px.
- **Test step with a running timer:** the timer ends at about 530 px, against "Stop" at about 562 px.

I'll confirm both by screenshot after implementing. If either collides, I'll lower the token, which is a style-only change.

Why inline and data-driven rather than `.svg` files in `public/`:
- An `<img>` SVG can't read the CSS variables, so it would need hardcoded colors.
- An `<img>` SVG can't be paused from the page (AC14).
- The data is in the JS bundle, which the service worker already precaches, so offline needs no Workbox change (AC18).
- Bone-length and viewBox checks can run as unit tests over the data.
- **AC20:** there is no separate fetch to fail. For literal compliance, an unknown slug renders an empty SVG of the same size (`figureBySlug` returns `undefined`) instead of throwing. The parity test keeps that from happening in practice.

Tradeoffs for the reviewer:
- **Art quality.** These are plain stick figures. Unit tests prove coverage and geometry, not that a drawing reads as the right exercise. During implementation I'll render all 37 (still and animated) to a contact sheet in the scratchpad and screenshot it for review before reporting. It is not committed. A designer can later replace any record without code changes.
- **Bundle size.** An estimated 15–20 KB minified (around 5 KB gzipped), in the main bundle with the catalog.
- **Pinned actions change every screen.** A content-heavy screen (the placement result, history) now scrolls under a fixed bottom bar instead of ending with the buttons. This is the user's chosen option. The bar takes the screen background, so scrolled text doesn't show through. Dialogs (`ConfirmDialog`) stack above it.
- **Home's "Last workout" card** also renders `WorkoutLines`. AC7 asks for thumbnails on the summary and history detail only, so `WorkoutLines` gets a `thumbnails` prop and home leaves it off.

## Spec amendments needed (for `/product`, before `/qa`)
- **AC12:** at 360 × 640, the target (`set-target`) and the primary "Log set" (pinned) are visible without scrolling, and the target stays the largest text. The content between may scroll. Today's wording ("demo, target, input and Log set fit without scrolling") is infeasible: the screen already overflows by 22 px.
- **AC17b:** the same pattern. With a timer running, the timer and the pinned "Stop" are visible without scrolling.
- **New behavior:** each screen's bottom buttons stay pinned to the bottom while content scrolls.
- **Assumed test data → Offline (AC18):** check that each thumbnail (`data-testid="exercise-thumbnail"`) and the demo (role `img`, "How to do …") are visible, not `naturalWidth > 0`. The user approved this on 2026-12-09.

## Coverage

| Spec item | Change |
|---|---|
| AC1 every exercise has an illustration | `exerciseFigures/index.ts` maps slug → record; `exerciseFigures.test.ts` asserts the slug sets equal the catalog's |
| AC2 variant-specific, per-side shows one side | One record per slug; test asserts no two records share a pose list; per-side records draw the near side only |
| AC3 tokens only, legible small and large | `ExerciseFigure.module.css` uses `--color-text`, `--color-text-muted`, `--color-accent` and the new `--figure-stroke-width` with `vector-effect: non-scaling-stroke`; contact-sheet review |
| AC4 home list thumbnails | `HomeScreen.tsx`: `ExerciseThumbnail` before the name in each "Next workout exercises" `li`; "New" stays after |
| AC5 placement and retest day lists | `placement/ProgramDays.tsx`, shared by `/onboarding/result` and `/retest/result` |
| AC6 rest "Up next" thumbnail | `RestStep.tsx` gets a new `upNextSlug` prop; `WorkoutScreen.tsx` passes `next.exerciseSlug` |
| AC7 summary and history lines, one per variant, none for "No sets logged." | `formatSummaryLines` returns `FormattedLine[]` (`{ exerciseSlug, text }`; the existing `SummaryLine` type is unchanged); `WorkoutLines` renders thumbnails when `thumbnails` is set; summary and history detail set it |
| AC8 level-change cards show the target variant | `LevelChangeCard.tsx`: `toSlug` for up and down, `exerciseSlug` for extra-set |
| AC9 thumbnails hidden from assistive technology, text unchanged | `<svg aria-hidden="true" focusable="false">` with no `<title>` and no text nodes; tests compare item `textContent` as the existing tests do |
| AC10 demo on set screen, follows a too-hard switch | `SetStep.tsx` renders `ExerciseDemo` after the name and level, before the target box; SetStep is keyed by position, set and slug, so a switch remounts it |
| AC11 accessible name "How to do <name>" | `ExerciseDemo`: `<svg role="img" aria-label={`How to do ${name}`}>` |
| AC12 target largest, target and Log set visible at 360×640 (as amended) | `Screen.module.css` sticky actions; `--demo-height: min(8rem, 15dvh)`; screenshot check; E2E by `/qa` |
| AC13 silent loop | SMIL `repeatCount="indefinite"`, spline easing, about a 2 s loop (`durationSec` per record); no audio |
| AC14 Pause/Play with `aria-pressed`, resets per set screen | `ExerciseDemo` local state; overlaid 48 px button; state is lost when SetStep remounts on the next set |
| AC15 reduced motion: still, no button, from the first render | `usePrefersReducedMotion` via `useSyncExternalStore` (synchronous `matchMedia(...).matches`; false when `matchMedia` is missing) |
| AC16 every set-screen state; not on rating, rest or finish | Placed in SetStep outside the timed-phase conditionals; RatingStep, RestStep and FinishStep don't render it |
| AC17 no effect on wake lock, timer, tone, vibration | SMIL runs off the React tree; no new effects; existing SetStep and WorkoutScreen tests stay green |
| AC17a demo on the three test steps | `PushUpsScreen` (`push_up`), `SquatsScreen` (`bodyweight_squat`), `PlankScreen` (`plank`) render `ExerciseDemo` after the cue; shared by onboarding, `/retest` and `/exercises` through `basePath` |
| AC17b all step states; timer and Stop visible (as amended) | Rendered unconditionally; same token and sticky actions; screenshot check |
| AC17c no effect on timing or labels | No timer, wake lock or submit changes; existing step tests stay green |
| AC18 offline after first load | In the JS bundle, which Workbox already precaches |
| AC19 not user data, no sync | No Dexie, repository or sync changes |
| AC20 missing illustration gives a blank box, no error | Unknown slug → empty SVG of the same size (no throw) |
| UI contract: `data-testid="exercise-thumbnail"`, `data-exercise` | On the `ExerciseThumbnail` wrapper `span` |
| UI contract: "How to do …", "Pause demo", "Play demo" | `ExerciseDemo`, verbatim |

## Files to change

### UI: components
- `src/components/Screen.module.css`: sticky actions, plus a background and bottom padding including `env(safe-area-inset-bottom)`.
- `src/components/ExerciseFigure.tsx` and `.module.css` (new): pure SVG renderer. Props: `slug`, `animated`, and passthrough SVG attributes. An unknown slug gives an empty SVG.
- `src/components/ExerciseThumbnail.tsx` and `.module.css` (new): a wrapper `span` with the test id and `data-exercise`, holding a still, `aria-hidden` figure sized `--thumbnail-size`.
- `src/components/ExerciseDemo.tsx` and `.module.css` (new): the animated figure (`role="img"`, "How to do …") and the overlaid "Pause demo" / "Play demo" toggle; still and no button under reduced motion.
- `src/components/exerciseFigures/types.ts` (new): `Point`, `Pose`, `FigureProp`, `ExerciseFigureData`.
- `src/components/exerciseFigures/push.ts`, `shoulder.ts`, `legs.ts`, `pull.ts`, `core.ts`, `finishers.ts` (new): the 37 records.
- `src/components/exerciseFigures/index.ts` (new): `figureBySlug(slug): ExerciseFigureData | undefined` and `figureSlugs()`.
- `src/components/WorkoutLines.tsx` and `.module.css`: take `FormattedLine[]` and an optional `thumbnails` prop.

### UI: screens
- `src/screens/HomeScreen.tsx` and `.module.css`: thumbnails in "Next workout exercises"; the last-workout lines take the new shape without thumbnails.
- `src/screens/placement/ProgramDays.tsx` and `.module.css`: thumbnails.
- `src/screens/workout/SetStep.tsx` and `Workout.module.css`: `ExerciseDemo`.
- `src/screens/workout/RestStep.tsx`: `upNextSlug` prop and a thumbnail before the unchanged "Up next" text.
- `src/screens/WorkoutScreen.tsx`: passes `upNextSlug`.
- `src/screens/WorkoutSummaryScreen.tsx`, `src/screens/HistoryWorkoutScreen.tsx`: `<WorkoutLines … thumbnails />`.
- `src/screens/summary/LevelChangeCard.tsx` and `WorkoutSummaryScreen.module.css`: card thumbnail.
- `src/screens/PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`: `ExerciseDemo` after the cue.

### UI: hooks and styles
- `src/hooks/usePrefersReducedMotion.ts` (new): `useSyncExternalStore` over `matchMedia('(prefers-reduced-motion: reduce)')`.
- `src/styles/tokens.css`: `--thumbnail-size: 2.5rem`, `--demo-height: min(8rem, 15dvh)`, `--figure-stroke-width: 2px`.

### Domain
- `src/domain/workout.ts`: new exported type `FormattedLine = { exerciseSlug: string; text: string }`. `formatSummaryLines` returns `FormattedLine[]` with the text unchanged. `SummaryLine` and `summaryLines()` are untouched.

### App (loaders)
- `src/app/loaders.ts` (`lastWorkout.lines`), `src/app/historyRoute.ts` (`HistoryWorkoutData.lines`): types become `FormattedLine[]`.

### Data, sync, database
- None.

## Migrations
- Supabase: none.
- Dexie: none.

## Tests to add

### Unit (Vitest)
- `src/components/exerciseFigures/exerciseFigures.test.ts` (new):
  - Figure slugs equal catalog slugs (AC1).
  - 2–4 poses each, and a valid `still` index (AC13, AC15).
  - All points inside the viewBox (AC3).
  - Bone lengths vary by 20 % or less across a record's poses (AC2).
  - No two records share a pose list (AC2).
  - `figureBySlug('nope')` returns `undefined`.
- `src/hooks/usePrefersReducedMotion.test.ts` (new):
  - false with no `matchMedia`;
  - true on the **first render** when stubbed `matches: true`;
  - updates on `change`;
  - unsubscribes on unmount (AC15).
- `src/domain/workout.test.ts` (changed): `formatSummaryLines` cases expect `{ exerciseSlug, text }`, including one entry per variant for a switched slot (AC7).

### Component (Vitest + Testing Library)
- `src/components/ExerciseFigure.test.tsx` (new):
  - Animated → `animate` elements with `repeatCount="indefinite"`; still → none (AC13, AC15).
  - An unknown slug renders an empty SVG and doesn't throw (AC20).
- `src/components/ExerciseThumbnail.test.tsx` (new): test id, `data-exercise` and `aria-hidden`; a parent `li`'s `textContent` is unchanged (AC9).
- `src/components/ExerciseDemo.test.tsx` (new):
  - Role `img` "How to do Bodyweight Squat" (AC11).
  - Pause → Play toggles the label and `aria-pressed`, and calls stubbed `pauseAnimations` / `unpauseAnimations` (AC14).
  - Remounting starts again at "Pause demo" (AC14).
  - With reduced motion stubbed, the **first render** has no button and no `animate` (AC15).
- `src/components/WorkoutLines.test.tsx` (changed): the new shape; thumbnails only with `thumbnails`; "No sets logged." has none (AC7).
- `src/screens/HomeScreen.test.tsx` (changed): thumbnails with the matching `data-exercise`; item `textContent` unchanged ("Incline Push-up New") (AC4, AC9).
- `src/screens/PlacementResultScreen.test.tsx` and `src/screens/RetestResultScreen.test.tsx` (changed): day-list thumbnails (AC5).
- `src/screens/WorkoutScreen.test.tsx` (changed):
  - The demo shows on a reps set (AC10).
  - After a too-hard switch it names the easier variant (AC10).
  - On a timed set, the demo shows before Start, while "Time left" runs and after "Time's up" (AC16).
  - On a per-side timed set, it shows on the left and right sides (AC16).
  - Pause, then the next set screen starts again at "Pause demo" (AC14).
  - Rest shows the up-next thumbnail and no demo (AC6, AC16).
  - The rating step has no demo, and neither does the step after "Finish workout" (AC16).
- `src/screens/WorkoutSummaryScreen.test.tsx` and `HistoryWorkoutScreen.test.tsx` (changed): line and card `data-exercise` (AC7, AC8).
- `src/screens/PushUpsScreen.test.tsx` (changed): the demo shows with the stepper (AC17a, AC17b).
- `src/screens/SquatsScreen.test.tsx` (changed): the demo shows before "Start timer", while it runs, after "Time's up" and while "Squats done" is entered (AC17a, AC17b).
- `src/screens/PlankScreen.test.tsx` (changed): the demo shows before "Start", while "Time held" runs, after "Stop" and while "Seconds held" is entered (AC17a, AC17b).

The sticky actions are CSS only; jsdom can't measure layout. AC12 and AC17b are verified by screenshot during implementation and by `/qa` E2E at 360 × 640.

No integration tests: no data-layer, sync or database change. No E2E: that's `/qa`.

## Risks and assumptions
- **Measured baseline** (production build, Pixel 7 emulation at 360 × 640, 2026-12-09):
  - Set screen (reps): page height 662 px for a 640 px viewport. The target ends at 290 px, "Log set" starts at 562 px.
  - Test steps: no overflow. A running timer occupies 314–434 px, with "Stop" at 562 px.
- **Drawings are judged by eye.** A contact sheet goes to you for review before reporting; any rejected drawing is a data-only edit.
- **SMIL support.** `<animate>` on `points` and `pauseAnimations()` work in current Chrome, Safari and Firefox. jsdom has neither, so the code guards with `typeof svg.pauseAnimations === 'function'`, and tests stub it.
- **Sticky actions on every screen** may slightly change existing E2E screenshots or scroll positions. No E2E asserts layout positions today; `/qa` reruns the full suite.
- **Assumption:** holds (plank, hollow hold, side plank) animate setup → hold with a long dwell on the hold; the still frame is the hold.
- **Design brief:** `docs/design-brief.md` is human-owned, and the docs hook won't update it. Its "Workout player" layout order and Components list won't mention the demo, the thumbnails or the pinned actions until you edit it.
