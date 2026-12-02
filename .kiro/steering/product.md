# Family HQ Community Edition: Product Steering

Tagline: **Don't replace it. Reinvent it.**

## Vision
Family HQ is a self-hosted household command center. It runs in any browser and can also be cast to a Google Nest Hub (or similar Cast display) through a custom Cast Web Receiver, so hardware people already own becomes an interactive dashboard. It is an affordable alternative to dedicated family-calendar displays and reduces e-waste.

## Upcycling philosophy
- Prefer reusing hardware (Nest Hubs, old tablets, old PCs) over recommending purchases.
- The app must work on a plain browser first. Cast is an enhancement, never a requirement.
- Do not claim independence from Google. The Cast receiver is hosted by us but launched through Google's Cast infrastructure and a Cast app ID registered with Google. State this limitation wherever relevant.

## Audiences
1. Families with young children (large icons, minimal reading, routine pictures).
2. Families with school-aged children (homework, school prep, chores).
3. Couples, roommates, individuals (shared chores, personal routines).
4. Self-hosters and tinkerers who run Docker or Node on a home server.

## Privacy-first principles
- Data lives in a local SQLite file. No cloud database, no analytics, no telemetry, no runtime AI services, no third-party account.
- Demo data is fictional only. Never include real names, addresses, device IDs, IPs, or credentials in the repo.

## Household functionality (scope)
Profiles (name, avatar, color, permissions), tasks, routines, daily progress, schedule and reminders, announcements, configurable widgets, template library, onboarding by household type, scheduled chimes with quiet hours.

## Accessibility requirements
- Touch targets at least 56 px on the dashboard (72 px for child-facing controls).
- Text readable across a room: base dashboard font at least 24 px; clock at least 96 px on a 1024x600 display.
- Contrast WCAG AA minimum in light and dark themes. Never use color alone to convey state.
- Full keyboard operation and visible focus on the admin screens. Respect `prefers-reduced-motion`.
- Semantic landmarks and labels for screen readers.

## MVP boundaries (P0)
In: dashboard, profiles, task completion, routine templates, SQLite persistence, Cast receiver, device discovery and launch, browser demo mode.
Out until P0 is done: expanded template packs, extra themes, extra widgets, polished onboarding.
Never in scope: cloud sync, user accounts on a remote service, runtime AI generation.

## Hardware reuse objectives
- Target: Google Nest Hub class displays (1024x600 touch) via Cast Web Receiver.
- Target: any old computer or tablet running a browser in kiosk mode.
- Report capabilities honestly. Simulated devices are always labeled "Simulated".

## Steering in practice (how this file changes decisions)
- The 56/72 px touch-target rule makes the task checkbox a full-row control rather than a small checkbox.
- "Browser first" means the web app never imports Cast code. The receiver is a separate entry point.
- "No runtime AI" means templates ship as static JSON packs, not generated suggestions.
