# Architecture

PlainFit is a home bodyweight workout PWA. A short placement test assigns a program and a starting level per exercise chain; after each workout the app computes the next targets from what the user actually did. It is local-first: everything works without an account, and signing in adds sync. Product rules (progression, placement, assignment, non-goals) live in [SPEC.md](../SPEC.md); behavior of each user flow lives in [flows/](flows/). This document covers the structure they share.

Each section says what is **built** today and what is **planned** (with its milestone from `SPEC.md`). Update the status as work lands.

## Repo layout
```
CLAUDE.md, SPEC.md        conventions, product spec
index.html                app entry (meta, theme color; icon links injected at build)
public/                   favicon.svg (source for all PWA icons), _headers (Cloudflare)
src/
  main.tsx                runs prepareSync(), initLanguage() and startSync(), mounts <App/>,
                          loads tokens.css and global.css
  app/                    App.tsx (RouterProvider + sync events + language wiring), router.tsx (every route),
                          loaders.ts (home and onboarding loaders and actions), workoutRoute.ts
                          (player and summary), historyRoute.ts (history list and detail),
                          retestRoute.ts (placement retest), exercisesRoute.ts (exercise types),
                          accountRoute.ts (sign-in, account), parsePlacementForm.ts,
                          OnboardingLayout (placement draft; wrapped by RetestLayout and
                          ExercisesLayout), RouteError
  screens/                one screen per route + its CSS Module; workout/ holds the player's
                          steps, summary/ the level-change card, history/ the progress chart,
                          placement/ the shared ProgramDays, step props, step order and the
                          submitting form and alerts, account/ the
                          sign-in form, check-email step, signed-in view and dialogs
  components/             shared UI: Screen, ScreenHeader, Button, Stepper, Timer,
                          ConfirmDialog, RatingGroup, Switch, Checkbox, WorkoutLines,
                          ExerciseFigure, ExerciseThumbnail, ExerciseDemo, LanguageButton;
                          exerciseFigures/ (stick-figure pose data per exercise, kinematics,
                          SMIL timeline)
  hooks/                  useCountdown, useStopwatch, useWakeLock, useSyncStatus, useSyncEvents,
                          usePrefersReducedMotion, useLanguage (useT, useCatalog, useFormats),
                          useLanguageWiring
  platform/               browser-API wrappers: feedback.ts (tone, vibration)
  domain/                 pure product logic: placement.ts, program.ts, progression.ts, workout.ts,
                          history.ts, retest.ts, sync.ts, exerciseTypes.ts, textFormats.ts
                          (the TextFormats interface)
  i18n/                   English and Hebrew: en.ts / he.ts (UI messages), catalog/he.ts and
                          catalog.ts (catalogFor), formats.ts (formatsFor), languageStore.ts,
                          initLanguage.ts, display.ts (for loaders), language.ts
  data/                   db.ts (Dexie; tracked db and untrackedDb), syncTracking.ts (outbox
                          middleware), syncRepository.ts, onboardingRepository.ts,
                          workoutRepository.ts, historyRepository.ts (read-only),
                          retestRepository.ts, exerciseTypesRepository.ts, settingsRepository.ts,
                          languageRepository.ts, catalog/ (JSON from the seed)
  sync/                   client.ts (lazy supabase-js), auth.ts, authErrors.ts, remote.ts,
                          supabaseRemote.ts, rowMapping.ts, syncEngine.ts, startSync.ts,
                          syncStatus.ts
  styles/                 tokens.css, global.css
  test/                   Vitest setup (fake-indexeddb), renderRoute helpers, fakeServer (sync)
e2e/                      Playwright tests (run against the production build)
supabase/
  config.jsonc            local Supabase config (local-only; email templates, Google provider)
  migrations/             schema changes (catalog, user data, delete_my_account, table grants,
                          exercise types, user languages)
  templates/              auth email templates (sign-in link only, token hash)
  seed.sql                catalog data
  tests/                  pgTAP tests (run with `npm run test:db`)
specs/features/           specs, plans and test reports from /product, /dev, /qa
docs/                     this documentation
.claude/                  skills (product, dev, qa) and review agents
.githooks/, scripts/      post-commit docs hook; scripts/generate-catalog.ts (`npm run catalog:generate`)
```

## Stack
Node.js 22.18+; React 19, Vite 8, React Router 8 (data router), TypeScript 7 strict; vite-plugin-pwa (Workbox `generateSW`); CSS Modules with design tokens; Dexie for IndexedDB (M2); Supabase for Postgres, Auth and RLS (M5); oxlint; Vitest + Testing Library, Playwright, pgTAP. Hosted on Cloudflare Workers (static assets, no Worker code). Config comes from `import.meta.env.VITE_*` (`.env.example`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; both are needed for sign-in, and without them the app still works for guests). `@supabase/supabase-js` is loaded with a dynamic `import()` only when a session exists or the user acts on `/account`, so guests never download it.

## Users and access
Two kinds of user, no roles beyond that:

| | Guest | Signed-in user |
|---|---|---|
| Account | none | Supabase Auth: Google (PKCE), or email with one message holding a sign-in link verified by token hash, so it works on any device (M5) |
| Data | IndexedDB only, on this device | IndexedDB as a cache + Supabase as the source of truth |
| Every feature | yes | yes, plus sync across devices |

There is no admin UI. The catalog changes only through migrations and the seed.

## Data model

### Catalog (built)
Read-only reference data. Schema in `supabase/migrations/*_catalog.sql`, data in `supabase/seed.sql` (40 exercises, 3 programs, 6 days, 38 slots, 14 placement rules). The app bundles it as `src/data/catalog/catalog.json` (camelCase keys), generated from the seed by `npm run catalog:generate` (`scripts/generate-catalog.ts` → `src/data/catalog/parseSeed.ts`), so it works offline. `catalog.test.ts` parses the seed in memory and fails `npm run check` if the JSON is stale. The parser accepts only the SQL forms the seed uses and throws on anything else.

| Table | Purpose | Key columns |
|---|---|---|
| `exercises` | One variant in a progression chain | `slug` (PK), `name`, `chain`, `level` (≥1; unique per chain), `category` (push, legs, pull, core, cardio), `measure` (`reps` or `seconds`), `per_side`, `cues`, `equipment` (`pull_up_bar` or null; added by `*_pull_up_bar.sql`) |
| `programs` | Program template | `slug` (PK), `level` (beginner, intermediate, advanced), `days_per_week`, `est_minutes`, `description` |
| `program_days` | Day A / Day B of a program | `program_slug`, `day_code`, `name` |
| `program_slots` | What to do on a day | `program_slug`, `day_code`, `position`, `chain` (not an exercise), `default_level`, `sets` (1–6), `target_min`, `target_max`, `rest_sec`, `is_finisher` |
| `placement_rules` | Placement result → starting level for a chain | `test` (`push_ups_max`, `squats_60s`, `plank_sec`), `chain`, `min_result`, `max_result` (null = no cap), `start_level` |

Chains: `push` (7 levels), `shoulder` (2), `squat` (5), `hinge` (3), `calves` (2), `pull` (8; levels 6–8 need a pull-up bar), `plank` (4), `core_front` (3), `side_plank` (2), and the finisher chains `jacks`, `climbers`, `burpee`. Only `push`, `squat` and `plank` have placement rules; the other chains start at the slot's `default_level`.

Two data rules the progression logic relies on, both checked by `supabase/tests/catalog.test.sql`: every exercise in a chain has the same `measure`, so a slot's range stays valid after a level change; and a chain appears at most once per program day. A third: exercises that need equipment sit above every level of their chain that needs none, so the levels a user can do are always 1..n (also checked in `catalog.test.ts`).

RLS is enabled on every catalog table with a select-only policy for `anon` and `authenticated`, and `*_table_grants.sql` grants those roles `select` only; no client can write, and a write attempt fails with a permission error. `supabase/tests/catalog.test.sql` and `table_grants.test.sql` verify this.

Table privileges for the API roles are granted explicitly on every table rather than relying on Supabase's default grants on `public`: hosted projects created without automatic table exposure have none, and every request would fail with "permission denied" despite the RLS policies. RLS decides which rows; grants decide which operations. Local Supabase matches hosted: `supabase/config.jsonc` sets `auto_expose_new_tables: false`, so a migration that forgets its grants fails locally too. `table_grants.test.sql` lists every table in `public` and expects no views or sequences, so adding any new object there fails the test until its grants are added to a migration and checked.

### User data (built)
Same shape in Dexie and Supabase. In Supabase every table has RLS on `user_id = auth.uid()`. IDs are client-generated UUIDs.

Built (M2): Dexie database `plainfit`, version 1, in `src/data/db.ts`, with `placementResults`, `userPrograms` (a single row) and `userChainLevels` (keyed by `chain`). Local rows have no `user_id`; M5 attaches it on upload. Timestamps are ISO strings. `src/data/onboardingRepository.ts` writes all three in one transaction.

Built (M3): Dexie version 2 adds `workoutSessions` (indexed by `status` and `endedAt`), `sets` (indexed by `sessionId`) and `settings` (device-only, the sound switch; not synced). `src/data/workoutRepository.ts` does every workout write in one transaction; see [workout player](flows/workout-player.md). Locally a session has `status` (`active` | `ended`) and `endedAt` instead of a nullable `completed_at`, because IndexedDB can't index null.

Built (M4, part 1): no schema change. `src/data/historyRepository.ts` reads ended sessions with their sets (via the `endedAt` index) and the first placement result for home and history; see [home and history](flows/home-and-history.md).

Built (M4, part 2): no Dexie version. Two optional, unindexed fields: `placementResults.retest` (on a retest's row: previous results, from and to program, raised chains) and `userPrograms.retestDismissedAt` (the last "Not now" on the retest prompt). `src/data/retestRepository.ts` saves a retest in one transaction; see [placement retest](flows/placement-retest.md).

Built (M5): Supabase migration `*_user_data.sql` creates the five tables below, and `*_delete_my_account.sql` adds `delete_my_account()`. Every table also has `modified_at` (client time of the change; the later change wins per row, enforced by the `skip_stale_update` trigger), `server_updated_at` (set by the server; the pull cursor) and `deleted` (tombstone). Policies: `select`, `insert`, `update` for `authenticated` only, no `delete` (clients soft-delete; account deletion cascades from `auth.users`). `supabase/tests/user_data.test.sql` proves the cross-user and `anon` rules. Dexie version 3 adds `syncOutbox` (one entry per locally changed record, written by a DBCore middleware in `src/data/syncTracking.ts`) and `syncState` (the account the device belongs to and the pull cursors); its upgrade queues every existing row. Sync's own writes use `untrackedDb`, a second connection without the middleware. Locally `userPrograms` keeps one row with its own id; on the server `user_programs` is keyed by `user_id`. See [account and sync](flows/account-and-sync.md).

Built (exercise types): the Supabase migration `*_exercise_types.sql` adds `user_exercise_types`. It has the same sync columns, triggers, owner-only RLS and grants as the other user tables. The migration also makes the `placement_results` results nullable per test and adds `added_type`.

Dexie version 4 adds `userExerciseTypes`, one row keyed `selection`. No row means all ten types, so nothing is migrated. The version 3 upgrade now reads a pinned list of its five tables, so a version 2 database can upgrade straight to 4. `src/data/exerciseTypesRepository.ts` saves a selection change in one transaction. See [exercise types](flows/exercise-types.md).

Built (language): the Supabase migration `*_user_languages.sql` adds `user_languages` (one row per user, `language` `en` or `he`) with the same sync columns, triggers, owner-only RLS and grants. Dexie version 5 adds `userLanguage`, one synced row keyed `language` (no row = never chosen), and `settings` gains a device-only `language` row that sign-out keeps. `src/data/languageRepository.ts` saves both in one transaction and adopts a synced choice unless a workout is active. See [language](flows/language.md).

Built (pull-up bar): the Supabase migration `*_pull_up_bar.sql` adds `user_exercise_types.equipment` (text array of known ids, default empty) and `equipment_changed_at`, plus the catalog column `exercises.equipment`. No Dexie version: the selection row gains optional, unindexed `equipment` and `equipmentChangedAt`. Workout plan entries gain an optional `topLevel` (jsonb, no migration). See [exercise types](flows/exercise-types.md).

Built (choose individual exercises): the Supabase migration `*_choose_exercises.sql` adds `user_exercise_types.picks` (text array of catalog slugs, checked by the `check_exercise_picks` trigger) and the table `exercise_test_results`, with the same sync columns, triggers, owner-only RLS and grants as the other user tables. Dexie version 6 adds `exerciseTestResults`; the selection row gains an optional, unindexed `picks`. Picked slots use plan positions 1000+, so no plan field changes. See [exercise types](flows/exercise-types.md).

| Table | Purpose | Key columns |
|---|---|---|
| `placement_results` | One placement test (onboarding, retest, or a test for a type added later) | `id`, `user_id`, `push_ups_max`, `squats_60s`, `plank_sec` (each null for a test not taken), `taken_at`, `retest` (null for onboarding; for a retest: previous results, from and to program, raised chains with old and new level), `added_type` |
| `user_programs` | The user's assigned program, one per user | `user_id` (PK), `program_slug`, `started_at`, `next_day_code`, `retest_dismissed_at` |
| `user_exercise_types` | The selected exercise types, picked exercises and equipment, one per user (no row = all types Automatic, no equipment) | `user_id` (PK), `types` (text array of known type ids), `picks` (text array of catalog exercise slugs), `equipment` (text array of known equipment ids), `equipment_changed_at` |
| `exercise_test_results` | One max test of a picked exercise | `id`, `user_id`, `exercise_slug`, `result` (reps or seconds, per side for per-side exercises), `taken_at` |
| `user_languages` | The user's language choice, one per user (no row = never chosen) | `user_id` (PK), `language` (`en` or `he`) |
| `user_chain_levels` | Current level per chain | `user_id` + `chain` (PK), `level`, `level_updated_at` (local `updatedAt`, read by progression) |
| `workout_sessions` | One workout | `id`, `user_id`, `program_slug`, `day_code`, `status` (active, ended), `started_at`, `ended_at`, `plan` (per slot: position, chain, exercise_slug, base_sets, sets, target, top_level (the chain's top with the user's equipment; optional); fixed at start), `skipped` (slot positions), `level_changes` (too-hard switches and end-of-session changes) |
| `sets` | One logged set: the raw result | `id`, `session_id`, `slot_position`, `exercise_slug`, `set_number`, `target`, `result` (reps or seconds), `rating` (easy, good, hard), `created_at` |

Targets are never stored as truth. The next target is computed from `sets` history by `src/domain/`. A slot is identified by the session's `program_slug` and `day_code` plus the set's `slot_position`. Catalog slots use positions 1–8. A slot added to an emptied day uses `100 + its type's index`, and a picked exercise's slot uses `1000 + chain index × 10 + level`, so both can be rebuilt from their position alone. A plan's array order is the workout order. A session's `plan` records what it prescribed (so a resume keeps the same targets, and the extra-set count carries over); progression reads `plan`, `skipped` and `level_changes`, so sync carries them.

## Local-first data flow (built)
```
screens / hooks ──> src/data repositories ──> Dexie (IndexedDB) ── tracked writes ──> syncOutbox
                                                  ▲
                    src/sync (untrackedDb via src/data/syncRepository) ──> Supabase
src/domain (pure) <── called by repositories, sync and screens with plain data
```
- Screens never import Dexie or Supabase. Repositories are the only door to local data. Route loaders and actions (`src/app/loaders.ts`, `workoutRoute.ts`, `historyRoute.ts`, `retestRoute.ts`, `accountRoute.ts`) call the repositories, `src/sync` and domain functions, and screens read the results with `useLoaderData` / `useActionData`. The sync status reaches `/account` through `useSyncStatus` over `src/sync/syncStatus.ts`, which has no Supabase import.
- Guest: Dexie is the only store. Writes are still recorded in the outbox, but nothing is pushed and no request is made without a session.
- Signed in: the engine (`src/sync/syncEngine.ts`, triggered by `startSync.ts` on start, `online`, foreground and 2 s after a local write) pushes the outbox and pulls changes by server-time cursor. The first sign-in merges guest data (the account's program and levels win; all workouts and tests are kept). Supabase is the source of truth and IndexedDB a cache that can be evicted (iOS); signing in again restores it. Details: [account and sync](flows/account-and-sync.md).

## Domain logic (built through M5 and exercise types)
Pure TypeScript in `src/domain/`, with time passed in as a parameter.
- Built (M2): `placement.ts` assigns the program from placement results (`programLevelFor`, `assignProgram`) and a starting level for every chain of that program (`placementLevel`, else the slot's `default_level`); `program.ts` resolves each day's exercises at the user's chain levels (`dayExercises`).
- Built (M3; progression moved here from M4, decided 2026-12-03): `progression.ts` computes the initial target (65% of the placement result, rounded down and clamped), double progression per slot, level up and down, the extra set at the top level, lighter targets after 7+ days off (85%) and deload every 5th week, at session start (`planSession`) and end (`endOfSessionChanges`). `workout.ts` holds the player's state (`currentStep`) and text formats. Exact rules: `SPEC.md` and the [workout player](flows/workout-player.md) flow.
- Built (M4, part 1): `history.ts` computes the weekly streak (program weeks from `startedAt`, the same as deload), the "New" tag on a changed variant, and the progress series per chain (best set per workout); the date format is now `TextFormats.workoutDate` in `src/i18n/formats.ts`. Exact rules: the [home and history](flows/home-and-history.md) flow.
- Built (M4, part 2): `retest.ts` applies a retest (the program moves only up; chain levels take the higher of current and new placement or starting level, never lower) and decides when the 5-week retest prompt is due. A slot's 65% basis comes from the placement test that set its chain's level. Exact rules: the [placement retest](flows/placement-retest.md) flow.
- Built (M5): `sync.ts` decides conflicts (`localWins`: a local change wins only if strictly later) and which of two in-progress workouts end (`sessionsToEnd`). `placement.ts` adds `currentPlacement` and `firstPlacementFor`, so after a merge the "current" test and the "New" basis follow the current program. Exact rules: the [account and sync](flows/account-and-sync.md) flow.
- Built (exercise types): `exerciseTypes.ts` covers:
  - the ten types and a valid selection;
  - the tests a selection runs;
  - the adapted day (unselected slots dropped, selected types added to an emptied day from a source slot), and `slotFor`, which resolves a stored position without the selection;
  - the levels a new selection needs.

  `placement.ts` assigns the program from the tests taken only, with a selection, and `program.ts`, `retest.ts` and progression read the adapted days. Exact rules: the [exercise types](flows/exercise-types.md) flow.

- Built (language): the domain holds no translated copy. Functions that build display text (`formatAmount`, `formatSummaryLines`, `dayLabel`, `dayExercises`, `progressSeries`) take a `TextFormats` (`src/domain/textFormats.ts`: units, day codes and labels, workout dates, the retest test list), implemented per language in `src/i18n/formats.ts`, plus the catalog localized by the caller. Progression and placement keep the plain catalog. See [language](flows/language.md).

- Built (pull-up bar): `equipment.ts` maps a stored chain level to the level the user's equipment allows (`shownLevel`, `shownExercise`), the chain's top for progression (`availableTopLevel`) and where a slot's counting history starts after an equipment change (`historySince`). `program.ts` (`dayExercises`) and `progression.ts` (`planSession`, `endOfSessionChanges` via the plan's `topLevel`) use them. Exact rules: `SPEC.md` ("Pull-up bar") and the [exercise types](flows/exercise-types.md) flow.

Key model: **level per chain, target per slot.** One level per chain is shared by every slot on that chain (Day A and Day B). Each slot computes its own target from its own history, within its own range. When the level changes, or an equipment change changes the exercise a chain shows, every slot on that chain restarts at its `target_min`. Finishers follow the same rules.

## PWA and offline (built)
- `vite-plugin-pwa` generates `manifest.webmanifest`, `sw.js` and icons (64, 192, 512, maskable 512, apple-touch 180, favicon.ico) from `public/favicon.svg` at build time.
- Service worker: `registerType: 'autoUpdate'` (a new version activates on the next load, with no prompt). It precaches the app shell and assets, and every navigation falls back to `index.html` offline.
- The service worker exists only in the production build (`npm run build` / `npm run preview`), not in `npm run dev`.
- `e2e/smoke.spec.ts` checks the manifest and that the app loads offline after the first visit.

## Client structure (built)
- `src/app/router.tsx` holds the route table, a data router with loaders and actions. Today: `/` (home with streak, next workout, last workout, the retest prompt and start/resume action, or redirect to `/onboarding`), `/onboarding` (layout holding the in-memory draft) with the intro, `exercises`, `push-ups`, `squats` and `plank` (each with the save action, since any can be last), `/onboarding/result`, `/exercises` (layout reusing `OnboardingLayout`) with the selection screen and `push-ups`, `squats` and `plank` (save action), `/workout` (player, one action with an `intent` per write), `/workout/summary`, `/history` (list and progress charts), `/history/:id` (one workout, read-only), `/retest` (layout reusing `OnboardingLayout`) with the intro, `push-ups`, `squats` and `plank` (save action), and `/retest/result`, and `/account` (sign-in or account view, with or without a program). A shared `errorElement` (`RouteError`) shows a load-error state; `hydrateFallbackElement` is an empty frame, never a spinner. See [onboarding](flows/onboarding-placement.md), [workout player](flows/workout-player.md), [home and history](flows/home-and-history.md), [placement retest](flows/placement-retest.md), [exercise types](flows/exercise-types.md) and [account and sync](flows/account-and-sync.md). `App.tsx` revalidates the open route after a pull changed local data and navigates to `/onboarding` when the account ended elsewhere. It also revalidates when the language changes, because loaders build display text in the current language (`displayText()` reads the language store), and checks for a synced language choice after each completed navigation.
- The player derives its current step from saved data on every load, so resume needs no extra state; screens submit with `useFetcher` and the loader revalidates after each write.
- Shared UI in `src/components/` (documented in `design-brief.md`); timers in `src/hooks/` are timestamp-based so a hidden tab loses no time; `src/platform/feedback.ts` wraps Web Audio and vibration.
- Styling: CSS Modules that use only the variables in `src/styles/tokens.css`. Dark theme, mobile-first, safe-area padding in `global.css`. Logical properties (`inset-inline-end`, `padding-inline-end`, …) so `dir="rtl"` mirrors the layout in Hebrew. `Screen`'s bottom actions are sticky on every screen, so content scrolls under them.
- Exercise illustrations are UI drawing data, not catalog data: inline SVG built from pose records in `src/components/exerciseFigures/` (one per catalog slug, kept in step by a unit test), colored by tokens and animated with SMIL. They ship in the JS bundle, so they are precached and work offline, and are never stored or synced. See [workout player](flows/workout-player.md).
- Catalog translations are UI copy, not catalog data: Hebrew exercise names, cues, program and day names live in `src/i18n/catalog/he.ts`, keyed by catalog slug (a unit test keeps every slug covered). The seed and `catalog.json` stay English; stored rows keep slugs, and screens and loaders localize at display time through `catalogFor(language)`.

## Deployment (built)
Cloudflare Workers Builds runs `npm run build` on every push and serves `dist/` as static assets, configured in `wrangler.jsonc`. There is no Worker script. `main` is deployed to production with `wrangler deploy`; other branches get preview URLs from `wrangler preview`, which requires the (empty) `previews` block. `not_found_handling: single-page-application` serves `index.html` for unknown paths, so client routes work. `public/_headers` sets `no-cache` on `sw.js`, `registerSW.js` and the manifest, and immutable caching on `/assets/*`. A hosted Supabase project is not set up yet: its URL and anon key (Cloudflare build variables), Google OAuth client, SMTP, email templates and redirect URLs are configured by hand, never pushed from the local `supabase/config.jsonc`.

## Known limitations
- **Guests have device-only storage.** iOS may evict IndexedDB; onboarding then runs again. A signed-in user gets everything back by signing in again.
- **Sync is not live.** Another device's changes appear on start, foreground, reconnect or reload.

## Flow docs
- [App load, install and offline](flows/app-load-and-offline.md)
- [Onboarding: placement test and program assignment](flows/onboarding-placement.md)
- [Workout player: logging, rest and progression](flows/workout-player.md)
- [Home and history: streak, last workout and progress charts](flows/home-and-history.md)
- [Placement retest: the 5-week prompt and retaking the test](flows/placement-retest.md)
- [Account and sync: sign-in, merge and sync across devices](flows/account-and-sync.md)
- [Exercise types: choosing what the program trains](flows/exercise-types.md)
- [Language: English and Hebrew, switching and sync](flows/language.md)
