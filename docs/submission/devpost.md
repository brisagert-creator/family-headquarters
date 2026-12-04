# Devpost project description (DRAFT, not submitted)

## Family HQ: Don't replace it. Reinvent it.

### Inspiration
Plenty of homes have a Google Nest Hub sitting on a counter showing photos and the weather, while families buy a separate $200-300 display just to show chores and routines. The Hub already has a touchscreen, speaker, and Wi-Fi. We wanted to give it a new job instead of a replacement.

### What it does
Family HQ is a self-hosted household command center:
- A dashboard readable from across the room: big clock, one card per person, progress rings, announcements.
- Kids tick off routines (morning, school prep, bedtime, pet care...) by tapping the **Nest Hub's own touchscreen**. Ticks sync instantly to every other screen.
- A parent opens **Displays**, taps **Launch**, and the Hub turns into the dashboard. *Keep on this display* brings it back if the Hub drops it, but never interrupts someone else's app.
- Gentle hourly chimes with quiet hours, played on the Hub.
- Onboarding for young families, school-age families, couples, roommates, or one person, with 36 editable routine templates in 16 categories.
- A parent PIN for settings; kids don't need it to tick tasks.
- **Food groups** per child from USDA MyPlate by age band (tap to add, hold to take one away), a **sweets limit** based on the American Heart Association's 25 g added-sugar guidance, and a "Lots!" flag when a group passes its goal by a percentage the family chooses.
- **Homework** that parents add from a phone; kids tick it off in the same list as their chores, with finished items sinking to the bottom, and a one-time "How it works" card.
- A **hosted browser demo** with a fictional family, for anyone without a Nest Hub.
- Works in any browser too: old laptops and tablets become kiosks.

All household data stays in one SQLite file on your computer. No cloud account, analytics, or AI subscription.

### How we built it
- **A custom Google Cast Web Receiver**: the Hub runs Family HQ as a real web app, not screen mirroring.
- **Data travels over the Cast connection.** The receiver is served from HTTPS (GitHub Pages) and so can't reach a home server over plain HTTP. Instead of exposing the household to the internet, a Python **Cast Manager** relays data and taps over the Cast channel it already holds.
- Node 24 + Express + WebSockets + SQLite (`node:sqlite`), React 19 + Vite, Python FastAPI + PyChromecast, Zod at every boundary.
- **Built with Kiro** from start to finish: steering files, eight specs with EARS requirements and correctness properties, property-based tests (fast-check and Hypothesis), eight agent hooks, and a purpose-built **MCP server** that let Kiro discover, launch, and diagnose the Nest Hub directly.

### Challenges
Real hardware disagreed with our assumptions, and the development log records each case:
- `NOT_FOUND` launches until the Hub was rebooted, then `CANCELLED` because another Cast app relaunched over ours.
- Touch didn't work at all. Kiro added diagnostics step by step and found that the Cast framework's invisible `<touch-controls>` overlay was capturing every tap.
- Our discovery cleanup closed a network resource the next connection needed. The simulated tests couldn't see it; the first real run did.

### Accomplishments
- A physical Nest Hub Max running Family HQ: launched from the app, two-way touch, live sync, chimes, display and audio tests.
- 183 TypeScript and 30 Python tests (1 and 2 skipped, the Python ones being hardware tests), including property tests that check things like "no chime ever plays twice, across restarts and outages".

### What we learned
Specs and steering paid off most at the edges: daylight-saving rules for chimes, the "never present simulated hardware as physical" rule, and the at-most-once chime decision were made before code existed. Hardware still had the last word.

### What's next
Device pairing with signed messages, routine editing beyond templates, backups from the app, and testing more Cast displays.

### Built with
TypeScript, React, Vite, Node.js, Express, WebSockets, SQLite, Python, FastAPI, PyChromecast, Google Cast Web Receiver SDK, Zod, Vitest, fast-check, pytest, Hypothesis, Model Context Protocol SDK, Kiro.

---
Before submitting: add the video link and screenshots; re-check the numbers against `docs/testing.md`. The license is AGPL-3.0 (owner decision). Form field answers are in `devpost-form-answers.md`.
