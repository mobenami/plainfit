# Docs

- [architecture.md](architecture.md): repo layout, stack, users and access, data model (catalog and planned user data), local-first data flow, domain logic, PWA and offline, deployment, known limitations.
- [design-brief.md](design-brief.md): UI direction: principles, layout, components, copy tone, states. Human-owned; the docs hook never edits it.
- [flows/app-load-and-offline.md](flows/app-load-and-offline.md): the app loads, caches itself, works offline, and can be installed.
- [flows/onboarding-placement.md](flows/onboarding-placement.md): the placement test assigns a program and starting levels, saves them on the device, and leads to a basic home.

Product rules (progression, placement, program assignment, non-goals) live in [../SPEC.md](../SPEC.md), not here. Feature specs, plans and test reports live in `../specs/features/`.

Flow docs follow the structure of the existing ones: a one-line summary, then **Who**, **User-visible steps**, **Files**, **Data**, **Known limitations**. The post-commit hook creates a new flow doc when a commit adds a flow and lists it here.
