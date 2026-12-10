# PlainFit

<!-- Teaching notes: every "Why" below is an HTML comment. Claude Code strips these before loading the file, so they cost no tokens. Keep them or delete them. -->

## Overview
Home bodyweight workout PWA. It places each user with a short test, assigns a program, and progresses targets and exercise variants automatically from what they actually did. Local-first: it works fully without an account; signing in adds sync. Two kinds of user: **guest** (local data only) and **signed-in user** (local data plus Supabase sync).
Read `SPEC.md` for product rules (progression, placement, program assignment, non-goals), `docs/` for architecture, `docs/flows/` for behavior and `docs/design-brief.md` for UI direction. Don't copy their content here.
<!-- Why: one source per fact. Duplicated docs drift, and Claude then trusts the stale copy. -->

## Stack
| Layer        | Technology                                                     |
|--------------|----------------------------------------------------------------|
| Runtime      | Node.js 22.18 or later (`.node-version` pins 24 for CI/deploy) |
| Frontend     | React 19, Vite 8, React Router 8 (data router), TypeScript 7 strict; ES modules |
| PWA          | vite-plugin-pwa (generateSW, Workbox), icons generated from `public/favicon.svg` |
| Styling      | CSS Modules + design tokens in `src/styles/tokens.css`; no Tailwind |
| Local data   | Dexie (IndexedDB), from milestone 2                            |
| Backend      | Supabase: Postgres, Auth (Google + email magic link), RLS; no custom server. From milestone 5 |
| Lint         | oxlint                                                         |
| Testing      | Vitest + Testing Library (jsdom), Playwright, pgTAP via `supabase test db` |
| Hosting      | Cloudflare Workers static assets (`wrangler.jsonc`), auto-deploy from `main`, preview per branch |

<!-- Why: stops Claude from suggesting libraries that don't fit (Tailwind, Redux, an Express server, ESLint). Library versions are newer than most training data: check the installed package's types in node_modules before using an API from memory. -->

## Commands
Single package at the repo root. Config comes from `.env.local` (copy `.env.example`).
- Dev: `npm run dev` (port 5173). No service worker in dev.
- Build / preview: `npm run build` (typecheck + build to `dist/`), `npm run preview` (port 4173, serves the build with the service worker).
- Lint: `npm run lint` (oxlint, warnings fail). Typecheck: `npm run typecheck`. All quick checks: `npm run check` (lint + typecheck + unit tests).
- Unit and component tests: `npm test` (Vitest, single run); `npm run test:watch`.
- Catalog: `npm run catalog:generate` rewrites `src/data/catalog/catalog.json` from `supabase/seed.sql`. Run it after changing the seed; a unit test fails while the JSON is stale.
- E2E: `npm run test:e2e` (Playwright, mobile Chrome). It builds and serves on port 4173 itself. If something is already listening on 4173 it reuses it, so stop any old `npm run preview` first or you test a stale build. First time on a machine: `npx playwright install chromium`.
- Database (needs Docker): `npm run db:start` / `npm run db:stop` (local Supabase), `npm run db:reset` (re-apply migrations and `supabase/seed.sql`), `npm run db:new <name>` (new migration), `npm run test:db` (pgTAP tests in `supabase/tests/`).
<!-- Why: Claude must run the real commands. The E2E reuse rule and the dev-mode service worker are the two ways to get a misleading green or red result. -->

## Layout
- `src/app/`: app shell; `router.tsx` holds every route.
- `src/screens/`: one screen per route (`HomeScreen.tsx` + `HomeScreen.module.css`).
- `src/components/`: shared UI.
- `src/hooks/`: shared React hooks (timers, wake lock).
- `src/platform/`: thin wrappers over browser APIs (Web Audio tone, vibration).
- `src/domain/`: pure product logic: progression, placement, program assignment, deload and break rules.
- `src/data/`: Dexie database, repositories, and the catalog JSON generated from the seed (`src/data/catalog/`).
- `src/sync/`: Supabase client, auth and sync (milestone 5).
- `src/i18n/`: languages (English, Hebrew): UI messages, catalog translations, text formats and the current-language store.
- `src/styles/`: `tokens.css` and `global.css`.
- `e2e/`: Playwright tests. `supabase/`: `config.jsonc`, `migrations/`, `seed.sql` (catalog data; schema in the `*_catalog.sql` migration), `tests/` (pgTAP).
<!-- Why: the skills and reviewers check where code goes. Folders marked with a milestone don't exist yet; create them when that work lands, not before. -->

## Conventions

### Data flow (local-first)
- Screens and hooks read and write through `src/data/` repositories only. They never import Dexie tables or Supabase directly.
- Only `src/sync/` talks to Supabase. After sign-in the server is the source of truth and IndexedDB is a cache that can be evicted (iOS).
- Store raw results (sets, reps or seconds, rating, timestamps). Never store a "next target" as truth; compute it from history.
- IDs are client-generated UUIDs (`crypto.randomUUID()`), so offline rows sync without conflicts.
- Multi-step local writes (a session and its sets) go in one Dexie transaction.

### Domain logic
- `src/domain/` is pure TypeScript: no React, Dexie, Supabase, `fetch`, `Date.now()` or `Math.random()`. Time and randomness are parameters (`now: Date`).
- Rules follow `SPEC.md` exactly. If a rule is unclear or a spec seems wrong, ask; don't invent a variant.
- Catalog data (exercises, programs, days, slots, placement rules) is read-only and comes from the seed. Slots point at progression chains, not fixed exercises.

### Database
- Schema changes are new files from `npm run db:new`; never edit an applied migration or change schema or policies in the Supabase dashboard. Each migration notes in a comment how to roll it back.
- Every user table has RLS enabled with policies on `user_id = auth.uid()`. Catalog tables are readable by everyone and writable by no client.
- Dexie schema changes are a new `db.version(n)` with an upgrade function; never edit an existing version.
- Naming: tables plural snake_case, columns snake_case, ids UUIDs. TypeScript types camelCase, mapped in the repository or sync layer.

### Errors
- Never swallow errors (no empty `catch`). Show the user a clear state from the UI contract; never a raw error message or stack.
- No `console.*` in committed code (lint enforces it).

### TypeScript and React
- Strict mode stays on. No `any` (lint enforces it), no `@ts-ignore`; `as` only with a comment saying why it is safe.
- Components are `PascalCase.tsx`, one per file, named exports. Other modules are camelCase.
- Mobile-first: tap targets at least `var(--tap-target-min)`; usable one-handed mid-workout.

### Styling
- No hardcoded colors, sizes or spacing. Use the variables in `src/styles/tokens.css` from CSS Modules. Add a token before adding a new value.

### Config
- Config comes from `import.meta.env.VITE_*`; add every new variable to `.env.example` with a placeholder. Only the Supabase anon key may reach the client; never a service-role key or other secret.

<!-- Why: each rule blocks a common agent mistake for this app: a screen bypassing local storage, a stored target that drifts from history, a hidden clock in progression logic that makes tests flaky, a user table without RLS, a hand-edited schema, or a leaked secret. The reviewer agents check against this list. -->

## SDLC workflow
Work flows through three skills: `/product` (requirements), `/dev` (implement), `/qa` (verify). Each skill holds its own instructions.
Two read-only subagents review the work. Invoke them explicitly; the skills don't call them:
- `plan-reviewer`: after `/dev` writes a plan, before approving it. Returns approve or revise.
- `code-reviewer`: after `/dev` implements and tests and the implementation is committed, before `/qa`. Returns findings by severity, starting with a line saying what it reviewed. Fix the findings, then commit again. Usage: `@code-reviewer` followed by `pr <number>`, `commit <sha>`, `commit <name>` or `last commit`. With no argument it reviews uncommitted changes, otherwise the last commit.
Specs, plans and test reports live in `specs/features/`. A post-commit hook (`.githooks/`) updates `docs/` after each commit; it needs the `claude` CLI signed in and skips when `docs/` is missing.
<!-- Why: separate roles keep each step focused. A reviewer with a fresh context catches what the author no longer sees. Reviewing after the commit keeps the review fixes in their own commit, so the history shows what the review changed. Keep process details in the skills and agents, not here. -->

## Git and commits
- Work on a feature branch, not `main`. `main` deploys to production.
- Small commits, imperative subject line.
- Run `npm run check` before committing.
- Never commit or push unless explicitly asked. Leave changes uncommitted until then. Review fixes go in their own commit.
- Never push, force-push, or touch `main`.
- Don't start a commit subject with `docs:` unless it only changes docs; the docs hook skips those commits.
<!-- Why: small commits are easy to review and revert; checks catch mistakes early. Every push to main ships to users via Cloudflare. -->

## Testing policy
- No backfill: don't write tests for existing code just to raise coverage.
- New and changed code gets tests:
  - Unit and component: Vitest, next to the code as `*.test.ts(x)` under `src/`. Domain functions get table-style tests at every rule boundary.
  - Data layer: Vitest with `fake-indexeddb`, through the real Dexie repositories. Add the package with the first Dexie code.
  - Database (milestone 5): pgTAP in `supabase/tests/*.test.sql`, run by `npm run test:db`. Every user table proves that user A can't read or write user B's rows and that an anonymous client gets nothing.
  - E2E: Playwright in `e2e/`, against the production build. Use role and label locators.
- Each E2E test starts from a fresh browser context (empty IndexedDB) and sets up its own data. Use Playwright's clock for anything date-based (streaks, days off, deload weeks). Test offline with `context.setOffline(true)`.
- Domain tests pass `now` explicitly; never rely on the real clock.
<!-- Why: backfilling is slow and low value; tying tests to changes grows coverage where risk is. A fresh context and a fixed clock keep tests independent of run order and of today's date. The offline E2E test already caught a broken service worker precache during setup. -->
