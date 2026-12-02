# Implementation Plan (time-boxed)

Priorities follow the project brief. Lower priorities never delay the hardware demo.

| Phase | Scope | Specs | Exit criteria |
|---|---|---|---|
| 0 Foundation | Steering, specs, scaffold, `npm run check` | all | check green, first commit |
| 1 P0 core | Household core, SQLite, chime pure core, API | 01, 05, 06 | property tests green |
| 2 P0 UI | Dashboard, demo mode, receiver entry | 02 | Playwright smoke at 4 viewports |
| 3 P0 Cast | Cast Manager (simulated first), PyChromecast adapter, device screen, launch | 03, 04 | Launch on a physical Nest Hub, observed |
| 4 P1 | MCP server, hooks, chime runner, admin auth, reconnection | 07, 08, 05 | MCP used in a real troubleshooting session |
| 5 P2 | Template packs, onboarding, themes, a11y | 01, 02 | |
| 6 P3 | Final validation, repo security review, submission drafts | | privacy scan clean |

## Status (update as work happens)
- Phase 0: steering and specs written. Scaffold in progress.
- Everything else: not started.

## Risks
- R-a: Cast developer registration and HTTPS hosting need user action (see hardware-assumptions.md).
- R-b: PyChromecast on Python 3.14 is unverified.
- R-c: No Docker on the dev machine, so Compose files cannot be tested here.
