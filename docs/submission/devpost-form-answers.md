# Devpost form: answers to paste (DRAFT)

Fields appear in the order of the form. Anything marked **OWNER** is a fact only the owner knows; nothing is filled in for you. Check every claim before pasting, and do not submit until the video, blog, and post links exist.

## Sponsor / special prizes and category
- **Category: Frankenstein.** It matches the idea: a Nest Hub, Cast receiver, Python Cast Manager, Node server, and MCP server stitched into one product that none of them was built for.
- **Special prizes:** you can select any that apply. What the repo supports:
  - Bonus Blog Prize: needs a public blog post about Kiro, published during the submission period (draft: `devto-post.md`, still unpublished).
  - Social Blitz Prize: needs a post that **starts with** `#KiroweenHackathon26` (drafts in `social.md` now start that way).
  - Best Kiro Crew App: only if you have a separate Kiro Crew app repo. I don't know of one, so I have not written a description.
  - Startup, Student, Ghost of Kiroween Past: **OWNER** only (see below). Don't select them unless every required item is true.

## Eligibility
- Country of residence: United States (already filled in).
- Age of majority and eligible jurisdiction checkboxes: **OWNER** confirms.

## Public GitHub repo URL
```
https://github.com/brisagert-creator/family-headquarters
```
Form requirements, and what I checked:
- Public: yes (created public).
- `/.kiro` at the root and not in `.gitignore`: checked. `.kiro/` has `steering`, `specs`, `hooks`, `settings`, and `git check-ignore` reports it is not ignored; `.gitignore` has no `kiro` entry.
- **Open source license visible in the About section: OWNER to check.** The repo has `LICENSE` (AGPL-3.0). Open the repo page and confirm GitHub shows "AGPL-3.0 license" in the About sidebar. If it doesn't, the license file may not have been detected.

## URL to a working demo
```
https://brisagert-creator.github.io/family-headquarters/demo/?demo=1
```
This is the browser dashboard in demo mode (fictional family, in-memory, no server). It works only **after** the Pages workflow deploys the change that adds it (committed locally, not pushed). After the push and a green run, open the link and check that it loads; I have not seen it live. The Nest Hub part cannot be hosted: the receiver is an unpublished development receiver that only launches on devices registered in the Cast Developer Console, so judges cannot launch it on their own Hub. The video shows the Hub.

## Testing instructions (judges only, private)
```
No credentials needed.

1. Hosted demo (no install): https://brisagert-creator.github.io/family-headquarters/demo/?demo=1
   Fictional family (Morgan, Alex, Sam). Tap tasks to tick them, switch a child's card
   between the Chores and Food tabs, tap food chips (tap adds, press and hold removes one),
   tap the sweets chip past its limit to see the warning, tick homework. The "How it works"
   card shows first. Data is in memory and resets on reload. Settings, Displays and chimes
   need the server and are not in the hosted demo.

2. Run it yourself (Node 24):
   git clone https://github.com/brisagert-creator/family-headquarters
   cd family-headquarters
   npm install
   npm run build
   copy .env.example .env      (set FHQ_TIMEZONE)
   npm run start:server        then open http://127.0.0.1:18080
   Settings needs a parent PIN, created on first run from the same computer.
   npm run check              runs typecheck, lint, and the unit and property tests.
   npm run test:cast          runs the Cast Manager tests (Python venv, see docs/install.md).

3. Nest Hub: needs a Nest Hub registered in the Cast Developer Console, so judges cannot
   reproduce it. The video shows it on a real Nest Hub Max; hardware notes and every
   failure are in docs/kiro-development.md.
```

## How the project meets the main technology requirement (Kiro)
Paste (about 250 words; every item below exists in the repo):

> Family HQ was built with Kiro from the first commit. Steering: six files in `.kiro/steering` (product, tech, structure, hardware integration, privacy and security, quality) set rules the agent followed, such as "only the Cast Manager talks to devices", "a simulated device is never presented as physical", and "pure logic takes an injected clock". Specs: eight specs in `.kiro/specs`, each with EARS requirements, a design, tasks that name requirement IDs and test files, and correctness properties; later features (food groups, homework, sweets limits, a how-it-works card) were added to the spec first, then built. Property-based tests: fast-check and Hypothesis tests derived from the spec properties (for example "no chime plays twice across restarts"); a property failure exposed an MCP tool leaking an app ID. Hooks: eight hooks in `.kiro/hooks` (privacy scan, hardware-prototype guard, push gate, quality check after tasks, docs sync, contract and migration checks), which fired in real sessions and one of which hung and was fixed. MCP: a custom MCP server (`mcp-server/`, nine tools) lets Kiro discover the Nest Hub, launch and stop Family HQ, read receiver health and run a smoke test (6 passed, 1 needs a human check); using it on the real Hub found why touch failed, an invisible Cast `<touch-controls>` overlay. Agent debugging on hardware: Kiro read tap counters over the Cast channel and added hit tests. Not used: Kiro powers and custom agents. The development log, `docs/kiro-development.md`, records each decision, failure, and fix as it happened.

(OWNER: if you used custom agents or powers in a way I haven't seen, add them. Don't claim any you didn't.)

## Pre-existing code or work
Paste:

> None. The repository's first commit is dated 2026-12-02 (verify against the hackathon's submission period). GitHub generated the initial `LICENSE` and a stub README. Everything else was written during the hackathon with Kiro. Third-party code is limited to standard dependencies installed from npm and PyPI (React, Vite, Express, ws, Zod, PyChromecast, FastAPI and others, listed in `package-lock.json` and `cast-manager/pyproject.toml`) and Google's Cast Web Receiver framework, loaded from Google's CDN. Household task templates and the MyPlate and American Heart Association guidance used for food goals are cited in the code and docs.

**OWNER:** I only know what was built in this repo. If you reused code from another project (including any private Cast project of yours), disclose it here.

## Bonus prizes
- **Social Blitz:** URL to your post once posted. Draft is in `social.md`; it must start with `#KiroweenHackathon26`.
- **Blog Prize:** URL to your public post once published. `devto-post.md` is a draft with `published: false`; it covers the first features and does not yet mention food groups, homework, sweets limits, or the tutorial card. Publish it during the submission period.
- **Startup, Student, Best Kiro Crew:** leave unselected unless true. These need LinkedIn profiles, emails, school details, or a separate repo that I can't provide.

## Other fields (OWNER)
- Registered for Kiroween 2025 (Ghost of Kiroween Past)? Only you know; it is verified by Devpost.
- Submitter type, organization name, sponsor-employee question (a "Yes" disqualifies): yours to answer.
- How much the hackathon helped you learn, and how likely you are to use Kiro again: your own opinion.

## Before you submit
- [ ] Push; the Pages workflow is green; the demo link loads.
- [ ] Video uploaded and linked in the main Devpost description (not in this form).
- [ ] Devpost description refreshed (`devpost.md`): test counts and new features (done in the draft).
- [ ] About sidebar shows the AGPL-3.0 license.
- [ ] Blog published, post published, both links work.
- [ ] `npm run scan:privacy:history` clean again, and only fictional names on screen in the video.
