# PlainFit

Simple bodyweight workouts at home: a local-first PWA that places you with a short test and progresses you automatically. Product spec: [SPEC.md](SPEC.md). Working conventions: [CLAUDE.md](CLAUDE.md).

## Setup

Requires Node.js 22.18+ (24 recommended).

```bash
npm install
npx playwright install chromium   # once per machine, for E2E
cp .env.example .env.local        # Supabase values are needed from milestone 5
git config core.hooksPath .githooks   # once per clone: post-commit docs hook
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:5173 (no service worker) |
| `npm run build` / `npm run preview` | Production build / serve it on http://localhost:4173 |
| `npm run check` | Lint + typecheck + unit tests |
| `npm run test:e2e` | Playwright against the production build |
| `npm run db:start` | Local Supabase (needs Docker) |

## Deploy (Cloudflare Workers, static assets)

The site is a Cloudflare Worker with static assets and no Worker code, configured in `wrangler.jsonc`. Cloudflare Workers Builds is connected to the GitHub repo:

- Build command: `npm run build`
- Deploy command (production, `main`): `npx wrangler deploy`
- Non-production branches: `npx wrangler preview` (needs the `previews` block in `wrangler.jsonc`)
- Node version: read from `.node-version`

The Worker `name` in `wrangler.jsonc` must match the project name in the Cloudflare dashboard. `not_found_handling: single-page-application` serves `index.html` for unknown paths, so client-side routes work. `public/_headers` stops the service worker and manifest from being cached.

Check locally without deploying: `npm run build && npx wrangler deploy --dry-run`.
