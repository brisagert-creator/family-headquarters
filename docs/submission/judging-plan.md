# Judging criteria: status and plan (2026-12-02)

Honest snapshot of where the project stands against each criterion. Update as work lands.

| Criterion | What exists now | Main gaps |
|---|---|---|
| **Potential impact** | Real problem (idle smart displays, costly dedicated family displays), real hardware working: tap tasks on a Nest Hub Max, saved locally. Browser mode for any device. | No onboarding, no way to add your own family without editing data, no parent protection. Accessibility not yet checked on hardware. |
| **Technological implementation (Kiro)** | 6 steering files, 8 specs with EARS requirements and properties, fast-check + Hypothesis suites, 1 hook, a development log with real defects found on hardware. | MCP server not built. Only 1 of 7 hooks exists. Spec task checkboxes mostly stale. Hooks have not yet fired in a session, so there is no evidence of them helping. |
| **Design** | Warm kiosk dashboard, large targets, dark theme, burn-in nudge, optimistic taps. | No device screen (launching is still done from scripts), no admin/settings, no chimes, no empty/error polish, no onboarding. |
| **Innovation** | Custom Cast receiver as an interactive app (not mirroring); data relayed over the Cast channel so nothing is exposed to the internet; touch-overlay discovery. | Not yet explained anywhere a judge will read. |
| **Presentation** | Nothing yet. | Video script, README, architecture diagram, Devpost text. |

## Proposed order
1. **Device screen** in the app: discover, select "Kitchen display", Launch, watch the Hub change. This is the demo's key moment and P0.
2. **Hardware Diagnostics MCP server** + Kiro MCP config, then use it for real troubleshooting and log it.
3. **Remaining hooks** (Cast tests, privacy scan, PoC guard, contract, migration, docs sync), then run spec tasks through Kiro so the hooks actually fire.
4. **Chimes** on the Hub, with a human check of audibility.
5. **Onboarding + parent PIN + template library**, so a new family can set up without editing files.
6. **README, architecture diagram, troubleshooting, video script, Devpost and blog drafts.**
