# Plan: Full home and history (milestone 4, part 1)

Spec: `specs/features/20261203-1615-full-home-and-history.md`

## Approach
This feature only reads data; it writes nothing new. It needs no new tables, no Dexie version and no migration. Everything on the new home and history screens is derived from what is already stored: ended `workoutSessions` with their `sets`, `userPrograms.startedAt`, `userChainLevels` and the first `placementResults` row.

- **Domain (pure):** a new `src/domain/history.ts` holds the four rules the spec defines: the streak (AC1–AC3), the "New" tag (AC5–AC6), the progress series per chain (AC15–AC17) and the date format (AC9). Each takes plain data plus `now: Date`.
- **Data:** a new `historyRepository.ts` reads the ended sessions with their sets and the first placement result in one read transaction. `getSavedProgram` also returns the program's `startedAt`, which the streak needs.
- **Routes:** `homeLoader` grows to return the streak, the next workout's exercises with `isNew`, and the last workout. A new `historyRoute.ts` holds the loaders for `/history` and `/history/:id`. Loaders do all the formatting (labels, dates, units), so screens only render strings.
- **UI:** home is extended. Two new screens, `HistoryScreen` and `HistoryWorkoutScreen`, and one new component, `ProgressChart`, a small line chart without a library.
- **Shared summary lines.**
  - A new pure helper `formatSummaryLines(plan, sets, catalog) → string[]` in `src/domain/workout.ts` wraps the existing `summaryLines` and returns finished strings ("Bodyweight Squat: 9, 9 reps"). That is the exact text the summary screen builds inline today.
  - A new `src/components/WorkoutLines.tsx` takes `lines: string[]` and renders the list, or "No sets logged." when the list is empty. It knows nothing about sessions.
  - Home and detail get their `lines: string[]` from their loaders.
  - `WorkoutSummaryScreen` swaps only its inline line-building and `<ul>` for `<WorkoutLines lines={formatSummaryLines(session.plan, sets, catalog)} />`. Its heading, label (still skipped when the day is missing: `{day && …}`), cards, vibration and "Done" don't change. `workoutRoute.ts` and `summaryLoader` don't change, and `/workout/summary` renders the same DOM text.
- `LevelChangeCard` is reused as-is from `src/screens/summary/`. The detail screen imports it, and through it the summary's CSS Module. Moving it to `src/components/` with its own CSS would be a refactor this feature doesn't need; noted under Risks.

Tradeoffs for the reviewer:
1. **No chart library.** One line chart with labels is small, and a library would add bundle weight to an offline-first PWA for one screen. The chart is a positioned HTML box (`position: relative`, full column width, height `--chart-height`) with three layers:
   - The line is an SVG filling the box, with `viewBox="0 0 100 100"` and `preserveAspectRatio="none"`, so it stretches to any width with no empty bands. The polyline uses `vector-effect: non-scaling-stroke`, so its rendered width is exactly `--chart-stroke-width` whatever the stretch. The SVG holds no text and no circles, which would distort.
   - Points are HTML elements absolutely positioned at `left: x%` and `top: y%`, computed from the data and passed as inline custom properties (`--x`, `--y`). They are sized with a new `--chart-point-size` token, so they stay round.
   - Labels (the first and last values, and the exercise name at each variant change, AC17) are HTML text placed the same way, with `--font-size-sm` and `--color-text-muted`. Text therefore always renders at token sizes and stays readable on a phone; nothing scales with the viewBox.
   
   The percentages are data positions, not hardcoded sizes. All colors, sizes and spacing come from `tokens.css`. New tokens: `--chart-height`, `--chart-stroke-width` and `--chart-point-size`. The `role="img"` with its `aria-label` sits on the box, and its children are `aria-hidden`.
2. **The data table is visually hidden.** AC16 requires a table per chart. I render it with a visually hidden class: screen readers and tests reach it, and sighted users read the chart, which labels the first and last value and each variant change. The alternative is a visible table under each chart (more clutter) or a "Show data" toggle (a label the spec doesn't name). Say if you prefer one of those. The `.visually-hidden` utility uses `clip-path: inset(50%)` with a 1px box. A one-line comment says why those values are exempt from the token rule: they are the standard accessible-hiding technique, not a design size.
3. **Home reads all ended sessions and their sets on every load.** At 3 workouts a week and about 25 sets each, that's roughly 4,000 rows a year, read from local IndexedDB. That's fine for v1. If it gets slow, the fix is an `endedAt`-bounded query; nothing else changes.
4. **Where the "New" tag's starting variant comes from.** "The variant its chain started at after the placement test" is recomputed with `assignProgram(firstPlacementResult)`. It uses the first placement row (by `takenAt`), not the latest, which already matches part 2 (AC12 there: it means the onboarding test). A chain with no starting level in that assignment (possible only after part 2's program change) has no starting variant, so it is tagged until it's logged.
5. **Branch.** We're on `feature/m3-workout-player`. I'll create `feature/m4-home-history` from it before writing code, which stacks this work on M3 because M3 isn't on `main` yet. Tell me if you want it based elsewhere.

## Coverage

| Spec item | Change |
|---|---|
| AC1 streak line, n = 0 form | `history.ts` `streak()`; `homeLoader` passes `{ streakWeeks, thisWeek, perWeek }`; `HomeScreen` renders "<n>-week streak · <k> of <d> this week" or "<k> of <d> this week" |
| AC2 program weeks, complete weeks, streak end rule (table) | `streak()` uses `programWeek()` from `progression.ts`; table test with every row of AC2 |
| AC3 in progress / empty sessions excluded; two on the same day | `streak()` takes only counted workouts (ended sessions with ≥1 set; `historyRepository` already gives sets per session), and counts per workout, not per day |
| AC4 next workout list in slot order | `homeLoader` uses `dayExercises()` for `nextDayCode`; `HomeScreen` renders `<ul aria-label="Next workout exercises">` |
| AC5 "New" rule | `history.ts` `newVariantSlugs()` (starting variants from `assignProgram(first placement)`; slugs logged in ended sessions) |
| AC6 too-hard switch counts | the same rule: the switched-to variant is not the starting one, and is tagged until a set of it is logged in an ended session; unit test for both cases |
| AC7 in progress: list stays, notes unchanged | `homeLoader` keeps `inProgress` and `note` logic; the list uses the same `nextDayCode` (it doesn't flip until the end) |
| AC8 "Last workout" section, link, lines, "No sets logged." | `homeLoader` returns `lastWorkout { id, title, lines }` from the newest ended session; `HomeScreen` with `WorkoutLines` |
| AC9 date format, year outside the current year | `history.ts` `formatWorkoutDate(date, now)` with `Intl.DateTimeFormat('en-US', …)` in local time |
| AC10 empty home | `HomeScreen`: "No workouts yet. Start your first one." when `lastWorkout` is null |
| AC11 "History" link, away from the primary action | `HomeScreen`: `<Link to="/history">` in the content, not in `actions` |
| AC12 `/history` heading, Back, sections, list newest first, empty sessions listed | `historyLoader` + `HistoryScreen` |
| AC13 empty `/history`; in-progress not listed | `historyLoader` reads ended sessions only; `HistoryScreen` empty state |
| AC14 detail: h1 label, date, lines, cards, Back → `/history`, no Done/vibration/wake lock; unknown or active id → `/history` | `historyWorkoutLoader` (redirect) + `HistoryWorkoutScreen` reusing `WorkoutLines` and `LevelChangeCard` |
| AC15 one chart per chain, order | `history.ts` `progressSeries()` (current program's A then B slot order; others alphabetical by title) |
| AC16 figure "<title> progress", img "<title>: best set per workout", table Date/Exercise/Best set; title = most recently logged exercise | `ProgressChart` + `progressSeries()` |
| AC17 one point per counted workout, best set, tie → later variant, units, variant-change markers | `progressSeries()`; `ProgressChart` labels points whose exercise differs from the previous one |
| AC18 derived on every load, nothing written | loaders only read; no writes added |
| AC19 offline | all reads are local; routes are in the precached SPA; E2E by `/qa` |
| AC20 no program → `/onboarding`; load error | both history loaders call `getSavedProgram()` first; the shared `RouteError` already handles thrown loader errors |
| UI contract: routes table | `router.tsx` adds `/history` and `/history/:id` |
| UI contract: labels | taken verbatim from the spec into `HomeScreen`, `HistoryScreen`, `HistoryWorkoutScreen`, `ProgressChart` |
| UI contract: `data-testid="level-change"` on detail | reused through `LevelChangeCard` |
| Key states: empty, error, success, loading | empty states above; `RouteError`; no spinner (existing `hydrateFallbackElement`) |

## Files to change

### UI: screens and components
- `src/app/router.tsx`: add `/history` (`historyLoader`, `HistoryScreen`) and `/history/:id` (`historyWorkoutLoader`, `HistoryWorkoutScreen`).
- `src/app/loaders.ts`: extend `HomeData` and `homeLoader` with `streak`, `nextExercises: { name, isNew }[]` and `lastWorkout: { id, title, lines } | null`.
- `src/app/historyRoute.ts` (new): `historyLoader` (charts and list), `historyWorkoutLoader` (detail; redirects to `/history` for an unknown or active id), and their data types.
- `src/screens/HomeScreen.tsx` / `.module.css`: streak line, exercise list with the "New" tag, "Last workout" section or the empty sentence, "History" link.
- `src/screens/HistoryScreen.tsx` / `.module.css` (new): `ScreenHeader` "History" with Back to `/`, "Progress" and "Workouts" sections, or the empty sentence.
- `src/screens/HistoryWorkoutScreen.tsx` / `.module.css` (new): `ScreenHeader` with the label and Back to `/history`, date, `WorkoutLines`, level-change cards.
- `src/screens/history/ProgressChart.tsx` / `.module.css` (new): `<figure aria-label="<title> progress">` containing the chart box (`role="img"`, `aria-label="<title>: best set per workout"`; an SVG polyline plus HTML points and labels, see Tradeoff 1) and a visually hidden table. Props are the already formatted series from the loader.
- `src/components/WorkoutLines.tsx` / `.module.css` (new): renders `lines: string[]`, or "No sets logged." when the list is empty.
- `src/screens/WorkoutSummaryScreen.tsx`: replace only the inline line-building and its `<ul>` with `WorkoutLines` + `formatSummaryLines`. The text output and all other behavior stay the same; the label is still skipped when the day is missing. `src/app/workoutRoute.ts` is unchanged.
- `src/styles/tokens.css`: add `--chart-height`, `--chart-stroke-width` and `--chart-point-size`.
- `src/styles/global.css`: add a `.visually-hidden` utility (none exists yet), with a comment on its 1px and `inset(50%)` values.

### Domain
- `src/domain/history.ts` (new):
  - `streak({ startedAt, countedEndedAt: Date[], perWeek, now }) → { weeks, thisWeek }`
  - `newVariantSlugs({ dayExercises, startingLevels, loggedSlugs }) → Set<string>`
  - `progressSeries({ sessions, programSlug, catalog, now }) → ChainSeries[]`, where each point has a date label, an exercise name and a formatted best set. `sessions` is typed with plain domain shapes defined in `history.ts` (`HistorySession { endedAt: Date; sets: { exerciseSlug, result, createdAt: Date }[] }`), not repository rows. The loaders map rows to these, so `src/domain/` doesn't import `src/data/` types.
  - `formatWorkoutDate(date, now) → string`
- `src/domain/workout.ts`: add `formatSummaryLines(plan, sets, catalog) → string[]` (on top of `summaryLines` + `formatUnit`).
- `src/domain/program.ts`: add `dayLabel(programSlug, dayCode, catalog)`, which returns "Workout A: …" for a stored session and throws for an unknown day. Only the new home and history loaders use it; the summary keeps its own missing-day handling. A throw lands in `RouteError`.

### Data
- `src/data/historyRepository.ts` (new):
  - `getHistory()`: one read transaction returning `{ ended: SessionWithSets[] (newest first, ended only, including sessions with no sets), firstPlacement }`
  - `getEndedSession(id)`: returns `SessionWithSets | null`, and null when the session is missing or active
- `src/data/onboardingRepository.ts`: `SavedProgram` gains `startedAt` (from `userPrograms`).

Sync and database: no changes.

## Migrations
None. No Supabase migration and no Dexie version: the feature only reads existing tables, and the `endedAt` index (Dexie v2) already lists ended sessions newest first without active ones.

## Tests to add
- **Unit (domain), `src/domain/history.test.ts`:**
  - `streak`: table test with every AC2 row, plus AC3 (two on one day count twice) and a workout dated before the program start (ignored) (AC1–AC3).
  - `newVariantSlugs`: no change since placement → nothing tagged; level up never logged → tagged; logged once → untagged; too-hard switch with and without post-switch sets; a chain with no starting level (AC5, AC6).
  - `progressSeries`:
    - order: A slots, then B, then others alphabetically (AC15)
    - best set per workout, and a tie across two variants goes to the later one (AC17)
    - units for reps, per side and seconds (AC17)
    - title from the most recently logged exercise (AC16)
    - sessions with no sets in a chain add no point (AC17)
    - the AC17 example rows
  - `formatWorkoutDate`: "Dec 1", "Dec 30, 2025" across a year boundary, a time late in the local day (AC9).
- **Unit (domain), `src/domain/program.test.ts`:** `dayLabel` for a known day, and a throw for an unknown one.
- **Unit (domain), `src/domain/workout.test.ts`:** `formatSummaryLines`:
  - reps, per side and seconds units
  - a too-hard switch gives one line per variant
  - no sets → `[]` (AC8, AC14)
- **Component, `src/components/WorkoutLines.test.tsx` (new):** renders each line, and "No sets logged." for an empty list.
- **Component, `src/screens/history/ProgressChart.test.tsx` (new):**
  - figure and img names, table headers and rows (AC16)
  - a variant-change label at the point where the exercise differs (AC17)
  - a single-point series renders without error
- **Integration (data, fake-indexeddb), `src/data/historyRepository.test.ts`:**
  - `getHistory`: ended sessions newest first; excludes the active one; includes an ended session with no sets; returns the first placement when there are two (AC12, AC13, AC18)
  - `getEndedSession`: a hit; null for an unknown id and for the active session (AC14)
- **Integration (data), `src/data/onboardingRepository.test.ts`:** `getSavedProgram` returns `startedAt`.
- **Component (route through real Dexie):**
  - `src/screens/HomeScreen.test.tsx`:
    - streak line with n = 0 and n ≥ 1 (AC1)
    - next-workout list, and "Push-up New" after a level up seeded by playing a workout through the repository (AC4, AC5)
    - "Last workout" link and lines, and "No sets logged." (AC8)
    - empty sentence (AC10), "History" link (AC11), list kept while in progress (AC7)
  - `src/screens/HistoryScreen.test.tsx` (new):
    - sections in order and links newest first, including an empty session (AC12)
    - empty state (AC13)
    - figure, img and table rows for the AC17 example (AC15–AC17)
  - `src/screens/HistoryWorkoutScreen.test.tsx` (new):
    - label heading, date, lines, `level-change` cards, Back to `/history`, no "Done" (AC14)
    - unknown and active ids redirect (AC14)
    - no vibration and no wake lock (spies, as in the summary test)
  - `src/screens/WorkoutSummaryScreen.test.tsx`: unchanged; it must still pass after the `WorkoutLines` extraction.
  - `src/app/router.test.tsx`: `/history` and `/history/:id` redirect to `/onboarding` without a program and show the load error when IndexedDB fails (AC20).
- **E2E:** none here (`/qa`).

## Risks and assumptions
- **Local time.** Weeks and dates use the device's local calendar day via `programWeek`, the same as deload. Unit tests set `TZ`-independent inputs by building dates with local constructors. E2E runs in UTC.
- **"Most recently logged exercise" (AC16)** means the newest set by `createdAt` in that chain. It can differ from the newest point's exercise when the last workout had a too-hard switch whose best set came before the switch. That matches the spec's wording.
- **Next-workout list during a too-hard switch in progress (AC7)** shows current levels, so the switched-to variant can show "New" until that workout ends with a set of it. This follows AC5 literally (ended sessions only).
- **`d` comes from `programs.daysPerWeek`.** It is 3 for every program today; nothing is hardcoded.
- **`LevelChangeCard` stays in `src/screens/summary/`** and imports `WorkoutSummaryScreen.module.css`, so the detail screen depends on the summary's CSS through it. That is acceptable for now. Moving it to `src/components/` with its own module is a follow-up refactor, kept out of this diff.
- **Possible cleanup.** `getHomeStatus` (`lastTrainedAt`) and `getHistory` both walk the ended sessions. Home could compute welcome-back from `getHistory`. That is not part of this plan, to keep the change small.
- **A session whose day is gone from the catalog.** A stored session whose day no longer exists in the catalog would throw in `dayLabel`. That can't happen with the current seed (day codes are fixed A/B); the throw lands in `RouteError`.
- **Docs.** The post-commit hook updates `docs/` (a new history flow doc, plus home in the workout-player and onboarding flows). `design-brief.md` is human-owned and unchanged; the new tokens are documented by name in `tokens.css` comments.
