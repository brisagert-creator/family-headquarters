# Family HQ: Community Edition

**Don't replace it. Reinvent it.**

Family HQ turns a Google Nest Hub you already own (or any old tablet, laptop, or browser) into a touch-friendly household command center: a big clock, each person's routines and tasks, progress rings, announcements, and gentle hourly chimes. It runs on your own computer, keeps your family's data in a local file, and needs no cloud account or subscription.

> Built for Kiroween 2026 (Frankenstein category) with Kiro. See [how Kiro was used](docs/kiro-development.md).

**Try it without a Nest Hub:** the browser demo (fictional family, nothing stored) is published at <https://brisagert-creator.github.io/family-headquarters/demo/?demo=1> once the Pages workflow has run with the demo step. Or run it locally: `npm run dev:web`, then open <http://localhost:5173/?demo=1>.

## What it does
- **Dashboard** for across-the-room reading: large clock, one card per person, 72 px tap targets for kids, light and dark themes, burn-in protection.
- **Real interactive app on a Nest Hub**: a custom Google Cast Web Receiver, not screen mirroring. Kids tap tasks on the Hub's touchscreen; changes show on every screen at once.
- **Displays screen**: find the Nest Hub on your Wi-Fi, tap *Launch*, and the Hub becomes the dashboard. Optional *Keep Family HQ on this display* relaunches it when the Hub drops back to its home screen, but never interrupts another app.
- **Homework**: parents add assignments (subject, due day) from any device; they show on the kid's card as *Due today*, *Tomorrow*, or *Overdue*, and kids tick them off on the Hub.
- **Food groups** for kids: fruit, veggies, grains, protein, and dairy chips on each child's card, with daily goals from USDA MyPlate by age (editable; general guidance, not medical advice). Tap to add a serving, hold to take one away. A sweets counter has a daily limit (default 3 small treats, based on the American Heart Association's 25 g added-sugar guidance), and any group is flagged "Lots!" when it passes its goal by a percentage you choose.
- **Onboarding** for families with young or school-age children, couples, roommates, or one person, with suggested routines you can accept, change, or skip.
- **Routine library**: 36 editable templates across 16 categories (morning, bedtime, hygiene, school prep, homework, chores, kitchen, laundry, pets, exercise, reading, meal prep, and more), stored as JSON packs in [`templates/`](templates/).
- **Chimes**: hourly, half-hourly, quarter-hourly, or set times, with quiet hours, sounds, repetitions, and volume. Each chime plays once, even across reconnects and restarts.
- **Parent PIN** protects settings, displays, and the family list. Kids can still tick tasks without it.
- **Browser demo mode** with a fictional family: open the dashboard with `?demo=1`.

## Quick start (browser only, no Google hardware)
Requires Node.js 24.

```powershell
npm install
npm run build
Copy-Item .env.example .env   # then set FHQ_TIMEZONE to your time zone
npm run start:server
```
Open http://127.0.0.1:18080. The first start shows a fictional demo family. Go to **⚙️ Settings** to create a parent PIN and set up your own household.

To put it on a Nest Hub you also need the Cast Manager (Python) and a registered Cast receiver: see **[docs/install.md](docs/install.md)**.

## How it fits together
```
Browser / tablet ─┐                      ┌─ SQLite (local file)
                  ├─ Family HQ server ───┤
Nest Hub ◄─Cast── Cast Manager ◄─/bridge─┘
Kiro ─MCP─► Hardware Diagnostics MCP server ─► Cast Manager
```
The Nest Hub loads the receiver page from HTTPS (GitHub Pages) and receives all data **over the Cast connection** the Cast Manager already holds, so household data never leaves your network. Details: [docs/architecture.md](docs/architecture.md).

## Honest limits
Family HQ still depends on Google's Cast infrastructure: the Hub launches the receiver through a Cast app ID registered with Google, and an unpublished (development) receiver only runs on devices whose serial numbers are registered in the Cast Developer Console. See [docs/cast-limitations.md](docs/cast-limitations.md) and [docs/security.md](docs/security.md).

## Documentation
| | |
|---|---|
| [Install](docs/install.md) | Browser-only and Nest Hub setup, configuration |
| [Architecture](docs/architecture.md) | Components, data flow, design decisions |
| [Troubleshooting](docs/troubleshooting.md) | Launch errors, discovery, touch, audio |
| [Cast limitations](docs/cast-limitations.md) | What Google Cast requires and allows |
| [Security](docs/security.md) | Parent PIN, network exposure, known limits |
| [Testing](docs/testing.md) | Unit, property-based, contract, and hardware tests |
| [MCP server](docs/mcp.md) | Hardware diagnostics tools for Kiro |
| [Hooks](docs/hooks.md) | Kiro agent hooks in `.kiro/hooks` |
| [Kiro development record](docs/kiro-development.md) | What actually happened while building it |

## Status
Working on a physical Google Nest Hub Max: launch, two-way touch, live sync, chimes. Verified results and open questions are in [docs/hardware-assumptions.md](docs/hardware-assumptions.md).

## License
[GNU Affero General Public License v3.0](LICENSE). You can use, change, and share Family HQ; if you run a modified version as a service for others, you must share your changes under the same license.
