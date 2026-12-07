# App load, install and offline

The user opens the app, it caches itself, and from then on it loads without a network. It can be installed to the home screen. See [architecture](../architecture.md).

## Who
- Everyone (guest or signed-in). No account or data is involved.

## User-visible steps
1. The user opens the site. On a fresh install `/` redirects to the onboarding intro, which shows the heading "PlainFit" and the line "Bodyweight workouts at home." (see [onboarding](onboarding-placement.md)); once a program is saved, `/` is the home screen.
2. In the production build the service worker registers in the background and precaches the app shell, scripts, styles and icons. Nothing is shown to the user.
3. On a later visit, even with no network, the app loads from the cache. Any path (for example a deep link) falls back to `index.html`, so the client router handles it.
4. When a new version is deployed, the service worker updates itself and the new version is used on the next load. There is no "update available" prompt.
5. The browser offers install where supported (Chrome on Android and desktop). The installed app opens standalone, in portrait, with the PlainFit icon and a dark (`#0f172a`) theme and background. iOS has no install prompt (Share → Add to Home Screen); instructions are planned for milestone 6.

## Files
- `index.html`: viewport (`viewport-fit=cover`), description and theme-color meta. The manifest, favicon and apple-touch-icon links are injected at build.
- `vite.config.ts`: `VitePWA` config (manifest, `registerType: 'autoUpdate'`, `pwaAssets` icon generation, Workbox `navigateFallback` and `globPatterns`).
- `public/favicon.svg`: source image for every icon.
- `public/_headers`: Cloudflare cache rules (no-cache on `sw.js`, `registerSW.js` and the manifest; immutable `/assets/*`).
- `wrangler.jsonc`: serves `dist/` as Cloudflare Workers static assets; `not_found_handling: single-page-application` returns `index.html` for unknown paths, so a deep link works on the first (online) visit before the service worker is installed.
- `src/main.tsx` (before rendering, `prepareSync()` clears an account's data left without a stored session; if IndexedDB can't open, the app renders anyway and route loaders show the shared "Couldn't load your data on this device" state; then `startSync()` starts the sync triggers; see [account and sync](account-and-sync.md)), `src/app/App.tsx`, `src/app/router.tsx`.
- Tests: `e2e/smoke.spec.ts` (the app loads with the "PlainFit" heading, manifest valid with a 512 icon, loads offline after the first visit).

## Data
- Generated at build: `manifest.webmanifest`, `sw.js`, `workbox-*.js`, `registerSW.js`, and icons `pwa-64x64.png`, `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`, `favicon.ico`.
- Cache Storage: the Workbox precache, keyed by file revision.
- The catalog JSON is part of the JS bundle, so it is precached with the app. User data in IndexedDB is described in the onboarding flow. For a guest, no network calls besides loading the app; supabase-js is a separate chunk loaded only for a signed-in user or a sign-in on `/account`, and the service worker precaches it so a signed-in user can open the app offline.

## Known limitations
- `manifest.webmanifest` must not be matched by `workbox.globPatterns`. The plugin adds it to the precache itself, and a duplicate entry makes Workbox cache nothing, which silently breaks offline. The offline E2E test catches this.
- No service worker in `npm run dev`; offline behavior can be checked only with `npm run build && npm run preview` or E2E.
- No iOS install instructions or custom install prompt yet (milestone 6).
