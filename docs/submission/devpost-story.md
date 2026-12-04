# Devpost story (owner's draft, fact-checked and edited 2026-12-04)

Text in [brackets] is for the owner to confirm or delete. Everything else matches what the repo does today.

## Inspiration

As a mother of four, a homeschooling parent, and a software engineer, I'm always looking for ways to simplify our household routines and help my children become more independent.

I was interested in dedicated digital family calendars and household management displays, but I couldn't help questioning why I needed to purchase another expensive device, potentially with another monthly subscription, when I already owned a perfectly capable Google Nest Hub Max.

It made me consider a bigger problem: how much of our technology becomes outdated simply because of software limitations rather than hardware limitations?

What if, instead of constantly purchasing new electronics, we could use AI-assisted engineering to unlock new capabilities in the devices we already own?

That's where Family Headquarters began.

## What it does

Family Headquarters (Family HQ) turns a Google Nest Hub Max, or any old laptop, tablet, or computer with a browser, into a private, interactive family command center. Kids tap their tasks on the Hub's own touchscreen, and every screen in the house updates at once.

What works today:

- A dashboard you can read across the room: a large clock, one card per person, progress rings, and announcements
- Family profiles with their own routines and chores, from 36 editable templates (morning, school prep, bedtime, pet care, and more), with picture icons for young children
- A homework list that parents add to from a phone, shown in the same list as the chores
- Food-group tracking for children, based on USDA MyPlate for their age, plus a daily sweets limit based on the American Heart Association's added-sugar guidance. Families can change every number
- Scheduled chimes to encourage time awareness, with quiet hours
- A parent PIN for settings, and onboarding for different kinds of households
- All household data stored in one file on your own computer, with no cloud account

Rather than requiring families to buy proprietary hardware, Family HQ makes household management more accessible by using technology they may already own.

Privacy is a fundamental part of the design. Family information, particularly information about children, shouldn't need to live in a third-party cloud database simply to manage everyday responsibilities.

[Analog clock, a visual schedule, and a fuller homeschool planner are not built yet. They are in "What's next" below, not here.]

## How I built it

The project is built around one question: could I turn a Google Nest Hub Max into an interactive application display rather than only casting media to it?

I used a custom Google Cast Web Receiver, which the Hub loads as a real web app, and a Python service built on PyChromecast and FastAPI (the Cast Manager) to discover the Hub and manage the Cast session. [If you explored the Cast SDK before this repository existed, say so here. See the note below.]

The first design problem was data. The receiver page is served over HTTPS (GitHub Pages), so it can't talk to a plain-HTTP server on a home network. Instead of tunneling a family's data through the internet, the Cast Manager relays it over the Cast connection it already holds. Nothing leaves the home network except the page load itself.

The architecture:

- **Google Cast Web Receiver** for the interactive display on the Hub
- **Python, PyChromecast, and FastAPI** for device discovery, sessions, and the relay
- **React and TypeScript** for the dashboard, in the browser and on the Hub
- **Node.js and Express** for the application server, with Zod validating every message
- **SQLite** for private, local data with versioned migrations
- **WebSockets** for real-time updates
- **A custom MCP server** that lets Kiro discover and diagnose the real Hub

The household application is separate from the hardware-specific code, so other displays could be supported later. The long-term goal is to let families turn old laptops and desktops into dedicated household servers. [Docker packaging is not built; I removed it from the list above.]

## How I used Kiro

Kiro turned an experimental hardware integration into a structured software engineering project, and I stayed in charge of the decisions and the product.

- **Steering files** set the rules before any code: privacy, accessibility sizes, "only the Cast Manager talks to devices", and "a simulated device is never presented as real hardware".
- **Eight specs** with requirements, designs, and tasks. New features (food groups, homework, sweets limits, a how-it-works card) went into the spec first, then were built.
- **Property-based tests** derived from the specs. One of them caught a real bug where a diagnostics tool could expose a private app ID.
- **Eight agent hooks** that run a privacy scan, guard the hardware prototype, and check docs and quality. They fired in real sessions, and one hung and had to be fixed.
- **A custom MCP server** let Kiro discover, launch, and test the real Nest Hub. Its smoke test passed six checks, with one left for a human to confirm.

This mattered because Family HQ combines technologies that weren't designed to work together. Kiro helped me work through reconnection, scheduling reliability, local persistence, and privacy before they became bugs, and then helped debug the ones that still showed up on real hardware.

## Challenges I faced

A Nest Hub doesn't have a normal way to install a third-party app, and real hardware disagreed with our assumptions more than once:

- The Hub reported `NOT_FOUND` for the app until it was rebooted, then `CANCELLED` because another Cast app on the network kept relaunching itself.
- Touch did nothing at first. Kiro read tap counters over the Cast channel, added more diagnostics, and found that Google's invisible `<touch-controls>` overlay was sitting on top of every button. One line of CSS fixed it.
- Our discovery cleanup closed a network resource that the next connection needed. Simulated tests passed. The first real run caught it.
- Keeping the dashboard on the Hub through the day, without taking over when someone else is using it, and playing chimes exactly once.

These challenges showed me why testing on physical hardware matters. Every one of these surprises is written down in the project's development log.

## What I learned

This project changed how I look at consumer electronics. Hardware can stay capable long after its original software stops meeting our needs. Sometimes the missing piece isn't a faster processor or a new device. It's a different way of connecting what we already have.

I also learned that AI doesn't have to be a feature of the finished product to be valuable. Family HQ has no AI in it at runtime. AI was the tool that made building it possible.

An honest limit: the Cast receiver still needs a Cast app ID registered with Google and Google's Cast service to launch, and right now it runs as an unpublished development receiver that only works on devices I registered. Family HQ makes the device more useful. It doesn't remove the dependence on Google.

## What's next for Family Headquarters

Family HQ is the beginning of a larger exploration into technological upcycling. Next I want to add an analog clock, visual schedules and reminders, announcements that expire, time windows that move the current routine to the top, stars and streaks for kids, and a fuller homeschool planner. I also want to simplify installation (including Docker), support more displays, and test on more Cast devices.

Ultimately, I want to challenge the assumption that innovation always requires purchasing something new. Sometimes the most sustainable new technology is the technology that's already sitting in our homes.

**Don't replace it. Reinvent it.**
