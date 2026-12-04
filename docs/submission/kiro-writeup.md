# How we used Kiro (DRAFT write-up)

Source of truth: [`docs/kiro-development.md`](../kiro-development.md), written as things happened. This summary only repeats what is recorded there.

## Strategy
1. **Steering first.** Six steering files before any code: product (upcycling, accessibility numbers), tech (Node 24, `node:sqlite`, injected clocks), structure, hardware integration ("only the Cast Manager talks to devices", "simulated is never presented as physical"), privacy and security, quality.
2. **Specs for each area.** Eight specs with EARS requirements, design, tasks, and correctness properties. Tasks name the requirement IDs and test files.
3. **Properties from requirements**, run with fast-check and Hypothesis.
4. **Hardware in the loop** through a purpose-built MCP server, with the human confirming what software can't (touch, sound).
5. **Hooks** for checks that should happen without anyone remembering.

## Where each feature changed the outcome
| Kiro feature | Concrete effect (recorded) |
|---|---|
| Steering | Python 3.14 recorded as unverified rather than assumed; `node:sqlite` chosen to avoid native builds on Windows; "test chime acknowledged ≠ audible" became an `audible: "unverified"` field everywhere. |
| Specs | The DST policy for chimes (skip times that don't exist, play repeated ones once) was decided in requirements before code. The receiver data path was decided in a design options table: relay over Cast, nothing exposed to the internet. At-most-once chime delivery followed from R5.7. |
| Property-based tests | Caught a real data-exposure gap: the MCP health tool passed through any field, and P8.3 failed on a planted app ID. The chime runner's "exactly once" property exposed a 1,700-calls-per-second scheduler cost (fixed with a cache). Most properties found no counterexample, and the record says so. |
| MCP server | Kiro discovered the Hub, launched and stopped Family HQ, read receiver health, and ran a smoke test (6 passed, 1 human check). Its first use found that a different program on the old default port answered the health check, so the tool now verifies identity. |
| Hooks | Fired in the real session: the privacy scan on each docs/config save, the PoC guard on every edit, the push gate before `git push`. The quality hook hung for 5 minutes on its first real firing (Kiro keeps stdin open for task hooks), which led to the fix. The docs-sync hook prompted real doc fixes and once fired falsely (its matcher was narrowed). |
| Agent debugging on hardware | The no-touch bug: Kiro read tap counters over the Cast channel, added per-event counters, then a hit test that named `<touch-controls>` as the element on top of the button. |

## What didn't go to plan (also recorded)
- Simulated tests missed the closed-Zeroconf bug, the missing WebSocket library, and the stdin hang. Real runs found all three.
- The agent made mistakes: a PowerShell edit garbled UTF-8 emoji, and a smoke-test environment leaked into a restarted server. Both were caught and logged.
- Kiro's permission rules don't let the agent write `.kiro/settings/`, so the MCP config was copied in by the owner. That's a sensible safeguard.

## Experimentation
- Receiver versions 1 to 4 on real hardware to isolate the touch problem.
- A cross-language contract test that replays real Python replies to the TypeScript client and MCP tools.
- A privacy scanner that checks for the owner's real `.env` values (such as the Cast app ID) in publishable files and git history, verified by planting fake leaks.
