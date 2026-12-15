# Docs

- [architecture.md](architecture.md): repo layout, stack, users and access, data model (catalog and planned user data), local-first data flow, domain logic, PWA and offline, deployment, known limitations.
- [flows/account-and-sync.md](flows/account-and-sync.md): sign in with Google or an email link (works on any device) from `/account`; the first sign-in merges the device's data with the account's, then every change syncs across devices (later change wins); sign out and delete account clear the device.
- [design-brief.md](design-brief.md): UI direction: principles, layout, components, copy tone, states. Human-owned; the docs hook never edits it.
- [flows/app-load-and-offline.md](flows/app-load-and-offline.md): the app loads, caches itself, works offline, and can be installed.
- [flows/exercise-types.md](flows/exercise-types.md): per exercise type, leave it out, keep it "Automatic" or pick catalog exercises (optional at onboarding, any time on `/exercises`); workouts drop left-out types, fill an emptied day and give each pick its own slot, picked exercises get a one-time max test and progress by reps or seconds only, placement and retests run only the tests the selection needs, a "Pull-up bar" option extends the Pull chain to bar exercises, and the selection syncs.
- [flows/home-and-history.md](flows/home-and-history.md): home shows the weekly streak, the next workout's exercises with a "New" tag and the last workout; history lists every workout with a progress chart per chain and a read-only detail.
- [flows/language.md](flows/language.md): English and Hebrew with right-to-left layout and translated catalog text; a language button on home and the onboarding intro switches in one tap, a first run follows the browser, and the choice syncs to signed-in devices (later change wins, held during a workout).
- [flows/onboarding-placement.md](flows/onboarding-placement.md): the placement test assigns a program and starting levels, saves them on the device, and leads to home.
- [flows/placement-retest.md](flows/placement-retest.md): from week 5 home prompts for a retest (and history links to it); the retest reuses the steps for the selected tested types, moves the program and levels up only, and shows what changed.
- [flows/workout-player.md](flows/workout-player.md): start the next workout from home, log each set with rest and ratings, resume after a reload, and apply progression with a summary at the end.

Product rules (progression, placement, program assignment, non-goals) live in [../SPEC.md](../SPEC.md), not here. Feature specs, plans and test reports live in `../specs/features/`.

Flow docs follow the structure of the existing ones: a one-line summary, then **Who**, **User-visible steps**, **Files**, **Data**, **Known limitations**. The post-commit hook creates a new flow doc when a commit adds a flow and lists it here.
