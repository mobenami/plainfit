---
name: product
description: Turns a feature request into a written spec (summary, user stories, numbered acceptance criteria, UI contract, out of scope, open questions) saved in specs/features/. Use when the user describes a new feature or change and wants requirements before any planning or code. Writes no code and no tests.
---

# Product: feature request to spec

Input: a feature request from the user. Output: one spec file at
`specs/features/<YYYYMMDD-HHmm>-<kebab-case-name>.md`.

## Steps

1. **Read the ground truth.** `CLAUDE.md`, `SPEC.md` (the product overview: principles, progression rules, non-goals), `docs/README.md`, the relevant `docs/flows/*.md`, and `docs/design-brief.md`.
   <!-- Why: the flows describe current behavior and the brief sets copy and states. A spec written without them contradicts the app or invents UI. -->
2. **Check the real code** (the router, whose location `CLAUDE.md` names; screens; components) wherever the spec will name a route, label, heading or message. Check the catalog seed (`fitness_seed.sql`, or the catalog JSON generated from it; `CLAUDE.md` names their location) wherever the spec names an exercise, program, day, slot or placement rule.
   If a screen does not exist yet, say so in the spec: its labels are new and come from the user or the design brief, not the code.
   <!-- Why: docs drift. The UI contract is what E2E tests will assert, so a label copied from a doc instead of the code produces tests that fail for the wrong reason. -->
3. **Ask before guessing.** If the request is ambiguous, or a needed fact is not in the docs or code, ask the user. Batch the questions into one message. Do not write the spec until the blocking ones are answered.
   <!-- Why: a guessed answer becomes an acceptance criterion, then code, then tests. Cheapest to fix here. -->
   Anything non-blocking goes in "Open questions" instead.
4. **Get the timestamp** from the shell (`date +%Y%m%d-%H%M`). Do not guess it. Name the feature in kebab-case, e.g. `specs/features/20260412-0930-export-results-csv.md`.
   <!-- Why: dev and qa derive their own file names from this one. A wrong or inconsistent name breaks that link. -->
5. **Write the spec** with exactly these sections, in this order:
   - **Summary**: what and why, two or three sentences.
   - **User stories**: `As a <guest|signed-in user>, I want ... so that ...`. A guest uses the app with no account (local data only); a signed-in user also syncs. Include at least one edge-case story (offline, first run, no history, back after a break).
   - **Acceptance criteria**: numbered (`AC1`, `AC2`, ...). Each one is observable and testable: a specific input or action and a specific result. For progression and targets, give concrete numbers ("target 10, all sets 10, rated easy → next target 12"). Where data is involved, say what must persist after a reload, what must work offline, and what must sync after sign-in. Cover failure, offline and cross-user cases, not only the happy path.
     <!-- Why: dev and qa cite these numbers. Vague criteria ("works well") cannot be tested, so they get skipped. -->
   - **UI contract**: only what E2E tests need, no styling or layout:
     - Routes, and whether each works for a guest, a signed-in user, and offline (and what is shown or redirected to otherwise).
     - Visible labels, headings, button text and messages, written exactly as they must appear.
     - Key states: empty, error, success (and loading if the test must wait on it).
     - Assumed test data: the starting state the tests begin from: fresh install or existing local data, health-check answers, placement results, assigned program and next day, chain levels, workout history (with dates), guest or signed-in, online or offline.
     - A `data-testid` only where no role or label can identify the element. Name it here.
     <!-- Why: qa writes tests from this section before the feature exists. Anything not listed is something the test author has to guess. -->
   - **Out of scope**: what this feature deliberately does not do, including nearby known limitations from `docs/architecture.md` that you are not fixing.
   - **Open questions**: unresolved, non-blocking decisions, each with a suggested default.
6. **Check against the docs.** Labels follow the tone and state patterns in `docs/design-brief.md`. Nothing contradicts a flow doc unless the spec says the behavior is changing.
7. **Report** the file path and list the open questions.

<!-- CUSTOMIZE: the spec sections and the AC numbering scheme. If your team already has a spec template, replace step 5 with it, but keep a testable-criteria section and a UI contract so downstream steps still have something to work from. -->
<!-- CUSTOMIZE: the user types in user stories (guest, signed-in user) come from docs/architecture.md. -->

## Do not

- Write or edit application code, tests, or any file other than the spec.
- Invent routes, labels, exercises, programs, progression rules or data. Take them from the code, the seed, the product overview in `SPEC.md` and the docs, or ask.
- Put implementation details (files, tables, libraries) in the spec. That is the plan's job.
- Leave a blocking question unanswered by choosing for the user.
- Commit.
