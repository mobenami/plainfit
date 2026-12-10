# Hebrew program names and a pull-up bar option

## Summary
Two catalog changes. (1) In Hebrew, the three program names change from "גוף מלא …" to "כל הגוף …". (2) A new "Pull-up bar" option on the exercises screens adds three bar exercises to the Pull chain, above Table Inverted Row: Scapular Pull-up, Negative Pull-up and Pull-up (levels 6–8). Today Pull tops out at a table row. Users who have a bar can keep progressing to real pull-ups, and users without one see no change.

## User stories
- As a guest using the app in Hebrew, I want the program names to read "כל הגוף …" so that they sound natural.
- As a guest with a pull-up bar at home, I want to say so on "Your exercises" so that my Pull exercise moves on to pull-ups after Table Inverted Row.
- As a new user in onboarding, I want to tick "Pull-up bar" while I choose my exercises so that my program knows about it from the start.
- As a user without a bar, I want nothing to change so that I'm never asked to do an exercise I can't do.
- As a user who has reached a bar exercise and then loses access to the bar (moved, travelling), I want to untick "Pull-up bar" and get Table Inverted Row back without losing my bar level, so that I pick up where I left off when I have a bar again.
- As a signed-in user with two devices, I want the bar setting to sync like my exercise types so that both devices show the same Pull exercise.
- As a user offline, I want to change the bar setting and have it apply to my next workout with no connection.

## Acceptance criteria

### Hebrew program names
- **AC1** With the app in Hebrew, the program names are exactly:
  - "כל הגוף למתחילים" (beginner_3x, was "גוף מלא למתחילים")
  - "כל הגוף לבינוניים" (intermediate_3x, was "גוף מלא לבינוניים")
  - "כל הגוף למתקדמים" (advanced_3x, was "גוף מלא למתקדמים")

  They read this way everywhere a program name shows: the placement result, Home, the retest result and history. The text "גוף מלא" no longer appears anywhere in the Hebrew UI.
- **AC2** English program names don't change ("Beginner Full Body", "Intermediate Full Body", "Advanced Full Body").

### Pull-up bar: catalog
- **AC3** The Pull chain gains three levels, all measured in reps and not per side:
  - level 6, Scapular Pull-up (Hebrew "מתח שכמות")
  - level 7, Negative Pull-up (Hebrew "מתח שלילי")
  - level 8, Pull-up (Hebrew "מתח")

  Levels 1–5 don't change. Each new exercise has cues in English and Hebrew (proposed text below) and a drawing like the other exercises.
- **AC4** Levels 6–8 are **bar levels**. A user can be on one only while "Pull-up bar" is checked (AC9–AC12).

### Pull-up bar: the option
- **AC5** `/onboarding/exercises` and `/exercises` show a section headed "Equipment" below the ten type checkboxes. It has the line "Check what you have at home." and one checkbox, "Pull-up bar".
- **AC6** "Pull-up bar" is unchecked by default for new users, for users who took "Start placement test" (skipping the selection screen), and for every existing user.
- **AC7** "Pull-up bar" is not an exercise type:
  - It doesn't count toward "at least one type besides Finishers". A selection of only "Pull-up bar" (with no type checked) shows "Choose at least one exercise type besides Finishers." and doesn't move on.
  - Checking or unchecking it never adds a placement test and never changes the "Next" / "Save" / "See my program" label logic.
  - It can be checked while Pull is unchecked. It then has no effect until Pull is checked again.
- **AC8** On `/exercises`, changing only "Pull-up bar" and tapping "Save" saves in one step and opens `/`. The program, next workout, weeks, streak, levels of other chains and history stay. The setting persists after a reload. A save error shows the existing "Couldn't save your exercises on this device. Try again." with "Try again" and keeps the checkbox state.

### Pull-up bar: progression
Numbers use Advanced Day A Pull: 4 sets, target 6–12, starting level 5.
- **AC9** **Bar checked, top of level 5.** The chain is at level 5 (Table Inverted Row) and the user logs 12, 12, 12, 12 (all sets ≥ target_max). The chain levels up to 6. The next Pull slot shows Scapular Pull-up at target 6 (Day B: target 8) with that slot's normal set count.
- **AC10** **Bar unchecked, top of level 5.** Same session. Level 5 is the top, so the chain stays at 5 and the slot gets +1 set: 5 sets, target 6. This is today's behavior.
- **AC11** **The bar levels progress like any level.** At level 8 with the bar checked, maxing out gives +1 set (up to 5), since 8 is the top. "Too hard / pain" on Scapular Pull-up drops the chain to 5 (Table Inverted Row) at target_min. "Missed by more" at target_min on level 6 levels down to 5.
- **AC12** **Unchecking the bar while on a bar level.** The chain is at level 7 (Negative Pull-up) and the user unchecks "Pull-up bar" and saves:
  - The stored Pull level stays 7. Home's "Next workout exercises" and the workout show Table Inverted Row (level 5) at the slot's target_min.
  - While unchecked, level 5 is that user's top: maxing out gives +1 set (up to 5), and the stored level stays 7.
  - "Too hard / pain", or "missed by more" at target_min, sets the chain to 4 (Towel Door Row), measured from the shown level 5.
  - Checking "Pull-up bar" again with the stored level still 7 shows Negative Pull-up at the slot's target_min.
- **AC13** Whenever toggling the bar changes the exercise a Pull slot shows, that slot restarts at its target_min. This is the same as the existing variant-change rule.
- **AC14** A workout already in progress keeps its plan when the bar setting changes. The change applies from the next workout start.
- **AC15** History and the per-exercise progress chart show bar exercises like any other, including after the bar is unchecked.

### Persistence, offline, sync
- **AC16** Everything in AC5–AC14 works offline. The setting is saved on the device and applies to the next workout.
- **AC17** For a signed-in user the setting syncs with the exercise types, and the later change wins. If device 1 checks "Pull-up bar" and syncs, device 2 shows it checked after its next sync. If device 2 then unchecks it later, both devices end unchecked.
- **AC18** Another account's bar setting never appears for this user.

## UI contract

### Routes
| Route | Guest | Signed-in | Offline | Otherwise |
|---|---|---|---|---|
| `/onboarding/exercises` | yes | yes | yes | redirects to `/` with a program (unchanged) |
| `/exercises` | yes | yes | yes | redirects to `/onboarding` without a program (unchanged) |

No new routes.

### Labels (exact)
| Where | English | Hebrew |
|---|---|---|
| Section heading (`h2`) on both screens | Equipment | ציוד |
| Line under it | Check what you have at home. | סמן מה יש לך בבית. |
| Checkbox | Pull-up bar | מוט מתח |
| Exercise level 6 | Scapular Pull-up | מתח שכמות |
| Exercise level 7 | Negative Pull-up | מתח שלילי |
| Exercise level 8 | Pull-up | מתח |
| Programs (Hebrew only) | — | כל הגוף למתחילים / כל הגוף לבינוניים / כל הגוף למתקדמים |

Proposed cues (review in open questions):
- Scapular Pull-up: "Hang from the bar with straight arms. Pull your shoulders down and back to lift your body a little, then lower." / "תלייה על המוט בידיים ישרות. משוך את הכתפיים למטה ולאחור כדי להרים מעט את הגוף, ואז רד."
- Negative Pull-up: "Jump or step up so your chin is over the bar. Lower yourself slowly, about 3–5 s, to straight arms." / "קפוץ או עלה כך שהסנטר מעל המוט. רד לאט, 3–5 שנ׳, עד ידיים ישרות."
- Pull-up: "Hang with straight arms, palms facing away. Pull until your chin is over the bar, then lower with control." / "תלייה בידיים ישרות, כפות ידיים קדימה. משוך עד שהסנטר מעל המוט, ואז רד בשליטה."

Unchanged labels used by tests: "Your exercises", "Choose your exercises", "Save", "Next", "See my program", "Exercises" (Home link), "Next workout exercises", "Choose at least one exercise type besides Finishers.", "Couldn't save your exercises on this device. Try again.", "Too hard / pain".

### States
- Default: "Pull-up bar" unchecked.
- Invalid: only "Pull-up bar" checked → the existing alert (AC7).
- Save error: the existing alert and "Try again" (AC8).
- No loading state: everything is local.

### Assumed test data
- **Hebrew names:** fresh install, language Hebrew. Onboarding through "Start placement test" with push-ups 15, squats 30, plank 60 gives Intermediate, so Home shows "כל הגוף לבינוניים". For Advanced, use push-ups 30, squats 50, plank 100 → "כל הגוף למתקדמים".
- **Bar option:** a guest after onboarding with the advanced results above (Pull at level 5, all types, bar unchecked), online unless the test says offline.
- **Level-up to the bar:** the same guest, then Workout A with Pull logged 12, 12, 12, 12 rated "Good". Variant one: "Pull-up bar" checked before the workout. Variant two: never checked.
- **Uncheck on a bar level:** reaching level 7 through the UI takes many workouts, so tests may seed local data instead. That data is an Advanced program with next day A, Pull chain at level 7 (level changed on 2026-12-01), bar checked, and one ended session on 2026-12-01 with Pull on Negative Pull-up. Use Playwright's clock set to 2026-12-03 so the break rule doesn't apply.
- **Sync:** two browser contexts signed in to the same account against local Supabase, as in `e2e/exercise-types-sync.spec.ts`.
- No `data-testid` needed: the checkbox, heading and exercise names are reachable by role and label.

## Out of scope
- Other equipment (rings, dumbbells, bands). This is the only equipment option.
- Changing which slots a program has, or adding a separate pull-up slot or type. The bar only extends the Pull chain.
- A placement test for pulling. New users still start Pull at the program's `default_level` (Advanced 5), with or without the bar.
- Changing any Hebrew text other than the three program names, such as program descriptions or day names.
- Known limitations, as for exercise types: an older cached app version may fail on a synced Pull level above 5 until it updates on the next load. That version doesn't know the bar exercises. "about <n> min" doesn't change.
- Automatic app updates or an update prompt (see the earlier discussion about the service worker).

## Open questions
1. **Cue text** for the three bar exercises. The proposed text above is the default.
2. **Drawings** for the three bar exercises. Default: add stick-figure drawings and demos like the existing ones, with the figure hanging from a bar.
3. **Where the section shows.** Default: on both `/onboarding/exercises` and `/exercises`. Hide it while Pull is unchecked? Default: no, always show it (AC7).
4. **Advanced users with a bar.** Should they start at level 6 instead of 5? Default: no, everyone starts at the program's `default_level` and levels up into the bar.
5. **SPEC.md update.** The bar option and the Pull chain's conditional top level are new product rules. Default: `/dev` adds a short "Pull-up bar" section to `SPEC.md` next to "Exercise types".
