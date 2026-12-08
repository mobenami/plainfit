# Test report: email sign-in with a link only

Spec: `specs/features/20261208-0829-email-link-only-sign-in.md` · Plan: `…plan.md` · Code: `b9dc51a`, `890c233` (review fixes) on `feature/exercise-types` · 2026-12-08

**Verdict: pass.** Every criterion that can be automated has a passing E2E test. AC5 (installed app) and AC7's 1-hour expiry are checked below E2E, as listed under Gaps.

## Results per level
| Level | Command | Passed | Failed | Not run |
|---|---|---|---|---|
| Unit and component | `npm test` | 825 | 0 | 0 |
| Database (pgTAP) | `npm run test:db` | 132 | 0 | 0 |
| E2E, new email link tests | `npx playwright test e2e/auth-sync.spec.ts -g "email link sign-in"` | 16 | 0 | 0 |
| E2E, other sign-in and sync tests | `npx playwright test e2e/auth-sync.spec.ts e2e/exercise-types-sync.spec.ts --grep-invert "email link sign-in"` | 21 | 2 → 0 after the helper update (re-run: 2 passed) | 0 |
| E2E, everything else | `npx playwright test` on the other 8 files | 109 | 0 | 0 |

- **How E2E ran:** against the production build, with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set in the shell and pointing at the local Supabase. There is no `.env.local`.
- **Why separate batches:** the local auth server's limits (30 sign-in emails and 30 link checks per 5 minutes per IP). The second batch waited 5 minutes after the first.
- **Lint and typecheck:** clean, including `e2e/`.
- **Fail-first check:** not possible. The E2E tests were written after the implementation, but only from the spec's criteria and UI contract.

## Acceptance criteria
All tests are in `e2e/auth-sync.spec.ts`, under the describe block "email link sign-in", unless noted.

| AC | Covering test(s) | Status |
|---|---|---|
| AC1 sending, check-email step, different email | "link AC1, AC2, AC12 …"; invalid addresses: "AC5: an invalid address sends nothing …" (signing in) | pass |
| AC2 link only, no code; new and existing address | "link AC1, AC2, AC12 …" (no 6-digit number in text or HTML, "once, for 1 hour", "ignore", same subject both times) | pass |
| AC3 same browser signs in, opens `/` | "link AC3, AC13 …"; "link AC1, AC2, AC12 …" (empty account → onboarding) | pass |
| AC4 another device; asker stays a guest | "link AC4, AC15 … no data …"; "link AC4, AC15 … with local data … merges" | pass |
| AC5 installed app | not automatable (see Gaps) | not run |
| AC6 Send again voids the earlier link | "link AC6, AC7, AC19 …" | pass |
| AC7 expired or used link | "link AC6, AC7, AC19 …" (voided link, used link on a third device); "link AC16 …", "link AC17 …" (spent link) | pass (used); 1-hour expiry below E2E |
| AC8 send failures on both steps | "link AC8 …" (500 and 429 on the form and on Send again) | pass |
| AC9 offline | "link AC9 …"; Google: "AC8: offline, "Continue with Google" …" | pass |
| AC10 link ignored while signed in | "link AC10 …" | pass |
| AC11 workout in progress | "link AC11 …" (another device); "AC9: a workout in progress blocks sign-in …" (same browser) | pass |
| AC12 removed messages | "link AC1, AC2, AC12 …" | pass |
| AC13 stays signed in, syncs | "link AC3, AC13 …"; "AC11: stays signed in …"; every sync test signs in by link | pass |
| AC14 damaged link | "link AC14 …" | pass |
| AC15 dialog, labels, data line, focus, asked-for rules | "link AC4, AC15 …" ×2; "link AC15: a new tab …"; "link AC15: … another address …" | pass |
| AC16 Cancel / Escape | "link AC16: Cancel …"; "link AC16: Escape …" | pass |
| AC17 reload during dialog | "link AC17 …" | pass |
| AC18 offline in dialog | "link AC18 …" (download failure after sign-in: "AC27: a failed download …", now by link) | pass |
| AC19 clean address | "link AC6, AC7, AC19 …"; URL checks in "link AC4, AC15 …" and "link AC14 …" | pass |

## Locator changes
None (no locator was changed to make a failing test pass).

## Test changes because the spec changed
This spec replaces auth spec AC5–AC8 (the code is removed, AC12), so the code-based E2E steps no longer apply. These are rewrites to match the new spec, not loosened assertions.
- `e2e/auth-sync.spec.ts`:
  - `waitForMail` returns the link and the email's content, and no longer requires a code.
  - `requestEmail` expects "We sent a sign-in link to <email>.".
  - `signIn` opens the link in the browser that asked, instead of typing the code.
  - The AC27 test signs in by link.
  - Removed: "AC5, AC6: the code step …", "AC5: a failed send …", "AC7: the link signs in where it was requested …" and "AC8: offline, every sign-in action …". They're replaced by the link AC1/AC2/AC6/AC7/AC8/AC9 tests above, which also cover the failed-send cases on both steps.
- `e2e/exercise-types-sync.spec.ts`: `waitForCode` became `waitForLink`, and `signIn` opens the link. Before this change both AC29 tests failed waiting for a 6-digit code in the email (expected after AC2). Both pass after it.

## Failures
None in the final runs.

## Gaps
- **AC5 (installed app):** Playwright can't open a mail-app link in a separate installed-app storage. It follows from AC4 (the link signs in wherever it opens), which is covered.
- **AC7, 1-hour expiry:** the local auth server's clock can't be moved from the test. Expired and used links return the same error (`otp_expired`), which is covered by the used and voided-link E2E tests. The time edges of AC15's 1-hour rule are covered by `src/sync/signInRequest.test.ts`.
- **Real Google sign-in:** still a manual check (auth spec), unchanged.
- **Production:** the hosted Supabase email templates must be updated by hand (plan, "Manual production step") before the deployed site sends link-only emails.
