# Plan: email sign-in with a link only

Spec: `specs/features/20261208-0829-email-link-only-sign-in.md`

## Approach
- **The link carries a token hash, not a PKCE code.** Both email templates (`magic_link.html` for existing accounts, `confirmation.html` for new addresses) change their link from `{{ .ConfirmationURL }}` to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`. The text drops `{{ .Token }}`. `RedirectTo` is the `emailRedirectTo` the app already sends (`<origin>/account`), so the link works on dev, preview, E2E and production without a per-environment template.
- **`/account` finishes the link with `verifyOtp({ token_hash, type: 'email' })`.** That call needs no code verifier, so it signs in whichever browser opens it (spec AC4). The client stays on PKCE, so Google's `?code=` return keeps using `exchangeCodeForSession`, unchanged. A `?code=` with no Google note (an old-style link from an email sent before this change) still goes through the exchange. If it fails it shows the expired-link message, because the "another device" message is gone.
- **The code step becomes a check-email step.** It has no code field and no "Sign in" button. The step has no primary action, so the screen's action area is empty there (spec open question 3, default taken). The `verify-code` intent, `verifyEmailCode`, and the `code-failed` and `link-other-device` message kinds are removed.
- **Tradeoff (security):** a link that works on any device can be used by anyone who gets the email. It still works once, for 1 hour, and "Send again" makes the earlier link stop working, as the code did before. This is what the user chose (spec AC4).
- **Manual production step (not in the repo):** in the hosted Supabase dashboard, under Authentication → Email Templates, paste the new "Magic Link" and "Confirm signup" bodies and set both subjects to "Your PlainFit sign-in link". Until then production keeps sending its default link, which goes through the `?code=` path (same device only).
- No database, Dexie or domain change.

## Coverage
| Spec item | Change |
|---|---|
| AC1 sending, check-email step, "Use a different email" | `accountRoute.ts` returns `step: 'sent'`; new `CheckEmailStep.tsx` with the two lines and two buttons; `AccountScreen.tsx` renders it with no primary action |
| AC2 email has a link and no code; same for new and existing addresses | `supabase/templates/magic_link.html`, `confirmation.html`; manual dashboard step |
| AC3 link on the same device | `completeRedirect` → `verifyOtp` by token hash → `afterSignIn` → loader redirects to `/` |
| AC4 link on another device; device A stays a guest | same `verifyOtp` path (no verifier needed); device A's step is client state only, so a reload shows the guest form |
| AC5 installed app | follows from AC4: the link signs in wherever it opens. No code |
| AC6 "Send again" stays on the step; earlier link stops working | `send-email` intent with `step=sent` (renamed from `code`); the server replaces the token on a new send |
| AC7 expired or used link → message, guest view | `verifyOtp` error → `authErrorKind(..., 'exchange')` → `link-expired`; also `returnError` for an error on the URL (unchanged) |
| AC8 send failures and their step; 5xx is not offline | unchanged mapping (`send` step); step name `sent` |
| AC9 offline | unchanged `requireOnline` / `isNetworkError`; the "Sign in" button is gone |
| AC10 signed in → link ignored | unchanged loader guard (`before.status === 'guest'`) |
| AC11 workout in progress → link blocked | unchanged loader guard (`!inProgress`) |
| AC12 removed messages | delete `CodeStep.tsx`; remove `code-failed`, `link-other-device` from `AuthErrorKind`, `ERROR_TEXT`, `GENERIC` |
| AC13 stays signed in, same account as Google | unchanged session storage; `verifyOtp` stores the session like the exchange did |
| AC14 any other link failure → expired message | `exchange` step's generic kind is `link-expired`; a missing user on a successful answer throws → `link-expired` |
| UI: form labels | unchanged `SignInForm.tsx` |
| UI: check-email labels | `CheckEmailStep.tsx`, verbatim |
| UI: alerts list | `messages.ts` after removals |
| Route table (`/account` guest, signed in, offline) | unchanged loader; `accountRoute.ts` |

## Files to change
**UI**
- `src/screens/account/CodeStep.tsx`: delete.
- `src/screens/account/CheckEmailStep.tsx`: new. "We sent a sign-in link to {email}.", "Open the link to sign in. It works once, for 1 hour.", "Send again" (posts `send-email` with `step=sent`), "Use a different email".
- `src/screens/AccountScreen.tsx`: render `CheckEmailStep` for `step === 'sent'` with no `actions`; drop the `CodeStep` import and the "Sign in" button.
- `src/screens/account/messages.ts`: remove the `code-failed` and `link-other-device` entries.
- `src/app/accountRoute.ts`: step type `'email' | 'sent'`; remove the `verifyCode` intent and case, and the `verifyEmailCode` import. Update the comments.

**Sync**
- `src/sync/auth.ts`: remove `verifyEmailCode`. `completeRedirect` reads `token_hash` and `type=email` from the query. If they're present, it calls `verifyOtp({ token_hash, type: 'email' })` under step `exchange`, clears the Google note and runs `afterSignIn`. The `code` and Google path is unchanged. Update the doc comments (AC numbers of the new spec).
- `src/sync/authErrors.ts`: remove the `code-failed` and `link-other-device` kinds, the `verify` step and the `AuthPKCECodeVerifierMissingError` special case. The `exchange` step stays generic → `link-expired`.

**Database (templates only, no migration)**
- `supabase/templates/magic_link.html`, `supabase/templates/confirmation.html`: a link to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, text "The link works once, for 1 hour. If you didn't ask to sign in, ignore this email.", and no `{{ .Token }}`.
- `supabase/config.jsonc`: no change. Subjects are already "Your PlainFit sign-in link" and `/account` URLs are already allow-listed.

## Migrations
None (no Supabase migration, no Dexie version).

## Tests to add
- `src/sync/authErrors.test.ts` (unit, changed): drop the `verify` and `link-other-device` rows. Add: `exchange` + `AuthPKCECodeVerifierMissingError` → `link-expired`; `exchange` + `otp_expired` (403) → `link-expired`; `exchange` + status 0 → `offline`; `exchange` + 500 → `link-expired` (AC7, AC9, AC14).
- `src/sync/auth.redirect.test.ts` (unit, new): `completeRedirect` with `./client` (`getClient` returning a fake `auth`) and `./startSync` (`engine.syncAfterSignIn`) mocked:
  - `?token_hash=h&type=email` → `verifyOtp({ token_hash: 'h', type: 'email' })`, first sync for the returned user, `'signed-in'` (AC3, AC4)
  - `verifyOtp` error `otp_expired` → `AuthFailure('link-expired')` (AC7)
  - success with no user → `link-expired` (AC14)
  - offline (`navigator.onLine` false) → `offline`, and `verifyOtp` isn't called (AC9)
  - a token hash with no `type` or another `type` → treated as no sign-in (`null`), with no call (AC14 guard)
  - `?code=c` with the Google note → `exchangeCodeForSession('c')` (Google unchanged)
  - first sync fails → `download-failed`
- `src/screens/AccountScreen.test.tsx` (component, changed):
  - sending shows the check-email lines, with no "6-digit code" field and no "Sign in" button (AC1, AC12)
  - "Send again" calls send again and stays on the step; a failed "Send again" stays on the step with the alert (AC6, AC8)
  - "Use a different email" keeps the address (AC1)
  - remove the code tests and the `link-other-device` row
  - a `?token_hash=…&type=email` return opens home; while signed in or with a workout in progress `completeRedirect` isn't called (AC3, AC10, AC11)

Run: `npm run check`. E2E is `/qa`'s job, but note that `e2e/auth-sync.spec.ts` reads the 6-digit code from the mail catcher and expects the code step, so `/qa` must update it.

## Risks and assumptions
- **Assumption, to verify first against the local stack:** with a PKCE client, `{{ .TokenHash }}` plus `verifyOtp({ token_hash, type: 'email' })` signs in on a browser that never asked (no code verifier). This is Supabase's documented server-side pattern. Fallback if it fails: send the email from a second client created with `flowType: 'implicit'` (send only), still finishing with `verifyOtp`.
- `type=email` covers both the new-user confirmation and the magic link in current GoTrue. If the local stack rejects it for a new address, the confirmation template uses `type=signup` and the app accepts `email` or `signup`.
- `{{ .RedirectTo }}` falls back to the Site URL (without `/account`) if the requested redirect isn't allow-listed. Production must allow-list `https://<domain>/account`, which Google already needs.
- The production templates are a manual dashboard step (above). Until it's done, production sends `?code=` links that only work on the same device.
- iOS installed app: an email link signs in Safari, not the app (spec open question 1, accepted as a known limitation; the docs hook records it).
- An email sent before deploy (with the code) still has a working `?code=` link on the same device. Its code can no longer be typed.

## Addendum (after code review): link confirmation and clean address

Code review found a login-CSRF problem. A link that works on any device lets someone send you their link and sign you in to their account, merging your guest data into it. The user chose to confirm first, so spec AC4 changed and AC15–AC19 were added. This addendum also covers the review's fixes.

### Approach
- **Remember what this browser asked for.** `sendEmailSignIn` writes `plainfit-signin-request` to localStorage as `{ email, sentAt }`. localStorage is shared with the new tab a mail app opens. A link counts as "asked for" when the note's email matches the verified user's email (case-insensitive) and `sentAt` is less than 1 hour old. The note is removed after a sign-in and on sign-out.
- **Verify without saving a session.** The token hash is opaque, so the address is only known after `verifyOtp`. Verifying on the main client would store the session in `plainfit-auth` straight away. The app would then see a stored but unlinked session and retry the first sync (the merge) on the next start. That breaks AC16/AC17. Instead, `verifyEmailLink` uses a second, throwaway supabase-js client (`persistSession: false`, in-memory, no `onAuthStateChange` handler, so no device clearing). It gets `{ session, user }` from it.
  - Asked for → `client.auth.setSession(session)` on the main client, then `afterSignIn` (AC3).
  - Not asked for → the session is held in module memory as `pendingLink = { session, email }`, and `completeRedirect` returns `{ confirm: email }`. Nothing is stored, so a reload or closing the page loses it and the device stays a guest (AC17).
  - Confirm (`confirm-link` intent) → `setSession(pending.session)` + `afterSignIn`, then `/`. Cancel (`cancel-link`) → revoke on the throwaway client (`signOut({ scope: 'local' })`, which revokes that refresh token server-side; its failure is ignored only when it's a network error) and clear `pendingLink`.
- **Local data check** for the dialog text: a new `hasLocalData()` in `src/data/syncRepository.ts` (any program, placement result or workout row).
- **Clean address (AC19, review Major 2):** when `accountLoader` sees link or Google parameters (`code`, `token_hash`, `error`, `error_code`), it handles them, stores the outcome (error kind or confirm email) in a one-shot module variable in `accountRoute.ts`, and returns `redirect('/account')`. The parameter-less load reads and clears it. Revalidation never re-runs a link, and forms post to a clean URL.

### Coverage (new and changed rows)
| Spec item | Change |
|---|---|
| AC4 confirm on another device | `completeRedirect` → `{ confirm }` when the note doesn't match |
| AC15 dialog, labels, with/without data | `LinkConfirmDialog.tsx` on `ConfirmDialog`; loader returns `confirmEmail` and `hasLocalData` |
| AC15 asked-for rules (same address, < 1 h, any tab) | `signInRequest.ts` read/write (localStorage) and its match function |
| AC16 cancel | `cancel-link` intent → `cancelPendingLink()`; guest view, no alert |
| AC17 reload/close | the pending session lives in memory only; nothing in `plainfit-auth` |
| AC18 failures after "Sign in" | `confirm-link` → `AuthFailure` kind; `offline` shown in the dialog, `download-failed` as AC27 |
| AC19 clean address | loader redirect + one-shot outcome |
| Review minor: `toBe('/')` | test fix |
| Review minor: config comment | `supabase/config.jsonc` comment |

### Files (added to the earlier list)
- `src/sync/signInRequest.ts` (new): `noteSignInRequest(email, now)`, `wasRequested(email, now)`, `clearSignInRequest()`. The clock is passed in so tests are deterministic.
- `src/sync/auth.ts`: note the request on send; `verifyEmailLink` through the throwaway client; `pendingLink`, `confirmPendingLink()`, `cancelPendingLink()`; `completeRedirect` returns `'signed-in' | 'cancelled' | { confirm: string } | null`; `signOut` also clears the note.
- `src/sync/client.ts`: `createEphemeralClient()` (lazy import, `persistSession: false`, `autoRefreshToken: false`, `flowType: 'pkce'`, a separate `storageKey`).
- `src/data/syncRepository.ts`: `hasLocalData()`.
- `src/app/accountRoute.ts`: loader redirect + one-shot outcome; `confirmEmail` and `hasLocalData` in `AccountData`; intents `confirm-link` and `cancel-link`.
- `src/screens/account/LinkConfirmDialog.tsx` (new); `src/screens/AccountScreen.tsx` renders it while `confirmEmail` is set.
- `supabase/config.jsonc`: comment only.

### Tests (added)
- `src/sync/signInRequest.test.ts` (unit, table-style, `now` passed): same address at 0 min and 59 min → asked; 60 min and later → not; another address → not; different case → asked; no note → not; corrupt note → not.
- `src/sync/auth.redirect.test.ts`: asked-for link → `setSession` + sync, note cleared; not asked for → `{ confirm }`, no `setSession`, no sync, nothing in `plainfit-auth`; `confirmPendingLink` → `setSession` + sync; with nothing pending → `link-expired`; `cancelPendingLink` → revoke, then confirm fails; send writes the note.
- `src/data/syncRepository.test.ts` (fake-indexeddb): `hasLocalData` false when empty; true with a program, with only a placement result, with only a workout.
- `src/screens/AccountScreen.test.tsx`:
  - the dialog's title, text with and without local data, "Cancel" focused
  - "Sign in" → `/`
  - "Cancel" → guest view, no alert
  - offline in the dialog → alert, dialog stays open
  - AC19: a failed link, then sending an email → check-email step with no alert, and `completeRedirect` called once
  - a failed "Send again" for `send-failed` (review gap)
  - the link → `/` assertion uses `toBe('/')`

### Risks
- `setSession` with a session from another client instance is supported (it's what SSR hand-off uses). It is checked first against the local stack.
- The throwaway client's revoke uses that session's refresh token. If revoking fails online, the session simply expires. It never reaches the device.
- The note uses client time (`Date.now()` in the sync layer, passed into the pure match). A wrong clock only changes whether the dialog shows, never which account is used.
