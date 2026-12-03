# Descriptive workout names

## Summary
Every program has two workouts, both currently named "Full Body A" and "Full Body B". The names don't say how the two differ, and nothing explains the A/B alternation. This change gives each workout a name that says what it focuses on, labels it "Workout A: <name>" or "Workout B: <name>", and adds one line on the result screen explaining the alternation. It changes labels set by [20261203-0853-onboarding-placement-test](20261203-0853-onboarding-placement-test.md) (AC26–AC30 there); the rest of that spec is unchanged.

## User stories
- As a guest who just finished the placement test, I want each workout's name to say what it trains so that I can tell the two apart.
- As a guest, I want to know how the two workouts rotate so that I understand why home says A or B next.
- As a guest on home, I want the next workout's letter and name so that I know which of the two I'm doing.
- Edge: as a guest who finished onboarding before this change, I want to see the new names after the app updates, without redoing the test.
- Edge: as a guest offline after the update, I want the new names, since the catalog ships with the app.

## Acceptance criteria
- **AC1** The workout names in the catalog are:

  | Program | Workout A | Workout B |
  |---|---|---|
  | Beginner Full Body | Push, legs and hips | Push, legs and core |
  | Intermediate Full Body | Push, legs and hips | Shoulders, legs and core |
  | Advanced Full Body | Push, legs and hips | Shoulders, legs and core |

  The program names ("Beginner Full Body" and so on) and the A/B day codes are unchanged. No slot, exercise or rule changes.
- **AC2** The bundled catalog matches the seed with the new names (the existing check that a stale catalog fails `npm run check` still holds).
- **AC3** On the result screen, the two workout lists are headed "Workout A: <name>" and "Workout B: <name>". For push-ups 3, squats 25, plank 40 (Beginner Full Body), they read "Workout A: Push, legs and hips" and "Workout B: Push, legs and core". The exercise lists under them are unchanged.
- **AC4** For push-ups 10, squats 30, plank 60 (Intermediate Full Body), the headings are "Workout A: Push, legs and hips" and "Workout B: Shoulders, legs and core". For push-ups 25, squats 45, plank 90 (Advanced Full Body), they are the same as intermediate.
- **AC5** The result screen shows the line "You alternate the two workouts: A, B, A one week, then B, A, B the next." between the results and the workout lists.
- **AC6** Home shows "Next workout: Workout A: Push, legs and hips" right after onboarding, for every program.
- **AC7** A guest who completed onboarding before this change sees the new names on home and on `/onboarding/result` after the app updates, without redoing the test. Their saved program, results and levels are unchanged.
- **AC8** The new names show offline after the updated app has loaded once.
- **AC9** No screen shows "Full Body A" or "Full Body B" any more.

## UI contract

### Routes
Unchanged from the onboarding spec. This change only alters text on `/onboarding/result` and `/`.

### Labels (exact)
- Result screen: day headings "Workout A: Push, legs and hips", "Workout B: Push, legs and core" (beginner) or "Workout B: Shoulders, legs and core" (intermediate, advanced). Alternation line: "You alternate the two workouts: A, B, A one week, then B, A, B the next."
- Home: "Next workout: Workout A: Push, legs and hips".
- The day lists stay identifiable as regions named by their heading, for example the region "Workout A: Push, legs and hips".

### Key states
No new states. Empty, error and loading are as in the onboarding spec.

### Assumed test data
- Fresh browser context, guest, online. Onboarding run through the app with push-ups 3, squats 25, plank 40 (beginner) and push-ups 10, squats 30, plank 60 (intermediate).
- AC7: an existing saved program is set up by running onboarding through the app. The name change comes from the catalog, not from saved data, so no special upgrade data is needed.

## Out of scope
- Renaming programs ("Beginner Full Body" and so on).
- Changing which exercises are in each workout, or the alternation itself.
- Tracking or advancing the next workout (milestone 3/4). Home still always says Workout A until workouts exist.
- A hosted Supabase catalog: none exists yet (milestone 5). The local seed is the only copy, refreshed with `npm run db:reset`.

## Open questions
1. **Home label reads "Next workout: Workout A: …", with two colons.** Suggested default: keep it as decided. Revisit when milestone 4 redesigns home.
