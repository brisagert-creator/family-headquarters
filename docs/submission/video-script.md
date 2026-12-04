# Three-minute demo video script (DRAFT)

Format: screen capture of the PC plus a phone camera on the Nest Hub. Times are targets.

| Time | Picture | Voice-over |
|---|---|---|
| 0:00-0:15 | Kitchen counter. Nest Hub showing its photo frame. | "This Nest Hub has a touchscreen, a speaker, and Wi-Fi. Most of the day it shows photos. Families buy a second, $250 screen just to show chores." |
| 0:15-0:25 | Title card: **Family HQ: Don't replace it. Reinvent it.** | "Family HQ gives the hardware you already own a new job." |
| 0:25-0:50 | PC browser: dashboard with the demo family, big clock, progress rings. Click ⚙️ Settings, enter PIN, pick "Family with school-age kids", rename two people, tick a few suggested routines, Create. | "Setup takes a minute. Pick your household type, keep or change the suggestions, done. Everything stays in one file on this computer." |
| 0:50-1:15 | Displays screen. "Kitchen display, Google Nest Hub Max, Physical." Tap **Launch Family HQ**. Cut to the Hub as it switches to the dashboard. | "Here's the moment. Family HQ finds the Hub on the Wi-Fi. One tap, and the Hub becomes the family dashboard. It's a real app on the Hub, not screen mirroring." |
| 1:15-1:40 | Hand taps "Brush teeth" on the Hub. Cut to the PC dashboard updating. Then tick on the PC and show the Hub updating. | "Kids tap their tasks right on the Hub. It syncs both ways instantly, over the Cast connection, so nothing goes to the internet." |
| 1:40-1:55 | Chimes screen: preview. Hub shows the bell banner and plays. | "Gentle chimes on the hour, with quiet hours at night." |
| 1:55-2:35 | Kiro: chat calling `discover_cast_devices`, `get_receiver_health`, `run_hardware_smoke_test` (6 passed, 1 needs human check). Then quick views of `.kiro/specs`, `.kiro/steering`, `.kiro/hooks`, a property test. | "We built it with Kiro. Specs and steering set the rules: local data only, never pass off simulated hardware as real. Property tests check things like 'no chime ever plays twice'. And a custom MCP server let Kiro drive the real Hub, which is how we found that an invisible overlay was eating every tap." |
| 2:35-2:50 | `docs/kiro-development.md` scrolling: NOT_FOUND, CANCELLED, touch-controls. | "Every hardware surprise is written down: what broke, how Kiro found it, what fixed it." |
| 2:50-3:00 | Hub on the counter showing the family dashboard. Tagline. | "Family HQ. Don't replace it. Reinvent it." |

## Shots to capture (checklist)
- [ ] Hub before (photo frame) and after (dashboard), same angle
- [ ] Launch from the Displays screen, filmed on the Hub in one take
- [ ] A finger tapping a task on the Hub, with the PC visible updating
- [ ] Chime preview with sound audible on the recording
- [ ] Kiro MCP tool calls (real session)
- [ ] Use only the fictional demo names or freshly made-up ones; no real family names on screen

## Ideas to consider for the video (owner, 2026-12-04)
Not built yet; mention as "what's next" or build if time allows.
- **Stars and streaks for kids** ("5 days in a row with every task done"): motivating and very visual on the Hub.
- **"What's for dinner" widget**: pairs with the food groups.

## New footage since the first draft
- **Homework**: a parent adds "Math worksheet, due tomorrow" from a phone (Settings → Homework); it appears on the kid's card on the Hub; the kid taps it done.
- **Food groups**: the kid taps 🥦 after dinner and the chip fills; "All groups done! 🌈".
- **How it works card**: shows on first launch, on the Hub too; tap "Got it" and it disappears on every screen. Parents bring it back from Settings → Show tutorial.
- **Sweets limit**: tap 🍬 up to the limit (amber "At limit"), then once more (red "Too many!"). Keep tapping 🍎 past the goal to show the "Lots!" flag.
