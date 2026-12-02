# PlainFit

Simple bodyweight workouts at home: a local-first PWA that places you with a short test and progresses you automatically. Product spec: [SPEC.md](SPEC.md). Working conventions: [CLAUDE.md](CLAUDE.md).

## Setup

Requires Node.js 22.12+ (24 recommended).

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

## Deploy (Cloudflare Pages)

Connect the GitHub repo in Cloudflare Pages with:

- Framework preset: Vite (or None)
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: read from `.node-version`

`main` deploys to production; every other branch gets a preview URL. `public/_headers` stops the service worker and manifest from being cached. With no `404.html`, Pages serves `index.html` for unknown paths, so client-side routes work.
