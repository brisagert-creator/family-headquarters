# Shot list and file names

Naming: `NN_source_description_tNN.ext`
- `NN` is the position in the edit (matches `video-script.md`), not the shooting order.
- `source` is `cam` (phone camera pointed at the Hub), `pc` (screen recording of the PC), `phone` (screen recording of a phone), or `kiro` (screen recording of Kiro).
- `tNN` is the take number: `t01`, `t02`. Keep every take; pick in the edit.
- Example: `07_cam_hub-tutorial-card_t01.mp4`.

Use only the fictional demo family (Morgan, Alex, Sam). Keep `.env`, `.kiro/settings/mcp.json`, and the PIN off screen.

## Main shots (in edit order)

| File name | What to film | Script time |
|---|---|---|
| `01_cam_hub-before-photo-frame` | Kitchen counter, Hub showing its photo frame (Family HQ stopped). Same angle as shot 18. | 0:00-0:15 |
| `02_pc_dashboard-demo-overview` | Browser dashboard: big clock, three cards, progress rings. Hold still for 5 seconds. | 0:25-0:35 |
| `03_pc_setup-household-type` | Settings, pick a household type, rename two people, tick suggested routines, Create. Back up `data/family-hq.sqlite` first, because setup changes the household. | 0:35-0:50 |
| `04_pc_displays-launch-click` | Displays screen: "Kitchen display, Google Nest Hub Max, Physical". Click **Launch Family HQ**. | 0:50-1:00 |
| `05_cam_hub-launch-switch` | Same moment from the Hub's side, one unbroken take: photo frame to dashboard. | 0:50-1:15 |
| `06_cam_hub-tutorial-card` | The "How it works" card on the Hub, then a finger taps **Got it**. Settings, Show tutorial brings it back for retakes. | New footage |
| `07_cam_hub-tap-task-pc-visible` | Finger taps "Brush teeth" on the Hub, PC dashboard in the same frame updating. | 1:15-1:30 |
| `08_pc_tick-task-hub-updates` | Tick a task on the PC; Hub in frame updating. | 1:30-1:40 |
| `09_cam_hub-chores-list-done-sink` | Tap several chores; they drop to the bottom of the list. Homework is in the same list. | New footage |
| `10_cam_hub-food-tab-chips` | Tap **Food** tab, tap 🥦 and other chips, a chip fills. If every group is done: "All groups done!". | New footage |
| `11_cam_hub-sweets-amber-red` | Tap 🍬 up to the limit (amber "At limit"), once more (red "Too many!"). Also tap 🍎 past its goal for "Lots!". | New footage |
| `12_phone_homework-add` | Phone screen recording: Settings, Homework, add "Math worksheet", due tomorrow. | New footage |
| `13_cam_hub-homework-appears-tick` | Hub: the new homework item appears with its due pill; a finger ticks it done and it moves to the bottom. | New footage |
| `14_cam_hub-chime-preview` | Chimes screen, preview; Hub shows the bell banner. Sound must be audible on the recording. | 1:40-1:55 |
| `15_kiro_mcp-discover-and-smoke-test` | Real Kiro session: `discover_cast_devices`, `get_receiver_health`, `run_hardware_smoke_test` (6 passed, 1 needs a human check). | 1:55-2:15 |
| `16_kiro_specs-steering-hooks-tour` | Quick scroll through `.kiro/specs`, `.kiro/steering`, `.kiro/hooks`. | 2:15-2:25 |
| `17_kiro_property-test-run` | One property test file open, then `npm run check` passing. | 2:25-2:35 |
| `18_pc_docs-kiro-development-scroll` | `docs/kiro-development.md` scrolling past NOT_FOUND, CANCELLED, touch-controls. | 2:35-2:50 |
| `19_cam_hub-final-counter` | Hub on the counter showing the family dashboard. Same angle as shot 01. | 2:50-3:00 |

## Optional and b-roll

| File name | What to film |
|---|---|
| `20_cam_hub-more-people-arrows` | Add a fourth person, then tap the **›** arrow on the Hub to scroll. Needs receiver build 13 or later. |
| `21_pc_dashboard-phone-layout` | Browser at about 390 px wide (or a real phone) showing the stacked cards. |
| `22_cam_hub-clock-closeup` | Close-up of the clock and date across the room. |
| `23_cam_finger-tap-closeup` | Close-up of a finger tapping a task chip. |
| `24_pc_family-screen-add-routine` | Family screen: add a routine from the dropdown (now stacked, so it fits). |

## Title and end cards (made in the editor, not filmed)
- `T1_title-card`: **Family HQ: Don't replace it. Reinvent it.**
- `T2_end-card`: tagline and repository link.

## Before you film
- The Hub must report receiver build 13 or later for the tabs, sweets, tutorial and arrows. Check the deploy is green, relaunch from the Displays screen, then ask me to read the Hub's version.
- Film `06` before anyone dismisses the card.
- Film `01` before launching Family HQ, because launching replaces the photo frame.
- Nothing here claims a result that wasn't recorded. The smoke test's "1 needs human check" is the audio check; say so in the voice-over.
