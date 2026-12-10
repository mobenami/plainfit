# Plan: Hebrew language support

Spec: `specs/features/20261210-0720-hebrew-language-support.md`

## Approach

There is no i18n library. A small, typed module in a new folder, `src/i18n/`, does the job:

- **Messages.** `en.ts` is the source; its type is `Messages`. `he.ts` must satisfy the same type, so a missing Hebrew string fails the typecheck. Strings with values are functions (`streak: (weeks) => ...`), so plurals and word order are each language's own business (AC14). Every hardcoded English string in screens, components and `src/screens/*/messages.ts`/`types.ts` moves into it.
- **Catalog translations.** `src/i18n/catalog/he.ts` holds the Hebrew names and cues of the 37 exercises, the names and descriptions of the 3 programs, and the 6 day names, keyed by slug. `catalogFor(language)` returns the bundled `Catalog` with those fields replaced. It is memoized, and `catalogFor('en')` is the bundled object itself. Everything that already takes a `catalog` (domain functions, the `exerciseBySlug`/`exerciseAt` helpers) gets the localized catalog wherever it produces display text. Logic (progression, placement) keeps using the plain catalog.
  - **Tradeoff and deviation, for review:** CLAUDE.md says catalog data comes from the seed. The translations live in the client instead, not in new `name_he`/`cues_he` seed columns. They are display copy only: the server never shows a name, and a catalog migration plus generator changes would add data nobody reads. This follows the precedent of the exercise illustrations ("UI drawing data, not catalog data", one entry per slug, kept in step by a unit test). A unit test fails if any slug, program or day lacks a translation, or if the translations name one that doesn't exist.
- **Text formats in the domain.** The domain's English formatters (`formatUnit`, `formatAmount`, `formatSummaryLines`, `workoutLabel`, `dayLabel`, `dayExercises`' label, `formatWorkoutDate`, `progressSeries`' date and best set) take a `TextFormats` parameter: an interface defined in `src/domain/textFormats.ts`, implemented per language in `src/i18n/formats.ts`. The domain stays pure, and its Hebrew copy stays in `src/i18n/`. The exercise-type labels leave `domain/exerciseTypes.ts` (ids only) for the messages.
- **The displayed language.** A tiny store with no React, `src/i18n/languageStore.ts`, holds it: `getLanguage`, `subscribe`, and `setDisplayedLanguage`, which also sets `<html lang dir>` (AC17). Screens read it through `useLanguage` / `useT` / `useCatalog` (`useSyncExternalStore`), so they re-render at once. Route loaders read `getLanguage()` for the strings they build (program name, next workout, last workout lines, history), and `App` calls `router.revalidate()` when the language changes (AC6).
  - **Tradeoff:** loaders depend on a module-level value. The alternative, loaders returning slugs and every screen formatting them, would rewrite every loader and its tests. Revalidation is local and instant.
- **Storage: two records, so the language survives sign-out and a remote change can be held.**
  - `settings` row `language` (device-only, never synced, kept by sign-out like `sound`): the language the device shows. It is read at boot, before the first render.
  - A new synced Dexie table `userLanguage` (one row, key `language`, `{ key, language }`), mirrored by a new Supabase table `user_languages` (one row per user). This is the user's choice, synced exactly like the exercise-type selection: one row, later change wins, tombstones ignored, cleared on sign-out.
  - **Switch order (AC6, AC27):** `chooseLanguage` sets the store **first** (the screen switches at once), **then** saves both records in one transaction. If the save fails, the store keeps the new language for this session and the button shows the alert.
  - A pull writes only `userLanguage`. Then `applyAccountLanguage()` (in `src/i18n/initLanguage.ts`) calls the repository's `adoptAccountLanguage()`. That function first reads `userLanguage`, `settings.language` and whether a workout is active, outside any write. It acts **only when** a `userLanguage` row exists, its language **differs from `settings.language`**, and no workout is active (AC24). Only then does it open a short read-write transaction (re-checking inside it) to write `settings.language`. The caller then sets the store.
    - **After a failed save,** `userLanguage` and `settings` both still hold the old language. They match, so adoption does nothing, and the session language set by the tap isn't reverted on the next navigation (AC27).
  - It runs at boot, after each pull that changed data (`changed` sync event), and after each **completed** navigation (`router.subscribe`, filtered to `state.navigation.state === 'idle'` with a changed `location.key`). So ending a workout (navigating to the summary) applies a held change, and it never queues behind the player's writes mid-submission.
  - The first sign-in needs no special case. The guest's `userLanguage` row is in the outbox, and the engine's `localWins` keeps the later of the two (AC23). Unlike the program and selection, it is **not** dropped when the account has a program.
- **Boot.** `main.tsx` awaits `initLanguage()` after `prepareSync()`. It reads `settings.language`, else `defaultLanguage(navigator.languages)`, and falls back to the default if IndexedDB can't open, so the "Couldn't load your data" state is translated too (AC9).
- **Right to left.** CSS Modules switch physical properties (`left`/`right`, `margin-left`, `text-align: left`) to logical ones (`inset-inline-start`, `margin-inline-start`, `text-align: start`), so `dir="rtl"` mirrors the layout (AC18). The progress chart's SVG and the exercise figures get `direction: ltr` (AC19). Only email addresses are wrapped in `<bdi>`, because they're the only embedded Latin text whose punctuation can reorder (AC20). "PlainFit" is a plain word and renders correctly without it.
- **Day codes.** "Workout A" contains a Latin letter, which AC9 forbids. In Hebrew, day codes show as Hebrew letters: A → "א׳", B → "ב׳" ("אימון א׳: דחיקה, רגליים ואגן"). Stored data keeps `A`/`B`. The same map is used everywhere a day code is shown, including the rotation line in `ProgramDays` ("You alternate the two workouts: A, B, A…" → "האימונים מתחלפים: א׳, ב׳, א׳ בשבוע אחד, ואז ב׳, א׳, ב׳ בשבוע הבא."), which `he.ts` builds from `formats.dayCode`.
- **Retest test list.** `retestTestsText` in `domain/exerciseTypes.ts` builds an English list ("push-ups, squats in 60 seconds and a plank hold"). It moves to `TextFormats.testList(steps)`. The domain keeps `orderSteps`, and `formatsFor` joins each language's phrases with its own conjunction: in Hebrew "שכיבות סמיכה, סקוואטים ב־60 שניות והחזקת פלאנק" (the "ו" is prefixed to the last item, with no comma before it).

### Needs a decision (spec conflicts)
1. **AC9 and exercise names made of letters.** "Prone Y-T-W" and the cue for Pike Push-up ("inverted V") describe shapes by Latin letters, and Hebrew fitness usage keeps them as "Y-T-W" and "V". **Proposal:** allow the letters Y, T, W and V in those two catalog entries. That adds them to AC9's exceptions, so the spec needs a one-line update via `/product`. The drafts below assume this.
2. **The spec's open question 2** promised every UI string side by side in this plan. There are roughly 250 strings across about 45 files, and many are template functions. **Proposal:** this plan fixes the glossary, the asserted strings (from the spec) and the full catalog table; the complete UI copy is `src/i18n/he.ts` beside `en.ts`, reviewed in the diff before commit. If you want the full table here first, say so and I'll add it before implementing.

## Coverage

| Criterion | Change |
|---|---|
| AC1, AC2 | `src/i18n/language.ts` `defaultLanguage(navigator.languages)`: first entry `he`, `he-*` or `iw` → `he`, else `en`. Used by `initLanguage()`. |
| AC3, AC21 | `languageRepository.saveLanguage` writes `settings.language`; `initLanguage` prefers it over the browser. |
| AC4 | Nothing is written until a tap; the Dexie v5 upgrade adds an empty table. |
| AC5 | `LanguageButton` is rendered only in `HomeScreen` and `OnboardingIntroScreen`. |
| AC6 | `chooseLanguage` calls `setDisplayedLanguage` first (screens re-render via `useSyncExternalStore`; `App` revalidates loaders), then saves. There is no navigation. |
| AC7 | Persisted in IndexedDB, read at boot; IndexedDB works offline. |
| AC8 | `LanguageButton` is a native `button` with the global focus ring and `min-block-size: var(--tap-target-min)`. |
| AC9 | All copy is moved to `en.ts`/`he.ts`, including accessible names (`ScreenHeader`, `Stepper`, `ExerciseDemo`, `Timer` labels, `RestStep` "Add 15 seconds", `CuesToggle`), `RouteError`, the load-error state, `account/messages.ts`, the retest intro's test list (`TextFormats.testList`) and the rotation line's day letters. A unit test scans every Hebrew message and catalog string for Latin letters outside the allowed list. |
| AC10 | `catalogFor(language)` is used by loaders, `useCatalog()` by screens (`SetStep`, `RestStep` up next, `LevelChangeCard`, `ProgramDays`, `ExerciseDemo`, placement steps' cues, `RetestResultScreen`, `PlacementResultScreen`), and exercise-type labels by `ExerciseTypesScreen`. |
| AC11 | Names come from slugs at display time (stored rows keep slugs); a language change revalidates loaders. |
| AC12 | `formatsFor('he').unit`: חזרות / שנ׳ / לכל צד; digits are untouched. |
| AC13 | `formatsFor(lang).workoutDate` uses `Intl.DateTimeFormat('he-IL' \| 'en-US', { month: 'short', day: 'numeric', year? })`. |
| AC14 | Message functions: `streak(weeks)`, `thisWeek(done, perWeek)`, `retestPrompt(count)` with each language's own forms. |
| AC15 | Masculine singular throughout `he.ts`, following the glossary below. |
| AC16 | The email templates are untouched; the `/account` screen copy is translated. |
| AC17 | `setDisplayedLanguage` sets `document.documentElement.lang` and `.dir`. |
| AC18 | Logical CSS properties in every module that uses physical ones; `ScreenHeader` shows "→" in RTL; flex rows mirror by themselves. |
| AC19 | `ProgressChart` and `ExerciseFigure` roots get `direction: ltr` in CSS. |
| AC20 | `<bdi>` around the email in `CheckEmailStep`, `SignedInView` and `LinkConfirmDialog`. |
| AC22 | `userLanguage` is in `SYNCED_TABLES`; `rowMapping` maps it to `user_languages`; one-row collapse and later-wins in `syncRepository`; the server's `skip_stale_update` trigger. `adoptAccountLanguage` on the `changed` event. |
| AC23 | Guest rows are queued in the outbox and `localWins` decides. No drop in the first-sync merge. |
| AC24 | `adoptAccountLanguage` does nothing while a `workoutSessions` row has `status = 'active'`. `applyAccountLanguage` runs again after every completed navigation (so after "Finish workout" or "End workout"), on `changed` events and at boot (`useLanguageWiring`, `useSyncEvents`, `initLanguage`). |
| AC25 | `clearAccountData` clears `userLanguage` (it's in `SYNCED_TABLES`) and keeps `settings`. |
| AC26 | Covered by AC25 plus a pull of B's row (if any) adopted on the first sync. With no row, the device keeps `settings.language`. |
| AC27 | `chooseLanguage` returns `'save-failed'` if the transaction throws. `LanguageButton` shows the alert with `role="alert"`; the store keeps the new language for the session only. |
| AC28 | No change to progression, placement or sync of other tables. The full existing unit suite stays green. |
| AC29 | The manifest and `<title>` are untouched. |
| UI: button names "עברית" / "English" with `lang` | `LanguageButton` renders `t.language.switchTo` (`he.ts` → "English", `en.ts` → "עברית") in a `span lang=...`, plus an inline globe SVG with `aria-hidden`. |
| UI: placement top corner | `LanguageButton` sits in a header row at the top of Home and the intro, aligned to `end` (mirrors in RTL). |
| UI: save-failure alert text | `messages.language.saveFailed` in both languages, verbatim from the spec. |
| UI: exact Hebrew strings table | All of them are in `he.ts`/`catalog/he.ts` verbatim; see the asserted strings and the catalog table below. |
| UI: key states (html attrs) | `setDisplayedLanguage`. |
| UI: no `data-testid` | None added. |

## Glossary (Hebrew, masculine singular)

workout אימון · set סט · rep חזרה / חזרות · seconds שנ׳ · each side לכל צד · rest מנוחה · level רמה · variant גרסה · program תוכנית · placement test מבחן התאמה · retest מבחן חוזר · streak רצף · deload week שבוע הקלה · cues דגשים · finisher תרגיל סיום · history היסטוריה · exercises תרגילים · account חשבון · sign in התחבר · sign out התנתק · sync סנכרון · Too hard / pain קשה מדי / כאב · Easy / Good / Hard קל / טוב / קשה · Back חזרה · Cancel ביטול · Try again נסה שוב · Save שמור · Done סיום.

Asserted strings: verbatim from the spec's table. Examples of composed strings: "Workout A: Push, legs and hips" → "אימון א׳: דחיקה, רגליים ואגן"; "2 of 3 this week" → "2 מתוך 3 השבוע"; "3-week streak · " → "רצף של 3 שבועות · " (1 week: "רצף של שבוע · "); "Level up: Knee Push-up → Push-up" → "עלית רמה: שכיבת סמיכה על הברכיים ← שכיבת סמיכה" (the arrow points left in RTL); "Next time: Incline Push-up" → "בפעם הבאה: שכיבת סמיכה בשיפוע".

## Catalog translations (draft for review)

### Exercise types
Push דחיקה · Shoulders כתפיים · Squat סקוואט · Hips אגן · Calves שוקיים · Pull משיכה · Plank פלאנק · Front core ליבה קדמית · Side plank פלאנק צד · Finishers תרגילי סיום

### Programs
| slug | Name | Description |
|---|---|---|
| beginner_3x | גוף מלא למתחילים | 2 סטים, חזרות מתונות, 60 שנ׳ מנוחה. בונים הרגל ולומדים את התנועות. |
| intermediate_3x | גוף מלא לבינוניים | 3 סטים, 8–12 חזרות, 75–90 שנ׳ מנוחה, ועוד תרגיל סיום קצר. |
| advanced_3x | גוף מלא למתקדמים | 3–4 סטים של גרסאות קשות, 90–120 שנ׳ מנוחה, תרגיל סיום לכושר. |

### Days
Push, legs and hips → דחיקה, רגליים ואגן · Push, legs and core → דחיקה, רגליים וליבה · Shoulders, legs and core → כתפיים, רגליים וליבה

### Exercises
| slug | Name | Cues |
|---|---|---|
| wall_push_up | שכיבת סמיכה על הקיר | ידיים על הקיר בגובה הכתפיים, גוף ישר, חזה אל הקיר. |
| incline_push_up | שכיבת סמיכה בשיפוע | ידיים על שולחן יציב או על השיש. הורד את החזה עד הקצה. |
| knee_push_up | שכיבת סמיכה על הברכיים | קו ישר מהברכיים עד הראש. מרפקים בזווית של כ־45 מעלות. |
| push_up | שכיבת סמיכה | גוף נוקשה, חזה עד גובה אגרוף מהרצפה, יישור ידיים מלא. |
| decline_push_up | שכיבת סמיכה ברגליים מוגבהות | רגליים על כיסא או ספה. אל תיתן לאגן לשקוע. |
| diamond_push_up | שכיבת סמיכה יהלום | ידיים צמודות מתחת לחזה, מרפקים קרובים לגוף. |
| archer_push_up | שכיבת סמיכה קשת | ידיים רחבות, העבר את המשקל ליד אחת, היד השנייה ישרה. |
| pike_push_up | שכיבת סמיכה פייק | אגן גבוה, גוף בצורת V הפוכה. הורד את הראש לכיוון הרצפה בין הידיים. |
| elevated_pike_push_up | שכיבת סמיכה פייק מוגבהת | רגליים על כיסא, אגן מעל הכתפיים. ירידה מבוקרת. |
| chair_assisted_squat | סקוואט בעזרת כיסא | שב לאחור עד שתיגע בכיסא, וקום בלי עזרת הידיים אם אפשר. |
| bodyweight_squat | סקוואט במשקל גוף | רגליים ברוחב הכתפיים, אגן מתחת לברכיים אם נוח, עקבים על הרצפה. |
| split_squat | סקוואט מפוצל | עמידת צעד, ברך אחורית לכיוון הרצפה, עקב קדמי צמוד לרצפה. |
| bulgarian_split_squat | סקוואט בולגרי | רגל אחורית על כיסא. רד לאט, ודחוף דרך העקב הקדמי. |
| assisted_pistol_squat | סקוואט על רגל אחת בעזרה | רגל אחת, החזק במשקוף לשיווי משקל. בהתחלה שב אל כיסא נמוך. |
| glute_bridge | גשר עכוז | כפות רגליים על הרצפה, כווץ את הישבן כדי להרים את האגן, עצור למעלה. |
| single_leg_glute_bridge | גשר עכוז על רגל אחת | רגל אחת על הרצפה, השנייה ישרה. שמור על אגן ישר. |
| elevated_single_leg_hip_thrust | דחיקת אגן על רגל אחת עם גב מוגבה | גב עליון על קצה הספה, רגל אחת על הרצפה, יישור מלא של האגן. |
| calf_raise | הרמת עקבים | עלה גבוה על קצות האצבעות, עצור שנייה, ורד לאט. היעזר בקיר לשיווי משקל. |
| single_leg_calf_raise | הרמת עקבים על רגל אחת | על קצה מדרגה אם יש, לטווח תנועה מלא. |
| superman | סופרמן | שכיבה על הבטן, הרם חזה ורגליים, כווץ שכמות, החזק 2 שנ׳. |
| reverse_snow_angel | מלאך שלג הפוך | שכיבה על הבטן, חזה מורם מעט, הזז את הידיים מהירכיים עד מעל הראש. |
| prone_ytw | Y-T-W בשכיבה | שכיבה על הבטן, הרם ידיים בצורת Y, אחר כך T, אחר כך W = חזרה אחת. |
| towel_door_row | חתירה עם מגבת בדלת | מגבת סביב שתי הידיות של דלת מלאה, והדלת חייבת להיות סגורה. עמוד בצד שבו הדלת נפתחת הרחק ממך, כך שהמשיכה לוחצת אותה לסגירה. *(Hebrew has no capitals, so the English "CLOSED" emphasis becomes the words "חייבת להיות סגורה" ("must be closed"). The shipped string is exactly the text in this cell, with no markup.)* |
| table_inverted_row | חתירה הפוכה מתחת לשולחן | רק מתחת לשולחן כבד ויציב שלא יכול להתהפך. משוך את החזה אל הקצה. |
| knee_plank | פלאנק על הברכיים | אמות וברכיים, קו ישר מהברכיים עד הראש. |
| plank | פלאנק | אמות וקצות אצבעות הרגליים, כווץ ישבן, צלעות למטה. |
| plank_shoulder_tap | פלאנק עם נגיעות בכתף | פלאנק גבוה, גע בכתף הנגדית, שמור על אגן יציב. |
| long_lever_plank | פלאנק מנוף ארוך | מרפקים קדימה יותר מהכתפיים. קשה יותר ממה שזה נראה. |
| dead_bug | חיפושית מתה | גב תחתון צמוד לרצפה. יישר לאט יד ורגל נגדיות, לסירוגין לאורך כל הזמן. |
| tuck_hollow_hold | החזקת הולו מכווצת | גב תחתון צמוד, ברכיים מקופלות, כתפיים מורמות מהרצפה. |
| hollow_hold | החזקת הולו | ידיים מעל הראש, רגליים ישרות ונמוכות, גב תחתון דבוק לרצפה. |
| knee_side_plank | פלאנק צד על הברכיים | אמה וברך, אגן מורם בקו ישר. |
| side_plank | פלאנק צד | אמה ורגליים אחת על השנייה, אגן גבוה. |
| jumping_jacks | ג׳אמפינג ג׳קס | קל וקצבי. לגרסה בלי קפיצות, צעד הצידה במקום לקפוץ. |
| mountain_climbers | מטפסי הרים | פלאנק גבוה, הבא ברכיים לחזה לסירוגין, אגן נמוך. |
| half_burpee | חצי ברפי | סקוואט, ידיים לרצפה, קפוץ או צעד לאחור לפלאנק, חזור וקום. |
| burpee | ברפי | ברפי מלא עם חזה לרצפה וקפיצה למעלה. |

## Files to change

### i18n (new folder `src/i18n/`, to be added to CLAUDE.md's layout list)
- `src/i18n/language.ts`: `Language`, `defaultLanguage(preferred)`, `directionOf(language)`.
- `src/i18n/languageStore.ts`: `getLanguage`, `subscribe`, `setDisplayedLanguage` (sets html `lang`/`dir`).
- `src/i18n/en.ts`, `src/i18n/he.ts`: every UI string (`Messages` type from `en`), grouped per screen, plus `exerciseTypes` labels and `language.switchTo`/`saveFailed`.
- `src/i18n/messages.ts`: `messagesFor(language)`.
- `src/i18n/catalog/he.ts`: the catalog translations above. `src/i18n/catalog.ts`: `catalogFor(language)`.
- `src/i18n/formats.ts`: `formatsFor(language): TextFormats` (unit, workout label with the A/B → א׳/ב׳ map, workout date via `Intl`).
- `src/i18n/initLanguage.ts`: `initLanguage()` (boot); `chooseLanguage(language)` (store first, then `saveLanguage`; returns `'save-failed'` on error); `applyAccountLanguage()` (calls the repository's `adoptAccountLanguage()`, then sets the store if it returned a language).

### UI: hooks and components
- `src/hooks/useLanguage.ts`: `useLanguage()`, `useT()`, `useCatalog()`, `useFormats()` over the store.
- `src/components/LanguageButton.tsx` + `.module.css` (new): the globe button, its save-failure alert.
- `src/components/ScreenHeader.tsx`: "Back" from messages; the arrow follows the direction.
- `src/components/Stepper.tsx`, `Timer.tsx` (default label), `ExerciseDemo.tsx`, `RatingGroup.tsx`, `WorkoutLines.tsx`, `ConfirmDialog.tsx` (if it carries defaults), `Switch.tsx`/`Checkbox.tsx` (only if they hold text): strings via `useT`, names via `useCatalog`.
- CSS Modules using physical properties → logical: audited with `grep -E "left|right"` over `src/**/*.module.css` and `global.css`. `ProgressChart.module.css`, `ExerciseFigure.module.css`: `direction: ltr`.

### UI: screens and app shell
- `src/main.tsx`: `await initLanguage()` after `prepareSync()`.
- `src/app/App.tsx`: wiring moves into a new hook, `src/hooks/useLanguageWiring.ts` (testable on its own): subscribe to the store → `router.revalidate()`; `router.subscribe` → `applyAccountLanguage()` after completed navigations only.
- `src/hooks/useSyncEvents.ts`: on `changed`, run `applyAccountLanguage()` before revalidating.
- `src/app/RouteError.tsx`: translated load-error state.
- `src/app/router.tsx`: the `submitLabel` and `saveErrorMessage` props (today English strings, e.g. `EXERCISES_SAVE_ERROR`) become message keys (`submitLabel: 'seeMyResults' | 'save' | 'seeMyProgram'`, `saveError: 'results' | 'exercises'`), resolved in the step screens with `useT`.
- `src/app/loaders.ts`, `historyRoute.ts`, `retestRoute.ts`, `workoutRoute.ts`, `exercisesRoute.ts`, `accountRoute.ts`: display strings via `catalogFor(getLanguage())` / `formatsFor(getLanguage())`; no English literals returned.
- Screens (strings via `useT`, names via `useCatalog`): `HomeScreen` (+ `LanguageButton`), `OnboardingIntroScreen` (+ `LanguageButton`), `ExerciseTypesScreen`, `PushUpsScreen`, `SquatsScreen`, `PlankScreen`, `PlacementResultScreen`, `RetestIntroScreen`, `RetestResultScreen`, `WorkoutScreen`, `WorkoutSummaryScreen`, `HistoryScreen`, `HistoryWorkoutScreen`, `AccountScreen`; `workout/` (`SetStep`, `RestStep`, `RatingStep`, `FinishStep`, `CuesToggle`), `summary/LevelChangeCard`, `history/ProgressChart`, `placement/ProgramDays` and `placement/types.ts` (error texts → messages), `account/` (`SignInForm`, `CheckEmailStep` + `<bdi>`, `SignedInView` + `<bdi>`, `SignOutDialog`, `DeleteAccountDialog`, `LinkConfirmDialog` + `<bdi>`, `messages.ts` → keyed by kind into `en`/`he`).

### Domain
- `src/domain/textFormats.ts` (new): `TextFormats` interface.
- `src/domain/workout.ts`: `formatUnit`, `formatAmount`, `formatSummaryLines` take `formats` (and the localized catalog from the caller).
- `src/domain/program.ts`: `workoutLabel`, `dayLabel`, `dayExercises` take `formats`.
- `src/domain/history.ts`: `formatWorkoutDate` moves to `i18n/formats.ts`; `progressSeries` takes `formats`. Title sorting uses `localeCompare` on the localized title, which is fine.
- `src/domain/exerciseTypes.ts`: drop `label` (ids only); remove `retestTestsText` and `TEST_PHRASES` (moved to `TextFormats.testList`); `retestLoader` builds `testsText` with `formatsFor(getLanguage()).testList(steps)`.

### Data
- `src/data/db.ts`: `SettingRow` becomes a union (`sound` boolean | `language` Language, no index change); `UserLanguageRow`; **version 5** adds `userLanguage: 'key'`.
- `src/data/syncTracking.ts`: add `'userLanguage'` to `SYNCED_TABLES` (the pinned `V3_SYNCED_TABLES` stays as it is).
- `src/data/languageRepository.ts` (new): `getDeviceLanguage`, `saveLanguage(language)` (settings + `userLanguage` in one transaction), `adoptAccountLanguage()` (reads first and returns null without writing unless a `userLanguage` row exists, differs from `settings.language` and no session is `active`; then a short read-write transaction re-checks and writes `settings.language`; returns the adopted language or null).
- `src/data/syncRepository.ts`:
  - add `d.userLanguage` to the hard-coded `syncTables()` transaction scope. `clearAccountData` and `applyRemote` open their transactions over that list, so without it clearing or applying the table throws (AC22, AC25).
  - one-row collapse in `getPendingChanges` and one-row apply in `applyRemote` (tombstone ignored), like the selection.
  - the first-sync merge leaves `userLanguage` alone.
  - `clearAccountData` then clears it (via `SYNCED_TABLES` inside that scope) and keeps `settings`.

### Sync
- `src/sync/rowMapping.ts`: `userLanguage ↔ user_languages`, key `user_id`, `onConflict: 'user_id'`; `language` checked to be `'en' | 'he'`.
- `src/sync/supabaseRemote.ts`: confirm that the owner-key detection covers `user_languages_owner_fkey` (built from the table name); add it if it's a fixed list.
- `src/test/fakeServer.ts`: the new table.

### Database
- `supabase/migrations/<ts>_user_languages.sql` (from `npm run db:new user_languages`).
- `supabase/tests/user_data.test.sql`: RLS cases for `user_languages`. `supabase/tests/table_grants.test.sql`: its privileges.

## Migrations

**Supabase** `<ts>_user_languages.sql`, modelled on `*_exercise_types.sql`:
```sql
create table user_languages (
  user_id           uuid primary key default auth.uid()
                    constraint user_languages_owner_fkey references auth.users (id) on delete cascade,
  language          text,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  -- "language is not null" too: a CHECK passes on null, so "null in (...)" alone would accept it.
  check (deleted or (language is not null and language in ('en', 'he')))
);
-- triggers set_server_updated_at / skip_stale_update; RLS enabled;
-- policies select/insert/update for authenticated on user_id = (select auth.uid()); no delete policy;
-- revoke all from anon, authenticated; grant select, insert, update to authenticated.
```
Rollback (in the file's header comment): `drop table user_languages;`.

**Dexie** version 5: `this.version(5).stores({ userLanguage: 'key' }).upgrade(() => {})`. Nothing to migrate: the table starts empty, and no row means "no choice". Roll back with a later version that sets the store to null. `settings` gets no version because its type change adds no index.

## Tests to add

Unit (Vitest):
- `src/i18n/language.test.ts`: table for `defaultLanguage`: `['he']`, `['he-IL','en']`, `['iw']` → he; `['en-US','he']`, `['fr']`, `['ar']`, `[]` → en (AC1, AC2). `directionOf` (AC17).
- `src/i18n/languageStore.test.ts`: `setDisplayedLanguage` updates html `lang`/`dir` and notifies subscribers once per change (AC6, AC17).
- `src/i18n/messages.test.ts`: every Hebrew message (functions called with sample values: 1, 2, 3 and so on) contains no Latin letters except "PlainFit", "English" and "Google" (AC9). Plural cases: `streak(1)`, `streak(3)`, `retestPrompt(1|2|3)` (AC14). The spec's asserted strings verbatim.
- `src/i18n/catalog.test.ts`: every exercise, program and day in `catalog.json` has a translation and there are no extras; `catalogFor('en')` is the bundled catalog; `catalogFor('he')` gives "שכיבת סמיכה על הקיר" for `wall_push_up`; no Latin letters except the agreed Y, T, W, V (AC9, AC10); logic fields (chain, level, measure) are unchanged.
- `src/i18n/formats.test.ts`: AC12 (four unit forms, both languages); AC13 ("1 בדצמ׳", "30 בדצמ׳ 2025", "Dec 1", "Dec 30, 2025" with an explicit `now`); workout label "אימון א׳: …" and "Workout A: …".
- `src/i18n/initLanguage.test.ts` (fake-indexeddb): boot prefers the stored language over the browser (AC3), falls back to the browser with none (AC4), and to the browser when the DB fails to open (AC9 load error). `chooseLanguage` switches before saving and returns `'save-failed'` while keeping the new language on failure (AC27).
- Domain: update `workout.test.ts`, `program.test.ts`, `history.test.ts` for the `formats` parameter, each with one Hebrew case (AC11, AC12).

Integration (Vitest + fake-indexeddb, real Dexie):
- `src/data/languageRepository.test.ts`: `saveLanguage` writes both records in one transaction and survives a new connection (AC7, AC21); it queues one `userLanguage` outbox entry and none for `settings` (AC22); `adoptAccountLanguage` adopts with no active workout, returns null and changes nothing with an active one, and adopts after the session ends (AC24); a forced transaction failure leaves both records unchanged (AC27).
- `src/data/syncTracking.test.ts`: v4 → v5 upgrade keeps data and queues nothing (AC4); `userLanguage` writes are tracked.
- `src/data/syncRepository.test.ts`: pending collapse to one row; `applyRemote` later-wins both ways and a tie goes to the remote (AC22); a tombstone is ignored; the first-sync merge with an account program keeps the guest's `userLanguage` and its outbox entry (AC23); `clearAccountData` clears `userLanguage` and keeps `settings.language` (AC25).
- `src/sync/rowMapping.test.ts`: round trip; an unknown language is rejected at the boundary.
- `src/sync/syncEngine.test.ts` (fakeServer): two devices, A → he at T, B → en at T+5 min, both end `en` (AC22); first sign-in: account only / device only / both (later wins) / neither (nothing stored) (AC23); after A signs out and B signs in with no language, the device keeps A's displayed language and uploads nothing (AC26).
- `src/hooks/useSyncEvents.test.tsx`: `changed` runs the adoption before revalidating.
- `src/hooks/useLanguageWiring.test.tsx` (fake router): a store change calls `router.revalidate()` once (AC6); a completed navigation calls `applyAccountLanguage()`, while a navigation still `submitting` or `loading` doesn't. With fake-indexeddb, a held `userLanguage` (active workout) is adopted after the session ends and a navigation to `/workout/summary` completes (AC24). After a failed save, a navigation doesn't revert the session language (AC27).
- `src/data/syncRepository.test.ts` (addition): `clearAccountData` succeeds with a `userLanguage` row present, and `applyRemote` applies a pulled row; both fail without the `syncTables()` change.
- `src/i18n/formats.test.ts` (addition): `testList` for 1, 2 and 3 tests in both languages ("push-ups, squats in 60 seconds and a plank hold" unchanged; Hebrew with the prefixed "ו"); `dayCode` A/B → א׳/ב׳.

Component (Testing Library):
- `src/components/LanguageButton.test.tsx`: the name "עברית" with `lang="he"` in English and "English" in Hebrew; a tap switches html `dir`; the alert on a save failure (AC6, AC8, AC27).
- `HomeScreen.test.tsx`, `OnboardingIntroScreen.test.tsx`: the button is present; a Hebrew render shows the asserted strings (AC5, AC9).
- `ScreenHeader`, `Stepper`, `ExerciseDemo`, `RatingGroup` tests: Hebrew accessible names and the RTL arrow (AC9, AC18).
- `SetStep`/`WorkoutScreen.test.tsx`, `HistoryScreen.test.tsx`, `AccountScreen.test.tsx`: one Hebrew case each (catalog name and units; date; email wrapped in `bdi`) (AC10, AC13, AC20).
- `router.test.tsx`: the language button is absent on `/history`, `/history/:id`, `/exercises`, `/account`, `/workout` (set and rest steps), `/workout/summary`, `/onboarding/push-ups`, `/onboarding/result`, `/retest` and `/retest/result` (AC5).

Database (pgTAP, `npm run test:db`):
- `user_data.test.sql`: user A selects, inserts and updates their own `user_languages` row; can't read or update B's; `anon` gets nothing and can't insert; a stale `modified_at` update is skipped; an invalid language (`'fr'`) and a null language on a row that isn't deleted are rejected, while a tombstone with a null language is accepted; `delete_my_account` cascades.
- `table_grants.test.sql`: exact privileges for `user_languages`.

Existing English tests stay valid: jsdom's `navigator.languages` is `en-US`, so the default is English.

## Risks and assumptions
- **Diff size.** Nearly every screen changes. I'll implement in this order, keeping `npm run check` green at each step: i18n core → domain formats → data/sync/migration → screens by area (home and onboarding, placement, workout, history, account). That lets review fixes land in small follow-up commits.
- **Missed strings.** The type system catches missing Hebrew keys but not English literals left in JSX. Mitigation: a final `grep` for JSX text and quoted capitalized strings under `src/screens`, `src/components` and `src/app`; QA's no-Latin E2E check (AC9) is the backstop.
- **Hebrew quality.** The drafts are mine. A native review of `he.ts` and `catalog/he.ts` is needed (spec open questions 1 and 2).
- **`Intl` Hebrew data.** It relies on full ICU (default in Node 22+ and Chrome) for "בדצמ׳". The formats test pins the exact output, so a runtime without it fails loudly.
- **The loaders' global language** (see Approach). A loader that forgets to read it shows English names. The Hebrew screen tests cover each loader's output.
- **AC24 scope.** "Active workout" means a `workoutSessions` row with `status = 'active'` on this device. A reload during a workout keeps the held language because boot reads `settings`, not `userLanguage`.
- **Bidi.** Hebrew sentences with numbers and units ("12 חזרות") render correctly without marks. Only email addresses get `<bdi>`.
- **Docs drift.** Flow docs state things this feature changes ("Back" top-left, dates "always English"). The post-commit docs hook updates them. The catalog deviation gets a line in `docs/architecture.md` next to the illustrations note ("catalog translations are UI copy, not catalog data") in the implementation commit.
- **Assumption:** the spec's open questions take their defaults: the globe plus the full name, hold during a workout, the chart's time axis left to right, the meta description stays English.
