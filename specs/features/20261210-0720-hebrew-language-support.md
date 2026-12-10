# Hebrew language support

<!-- Amended 2026-12-10 after QA: AC9 allows the Y/T/W/V shape letters; AC5 notes Home's second button. -->

## Summary
PlainFit becomes available in Hebrew as well as English. All app text is translated, including the exercise catalog (exercise names, cues, program names and descriptions, day names). In Hebrew the layout runs right to left. A language button on Home and on the onboarding intro switches between the two languages in one tap. A first run follows the device's language. The choice is saved on the device and syncs to signed-in devices.

## User stories
- As a guest who reads Hebrew, I want the app to open in Hebrew when my phone is set to Hebrew, so that I can do the placement test without switching anything.
- As a guest, I want to tap a language button on Home and see every screen in the other language right away, so that I can use the language I'm comfortable with.
- As a guest, I want exercise names, cues, units and dates in Hebrew, so that I don't meet English text in the middle of a set.
- As a signed-in user, I want my language choice to follow me to my other devices, so that I only set it once.
- As a guest, I want workouts I logged in English to appear in Hebrew in History after I switch, so that my past results don't stay in the old language.
- Edge case (first run, English device): as a new guest whose browser prefers English, I want the app in English, with the Hebrew option visible on the first screen.
- Edge case (offline): as a guest or signed-in user with no connection, I want switching language to work and stay switched after a reload, and to sync once I'm back online.
- Edge case (mid-workout): as a user in the middle of a workout, I want my language to stay as it is, so that I'm never thrown into the other language mid-set.

## Acceptance criteria

### Default language
- **AC1** A fresh install (empty storage) whose browser's first preferred language is Hebrew (`he` or `he-IL`; also `iw`) opens in Hebrew.
- **AC2** A fresh install whose browser's first preferred language is anything else (for example `en-US`, `fr`, `ar`) opens in English.
- **AC3** Once the user has tapped the language button, that choice is used on every later load, whatever the browser language is.
- **AC4** An existing user from before this feature who never chose a language follows rules AC1–AC2 too. The app stores no language for them until they choose one.

### The language button
- **AC5** The language button is shown on Home (`/`) and on the onboarding intro (`/onboarding`) and nowhere else. It is not in the workout player, rest screen, summary, placement test steps, History, Exercises or Account. Home therefore has two buttons, "Start workout" (or "Resume workout") and the language button. This replaces the onboarding spec's check that "Start workout" is Home's only button.
- **AC6** In English the button reads "עברית"; in Hebrew it reads "English" (see the UI contract). One tap switches the whole app to the other language at once, with no reload, and keeps the user on the same screen. A second tap switches back.
- **AC7** After switching and reloading, the app opens in the chosen language. This works offline as well.
- **AC8** The button has a visible focus ring, meets the minimum tap size, and is reachable with the keyboard.

### What is translated
- **AC9** In Hebrew, every user-visible string is in Hebrew: headings, buttons, links, labels, accessible names (for example "Back", "Decrease", "Increase", "Pause demo", "How to do <exercise>", timer labels), messages, alerts, empty states, dialogs, the error page and the "Couldn't load your data on this device" state. The only Latin-script text left on any screen is: "PlainFit", the language button's "English", the user's email address, the Google button's brand name "Google", and the shape letters of two catalog texts: Y, T and W in the Prone Y-T-W exercise (name "Y-T-W בשכיבה" and its cues) and V in the pike push-up cue ("בצורת V הפוכה"). Each letter names the shape the body makes, which a Hebrew letter can't.
- **AC10** Catalog content is shown in the chosen language: all 37 exercise names and their cues, the 3 program names and descriptions, and the 6 day names. This applies wherever they appear: Home's next workout, the workout player, rest's "Up next", the summary and its level-change cards, History lines and detail, the progress chart's chain labels, the placement test steps and results, the retest result, and the Exercises screen.
- **AC11** Translation is applied when text is shown, never stored. A workout logged in English shows in Hebrew in History (title, exercise names, units) after switching, and the other way round. Raw results (reps, seconds, ratings, levels) are unchanged.
- **AC12** Units and numbers in Hebrew: "12 reps" → "12 חזרות", "30 s" → "30 שנ׳", "12 reps each side" → "12 חזרות לכל צד", "20 s each side" → "20 שנ׳ לכל צד". Digits stay Western (0–9).
- **AC13** Workout dates in History use Hebrew month names in Hebrew: a workout on 1 Dec of the current year shows "1 בדצמ׳"; on 30 Dec 2025 (another year) it shows "30 בדצמ׳ 2025". English dates are unchanged ("Dec 1", "Dec 30, 2025").
- **AC14** Plurals and counts read correctly in both languages. For example, the retest prompt's 1, 2 and 3-test versions, the streak ("3-week streak" / "רצף של 3 שבועות") and "2 of 3 this week" / "2 מתוך 3 השבוע".
- **AC15** Hebrew copy speaks to the user in the masculine singular, the common app convention (for example "התחל אימון"). It follows the tone rules in the design brief: short, plain, sentence-level, and pain copy that is direct and caring.
- **AC16** The sign-in email stays English in both languages (out of scope). The rest of the Account screen is translated.

### Direction and layout
- **AC17** In Hebrew the document is `lang="he"` and `dir="rtl"`; in English it is `lang="en"` and `dir="ltr"`. Switching updates both at once.
- **AC18** In Hebrew the layout mirrors. Text is right-aligned, the "Back" control is top-right with its arrow pointing right (→), thumbnails sit to the right of exercise names, and the Stepper's "Decrease" and "Increase" buttons swap sides. The bottom actions stay pinned and full width.
- **AC19** Exercise drawings (thumbnails and demos) are not mirrored. The progress chart's time axis keeps running from oldest on the left to newest on the right.
- **AC20** Mixed text stays readable in Hebrew. Numbers with units, "PlainFit" and email addresses inside Hebrew sentences appear in the right order (for example, "שלחנו קישור התחברות אל a@b.co." shows the address whole and not reversed).

### Persistence and sync
- **AC21** A guest's choice persists on the device through reloads and app restarts, offline included.
- **AC22** A signed-in user's choice syncs like the other synced settings: about 2 s after the change when online, or once back online if the change was made offline. Another signed-in device picks it up on start, return to the foreground, or reconnect, and its open screen switches language. **Later change wins**: if device A picks Hebrew at 10:00 and device B picks English at 10:05, both devices end in English.
- **AC23** First sign-in: if the account already has a language and the device has an explicit choice, the later of the two wins (AC22's rule). If only one of them has a value, that value applies to both. If neither has one, nothing is stored and each device follows AC1–AC2.
- **AC24** A language change that arrives from another device while a workout is in progress is held until the workout ends or is ended. The player doesn't switch language mid-workout (see "Edge case (mid-workout)").
- **AC25** Sign-out and account deletion keep the current language on the device, as they keep the sound setting. The onboarding intro that opens afterwards is in that language.
- **AC26** User A's language never reaches user B. After A signs out and B signs in on the same device, B's account language applies if B has one, otherwise the device's language.
- **AC27** If saving the choice on the device fails, the app still switches for the current session and shows "Couldn't save your language on this device." / "לא הצלחנו לשמור את השפה במכשיר הזה." (`role="alert"`) near the button. After a reload, the app opens in the previous language.

### Other
- **AC28** Nothing else changes: progression, placement, program assignment, exercise types, streaks and sync of other data behave exactly as before in both languages.
- **AC29** The installed app's name stays "PlainFit" in both languages.

## UI contract

### Routes
No new routes. The language button appears on:
| Route | Guest | Signed-in user | Offline |
|---|---|---|---|
| `/` (Home) | shown | shown | shown, works |
| `/onboarding` (intro) | shown | shown | shown, works |

Every other route is translated but has no button.

### The language button
- A `button` with a globe icon (decorative, hidden from assistive technology) followed by the name of the other language, written in that language:
  - In English: accessible name **"עברית"** (the text carries `lang="he"`).
  - In Hebrew: accessible name **"English"** (the text carries `lang="en"`).
- Placement: top corner of the screen, away from the bottom actions. In English it's the top right; in Hebrew, mirrored, it's the top left.
- Save failure alert (AC27): "Couldn't save your language on this device." / "לא הצלחנו לשמור את השפה במכשיר הזה."

### Exact Hebrew strings E2E tests assert
All other Hebrew copy must exist (AC9). Its exact wording is set in the plan, which holds the full string table for review.

| English (current code) | Hebrew |
|---|---|
| Start workout | התחל אימון |
| Resume workout | המשך אימון |
| History | היסטוריה |
| Exercises | תרגילים |
| Account | חשבון |
| Last workout | האימון האחרון |
| No workouts yet. Start your first one. | אין עדיין אימונים. התחל את הראשון. |
| Next workout exercises (list's accessible name) | התרגילים באימון הבא |
| New (tag) | חדש |
| Bodyweight workouts at home. | אימוני משקל גוף בבית. |
| Start placement test | התחל מבחן התאמה |
| Choose exercise types | בחר סוגי תרגילים |
| Already have an account? Sign in | כבר יש לך חשבון? התחבר |
| Back | חזרה |
| Log set | רשום סט |
| Sound | צליל |
| Too hard / pain | קשה מדי / כאב |
| Easy / Good / Hard | קל / טוב / קשה |
| Decrease / Increase | הפחת / הוסף |
| Time left / Time held | זמן שנותר / זמן החזקה |
| reps / s / each side | חזרות / שנ׳ / לכל צד |
| Wall Push-up | שכיבת סמיכה על הקיר |
| Push-up | שכיבת סמיכה |
| Bodyweight Squat | סקוואט במשקל גוף |
| Beginner Full Body | גוף מלא למתחילים |

### Key states
- **English (default for a non-Hebrew browser):** `html[lang=en][dir=ltr]`, button "עברית".
- **Hebrew:** `html[lang=he][dir=rtl]`, button "English", every screen in Hebrew.
- **Save failure:** the alert above. The UI stays in the new language until reload.
- **Offline:** switching works. There is no extra indicator.

### Assumed test data
- **Default-language tests:** a fresh browser context with an empty IndexedDB and localStorage, its locale set to `he-IL` (AC1) or `en-US` (AC2). Guest, online.
- **Switching and translation tests:** a guest who finished onboarding in English with all three tests (push-ups 10, squats 30, plank 45 → Intermediate). The next workout is Day A. One workout was logged in English two days earlier (dates via Playwright's clock).
- **Date test:** workouts ended on 1 Dec of the clock's current year and on 30 Dec 2025.
- **Sync tests:** two browser contexts signed in to the same account against the local Supabase (as in `e2e/auth-sync.spec.ts`). Device A switches to Hebrew, device B reloads. For the conflict, A switches at clock time T and B at T+5 min.
- **Offline test:** `context.setOffline(true)` before switching, then reload.
- **Mid-workout test:** device B has a workout in progress when A's change arrives.
- No `data-testid` is needed: the button is found by role and name, and direction by the `html` attributes.

## Out of scope
- Languages other than English and Hebrew, and a language menu.
- A Hebrew sign-in email, and translating Google's consent screen.
- A Hebrew app name or translated manifest/store description. The page `<meta name="description">` stays English.
- Feminine or neutral Hebrew forms, and a gender setting.
- Mirroring exercise drawings or the progress chart's time axis.
- Hebrew numerals or a Hebrew calendar.
- Translating error details from Supabase or the browser (the app never shows them anyway).
- Changing the language from the workout player or any screen other than Home and the onboarding intro.

## Open questions
1. **Catalog translations need a native review.** I'll draft the Hebrew names and cues for all 37 exercises, 3 programs and 6 days in the plan. *Default:* you review that table before implementation, and the drafts ship as written if you don't change them.
2. **Hebrew strings beyond the table above** (all other screens) are drafted in the plan. *Default:* the plan lists every string side by side for your review.
3. **The language button's look** (the globe with the other language's name vs. a short "He"/"En" code). *Default:* the globe plus the full name ("עברית" / "English"). A short code is harder to read and less clear to a screen reader.
4. **When a language change arrives from another device mid-workout** (AC24). *Default:* hold it until the workout ends. The alternative is to switch at the next set screen.
5. **The progress chart axis in Hebrew** (AC19). *Default:* keep time running left to right, as most Hebrew fitness and finance charts do.
6. **The page's `<meta name="description">`** stays English. *Default:* yes, because it's static and only seen by search engines and install prompts.
