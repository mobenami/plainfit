# Architecture

PlainFit is a home bodyweight workout PWA. A short placement test assigns a program and a starting level per exercise chain; after each workout the app computes the next targets from what the user actually did. It is local-first: everything works without an account, and signing in adds sync. Product rules (progression, placement, assignment, non-goals) live in [SPEC.md](../SPEC.md); behavior of each user flow lives in [flows/](flows/). This document covers the structure they share.

Each section says what is **built** today and what is **planned** (with its milestone from `SPEC.md`). Update the status as work lands.

## Repo layout
```
CLAUDE.md, SPEC.md        conventions, product spec
index.html                app entry (meta, theme color; icon links injected at build)
public/                   favicon.svg (source for all PWA icons), _headers (Cloudflare)
src/
  main.tsx                mounts <App/>, loads tokens.css and global.css
  app/                    App.tsx (RouterProvider), router.tsx (every route), loaders.ts
                          (home and onboarding loaders and actions), workoutRoute.ts
                          (player and summary), historyRoute.ts (history list and detail),
                          retestRoute.ts (placement retest), OnboardingLayout, RouteError
  screens/                one screen per route + its CSS Module; workout/ holds the player's
                          steps, summary/ the level-change card, history/ the progress chart,
                          placement/ the shared ProgramDays and step props
  components/             shared UI: Screen, ScreenHeader, Button, Stepper, Timer,
                          ConfirmDialog, RatingGroup, Switch, WorkoutLines
  hooks/                  useCountdown, useStopwatch, useWakeLock
  platform/               browser-API wrappers: feedback.ts (tone, vibration)
  domain/                 pure product logic: placement.ts, program.ts, progression.ts, workout.ts,
                          history.ts, retest.ts
  data/                   db.ts (Dexie), onboardingRepository.ts, workoutRepository.ts,
                          historyRepository.ts (read-only), retestRepository.ts,
                          settingsRepository.ts,
                          catalog/ (JSON from the seed)
  sync/                   Supabase client, auth, sync                 (planned, M5)
  styles/                 tokens.css, global.css
  test/                   Vitest setup (fake-indexeddb), renderRoute helpers
e2e/                      Playwright tests (run against the production build)
supabase/
  config.jsonc            local Supabase config
  migrations/             schema changes (catalog so far)
  seed.sql                catalog data
  tests/                  pgTAP tests (run with `npm run test:db`)
specs/features/           specs, plans and test reports from /product, /dev, /qa
docs/                     this documentation
.claude/                  skills (product, dev, qa) and review agents
.githooks/, scripts/      post-commit docs hook; scripts/generate-catalog.ts (`npm run catalog:generate`)
```

## Stack
Node.js 22.18+; React 19, Vite 8, React Router 8 (data router), TypeScript 7 strict; vite-plugin-pwa (Workbox `generateSW`); CSS Modules with design tokens; Dexie for IndexedDB (M2); Supabase for Postgres, Auth and RLS (M5); oxlint; Vitest + Testing Library, Playwright, pgTAP. Hosted on Cloudflare Workers (static assets, no Worker code). Config comes from `import.meta.env.VITE_*` (`.env.example`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

## Users and access
Two kinds of user, no roles beyond that:

| | Guest | Signed-in user |
|---|---|---|
| Account | none | Supabase Auth: Google or email magic link (M5) |
| Data | IndexedDB only, on this device | IndexedDB as a cache + Supabase as the source of truth |
| Every feature | yes | yes, plus sync across devices |

There is no admin UI. The catalog changes only through migrations and the seed.

## Data model

### Catalog (built)
Read-only reference data. Schema in `supabase/migrations/*_catalog.sql`, data in `supabase/seed.sql` (37 exercises, 3 programs, 6 days, 38 slots, 14 placement rules). The app bundles it as `src/data/catalog/catalog.json` (camelCase keys), generated from the seed by `npm run catalog:generate` (`scripts/generate-catalog.ts` → `src/data/catalog/parseSeed.ts`), so it works offline. `catalog.test.ts` parses the seed in memory and fails `npm run check` if the JSON is stale. The parser accepts only the SQL forms the seed uses and throws on anything else.

| Table | Purpose | Key columns |
|---|---|---|
| `exercises` | One variant in a progression chain | `slug` (PK), `name`, `chain`, `level` (≥1; unique per chain), `category` (push, legs, pull, core, cardio), `measure` (`reps` or `seconds`), `per_side`, `cues` |
| `programs` | Program template | `slug` (PK), `level` (beginner, intermediate, advanced), `days_per_week`, `est_minutes`, `description` |
| `program_days` | Day A / Day B of a program | `program_slug`, `day_code`, `name` |
| `program_slots` | What to do on a day | `program_slug`, `day_code`, `position`, `chain` (not an exercise), `default_level`, `sets` (1–6), `target_min`, `target_max`, `rest_sec`, `is_finisher` |
| `placement_rules` | Placement result → starting level for a chain | `test` (`push_ups_max`, `squats_60s`, `plank_sec`), `chain`, `min_result`, `max_result` (null = no cap), `start_level` |

Chains: `push` (7 levels), `shoulder` (2), `squat` (5), `hinge` (3), `calves` (2), `pull` (5), `plank` (4), `core_front` (3), `side_plank` (2), and the finisher chains `jacks`, `climbers`, `burpee`. Only `push`, `squat` and `plank` have placement rules; the other chains start at the slot's `default_level`.

Two data rules the progression logic relies on, both checked by `supabase/tests/catalog.test.sql`: every exercise in a chain has the same `measure`, so a slot's range stays valid after a level change; and a chain appears at most once per program day.

RLS is enabled on every catalog table with a select-only policy for `anon` and `authenticated`; no client can write. `supabase/tests/catalog.test.sql` verifies this.

### User data (partly built)
Same shape in Dexie and Supabase (M5). In Supabase every table has RLS on `user_id = auth.uid()`. IDs are client-generated UUIDs.

Built (M2): Dexie database `plainfit`, version 1, in `src/data/db.ts`, with `placementResults`, `userPrograms` (a single row) and `userChainLevels` (keyed by `chain`). Local rows have no `user_id`; M5 attaches it on upload. Timestamps are ISO strings. `src/data/onboardingRepository.ts` writes all three in one transaction.

Built (M3): Dexie version 2 adds `workoutSessions` (indexed by `status` and `endedAt`), `sets` (indexed by `sessionId`) and `settings` (device-only, the sound switch; not synced). `src/data/workoutRepository.ts` does every workout write in one transaction; see [workout player](flows/workout-player.md). Locally a session has `status` (`active` | `ended`) and `endedAt` instead of a nullable `completed_at`, because IndexedDB can't index null.

Built (M4, part 1): no schema change. `src/data/historyRepository.ts` reads ended sessions with their sets (via the `endedAt` index) and the first placement result for home and history; see [home and history](flows/home-and-history.md).

Built (M4, part 2): no Dexie version. Two optional, unindexed fields: `placementResults.retest` (on a retest's row: previous results, from and to program, raised chains) and `userPrograms.retestDismissedAt` (the last "Not now" on the retest prompt). `src/data/retestRepository.ts` saves a retest in one transaction; see [placement retest](flows/placement-retest.md).

| Table | Purpose | Key columns |
|---|---|---|
| `placement_results` | One placement test (onboarding or retest) | `user_id`, `push_ups_max`, `squats_60s`, `plank_sec`, `taken_at`, `retest` (null for onboarding; for a retest: previous results, from and to program, raised chains with old and new level) |
| `user_programs` | The user's assigned program | `user_id`, `program_slug`, `started_at`, `next_day_code`, `retest_dismissed_at` |
| `user_chain_levels` | Current level per chain | `user_id`, `chain`, `level`, `updated_at` |
| `workout_sessions` | One workout | `id`, `user_id`, `program_slug`, `day_code`, `status` (active, ended), `started_at`, `ended_at`, `plan` (per slot: position, chain, exercise_slug, base_sets, sets, target; fixed at start), `skipped` (slot positions), `level_changes` (too-hard switches and end-of-session changes) |
| `sets` | One logged set: the raw result | `id`, `session_id`, `slot_position`, `exercise_slug`, `set_number`, `target`, `result` (reps or seconds), `rating` (easy, good, hard), `created_at` |

Targets are never stored as truth. The next target is computed from `sets` history by `src/domain/`. A slot is identified by the session's `program_slug` and `day_code` plus the set's `slot_position`. A session's `plan` records what it prescribed (so a resume keeps the same targets, and the extra-set count carries over); progression reads `plan`, `skipped` and `level_changes`, so sync (M5) must carry them.

## Local-first data flow (built for guests; sync planned)
```
screens / hooks ──> src/data repositories ──> Dexie (IndexedDB)
                                                  ▲
                                    src/sync ─────┘──> Supabase (M5)
src/domain (pure) <── called by repositories and screens with plain data
```
- Screens never import Dexie or Supabase. Repositories are the only door to local data. Today route loaders and actions (`src/app/loaders.ts`, `src/app/workoutRoute.ts`, `src/app/historyRoute.ts`, `src/app/retestRoute.ts`) call the repositories and domain functions, and screens read the results with `useLoaderData` / `useActionData`.
- Guest: Dexie is the only store.
- First sign-in: all local rows upload to Supabase (UUIDs avoid conflicts). After that, Supabase is the source of truth and IndexedDB a cache that can be evicted (iOS). Two-way sync details are decided in the M5 spec.

## Domain logic (built through M4)
Pure TypeScript in `src/domain/`, with time passed in as a parameter.
- Built (M2): `placement.ts` assigns the program from placement results (`programLevelFor`, `assignProgram`) and a starting level for every chain of that program (`placementLevel`, else the slot's `default_level`); `program.ts` resolves each day's exercises at the user's chain levels (`dayExercises`).
- Built (M3; progression moved here from M4, decided 2026-12-03): `progression.ts` computes the initial target (65% of the placement result, rounded down and clamped), double progression per slot, level up and down, the extra set at the top level, lighter targets after 7+ days off (85%) and deload every 5th week, at session start (`planSession`) and end (`endOfSessionChanges`). `workout.ts` holds the player's state (`currentStep`) and text formats. Exact rules: `SPEC.md` and the [workout player](flows/workout-player.md) flow.
- Built (M4, part 1): `history.ts` computes the weekly streak (program weeks from `startedAt`, the same as deload), the "New" tag on a changed variant, the progress series per chain (best set per workout) and the date format. Exact rules: the [home and history](flows/home-and-history.md) flow.
- Built (M4, part 2): `retest.ts` applies a retest (the program moves only up; chain levels take the higher of current and new placement or starting level, never lower) and decides when the 5-week retest prompt is due. A slot's 65% basis comes from the placement test that set its chain's level. Exact rules: the [placement retest](flows/placement-retest.md) flow.

Key model: **level per chain, target per slot.** One level per chain is shared by every slot on that chain (Day A and Day B). Each slot computes its own target from its own history, within its own range. When the level changes, every slot on that chain restarts at its `target_min`. Finishers follow the same rules.

## PWA and offline (built)
- `vite-plugin-pwa` generates `manifest.webmanifest`, `sw.js` and icons (64, 192, 512, maskable 512, apple-touch 180, favicon.ico) from `public/favicon.svg` at build time.
- Service worker: `registerType: 'autoUpdate'` (a new version activates on the next load, with no prompt). It precaches the app shell and assets, and every navigation falls back to `index.html` offline.
- The service worker exists only in the production build (`npm run build` / `npm run preview`), not in `npm run dev`.
- `e2e/smoke.spec.ts` checks the manifest and that the app loads offline after the first visit.

## Client structure (built)
- `src/app/router.tsx` holds the route table, a data router with loaders and actions. Today: `/` (home with streak, next workout, last workout, the retest prompt and start/resume action, or redirect to `/onboarding`), `/onboarding` (layout holding the in-memory draft) with the intro, `push-ups`, `squats` and `plank` (save action), `/onboarding/result`, `/workout` (player, one action with an `intent` per write), `/workout/summary`, `/history` (list and progress charts), `/history/:id` (one workout, read-only), `/retest` (layout reusing `OnboardingLayout`) with the intro, `push-ups`, `squats` and `plank` (save action), and `/retest/result`. A shared `errorElement` (`RouteError`) shows a load-error state; `hydrateFallbackElement` is an empty frame, never a spinner. See [onboarding](flows/onboarding-placement.md), [workout player](flows/workout-player.md), [home and history](flows/home-and-history.md) and [placement retest](flows/placement-retest.md).
- The player derives its current step from saved data on every load, so resume needs no extra state; screens submit with `useFetcher` and the loader revalidates after each write.
- Planned routes (named in each feature's spec): account (M5).
- Shared UI in `src/components/` (documented in `design-brief.md`); timers in `src/hooks/` are timestamp-based so a hidden tab loses no time; `src/platform/feedback.ts` wraps Web Audio and vibration.
- Styling: CSS Modules that use only the variables in `src/styles/tokens.css`. Dark theme, mobile-first, safe-area padding in `global.css`.

## Deployment (built)
Cloudflare Workers Builds runs `npm run build` on every push and serves `dist/` as static assets, configured in `wrangler.jsonc`. There is no Worker script. `main` is deployed to production with `wrangler deploy`; other branches get preview URLs from `wrangler preview`, which requires the (empty) `previews` block. `not_found_handling: single-page-application` serves `index.html` for unknown paths, so client routes work. `public/_headers` sets `no-cache` on `sw.js`, `registerSW.js` and the manifest, and immutable caching on `/assets/*`. A hosted Supabase project is not set up yet (M5).

## Known limitations
- **Device-only storage.** iOS may evict IndexedDB; onboarding then runs again (sync arrives in M5).

## Flow docs
- [App load, install and offline](flows/app-load-and-offline.md)
- [Onboarding: placement test and program assignment](flows/onboarding-placement.md)
- [Workout player: logging, rest and progression](flows/workout-player.md)
- [Home and history: streak, last workout and progress charts](flows/home-and-history.md)
- [Placement retest: the 5-week prompt and retaking the test](flows/placement-retest.md)
