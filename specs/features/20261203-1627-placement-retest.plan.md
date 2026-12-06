# Plan: Placement retest and 5-week prompt (milestone 4, part 2)

Spec: `specs/features/20261203-1627-placement-retest.md`

## Approach
A retest is a new placement test whose outcome is applied to the existing program instead of replacing it. Every rule for that outcome goes in a new pure module, `src/domain/retest.ts`:
- `applyRetest`: the program moves up only (AC7), and chains take the higher of their current and starting levels (AC8, AC9). It also lists which chains were raised.
- `retestDue`: the prompt's 5-week mark rule (AC1).

A new `retestRepository` writes a retest in one Dexie transaction (AC5). The three onboarding step screens are reused under `/retest`, parameterized by base path and submit label. New screens: the intro and the result.

**Data: stored on existing rows, no new table.** Two optional fields are added to existing rows. Neither is indexed, so the Dexie `stores()` strings don't change and no `db.version(3)` is needed. Old rows simply lack the fields, which reads as "none".
1. `PlacementResultRow.retest?: { previous, fromProgramSlug, toProgramSlug, raised: { chain, fromLevel, toLevel }[] }` holds the outcome of a retest. The onboarding test has no `retest` field.
   - `previous` repeats the placement row before this one. It could be derived, but storing it keeps the "was" values right even if rows are ever reordered or deduplicated by sync. Only the program and levels before the retest truly can't be derived.
   - Why stored rather than derived: the result screen (AC13, AC15) needs the program and levels *before* the retest, which no later read can reconstruct. This is the same reason `workoutSessions.levelChanges` is stored.
   - It records what happened, not a computed "next target", so it stays within "store raw results".
2. `UserProgramRow.retestDismissedAt?: string` records the last "Not now" (AC1, AC16). It is cleared when a retest changes the program.

Tradeoff: a separate `retests` table would be cleaner for sync. But a retest *is* a placement result, and M5 syncing one table with a nullable JSON column is simpler. I'll add both fields to the user-data list in `SPEC.md` ("Data") on this branch, as M3 did for `plan` and `level_changes`, so that M5's migration carries them. Say if you'd rather I leave `SPEC.md` alone.

**The fix AC11 needs in `startSession` (changed behavior, small).** Today `placementValueFor(level, latestPlacement)` returns the 65% basis only when `level.updatedAt === latest.takenAt`. After a retest, the latest placement is the retest's, so unchanged chains would lose their onboarding basis. AC11's Workout B Bodyweight Squat would drop from 9 to `target_min` 8. New rule, in two steps:
1. Find the placement row whose `takenAt === level.updatedAt`, meaning the test that set this level.
2. Use its result only if the level equals that row's placement level for the chain (`placementLevel`). That covers AC11's "at their placement level": a chain kept higher than the new placement level on a program change gets `target_min`.

For onboarding-only data this gives exactly today's results, because onboarding's levels are the placement levels with `updatedAt === takenAt`.

**What a retest writes** (`saveRetest`, one `rw` transaction over four tables: `workoutSessions` (read only, for the AC6 check), `placementResults`, `userPrograms`, `userChainLevels`):
- It refuses, with a typed `RetestBlockedError`, if a workout is in progress (AC6).
- It adds the placement row, with `retest` set and `takenAt = now`.
- On a program change, it updates `userPrograms`: the new `programSlug`, `startedAt = now`, `nextDayCode = 'A'`, and clears `retestDismissedAt` (AC10).
- It `put`s a level row with `updatedAt = now` for every chain whose level the retest set. On a program change that's every chain of the new program, so all slots start fresh (AC11). In the same program, it's only the raised chains. Rows of other chains are untouched, including chains of the old program that the new one doesn't use.

Workout history, the plan of any session and settings are never touched (AC12).

**The part 1 features follow on their own:**
- The streak and deload weeks restart because `startedAt` changes (AC10).
- The "New" tag already uses the first placement test, so variants a retest moves the user to are tagged until logged (AC12).

**Routes:**
- `/retest` is a layout route that reuses `OnboardingLayout` for the in-memory draft, with the loader `retestLoader`: no program → `/onboarding`; returns `{ blocked }`. Its children:
  - index: `RetestIntroScreen`
  - `push-ups`, `squats`, `plank`: the existing step screens with `basePath="/retest"`. Each child has the loader `retestStepLoader`, which redirects to `/retest` while a workout is in progress (AC6).
  - `plank` also has `retestAction`, and a `shouldRevalidate` that returns `false` when the action returned an error (`actionResult?.error`).
    - Why: without it, React Router reruns `retestStepLoader` after the action. In the two-tab case a workout is now active, so the loader would redirect to `/retest` and drop the `{ error: 'blocked' }` alert that AC6 requires on the plank step.
    - Skipping the rerun after a failed save is also correct for `save-failed`: nothing changed.
    - The parent `retestLoader` still reruns, but it only returns `blocked` and the plank step doesn't read it, so the layout and its in-memory draft stay mounted.
    - The step loader still guards a fresh navigation or reload to `/retest/plank` (AC6, second bullet).
- `/retest/result` is a sibling route outside the layout, with `retestResultLoader` and `RetestResultScreen`.
- Home's prompt "Not now" goes through `homeAction` with `intent=dismiss-retest`, submitted with a `useFetcher`, so it doesn't make "Start workout" busy. The existing start form keeps working with no intent field (default `start`).

## Coverage

| Spec item | Change |
|---|---|
| AC1 prompt conditions, text, "Retake test", "Not now", deload note together, the table | `retest.ts` `retestDue({ startedAt, lastActedAt, now })`: due when week ≥ 5 and `programWeek(startedAt, lastActedAt) < 5·⌊week/5⌋`. `lastActedAt` = the later of the latest retest's `takenAt` and `retestDismissedAt`. `homeLoader` adds `retestDue` (false while in progress). `HomeScreen` renders the prompt section; the notes are untouched |
| AC2 "Retake placement test" on `/history`, in both states | `HistoryScreen` adds the link outside the empty/non-empty branch |
| AC3 intro heading, Back → `/`, text, "Start retest" | `RetestIntroScreen` |
| AC4 steps identical; Back within `/retest`; "See my results"; draft in memory; reload or missing answers → `/retest` | `PushUpsScreen`, `SquatsScreen`, `PlankScreen` take `basePath` (default `/onboarding`); `PlankScreen` also takes `submitLabel` (default "See my program"). The draft comes from the reused `OnboardingLayout` |
| AC5 one-step save; failure keeps values, shows the error and "Try again", changes nothing | `retestAction` → `saveRetest` (one transaction) → redirect `/retest/result`; on error `{ error: 'save-failed' }`, which `PlankScreen` already handles |
| AC6 blocked intro, step redirects, two-tab case | `retestLoader` → `blocked`; `RetestIntroScreen` shows the message and "Resume workout"; `retestStepLoader` redirects; `saveRetest` throws `RetestBlockedError` → `retestAction` returns `{ error: 'blocked' }` → `PlankScreen` alert |
| AC7 program only up | `applyRetest`: compares `programLevelFor(new)` with the current program's level |
| AC8 same program: push/squat/plank = max; others kept | `applyRetest` |
| AC9 program change: max(current, start in the new program), incl. a kept pull 4 | `applyRetest`, using `assignProgram(newResults)` for the new program's starting levels |
| AC10 next day A, week 1 restarts, deload/prompt/streak follow | `saveRetest` updates `userPrograms`; part 1 code already reads `startedAt` |
| AC11 fresh targets only where changed; others unchanged, incl. no-history slots | `saveRetest` sets `updatedAt` only on set chains; `placementValueFor` uses the matching placement row plus the placement-level check |
| AC12 history untouched; "New" tag uses the onboarding test | `saveRetest` writes only the three tables; part 1's `newVariantSlugs` already uses the first placement |
| AC13 results with "was", "What changed" items | `retestResultLoader` from `getLatestRetest()`; `RetestResultScreen` |
| AC14 rotation line, two day regions, "Go to home" | a `ProgramDays` component extracted from `PlacementResultScreen` and reused. The day lists use the **current** program and chain levels, the same as `/onboarding/result`. Right after the retest these are the new levels the spec names. If a later workout changes a level, a reopened result screen shows the newer variant. The "What changed" items always come from the stored outcome. |
| AC15 always the latest retest; none → `/` | `getLatestRetest()` = latest placement row with a `retest` field; the loader redirects if null |
| AC16 persisted, incl. "Not now" | `saveRetest`, `dismissRetestPrompt` (Dexie) |
| AC17 offline | all local; the routes are in the precached SPA (verified by `/qa`) |
| AC18 no program → `/onboarding`; load error; "Not now" save error | every retest loader calls `getSavedProgram()` first; `RouteError` for thrown loader errors; `homeAction` dismiss returns `{ error: 'dismiss-failed' }` → alert in the prompt |
| AC19 onboarding routes still redirect | unchanged `requireNoProgramLoader` |
| UI contract: routes table | `router.tsx` |
| UI contract: labels | verbatim in `HomeScreen`, `HistoryScreen`, `RetestIntroScreen`, `PlankScreen` (label prop), `RetestResultScreen` |
| UI contract: no `data-testid` | none added |

## Files to change

### UI
- `src/app/router.tsx`: `/retest` layout and children; `/retest/result`.
- `src/app/retestRoute.ts` (new): `retestLoader`, `retestStepLoader`, `retestAction`, `retestResultLoader` and their data types.
- `src/app/loaders.ts`: `homeLoader` adds `retestDue`; `homeAction` dispatches on `intent` (`start` default, `dismiss-retest`).
- `src/screens/HomeScreen.tsx` / `.module.css`: the prompt section, with "Retake test", "Not now" (fetcher) and its error.
  - "Not now" is a `secondary` Button, keeping one primary per screen (design brief).
  - "Retake test" is a link styled with at least `--tap-target-min` height.
- `src/screens/HistoryScreen.tsx` / `.module.css`: the "Retake placement test" link, at least `--tap-target-min` tall.
- `src/screens/RetestIntroScreen.tsx` (new), plus a CSS module if needed: the intro, or the blocked message with "Resume workout".
- `src/screens/RetestResultScreen.tsx` / `.module.css` (new): results, "What changed", `ProgramDays`, "Go to home".
- `src/screens/placement/ProgramDays.tsx` (new): the rotation line and day regions, extracted from `PlacementResultScreen`.
- `src/screens/PlacementResultScreen.tsx`: uses `ProgramDays`, with the same output.
- `src/screens/PushUpsScreen.tsx`, `SquatsScreen.tsx`, `PlankScreen.tsx`: `basePath` prop for next, back and the missing-draft redirect. `PlankScreen` also gets the `submitLabel` prop and the `blocked` alert.

### Domain
- `src/domain/retest.ts` (new):
  - `applyRetest({ results, programSlug, levels, catalog }) → { programSlug, programChanged, levels: ChainLevel[] (the chains to write), raised: { chain, fromLevel, toLevel }[] }`. `raised` lists chains that had a level before and went up, in the new program's slot order.
  - `retestDue({ startedAt, lastActedAt: Date | null, now }) → boolean`. A null `lastActedAt` (no retest and no dismissal) counts as "not acted", so it is due from week 5.
- `src/domain/placement.ts`: no change. `placementLevel`, `programLevelFor` and `assignProgram` are reused.

### Data
- `src/data/db.ts`: the optional `retest` field on `PlacementResultRow` and `retestDismissedAt` on `UserProgramRow` (types only; no new version).
- `src/data/retestRepository.ts` (new):
  - `saveRetest({ results, now })`: one transaction; throws `RetestBlockedError`
  - `getLatestRetest()`: the outcome with its results, previous results, the program before and after, and the raised chains
  - `dismissRetestPrompt(now)`
  - `getRetestDue(now)`
- `src/data/workoutRepository.ts`: `placementValueFor` takes every placement row, matches by `takenAt`, and checks the placement level; `startSession` passes the rows.

### Docs
- `SPEC.md` "Data": `placement_results.retest` (outcome, null for onboarding) and `user_programs.retest_dismissed_at`, so M5 syncs them. See Approach.

Sync and database: no changes (M5).

## Migrations
None. No Supabase migration (M5). No Dexie version: the two fields are optional and unindexed, the `stores()` strings stay the same, and existing rows need no upgrade (a missing field reads as "none").

## Tests to add
- **Unit (domain), `src/domain/retest.test.ts`:**
  - `applyRetest`:
    - AC7: P2 with lower results stays intermediate; an advanced user can't move.
    - AC8: P1 + 14/18/30 → push 3→4 raised, squat and plank unchanged, the program the same.
    - AC8: an earned push 4 + push-ups 3 → unchanged, nothing raised.
    - AC9: P1 + 10/35/60 → the full intermediate level list from the spec.
    - AC9: pull at 4 is kept at 4.
    - New chains (shoulder, climbers, burpee) are not in `raised`.
    - `raised` order follows the program's slots.
  - `retestDue`: every row of AC1's table (assigned Dec 1), plus week 4 → false, week 5 with an act in week 5 → false, and week 10 with the last act in week 6 → true.
- **Integration (data, fake-indexeddb), `src/data/retestRepository.test.ts`:**
  - `saveRetest`, same program: a new placement row with `retest`, raised levels' `updatedAt = now`, others untouched, `userPrograms` unchanged (AC8, AC12, AC16).
  - `saveRetest`, program change: the new program, `startedAt`, `nextDayCode` A, dismissal cleared, every new-program chain written (AC9, AC10).
  - It refuses with a workout in progress and writes nothing (AC6).
  - A failed write rolls everything back (a forced `put` failure) (AC5).
  - `getLatestRetest`: null before any retest; then the latest, with `previous` (AC13, AC15).
  - `dismissRetestPrompt` + `getRetestDue` across dates (AC1, AC16).
- **Integration (data), `src/data/workoutRepository.test.ts`:** AC11 through real Dexie.
  - P1 plays A on Dec 1, retests 14/18/30 on Dec 3 → the next Workout B plans Bodyweight Squat 9 and Push-up 9.
  - The Workout A after that plans Bodyweight Squat 10 and Push-up 9.
  - Program change → intermediate Workout A targets 8 / 12 / 10 / 8 / 39 / 30.
  - Onboarding-only behavior is unchanged; the existing AC30 tests still pass.
- **Component (route through real Dexie):**
  - `src/screens/HomeScreen.test.tsx`: the prompt in week 5, not in week 4, not while in progress; "Not now" hides it and survives a re-render; the "Not now" error with a retry (forced failure); the deload note shown alongside (AC1, AC18).
  - `src/screens/HistoryScreen.test.tsx`: the "Retake placement test" link, with and without workouts (AC2).
  - `src/screens/RetestIntroScreen.test.tsx` (new): heading, text, "Start retest" → push-ups; Back → `/`; the blocked state with "Resume workout" (AC3, AC6).
  - `src/screens/RetestResultScreen.test.tsx` (new): "was" lines, a raised chain item, "New program: …" with its description and frequency line, "Your program and levels stay the same.", the day regions, "Go to home" (AC13–AC15).
  - `src/app/router.test.tsx`:
    - a full retest flow through `/retest` steps to the result (AC4, AC5)
    - Back links within `/retest` (AC4)
    - squats or plank without answers → `/retest` (AC4)
    - step routes → `/retest` while a workout is in progress (AC6)
    - every `/retest` route → `/onboarding` without a program (AC18)
    - `/retest/result` → `/` with no retest (AC15)
    - a save failure shows the error and "Try again" (AC5)
    - the blocked save alert (AC6). The second tab is simulated by starting a session after reaching the plank step and before submitting. The test asserts the path is still `/retest/plank`, the alert "Finish or end your workout first. Then you can retake the test." (`role="alert"`) is visible, and nothing was saved: no new placement row, levels unchanged.
    - the load error on `/retest` (AC18)
  - Existing `PushUpsScreen`, `SquatsScreen`, `PlankScreen` and `PlacementResultScreen` tests must still pass unchanged (default props).
- **E2E:** none here (`/qa`).

## Risks and assumptions
- **The `placementValueFor` change touches progression.** The existing workout tests (AC30 and others) guard the onboarding-only path. The new AC11 tests guard the retest path.
- **Equal timestamps.** "The level was set by this test" relies on `updatedAt === takenAt`, both written from the same `now` in one transaction, as onboarding already does. A too-hard switch or a level change at the end of a session writes a later `updatedAt`, which correctly ends the placement basis.
- **AC6's two-tab check** happens inside the save transaction, so a workout started in another tab between loading and submitting is caught.
- **"Latest retest" means the latest placement row with a `retest` field.** No onboarding row can come after it, because onboarding is unreachable once a program exists (AC19).
- **Prompt timing uses local calendar weeks** via `programWeek`, the same as deload. The retest's `takenAt` and the dismissal time are compared by program week, not by instant.
- **A dismissal and a retest in the same mark** both just set `lastActedAt`; the later one wins, which gives the same result.
- **Existing behavior, unchanged: `/onboarding/result` is still reachable with a program.** It shows "Your program" with `getSavedProgram`'s latest placement, so after a retest it shows the retest's numbers. AC19 covers only the onboarding *steps* redirecting, and this route already behaved this way. I'm not changing it, to keep scope; it's a small follow-up if you want it to redirect to `/` or show the first test.
- **Docs:** the post-commit hook will update `docs/` (the onboarding and home/history flows; a retest flow doc). `design-brief.md` is unchanged.
