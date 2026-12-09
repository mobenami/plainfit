# Test report: Exercise illustrations

Spec: `specs/features/20261209-0730-exercise-illustrations.md` (amended 2026-12-09). Branch `feature/exercise-illustrations`, commits `173e16c` and `b1db403`. Run 2026-12-09.

**Verdict: pass.** Every level ran and passed, and all 24 acceptance criteria are covered.

On the first pass the Docker daemon wasn't responding, so the Supabase-dependent levels were re-run after `npm run db:start`. There is no `.env.local` here, so the E2E build got the local Supabase URL and its public anon key as environment variables for the run; no config file was changed.

## Results per level

| Level | Command | Result |
|---|---|---|
| Lint and typecheck | `npm run check` (oxlint, `tsc -b`), `tsc --noEmit -p tsconfig.e2e.json` | Clean |
| Unit and integration (Vitest, incl. data layer with fake-indexeddb) | `npm test` | 986 passed, 0 failed (three full runs). One earlier run inside `npm run check` had 1 failure (see Failures) |
| Database (pgTAP) | `npm run test:db` | 132 passed (3 files), `Result: PASS` |
| E2E, new specs | `npx playwright test e2e/exercise-illustrations.spec.ts` (23) and `e2e/exercise-illustrations-sync.spec.ts` (1, needs local Supabase) | 24 passed, 0 failed |
| E2E, full suite | `VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<local anon key> npm run test:e2e` | **172 passed**, 0 failed, 0 skipped (all 11 specs, incl. auth-sync and exercise-types-sync) |

## Acceptance criteria

All E2E tests are in `e2e/exercise-illustrations.spec.ts` unless noted.

| AC | Covering tests | Status |
|---|---|---|
| AC1 every exercise has an illustration | Unit: `exerciseFigures.test.ts` (37 catalog slugs, no extras) | Pass (unit only; E2E can't list all 37) |
| AC2 variant-specific, one side per-side | Unit: distinct drawings, stable bone lengths; contact sheet reviewed by eye | Pass (visual quality is a human check) |
| AC3 tokens only, legible | Unit: inside the viewBox; lint; contact sheet | Pass (visual) |
| AC4 home list thumbnails, "New" after the name | "AC4, AC9: home shows a thumbnail…", "AC4: the "New" tag stays…" | Pass |
| AC5 placement and retest day lists | "AC5: the placement result…", "AC5: the retest result…" | Pass |
| AC6 rest "Up next" thumbnail | "AC6, AC16: rest shows the up-next thumbnail…" | Pass |
| AC7 summary and history lines, per variant, none for "No sets logged." | "AC7, AC8: summary lines…", "AC7: a workout with no sets…", "AC7, AC8: the history detail…" | Pass |
| AC8 level-change cards show the next variant | Same three tests (level up, "Next time", and the card in a no-sets workout) | Pass |
| AC9 thumbnails hidden, text unchanged | "AC4, AC9" (item text is the name only; one thumbnail per item); unit `ExerciseThumbnail.test.tsx` (aria-hidden) | Pass |
| AC10 demo between level and target, follows a switch | "AC10, AC11, AC13…", "AC10: after "Too hard / pain"…" | Pass |
| AC11 "How to do <name>" | Every demo test locates by role `img` and this name | Pass |
| AC12 target largest and visible, Log set pinned, countdown scrolls into view | "AC12, AC21: on a reps set…", "AC12: a running countdown scrolls into view…" (360 × 640) | Pass |
| AC13 silent loop | "AC10, AC11, AC13" (`<animate>` present, animations not paused) | Pass |
| AC14 Pause/Play, resets per set | "AC14: "Pause demo" freezes it…" (`animationsPaused()` true/false, next set plays) | Pass |
| AC15 reduced motion: still, no button | "AC15: the set screen demo…", "AC15, AC17a: a test step demo…" (`reducedMotion: 'reduce'`) | Pass |
| AC16 every set state; none on rest, rating, summary | "AC16, AC17: …timed set…", "AC16: …each side of a per-side hold", "AC6, AC16…" | Pass |
| AC17 no effect on timing | "AC16, AC17" ("Time's up" exactly at the target seconds, not 1 s before) | Pass |
| AC17a demo on test steps (onboarding, retest, `/exercises`) | "AC17a, AC17b: onboarding steps…", "AC17a: the retest steps…", "AC17a: a test run from "Your exercises"…" | Pass |
| AC17b every step state; timer and Stop visible | "AC17a, AC17b…", "AC17b: on a test step the running timer and "Stop" are visible" (360 × 640) | Pass |
| AC17c labels unchanged | "AC17a, AC17b" (step labels); existing onboarding and retest E2E specs all pass | Pass |
| AC18 offline, including a variant not reached yet | "AC18: thumbnails and demos show offline…" (service worker, `setOffline(true)`, level-up card offline) | Pass |
| AC19 same for a signed-in user, not synced | `e2e/exercise-illustrations-sync.spec.ts` › "AC19: a signed-in user sees the same illustrations…" (same thumbnails as a guest after sign-in and sync, on a second device, and the demo on both) | Pass |
| AC20 no illustration → empty box | Unit: `ExerciseFigure.test.tsx` (unknown slug, empty SVG, no throw) | Pass (unit only; no catalog exercise lacks a drawing, so the UI can't reach it) |
| AC21 pinned actions; content scrolls under; dialogs above | "AC21: home content scrolls under the pinned "Start workout"…", "AC12, AC21…" | Pass |

## Locator changes

None to tests written before this run. The new spec was written and fixed within this run, before it had ever passed. Its first run had 4 failures, all mistakes in the new tests:
- **"Thumbnail before name":** `getByText` resolved to the whole list item, because the name is a bare text node. It now compares DOM order.
- **Slugs:** a name-to-slug guess turned "Prone Y-T-W" into `prone_y_t_w`. Slugs now come from the catalog JSON.
- **"New" tag:** the setup logged the variant it checked, and a logged variant is correctly not "New". It now checks the levelled-up variant, which was never logged.
- **"Your exercises":** the primary reads "Next" when a newly checked type needs a test (flow doc), not "Save".

No assertion about app behavior was loosened.

## Failures

- **Unit, flaky once:** `WorkoutSummaryScreen.test.tsx` › "lists the logged exercises and a level-up card, with one vibration" failed once, in the run inside `npm run check`. It then passed 5 of 5 on its own and in 3 full-suite runs (986 of 986). The error wasn't captured. Worth watching; `/qa` doesn't edit `/dev`'s unit tests.
- **E2E, resolved:** in the first full run, `auth-sync.spec.ts` and `exercise-types-sync.spec.ts` timed out reaching the local Supabase (Docker daemon not responding, and no Supabase config in the build). After `npm run db:start`, with the config passed to the build, all 39 passed.

## Gaps

- **Running the sync specs:** `e2e/exercise-illustrations-sync.spec.ts`, like the other sync specs, needs `npm run db:start` and a build with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **Visual quality:** AC2 and AC3 rest on the contact-sheet review, not an automated check.
