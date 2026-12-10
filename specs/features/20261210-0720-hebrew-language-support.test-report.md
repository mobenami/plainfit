# Test report: Hebrew language support

Spec: `20261210-0720-hebrew-language-support.md` (amended: AC9 allows the Y/T/W/V shape letters; AC5 notes Home's second button) · Branch `feature/hebrew-language`, `7088b2c` plus uncommitted fixes · 2026-12-10

**Verdict: pass.** Every acceptance criterion that can be tested end to end passes. The only failures are 8 older email-link tests, which fail the same way on `main`.

## Results per level

| Level | Command | Passed | Failed | Not run |
|---|---|---|---|---|
| Unit and component | `npm test` (via `npm run check`) | 1145 | 0 | 0 |
| Integration (pgTAP) | `npm run test:db` | 148 | 0 | 0 |
| E2E (whole suite) | `npx playwright test` | 192 | 8 | 0 |

**E2E environment.** There is no `.env.local`. I ran the suite against the local Supabase with `VITE_SUPABASE_URL=http://127.0.0.1:54321` and its local demo `VITE_SUPABASE_ANON_KEY`, passed to the command as environment variables. No file was changed.

**New E2E files.**
- `e2e/hebrew-language.spec.ts`: 22 guest tests.
- `e2e/hebrew-language-sync.spec.ts`: 6 signed-in tests.

## Fixed since the first QA run

The first run had 29 failures.

- **The sign-in redirect regression (17 tests), fixed in `/dev`.** The first sync after sign-in announced new data from inside the account loader. The app then reloaded the open screen before the router had finished its first load, which cancelled the loader's redirect home.
  - The fix: reloads from sync events and language switches now wait until the router is initialized and no navigation is pending (`src/hooks/revalidateWhenIdle.ts`).
  - Tests: unit tests in `revalidateWhenIdle.test.ts`, `useSyncEvents.test.tsx` and `useLanguageWiring.test.tsx`.
  - Result: all 17 E2E tests now pass.
- **AC9 (3 tests), fixed in `/product`.** The spec now allows the shape letters Y, T and W in Prone Y-T-W and V in the pike cue. The Latin-text check in `e2e/hebrew-language.spec.ts` follows the amended wording.
- **AC5 against the onboarding test (1 test), fixed in `/product`, then `/dev`.** AC5 now says Home has two buttons. `e2e/onboarding.spec.ts` expects 2 buttons on Home and checks for the language button.

## Remaining failures

| # | Cause | Tests |
|---|---|---|
| 8 | **Pre-existing, not this feature.** They fail the same way on `main`. In this local setup, the emailed link's text and the confirm dialog for a link opened on another device don't match the tests. | auth-sync "email link sign-in": link AC1/AC2/AC12, AC4/AC15 ×2, AC15, AC16 ×2, AC17, AC18 |

## Acceptance criteria

| AC | Covering E2E test(s) | Status |
|---|---|---|
| AC1 | Fresh install opens in Hebrew (he, he-IL, iw) | Pass |
| AC2 | Fresh install opens in English (en-US, fr, ar) | Pass |
| AC3 | A choice wins over the browser language | Pass |
| AC4 | A device that never chose keeps following the browser (approximation: a pre-feature install can't be set up in E2E; unit-tested) | Pass |
| AC5 | Intro + placement steps; nowhere else in either language; onboarding Home check; router unit test | Pass |
| AC6 | One tap switches Home and back; intro switches | Pass |
| AC7 | Survives reload and restart, offline too | Pass |
| AC8 | Keyboard, focus ring, tap size | Pass |
| AC9 (amended) | Placement, player, History, Exercises, Account checked for Latin text | Pass |
| AC10 | Placement result, Home, player, History, Exercises | Pass |
| AC11 | English workout reads in Hebrew in History, and back | Pass |
| AC12 | Units on the set, rest and History screens | Pass |
| AC13 | "1 בדצמ׳" and "30 בדצמ׳ 2025" | Pass |
| AC14 | "2 מתוך 3 השבוע", "רצף של שבוע", "רצף של 3 שבועות" | Pass; the retest prompt's 1, 2 and 3-test versions are unit-tested only |
| AC15 | Tone and masculine singular | Not testable in E2E; needs native review |
| AC16 | Sign-in email has no Hebrew; Account in Hebrew | Pass |
| AC17 | `lang` and `dir` in every default and switch test | Pass |
| AC18 | Back on the right with →, Stepper swapped, start-aligned heading | Pass |
| AC19 | Thumbnail and chart are `ltr` and not transformed | Pass |
| AC20 | "שלחנו קישור התחברות אל {email}." shown whole | Pass |
| AC21 | Same as AC7 | Pass |
| AC22 | Sync on start and reconnect; later change wins | Pass |
| AC23 | Device value uploads; the later value wins; no value stores nothing | Pass |
| AC24 | Held during the workout, applied when it ends | Pass |
| AC25 | Sign-out keeps Hebrew; intro in Hebrew | Pass (account deletion path unit-tested only) |
| AC26 | The next user with no choice keeps the device language and never gets A's | Pass |
| AC27 | Save-failure alert | Not in E2E (a storage failure can't be triggered reliably); covered by unit tests |
| AC28 | The rest of the E2E suite | Pass (only the 8 older email-link failures remain) |
| AC29 | Manifest name is PlainFit and the manifest link doesn't change | Pass |

## Locator changes

None. One older assertion changed: `e2e/onboarding.spec.ts:436` now expects 2 buttons on Home instead of 1, and checks for the language button. That follows the amended spec (AC5), not a QA locator fix.

## Notes on the new tests

- **Pause before reloading.** After a language tap, the new tests wait 500 ms before reloading or navigating. A reload fired within milliseconds of the tap can stop the save, and the old language comes back. No person can reload that fast. If that ever matters, it belongs to `/dev`.

## Gaps

- AC15: native review of all Hebrew copy.
- AC27: unit tests only.
- AC14: the retest prompt plurals are unit-tested only.
- AC22: the "about 2 s" timing isn't measured.
- AC25: the account deletion path is unit-tested only.
