# Plan: workout player, rest timer, logging and progression (milestone 3)

Spec: [20261203-1242-workout-player.md](20261203-1242-workout-player.md)

## Approach

Four layers, following `CLAUDE.md`. Screens never touch Dexie, and the domain never touches time, Dexie or React.

1. **Domain (pure).** Two new modules.

   **`src/domain/progression.ts`** holds the `SPEC.md` rules as decided in the spec:
   - `initialTarget(slot, placementValue | null)`: AC30.
   - `slotOutcome({ target, results, rating }, slot)`: the AC31 table. It returns `{ kind: 'target', target }`, `{ kind: 'max' }` (every result ≥ target_max) or `{ kind: 'drop' }` (missed by 3 or more at target_min).
   - `prescribeSlot(...)`: the target and base set count for one slot at session start (AC30–AC32, AC34, AC35, AC36, AC39). When the last session's outcome is `max` or `drop` but no level change followed, because that slot's session used "Too hard / pain" (AC34), the next target is target_max for `max` or target_min for `drop`, at the same level. That session is recognised by a `too-hard` entry in its `levelChanges` for this slot's chain. Without "Too hard / pain", `max` at the top level gives +1 base set at target_min, and `drop` at level 1 gives target_min. It takes:
     - the slot
     - the chain level and its top level
     - whether the level is unchanged since placement
     - the placement value
     - the slot's last session in its counting history, or none
   - `isBreak(lastEndedAt, now)` (AC37): 7 or more local calendar days.
   - `programWeek(startedAt, now)` and `isDeloadWeek` (AC38).
   - `applyBreak(target, slot)` (floor 85%, clamp) and `applyDeload(baseSets)` (−1, minimum 1).
   - `endOfSessionChanges(...)`: the chain-level changes and summary cards when a session ends (AC32, AC33, AC34, AC19).

   **`src/domain/workout.ts`** holds the player's pure state:
   - `currentStep(plan, sets, skipped)`: `{ kind: 'set', position, setNumber } | { kind: 'rating', position } | { kind: 'done' }` (AC12–AC14, AC18, AC22).
   - `nextSetAfter(...)`: for the rest screen's "Up next" line (AC15).
   - `formatAmount(n, measure, perSide)`: "9 reps", "12 reps each side", "20 s", "20 s each side" (AC6, AC26).
   - `summaryLines(plan, sets)` (AC26).
   - `nextDayCode(code)`: A ↔ B (AC25).

   Every function takes `now: Date` and plain data. Local calendar days come from `getFullYear/getMonth/getDate` on the `Date`s passed in. Tests build dates with the local-time constructor (`new Date(2026, 11, 1, 9)`), so they pass in any time zone.

2. **Data (Dexie v2).** New tables and a new repository.

   New tables:
   - `workoutSessions`
   - `sets`
   - `settings`

   **`src/data/workoutRepository.ts`** has one function per player write. Each multi-row write is one `rw` transaction:
   - `startSession(now)` reads the program, levels, placement result and the history of ended sessions. It calls the domain to build the session's **plan**, which holds per slot the position, exercise slug, base sets, sets and target. It writes the session row with that plan (AC2, AC40).
   - `logSet` adds one set row (AC21).
   - `rateExercise` writes the rating onto that slot's sets in this session (AC13).
   - `switchToEasier` lowers the chain level, rewrites that slot's plan entry to the easier variant at target_min and records a `too-hard` change. It does all of this in one transaction (AC18).
   - `skipExercise` adds the position to the session's `skipped` list (AC18, level 1).
   - `endSession(now)`:
     - no sets logged: delete the session (AC23)
     - otherwise: compute the changes, update `userChainLevels`, flip `nextDayCode`, and set `status: 'ended'`, `endedAt` and `levelChanges` (AC23, AC25, AC32, AC33)
   - `getActiveSession()`, `getLatestEndedSession()` and `getHomeStatus(now)`: in progress, deload week, break (AC3, AC5, AC28).

   **`src/data/settingsRepository.ts`** has `getSoundOn()` (default true) and `setSoundOn(on)` (AC20).

3. **Routes.** React Router loaders and actions, following the onboarding pattern.
   - **`/`:**
     - `homeLoader` adds `inProgress`, `deload` and `welcomeBack`.
     - The new `homeAction` (POST, intent `start`) calls `startSession` and redirects to `/workout`.
     - The button's `onClick` calls `unlockAudio()` before the form submits (AC2).
   - **`/workout`:**
     - `workoutLoader`: no program → `/onboarding`; no active session → `/`. Otherwise it returns the plan, the logged sets, `skipped` and the sound setting.
     - `workoutAction` takes an `intent` of `log-set | rate | too-hard | skip | end | sound`. Each intent calls one repository function.
     - On a write failure it returns `{ error: 'save-failed', intent }`.
     - `end` redirects to `/workout/summary`, or to `/` when the session was deleted.
     - The screen submits with `useFetcher`, so the loader revalidates after each write. The current step is always derived from saved data with `currentStep`, which makes resume (AC22) automatic.
   - **`/workout/summary`:** `summaryLoader`: no program → `/onboarding`; no ended session → `/`. Otherwise it returns the latest ended session.
   - **No double submit.** Every submitting button gets `busy` while its fetcher or navigation isn't idle (design brief, Button). The repository is also idempotent, so a second tab or a race can't duplicate rows:
     - `logSet` takes the `(position, setNumber)` from `currentStep`. Inside its transaction it does nothing if that set already exists in the session, and refuses a set that isn't the current step.
     - `startSession` returns the existing active session, if any, instead of creating a second one.
     - `endSession` does nothing on a session that has already ended.

4. **UI.**
   - **`WorkoutScreen`** owns only transient state:
     - the rest screen. After a successful `log-set` or `rate`, it shows rest for the slot just done. Rest is not persisted, as AC22 says.
     - the seconds-set countdown phase (idle, left side, right side, done)
     - the open dialog
     - the stepper value
   - **Wake lock:** `useWakeLock(true)` on the workout and summary screens (AC7).
   - **New components:**
     - `ConfirmDialog`: `role="dialog"`, `aria-modal`, named by its title. Focus goes to the safe button. Escape closes it and focus returns to the opener.
     - `RatingGroup`: three `aria-pressed` buttons.
     - `Switch`: `role="switch"`, `aria-checked`.
     - `Button` gets the `danger` variant the design brief expects. It is used only for "End workout" in the dialog (stopping). "Switch to easier" and "Skip exercise" stay primary (green), because the brief says the safe path is "never shamed", and red would read as failure.
   - **`useCountdown` gains `addSeconds(n)`** for "+15 s" (AC15). It moves the end timestamp, so it stays correct across a locked phone. The `onFinish` callback plays the tone only when sound is on, and always vibrates (AC9, AC16, AC20).

**Docs.** `SPEC.md` "Milestones" gets edited on this branch: progression moves into milestone 3, and milestone 4 keeps home, history and the retest prompt (spec Summary). The post-commit docs hook updates `docs/architecture.md`, and adds a flow doc for the workout.

**Tradeoffs for the reviewer:**
- **The session stores its plan** (`plan: { position, exerciseSlug, baseSets, sets, target }[]`). AC40 needs fixed targets across a resume, and the extra set at the top level (AC32) needs the previous session's base set count. The plan is a record of what was prescribed for that session. It is never read as a next target: the next session's targets are recomputed from the logged `sets`, with the plan's `target`/`baseSets` as the inputs `SPEC.md` names ("T" and the set count). Every set row also stores its `target`, as in `SPEC.md`'s `sets` table.
- **The session stores its `levelChanges`** (for the summary cards, AC27/AC28). These are a historical record of what changed. The level itself stays in `userChainLevels`, as in M2.
- **`status` instead of a null `completedAt` index.** IndexedDB can't index null, so `workoutSessions` indexes `status` (`'active' | 'ended'`) and `endedAt`. M5 maps `endedAt` to `completed_at`.
- **"Level unchanged since placement"** (AC30) is read as `userChainLevels.updatedAt === placementResults.takenAt`. Onboarding writes both with the same timestamp, and any later level change rewrites `updatedAt`. **Counting history** (spec terms) means sets that meet all of these:
  - they belong to the same slot: the session's `programSlug` and `dayCode` plus the set's `slotPosition`
  - their session has ended
  - their session didn't skip that slot
  - their `exerciseSlug` is the chain's current exercise
  - their `createdAt` ≥ the chain's `updatedAt`

## Coverage

| Item | Change |
|---|---|
| AC1 "Start workout" on home | `HomeScreen` renders a `<Form method="post">` with the primary button when `!inProgress` |
| AC2 start creates session, fixes plan, opens player, unlocks audio | `homeAction` → `startSession` (domain `prescribeSlot`, `applyBreak`, `applyDeload`) → `redirect('/workout')`; `onClick` → `unlockAudio()` |
| AC3 "Workout in progress" / "Resume workout" | `homeLoader.inProgress`; `Link`-styled primary button to `/workout`, whose `onClick` calls `unlockAudio()`; `currentStep` picks the first unlogged set |
| AC4 `/workout` redirects | `workoutLoader` |
| AC5 deload / welcome-back notes | `getHomeStatus(now)` → `isDeloadWeek`, `isBreak`; `HomeScreen` shows the deload note first, one note at most |
| AC6 set screen contents | `SetStep` in `WorkoutScreen`: progress lines, `h1`, "Level n", "Target" + `data-testid="set-target"` (`formatAmount`), `CuesToggle` (`aria-expanded`), "Too hard / pain", top "End workout" |
| AC7 wake lock whole workout | `useWakeLock(true)` in `WorkoutScreen` and `WorkoutSummaryScreen` |
| AC8 reps stepper + "Log set" | `Stepper` "Reps done"/"Reps done each side" prefilled with target; `log-set` intent |
| AC9 seconds countdown, Stop, Time's up, prefilled stepper, Restart | `TimedSetStep`: `useCountdown(target)`, prefill `finished ? target : target − remaining`, rounded down; "Restart" remounts the countdown |
| AC10 per-side seconds | `TimedSetStep` phases left → right; prefill `min(left, right)`; "Restart" back to left |
| AC11 per-side reps | `formatAmount` "each side"; no timer |
| AC12 after Log set → rest or rating | `WorkoutScreen` sets `rest` after `log-set` succeeds unless `currentStep` is now `rating` |
| AC13 rating step | `RatingStep` with `RatingGroup` ("Good" default), heading "How did <name> feel?", "Next exercise"/"Finish workout"; `rate` intent → `rateExercise` |
| AC14 next exercise → rest → set 1; Finish → end + summary | After `rate`: rest unless it was the last slot, then `end` intent with `finish` → `endSession` → redirect `/workout/summary` |
| AC15 rest screen contents, +15 s | `RestStep`: "Rest", `Timer` "Time left" from `restSec`, "Up next: …" (`nextSetAfter`), "Skip rest", "+15 s" `aria-label="Add 15 seconds"` → `addSeconds(15)`, `Switch` "Sound" |
| AC16 rest end → tone/vibrate → next set; skip | `useCountdown` `onFinish` → `playTone` if sound on, `vibrate()`, clear `rest`; "Skip rest" clears `rest` without tone |
| AC17 no rest after last set | `WorkoutScreen` skips rest when `currentStep` becomes `done` (the end intent follows "Finish workout") |
| AC18 Too hard dialog, both variants | `ConfirmDialog` (focus "Cancel"); `too-hard` intent → `switchToEasier` (level > 1) or `skip` intent → `skipExercise` (level 1); after skip: rest then next slot, or `end` if last |
| AC19 no other progression for that slot | `endOfSessionChanges` ignores slots with a `too-hard` change or in `skipped` |
| AC20 Sound switch, persisted, default on | `Switch` on `RestStep`; `sound` intent → `setSoundOn`; loader reads `getSoundOn`; `onFinish` checks it for rest and seconds sets |
| AC21 save each set; save error | `logSet` per tap; action catches and returns `save-failed`; `SetStep` shows the alert and keeps the stepper value; "Log set" resubmits |
| AC21a other write errors | `homeAction` returns `{ error: 'start-failed' }` → alert above "Start workout"; `workoutAction` returns `{ error: 'save-failed', intent }` → `RatingStep`/dialogs/`SetStep` show "Couldn't save your workout on this device. Try again." next to the action; the dialog stays open on failure |
| AC22 resume | Loader + `currentStep(plan, sets, skipped)`; a slot with all sets logged and `rating === null` → rating step; transient rest and timer state are not restored |
| AC23 End workout dialog, keep or discard | `ConfirmDialog` "End workout?" (focus "Keep going"); text by `sets.length`; `end` intent → `endSession` (delete when empty → `redirect('/')`) |
| AC24 ended session not reopenable; back → `/` | `workoutLoader` finds no active session → `redirect('/')`, so Back from the summary to `/workout` lands on `/`. The `end` action redirects with `replace()` too, so the history entry is replaced rather than pushed. "Done" uses `navigate('/', { replace: true })` |
| AC25 next day flips | `endSession` writes `nextDayCode(code)` when sets > 0 |
| AC26 summary lines | `summaryLines` (slot order, one line per exercise slug, skipped and not-reached slots omitted) + `formatAmount` unit |
| AC27 level-change cards + vibration | `levelChanges` on the session; `WorkoutSummaryScreen` renders cards with `data-testid="level-change"`; `vibrate()` once on mount if any `up` |
| AC28 Done; summary shows latest; none → `/` | `summaryLoader` → `getLatestEndedSession` |
| AC29 offline | No network use anywhere; the routes are in the precached bundle; data is in IndexedDB (E2E is `/qa`'s) |
| AC30 initial target | `initialTarget`, `prescribeSlot` with no history |
| AC31 progression table | `slotOutcome` + `prescribeSlot` |
| AC32 level up / extra set | `endOfSessionChanges` (`max` at non-top → level + 1 + `up` card; `max` at top → `extra-set` card); `prescribeSlot` (`max` at top → `baseSets + 1`, up to 5, target_min) |
| AC33 level down from rules | `endOfSessionChanges` (`drop` at level > 1 → level − 1, `down` card; level 1 → nothing); `prescribeSlot` (`drop` at level 1 → target_min) |
| AC34 too hard then progression (incl. post-switch `max` → target_max, `drop` → target_min, no level change) | Counting history filter (`exerciseSlug` = current and `createdAt` ≥ the level's `updatedAt`) excludes pre-switch sets; Skip at level 1: slot ignored in this session's history via `skipped` |
| AC35 partial exercise | `slotOutcome` uses the logged results only; slots without sets are not in the history |
| AC36 per side, finishers | No special case in the domain (covered by tests) |
| AC37 break | `isBreak(lastEndedAt, now)` + `applyBreak` in `startSession`; the reduced target is what the plan and sets store |
| AC38 deload | `programWeek`, `isDeloadWeek`, `applyDeload(baseSets)`; `baseSets` is kept undeloaded in the plan |
| AC39 shared level | Single `userChainLevels` row per chain; counting history keyed per slot |
| AC40 fixed at start | Plan stored on the session; the player reads only the plan |
| UI routes table | `router.tsx`: `/` (+ action), `/workout` (loader + action), `/workout/summary` (loader); no program → `/onboarding` on both new routes; shared `errorElement` |
| No double submit (design brief, Button) | `busy` while submitting; idempotent `logSet`, `startSession`, `endSession` |
| UI labels | Verbatim strings in the components listed above |
| `data-testid` `set-target`, `level-change` | `SetStep`, `WorkoutSummaryScreen` |
| Key states | Empty: redirects; error: AC21 alert + existing `RouteError`; no loading state (`hydrateFallbackElement` stays the empty frame) |

## Files to change

**Domain**
- `src/domain/progression.ts` (new): initial target, slot outcome, prescription, break, deload, end-of-session changes.
- `src/domain/workout.ts` (new): `currentStep`, `nextSetAfter`, `formatAmount`, `summaryLines`, `nextDayCode`, and the `SessionPlanEntry`/`Rating` types.

**Data**
- `src/data/db.ts`: `db.version(2)` with the new tables and row types (`WorkoutSessionRow`, `SetRow`, `SettingRow`).
- `src/data/workoutRepository.ts` (new): start, log, rate, too hard, skip, end, and the reads for home, player and summary.
- `src/data/settingsRepository.ts` (new): sound on/off.

**Routes**
- `src/app/router.tsx`: home action, `/workout`, `/workout/summary`.
- `src/app/loaders.ts`: extend `homeLoader` and `HomeData`, add `homeAction`.
- `src/app/workoutRoute.ts` (new): `workoutLoader`, `workoutAction` (with intent parsing and validation of the posted numbers, as `parsePlacementForm` does) and `summaryLoader`. Kept apart from `loaders.ts` so the onboarding code stays small.

**UI: screens**
- `src/screens/HomeScreen.tsx` and `.module.css`: start and resume, notes.
- `src/screens/WorkoutScreen.tsx` and `.module.css`: derives the step, holds the rest state, dialogs and wake lock.
- `src/screens/workout/SetStep.tsx`: progress, heading, target, cues, reps stepper or `TimedSetStep`, "Log set", "Too hard / pain", save alert.
- `src/screens/workout/TimedSetStep.tsx`: countdown phases and the "Seconds held" stepper.
- `src/screens/workout/RatingStep.tsx`
- `src/screens/workout/RestStep.tsx`
- `src/screens/workout/CuesToggle.tsx`
- `src/screens/workout/Workout.module.css`: styles shared by the steps.
- `src/screens/WorkoutSummaryScreen.tsx` and `.module.css`

**UI: components**
- `src/components/ConfirmDialog.tsx` and `.module.css` (new)
- `src/components/RatingGroup.tsx` and `.module.css` (new)
- `src/components/Switch.tsx` and `.module.css` (new)
- `src/components/Button.tsx` and `.module.css`: add the `danger` variant.

**Hooks**
- `src/hooks/useCountdown.ts`: add `addSeconds`.

**Styles**
- `src/styles/tokens.css`: add `--color-accent-surface` (the level-up card background) if the existing tokens don't cover it. No other new values are expected.

**Docs**
- `SPEC.md`: Milestones 3 and 4 wording; `workout_sessions` in Data gains `plan`, `skipped`, `level_changes` (and `status`/`ended_at` replace the nullable `completed_at`, see Tradeoffs).
- `docs/design-brief.md` is human-owned: I won't edit it. Its "Expected later" list (danger Button, Rating, ConfirmDialog) becomes built, and you may want to move those entries.

**Sync and database:** none.

## Migrations

- **Supabase:** none. M5 adds `workout_sessions` and `sets` with RLS.
- **Dexie:** add `db.version(2)`. Version 1 stays unchanged.
  ```ts
  this.version(2).stores({
    workoutSessions: 'id, status, endedAt',
    sets: 'id, sessionId, createdAt',
    settings: 'key',
  })
  ```
  The upgrade function is `.upgrade(() => {})`. It is a no-op with a comment saying why: version 2 only adds empty tables, and no version-1 row changes. This keeps to CLAUDE.md's rule that every new version has an upgrade function. To roll back, ship a later `version(3)` that sets these stores to `null`. Existing version-1 data is untouched either way.

  Row shapes:
  - `WorkoutSessionRow`:
    - `id`, `programSlug`, `dayCode`
    - `status: 'active' | 'ended'`, `startedAt`, `endedAt: string | null`
    - `plan: SessionPlanEntry[]`, `skipped: number[]`
    - `levelChanges: LevelChange[]`, which includes the too-hard drops recorded mid-session
  - `SetRow`: `id`, `sessionId`, `slotPosition`, `exerciseSlug`, `setNumber`, `target`, `result`, `rating: 'easy' | 'good' | 'hard' | null`, `createdAt`
  - `SettingRow`: `{ key: 'sound', value: boolean }`

## Tests to add

Unit and component tests use Vitest. Data and route tests run through real Dexie on `fake-indexeddb`. No E2E: that is `/qa`'s.

- **`src/domain/progression.test.ts`** (table style, `now` passed explicitly):
  - `initialTarget` (AC30): P1 squat 15 → 9, push 3 → 6, plank 25 → 20; P2 push 10 → 8, squat 35 → 12, plank 60 → 39; a chain with no placement → target_min; a level changed since placement → target_min.
  - `slotOutcome` at every boundary (AC31): every row of the spec example list, plus:
    - all at target_max → `max`
    - all ≥ T, rated Easy at T = max − 1 → capped
    - Hard
    - missed by exactly 1, 2 and 3
    - T − 2 below the minimum but T > min → target_min
    - T = min, missed by 3 → `drop`
    - a single logged set (AC35)
    - seconds (Plank 20 → 21)
  - `prescribeSlot` (AC32, AC33, AC34, AC36, AC39): post-switch history with `max` → target_max at the same level, `drop` → target_min; top-level `max` → base sets + 1, capped at 5; `drop` at level 1 → target_min, same level; per-side and finisher slots use the same rules.
  - `isBreak` (AC37): 6 days → false; exactly 7 days → true; first workout (no last session) → false; Dec 1 23:00 → Dec 8 00:30 → true (calendar days).
  - `applyBreak` (AC37): 11 → 9; 6 → 6 (clamp).
  - `programWeek`/`isDeloadWeek` (AC38): Dec 1 → week 1; Dec 28 → week 4; Dec 29 and Dec 30 → week 5, deload; week 6 → not deload; week 9 → not deload; week 10 → deload.
  - `applyDeload` (AC38): 2 → 1, 1 → 1, 4 → 3.
  - `endOfSessionChanges` (AC32, AC33, AC34, AC19, AC35):
    - level up on a non-top chain
    - extra set at the top level
    - level down above level 1
    - no change at level 1
    - a too-hard slot ignored
    - a skipped slot ignored
    - an empty slot ignored
- **`src/domain/workout.test.ts`:**
  - `currentStep` (AC12–AC14, AC18, AC22): first set; mid-slot; last set logged with no rating → rating; rated → next slot; a skipped slot passed over; all done → done.
  - `nextSetAfter` (AC15)
  - `formatAmount` (the four formats)
  - `summaryLines` (AC26): too-hard slot split into two lines; skipped and empty slots omitted.
  - `nextDayCode` (AC25)
- **`src/data/workoutRepository.test.ts`** (real Dexie on `fake-indexeddb`; seed with `seedProgram`, P1 and P2):
  - `startSession` writes the AC30 plan (P1: 9, 6, 10, 8, 20; 2 sets each) (AC2). A second call while one is active returns the same session.
  - `logSet` is idempotent: the same set twice → one row; a set that isn't the current step is rejected.
  - `endSession` called twice changes nothing the second time.
  - Counting history across sessions:
    - AC34: after "Too hard / pain", the next target comes from the post-switch sets. After "Skip exercise" at level 1, it falls back to the slot's previous session.
    - AC39: a level up on Workout A → the next Workout B shows Push-up at 6, while Workout B's other slots keep their own history.
    - AC32: extra sets stay across two more sessions until the level changes.
    - AC38: a week-5 session has 1 set, and the week-6 session is back to 2.
  - Starting again after an ended session uses history (AC31 example, end to end through the repository).
  - Break and deload through `now` (AC37, AC38).
  - A plan stays fixed after a level change from another day (AC40).
  - `logSet` persists, and a fresh `PlainFitDb` instance on the same name reads it back, which stands in for a reload (AC21, AC22).
  - `rateExercise` sets all of that slot's sets (AC13).
  - `switchToEasier` (AC18): the level drops, the plan entry changes to Incline Push-up at 6, and it is atomic. A forced failure inside the transaction leaves both unchanged.
  - `skipExercise`.
  - `endSession` (AC23, AC25, AC32, AC33):
    - with sets: levels change, `nextDayCode` flips, `levelChanges` are stored
    - without sets: the session is deleted and the day is unchanged
  - `getHomeStatus` (AC3, AC5)
  - `getLatestEndedSession` (AC28)
- **`src/data/settingsRepository.test.ts`** (AC20): default on; `false` persists across a new db instance.
- **`src/hooks/useCountdown.test.ts`:** `addSeconds(15)` while running adds 15 s; after hiding the tab past the old end, it still counts toward the new end (AC15, AC16).
- **`src/components/ConfirmDialog.test.tsx`:** role and name, initial focus on the safe button, Escape and the safe button close it, the confirm callback fires.
- **`src/components/RatingGroup.test.tsx`:** `aria-pressed` on one button only; the default value; a change calls `onChange`.
- **`src/components/Switch.test.tsx`:** `role="switch"`, `aria-checked` toggles.
- **`src/components/Button.test.tsx`:** the danger variant renders and keeps the busy behavior (extended).
- **`src/screens/HomeScreen.test.tsx`** (extended): "Start workout" vs "Workout in progress" + "Resume workout"; the two notes and their order (AC1, AC3, AC5).
- **`src/screens/WorkoutScreen.test.tsx`** (route-level, through `renderRoute`, with feedback mocked as in `router.test.tsx` and the `useTimerClock` helper):
  - P1 Workout A end to end: set 1 → rest 60 s → set 2 → rating → rest → … → summary (AC6, AC8, AC12–AC17, AC26).
  - "+15 s"; "Skip rest" has no tone; the rest end gives a tone and a vibration (AC15, AC16).
  - Sound off → no tone, vibration still happens; the setting persists across a re-render from a fresh route (AC20).
  - A seconds set finished, then stopped at 12.6 s → 12; P2 Workout B side plank left 20 / right 15 → 15 (AC9, AC10).
  - Too hard (AC18):
    - level > 1 → Incline Push-up "Set 1 of 2" "6 reps", focus on "Cancel"
    - level 1 → skip goes to rest and then the next exercise
  - Save error: the repository is mocked to reject once → alert, value kept, retry succeeds (AC21). Rating, too hard, and end failures → the AC21a text, and a retry works. A home start failure → the home text (AC21a).
  - Per-side reps: P2 Split Squat shows "12 reps each side" and "Reps done each side" (AC11).
  - Wake lock is requested on the player and the summary (AC7), with `navigator.wakeLock` stubbed as in `useWakeLock.test.ts`.
  - After the end, opening `/workout` again redirects to `/` (AC24).
  - Double tap on "Log set" → one set saved.
  - Resume (AC22, AC40): log 3 sets, remount the route → lands on the next set with the same target; mid-rating → rating step.
  - End workout (AC23, AC25):
    - no sets → `/` with "Start workout"
    - with sets → summary, next workout B
  - `/workout` redirects (AC4).
- **`src/screens/WorkoutSummaryScreen.test.tsx`:** lines and cards (AC26, AC27); the vibration fires only with a level-up; "Done" → `/`; redirect without a session (AC28).
- **`src/app/router.test.tsx`** (extended): the new routes' redirects and the load error on `/workout`.

## Risks and assumptions

- **M5 must carry the session fields.** Progression reads fields that `SPEC.md`'s Data section doesn't list: `plan` (with `baseSets`, the source of AC32's extra sets), `skipped` (AC34) and `levelChanges` (AC19 too-hard detection and the summary). Once signed in, the server is the source of truth and IndexedDB can be evicted. Without these on `workout_sessions`, history restored from the server would give different targets and set counts. This branch adds them to `SPEC.md`'s `workout_sessions` row, next to the Milestones edit, so M5 creates those columns.
- **A missing rating counts as "Good".** A slot with sets but no rating (ended early before its rating step) is judged as rated "Good" (AC35). The spec preselects "Good", so this matches what the user would most likely have submitted.
- **"Up next" after the last set of an exercise** names the next exercise's set 1 of its set count. After "Skip exercise" it names the next slot as well.
- **`useCountdown` remount for "Restart"** uses a `key` on `TimedSetStep`'s timer section. `start()` already resets, so a remount is needed only to clear the per-side phase.
- **jsdom and focus.** `ConfirmDialog` is a plain `div role="dialog"` with manual focus, not a native `<dialog>`, so jsdom tests behave like browsers. Background content gets `inert` while the dialog is open.
- **Time zones.** Local calendar math depends on the device time zone. Domain tests use local-time constructors. `/qa` should set a fixed `timezoneId` in Playwright (the existing config doesn't need one yet).
- **Scope.** This is large: the domain, a Dexie version, 3 routes, about 10 new UI files and their tests. I'll implement in this order: domain → data → routes → UI. `npm run check` runs at each layer.
