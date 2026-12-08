# Email sign-in with a link only

## Summary
Email sign-in sends one email with a sign-in link and no code. The app no longer asks for a 6-digit code. Today the screen asks for a code that the live email doesn't contain, so email sign-in looks broken. The link now signs in whichever browser or device opens it, so asking on one device and opening the email on another works. This changes AC5–AC8 of `specs/features/20261206-1433-auth-and-sync.md`. Every other rule in that spec stays as it is.

## User stories
- As a guest, I want to type my email and get a sign-in link, so that I can sign in without a password or a code.
- As a guest, I want to open the link on any device, even one that didn't ask for it, so that I can sign in when I read my email on another device.
- As a guest who is sent someone else's sign-in link, I want to be asked before it signs me in, so that my workouts never end up in a stranger's account.
- As a guest who asked twice, I want only the newest link to work, so that an old email can't sign anyone in.
- As a guest who opens an old or used link, I want a clear message and a way to send a new email, so that I'm not stuck.
- As a guest who is offline, I want to be told I need a connection, so that I know why nothing was sent.
- As a signed-in user who opens a sign-in link, I want my current account kept, so that a stray link never replaces my data.
- As a guest with a workout in progress, I want the link to wait until my workout is done, so that signing in doesn't disrupt it.

## Acceptance criteria
- **AC1** **Sending.** On `/account` as a guest, tapping "Email me a sign-in link" with a value that isn't an email address (empty, `abc`, `a@`) sends nothing. It shows "Enter a valid email address." (`role="alert"`) and keeps the value. With `a@example.test` it sends exactly one email to that address and switches to the check-email step:
  - "We sent a sign-in link to a@example.test."
  - "Open the link to sign in. It works once, for 1 hour."
  - the buttons "Send again" and "Use a different email"

  The step has no code field and no "Sign in" button. "Use a different email" returns to the form with `a@example.test` still in the "Email" field.
- **AC2** **The email.** The email has a sign-in link and no code: no 6-digit number appears anywhere in it. It says the link works once, for 1 hour, and that someone who didn't ask to sign in can ignore it. A new address (first sign-in) and an existing account get the same kind of email.
- **AC3** **Link on the same device.** Opening the link in the browser that asked for it signs the user in, runs the first sync (auth spec AC12–AC15) and opens `/`.
- **AC4** **Link on another device.** Device A asks for a link for `a@example.test`. Device B, a fresh browser context that never visited `/account`, opens the link. Device B shows the confirmation (AC15). After "Sign in", device B is signed in as `a@example.test`, runs the first sync and opens `/`. If device B has guest data, it merges as in auth spec AC15. Device A stays on the check-email step and isn't signed in. Reloading device A shows `/account` with the guest view.
- **AC5** **Installed app.** The link opens wherever the phone opens links (usually the browser) and signs in there. It doesn't sign in an installed app with separate storage. Auth spec AC7's note about the browser behind the app no longer applies.
- **AC6** **Send again.** "Send again" sends a new email and stays on the check-email step. After that, the link in the earlier email shows "This sign-in link has expired or was already used. Send a new email." and doesn't sign in. The newest link signs in.
- **AC7** **Expired or used link.** A link opened more than 1 hour after it was sent, or opened a second time after it signed in, shows "This sign-in link has expired or was already used. Send a new email." (`role="alert"`) on `/account` with the guest view, and doesn't sign in.
- **AC8** **Send failures.** If sending fails, the user sees "Couldn't send the email. Try again." If too many emails were sent, the user sees "Too many emails. Wait a few minutes and try again." Both use `role="alert"`. The user stays on the step they were on (the form after "Email me a sign-in link", the check-email step after "Send again") and the address is kept. A server error (5xx) shows "Couldn't send the email. Try again.", not the offline message.
- **AC9** **Offline.** With no network, "Email me a sign-in link", "Send again" and "Continue with Google" send nothing. They only show "You're offline. Connect to the internet to sign in." (`role="alert"`), and the typed address is kept.
- **AC10** **Already signed in.** A sign-in link opened in a browser that is already signed in (as the same or another account) is ignored. `/account` shows the signed-in view of the current account, and its data is unchanged.
- **AC11** **Workout in progress.** A sign-in link opened in a browser with a workout in progress doesn't sign in. `/account` shows "Finish or end your workout first. Then you can sign in." and "Resume workout" (auth spec AC9).
- **AC12** **Removed messages.** None of these appear anywhere in the app: "6-digit code", "We sent a sign-in link and a 6-digit code to", "Open the link on this device, or enter the code here.", "That code didn't work. Check it, or send a new email.", "Open the link on the device where you asked for it, or enter the code from the email there."
- **AC13** **After sign-in.** A user signed in by link stays signed in after a reload, a new tab and going offline (auth spec AC11), and syncs like any signed-in user. The same email reaches the same account as Google (auth spec AC10).
- **AC15** **Confirmation for a link this browser didn't ask for.** A link opened in a browser that didn't ask for a link to that address in the last hour shows a dialog. The dialog has the title "Sign in as a@example.test?" and the text "This sign-in link wasn't requested on this device. Continue only if you asked for it." If the device has local data (a saved program, placement test or workout), the dialog adds "Your workouts on this device will be added to this account." It has "Cancel" (focused) and "Sign in". "Sign in" signs in, runs the first sync and opens `/`. Nothing is uploaded or merged, and the device isn't signed in, until "Sign in" is tapped.
  - "This browser asked" means: in this browser (any tab), "Email me a sign-in link" or "Send again" was used for that same address less than 1 hour before. A request for a different address doesn't count.
  - Same-browser example: device A asks for `a@example.test` and opens the link in a new tab of the same browser → no dialog, signs in directly (AC3).
  - Wrong-address example: device A asks for `b@example.test`, then opens a link for `a@example.test` → the dialog shows.
- **AC16** **Cancel.** "Cancel" or Escape closes the dialog and leaves the device a guest on `/account`'s guest view with no message. Local data is unchanged, nothing is uploaded, and a reload still shows the guest view. The link is spent: opening it again shows AC7's message.
- **AC17** **Leaving the dialog.** Reloading or closing the page while the dialog is open leaves the device a guest with its data unchanged, as after "Cancel". The link is spent.
- **AC18** **Sign-in fails after "Sign in".** If the first sync fails after "Sign in", auth spec AC27 applies: "Couldn't get your workouts from your account. Try again." If the device went offline while the dialog was open, "Sign in" shows "You're offline. Connect to the internet to sign in." in the dialog (`role="alert"`) and stays open.
- **AC19** **Clean address after a link.** After `/account` handles a link (success, failure, or the dialog), the address is `/account` with no link parameters. Example: a used link shows AC7's message. Tapping "Email me a sign-in link" with `a@example.test` then shows the check-email step with no alert, and the old link isn't checked again.
- **AC14** **No raw errors.** No email-link failure shows a raw or technical message. Any link failure other than AC7's (for example a damaged link) shows "This sign-in link has expired or was already used. Send a new email."

## UI contract

### Routes
| Route | Guest | Signed-in user | Offline |
|---|---|---|---|
| `/account` | form, then the check-email step after sending | signed-in view; a sign-in link is ignored (AC10) | form and step shown; send actions show the offline alert (AC9) |

The email link opens `/account`, which finishes the sign-in or shows the AC7 message, then opens `/`. No new routes.

### Labels (exact)
- Form (unchanged): heading "Account" (`h1`); link "Back"; text "Sign in to back up your workouts and use them on your other devices. PlainFit works without an account."; button "Continue with Google"; field "Email"; button "Email me a sign-in link".
- Check-email step (replaces the code step): "We sent a sign-in link to <email>."; "Open the link to sign in. It works once, for 1 hour."; button "Send again"; button "Use a different email".
- Alerts (`role="alert"`):
  - "Enter a valid email address."
  - "Couldn't send the email. Try again."
  - "Too many emails. Wait a few minutes and try again."
  - "This sign-in link has expired or was already used. Send a new email."
  - "You're offline. Connect to the internet to sign in."
- Link confirmation dialog (AC15): title "Sign in as <email>?"; text "This sign-in link wasn't requested on this device. Continue only if you asked for it."; with local data also "Your workouts on this device will be added to this account."; buttons "Cancel" (focused) and "Sign in". The dialog has role `dialog`.
- Removed: the "6-digit code" field, the check-email step's "Sign in" button, and the AC12 messages.

### Key states
- **Empty:** the guest form.
- **Success:** the check-email step after sending; `/` after the link signs in.
- **Confirm:** the AC15 dialog, for a link this browser didn't ask for.
- **Error:** the alerts above, with the address kept.
- **Offline:** AC9.
- **Blocked:** workout in progress (AC11).

### Assumed test data
- Local Supabase (`npm run db:start`) with migrations applied. A build with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` pointing at it. Fresh email addresses for each test.
- Tests read the email and its link from the local Supabase mail catcher. AC2 checks that the email body has no 6-digit number.
- Devices are separate browser contexts, each fresh (empty IndexedDB, no session). AC4's device B never opened `/account`. For the merge case, device B onboards as P2 through the UI first.
- Playwright's clock in UTC, starting Dec 1 2026 as in earlier specs. AC7's expiry is checked by moving the server-side time or using a link older than 1 hour. If the local stack can't fake this, check expiry below E2E and use a used link (AC7's second case) in E2E.
- Send failures are forced by failing the request to the local Supabase. Offline uses `context.setOffline(true)` after the first load.
- Workout in progress: onboard as P1, start Workout A, then open the link.
- AC15–AC17: device B is a separate browser context. For "with local data", device B onboards as P1 first. AC15's same-browser case opens the link in a new page of device A's context.

### `data-testid`
None.

## Out of scope
- "Continue with Google". The current "provider is not enabled" error comes from the hosted Supabase settings and is fixed outside this spec. Google's behavior stays as in auth spec AC4.
- Signing in the device that asked when the link is opened elsewhere (AC4: device A stays a guest). No polling and no live updates.
- Codes, passwords, other providers, email change, merging two accounts.
- Setting up the production email (custom SMTP, sender address, hosted templates, redirect URLs). It stays a manual step (architecture known limitations), but production must send AC2's email.
- Everything else in the auth spec: sync, sign-out, delete account and conflicts.

## Open questions
1. **iPhone home-screen app.** On iOS an installed app doesn't share storage with Safari. A link from Mail opens in Safari and signs in there, not in the app (AC5), and with no code the app has no other email path. Suggested default: accept this for now and record it as a known limitation in the flow doc. Google sign-in is the in-app way to sign in.
2. **Email subject.** Not specified today. Suggested default: "Your PlainFit sign-in link".
4. **Dialog when the device has no data.** The dialog also shows on an empty device, because it would otherwise silently use a stranger's account from then on. Suggested default: keep it (AC15).
3. **Primary button on the check-email step.** The step has no primary action now that "Sign in" is gone. Suggested default: keep both buttons secondary. Nothing on this step needs emphasis.
