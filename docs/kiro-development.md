# Kiro Development Record

This file records what actually happened. Entries are added when they occur. Empty sections mean nothing has happened yet.

Entry format: **Problem / Kiro capability / Action / Observed outcome / Files**.

## Steering influencing implementation
1. **Python version.** Problem: the dev machine has Python 3.14.8, and PyChromecast's dependencies may lack wheels there. Capability: steering (`tech.md`). Action: recorded Python 3.12/3.13 as the target and made 3.14 an unverified assumption (A4) instead of assuming it works. Outcome: decision recorded; verification still pending. Files: `.kiro/steering/tech.md`, `docs/hardware-assumptions.md`.
2. **SQLite driver.** Problem: native modules can fail to compile on Windows. Capability: steering. Action: chose built-in `node:sqlite` with a documented fallback. Outcome: pending verification (A7).

## Specs clarifying requirements
1. **DST policy for chimes.** Problem: "chime at 02:30" is ambiguous on spring-forward (time doesn't exist) and fall-back (time occurs twice). Capability: writing EARS requirements for spec 05. Action: R5.8 and R5.9 fix the behavior (skip gaps, fire overlaps once) before any code exists, and property P5.8 was derived from them. Outcome: policy was decided at requirements time; implementation results will be added when tests run. Files: `.kiro/specs/05-chime-scheduling/`.
2. **Hardware boundary.** Problem: the dashboard could be tempted to query devices directly for speed. Capability: steering plus spec 03/04. Action: all device calls are routed server -> Cast Manager and the DTO omits addresses by default (R4.9, P4.3). Outcome: design-level only so far.

Note for the write-up: these are design-time clarifications. A comparison with an unstructured prompt-driven run has not been done, so no such claim is made.

## Hooks catching issues or automating validation
_None triggered yet._

## Property-based tests
1. **Chime scheduler and synthesizer (spec 05).** Capability: fast-check properties P5.0-P5.7 derived from R5.x, plus deterministic DST examples for America/New_York. Observed outcome: 39 tests pass in `npm run check` (run 2026-12-02). **No counterexamples were found**, so no code fixes are attributed to property testing.
   - One test failure occurred during authoring: P5.7a timed out (5 s) because the test called `expect` once per audio sample. This was a defect in the test, not in the synthesizer. Fix: aggregate finite/peak checks, then assert once, and lower runs to 30.
   - Files: `packages/shared/src/chime/*.test.ts`.
2. **Household logic and migrations (specs 01, 06).** Properties P1.1-P1.6 (fast-check), P6.2, P6.3, P6.4 pass; `npm run check` reports 61 passing tests (2026-12-02). **No counterexamples found.** Two non-property defects surfaced during authoring and were fixed: a TypeScript `override` conflict on `Error.cause` in `MigrationError`, and a lint import-type error. Only migration 001 exists, so no data-preserving migration property (P6.1) was written, per R6.9.
   - Files: `packages/shared/src/household/`, `packages/server/src/db/`.
   - Not yet covered: other zones' DST rules as deterministic examples; Hypothesis tests (no Python code yet).

## Hardware-found defects
1. **Shared Zeroconf closed by discovery cleanup (2026-12-02).** Problem: first real run against a Nest Hub Max. Discovery succeeded, but the following connect failed with `Zeroconf instance loop must be running`. The 25 simulated tests could not reveal this because the simulated adapter has no Zeroconf. Action: read PyChromecast's source (`CastBrowser.stop_discovery()` calls `zc.close()` on whatever instance it holds, even one passed in); changed discovery to use its own throwaway Zeroconf and keep a separate long-lived one for connections. Outcome: connect now works on the physical device (state `connected`). Files: `cast-manager/family_hq_cast/adapters/pychromecast_adapter.py`. No automated regression test exists for this; only the hardware test `tests/hardware/test_physical.py` (skipped by default) would cover it.
2. **Launch failures were opaque.** The device's reason code (`NOT_FOUND`) was hidden behind a generic `adapter_error`. Action: added a launch-failure listener and a `launch_rejected` error code that carries the reason. Outcome: the same failing launch now reports `Device rejected the launch (NOT_FOUND)`.

3. **Touch never reached the receiver's button (2026-12-02, Nest Hub Max).** Problem: the owner tapped the test button and its counter stayed at 0. Action, step by step: (a) read the counter over the Cast custom channel to confirm 0 taps independently of what the screen showed; (b) added `touchScreenOptimizedApp: true` per Google's smart-display guide, which by itself did not fix it; (c) added per-event counters, which showed touches reaching the document (17, then 28) but not the button; (d) added a hit test and last-touch target, which reported `touch-controls` as the top element at the button's center and as the target of a touch inside the button. Outcome: identified the Cast framework's `<touch-controls>` overlay as the cause; hidden with CSS in receiver v4. Observed after deploying v4: the hit test reports `button#tap` as the top element, and the owner's taps registered (4 taps; pointerdown, touchstart, and click each counted 4), read back from the device over the Cast channel. Files: `packages/web/receiver-bootstrap/index.html`.

## Hardware milestone: interactive dashboard on a Nest Hub Max (2026-12-02)
- Setup: Cast Manager (PyChromecast adapter) on 127.0.0.1:18765 and the Node server on 127.0.0.1:18080 on the dev PC; receiver v5 served from GitHub Pages; fictional demo household.
- Observed by the owner: the Hub showed the member cards, and tasks could be tapped and untapped.
- Verified independently: the server's `/api/snapshot` afterwards listed 5 completed tasks (revision 18), so touch events traveled Hub -> Cast channel -> Cast Manager -> /bridge -> server -> SQLite.
- Server -> Hub direction: a task set through the server's browser WebSocket (`t-morgan-dishes`) returned `ok: true`, and the owner confirmed it appeared as done on the Hub without touching it. Both directions work live.

## Hardware milestone: launching from the Displays screen (2026-12-02)
- The owner ran a five-step checklist in a browser on the dev PC (`http://127.0.0.1:18080/#/displays`) against the Nest Hub Max: card shows physical device and state; Stop returns the Hub to its home screen; Launch turns it back into the dashboard; Test display shows the striped pattern; Test audio plays the chime. Owner's report: "Everything works!"
- This is the first audio check. It is recorded as owner-reported; the software itself can only report that the receiver's AudioContext was running.

## Spec-driven design decisions
1. **Receiver data path (2026-12-02).** Problem: the receiver is served over HTTPS (GitHub Pages) and so cannot reach a plain-HTTP server on the LAN; a Nest Hub cannot trust a private CA. Capability: spec design section with an options table (public tunnel, real domain + public cert, relay over the Cast channel). Decision: relay over the Cast connection the Cast Manager already holds. Outcome: no internet exposure of household data, no certificates, and the Cast Manager stays the only hardware boundary. Limitation recorded in the spec: LAN-trust model until pairing/HMAC (spec 04). Files: `.kiro/specs/03-google-cast-integration/design.md`.

## Property test that caught a real gap: MCP health pass-through (2026-12-02)
- Problem: `get_application_health` spread every field of the Cast Manager's `/health` reply into its output. The real Cast Manager does not send the app id today, so nothing leaked, but any future field would have passed straight through to Kiro.
- Capability: property P8.3 ("no tool output contains addresses, UUIDs, or other app ids") run against a fake backend that deliberately includes an `app_id`, a host, and a UUID.
- Observed: the first run failed on `get_application_health` with `"app_id":"SECRETID"` in the output. All other tools passed.
- Fix: allow-listed health fields in the tool, and `app_id` added to the redaction drop-list. `npm run check`: 101 passing afterwards.
- Files: `mcp-server/src/tools.ts`, `mcp-server/src/redact.ts`, `mcp-server/src/tools.property.test.ts`.

## MCP server protocol check (2026-12-02)
- Started over stdio with the SDK's own client against the running services: 9 tools listed (4 annotated as changing hardware); `get_application_health` returned live server and Cast Manager health; `launch_family_hq` with `deviceId: "ALL"` was rejected by input validation (MCP error -32602) before reaching the backend.
- Kiro's permission rules deny the agent writing `.kiro/settings/`, so the Kiro MCP config is provided as `mcp-server/kiro-mcp.example.json` for the owner to copy. Use from Kiro is recorded below only once it happens.

## First use of the MCP tools from Kiro (2026-12-02)
- After the owner copied the config into `.kiro/settings/mcp.json`, Kiro listed the nine `family-hq-hardware` tools. First calls: `get_application_health` returned `server: reachable` but with no fields, and `castManager: cast_manager_unavailable`; `discover_cast_devices` returned a structured `cast_manager_unavailable` error.
- Diagnosis: both services were healthy on 18080/18765 and `.env` already had those ports. The MCP process had evidently started (when the config file appeared) before `.env` was edited, so it used the old defaults 8080/8765. An unrelated local program on 8080 answered `/api/health` with `{"ok":true,"db":"ok"}`, which the tool counted as "reachable".
- Fix: `get_application_health` now requires Family HQ's own health fields and reports `unexpected_response` otherwise, and it shows the port it checked; the startup log states the ports and that settings are read once. Regression test added (102 passing).
- Restart: "reconnect" from the MCP view did not replace the process (same PID, start time 19:58). Toggling `"disabled"` true -> false in `.kiro/settings/mcp.json` did (new process at 20:06), matching Kiro's documented "entries that changed are restarted".
- After restart, from Kiro: `get_application_health` -> both services reachable on 18080/18765, adapter `pychromecast`, source `physical`. `discover_cast_devices` -> 1 device, "Kitchen display", Google Nest Hub Max, `physical`, `app_running`. `get_receiver_health` -> receiver v5, relay `connected`, no errors. `get_scheduler_status` -> `not_implemented` (accurate).
- `run_hardware_smoke_test` (owner-approved; includeAudio false, stopAfter false) on the Nest Hub Max: 6 passed, 0 failed, 1 needs_human_verification (display test), 1 skipped (audio). The owner confirmed the striped display-test pattern appeared on the Hub.

## Chime runner (spec 05 tasks 5.6-5.8, 2026-12-02)
- **Property-test runtime exposed a per-tick cost.** The property "with regular ticks and no outages, every scheduled slot is broadcast exactly once" first timed out (>200 s), then took 80 s at reduced size. Cause: every 1 s tick re-ran the full slot evaluation (about 1,700 `Intl` calls). That was correct but wasteful for an always-on home server. Fix: cache the next slot's instant and skip evaluation until it arrives. The same suite then ran in 7 s, and all 8 runner properties (no duplicates across restarts/outages/repeated ticks, completeness, quiet hours, catch-up expiry, preview not moving the cursor, invalid config kept out) still passed. No counterexample was found for the correctness properties.
- Spec-driven decision: delivery is at-most-once. The cursor is saved before broadcasting, and the Cast bridge drops chimes while disconnected rather than queueing them, because R5.7 forbids playing an expired chime after reconnection.
- Contract test extended: a server-built chime message passes the Cast Manager's real `/bridge` validation, and the MCP `get_scheduler_status` tool parses the real `/api/scheduler` reply.
- **First scheduled chimes (2026-12-03, Nest Hub Max, receiver v6).** Custom times 16:59, 17:00, 17:01 (America/Chicago). Server log: `17:00` and `17:01` each sent once to browsers and displays. The owner reported hearing it "twice"; the agent checked `get_scheduler_status` and the log before accepting this, to rule out a duplicate. 16:59 did not fire because chimes were switched on after it passed, and enabling resets the cursor (by design). Caveat: the PC's browser dashboard also plays chimes, so whether the Hub itself was the source was not separately confirmed.
- Observed overnight: Family HQ was no longer running on the Hub the next afternoon (not stopped by the agent; cause unknown). There is no automatic relaunch yet; noted as a follow-up.
- **Owner-found UI defect (2026-12-02):** "set time didn't work". Diagnosis via the MCP `get_scheduler_status` tool and the server log: four previews had been sent, but no setting had been saved. Reproducing the requests showed the API behaving correctly. Choosing "At set times" with no times was rejected (custom mode needs at least one time, R5.15), so the mode never changed and the times field (shown only in custom mode) never appeared. Time inputs also saved half-typed values, which were rejected. Fix: the screen keeps a local draft, validates it with the shared `ChimeConfigSchema`, saves only valid drafts (debounced), shows a hint otherwise, and uses an "Add time" control. The server-side rule was right; the UI design ignored it.

## Homework (2026-12-04, owner idea)
- Owner asked for "homework stuff" that is quick and good for the video. Spec 01 extended (R1.20-R1.23) first; same patterns as food: absolute `homework.set`, relayed over Cast, shared pure rules for what a card shows.
- Migration 003 (homework table). The data-preservation property from migration 002 was generalized to "every later migration keeps v1 data", so it covers 003 automatically; no counterexample. Database backed up before the migration ran on the owner's data.
- Adding homework is parent-only (consistent with R7.6: kids view and tick). The quick-add screen is designed for a phone.

## Food groups (2026-12-04, owner idea)
- Problem: the owner asked for a per-kid food-group checklist ("3 veggies, 2 meats, 3 dairy or something like that") and to use the web for children's diet guidance.
- Capability: web search for the source; spec 01 extended with R1.15-R1.19 before coding.
- Source chosen: USDA MyPlate daily amounts by age (Dietary Guidelines 2020-2025), cross-checked between a tabulated summary and USDA MyPlate Plan sheets for ages 4-8. Converted to kid-countable taps (½ cup fruit or veg, 1 oz grains or protein, 1 cup dairy), lower amount where boys and girls differ, every goal editable, "not medical advice" shown.
- Spec-driven decision: food updates send an absolute count (`food.set`), not "+1", so duplicated delivery over the Cast relay cannot double-count. A property test checks that any sequence of sets ends at the last value per group and never touches untracked members.
- First real data-transforming migration (002), so spec 06's P6.1 property was written: random v1 households keep every row and relationship. No counterexample found. The owner's database was backed up to `data/backup-before-migration-002-*` before the migration ran on it.
- Caught by a test: the Cast Manager's key allow-list edit failed silently (the line had been reformatted by ruff), so `group` and `count` would have been stripped from food taps coming from the Hub. The new relay test failed until the allow-list was fixed.
- Not yet verified on the Hub (needs receiver v7 deployed).

## Batch build: parent PIN, onboarding, template library, keep-alive (2026-12-03)
- Built while the owner was away; the owner tests afterwards. Server-side features have unit, property, and HTTP tests. The new web screens have **not** yet been used by a person.
- **Isolated end-to-end smoke run** (separate server on 18091 with a throwaway database, simulated Cast Manager on 18766, so the owner's real PIN and data were untouched). All 20 steps behaved as intended: admin routes refused before a PIN exists; setup signs in; onboarding replaced the demo family (demo flag off, household renamed); routine and announcement added; turning keep-on on relaunched Family HQ on the idle simulated display immediately; logout locks admin again; wrong PIN refused; right PIN accepted.
- **Process-environment leak (agent mistake).** Background processes started from the agent share one environment. After the smoke run, the restarted "real" server came up on port 18091 with the throwaway database path, and the Cast Manager likely carried the fake app ID `SMOKE001`. Noticed from the server's startup line and fixed by restarting both with `Remove-Item Env:FHQ_*` first. The owner's database and the Hub were not affected. This probably also explains the "Empty database: seeded" seen at 2026-12-02 20:46 after an earlier smoke run.
- **Encoding mistake (agent).** Editing `App.tsx` with PowerShell 5's `Get-Content`/`Set-Content` re-encoded UTF-8 as Windows-1252 and garbled every emoji. Found when re-reading the file; restored from git, re-applied with the file-edit tool, and all publishable text files scanned for mojibake (none).
- **Hub not answering after restart.** Discovery still finds the Nest Hub Max, but its Cast connection times out (`wait` after 8 s), including in a direct PyChromecast script that bypasses Family HQ's adapter. Not caused by this batch (the failure happens before any new code runs). Later the same evening the owner reported Family HQ running on the Hub, and `discover_cast_devices` showed it `app_running` with no error; the cause of the outage is unknown.

## Hooks firing in a real session (2026-12-02)
- Despite the "active on the next session start" message, the hooks loaded in the same session. `data/hook-log.jsonl` recorded, from 20:23 onward: `protect-poc` allowing the agent's own `fs_write`, `str_replace`, and shell calls; `privacy-scan` passing on two Markdown saves (about 0.75 s each); `gate-push` running the history scan on a shell command that contained `git push` in its text (allowed, clean).
- Observed input shape: PreToolUse sends `session_id, hook_event_name, cwd, tool_name, tool_input`; PostFileSave sends `session_id, hook_event_name, cwd, file_path`.
- **Defect found by the hook firing for real:** the PostTaskExec quality hook ran for over 5 minutes. It had started no child process: the script was blocked reading stdin, which Kiro does not close for PostTaskExec (it does for the other events). The dry runs had piped closed input, so they could not show this. Fix: stdin is read with idle and total time limits; reproduced with stdin held open, the hook now finishes in about 2 s. The stuck process was stopped. Files: `scripts/hooks/read-hook-input.mjs`.
- `docs-sync` (agent hook) fired on saving `packages/shared/src/chime/config.ts`, a chime schema module, because its matcher `[\\/]config\.(ts|py)` matched any file named config. The agent checked as instructed (no install-relevant change), and the matcher was narrowed to the server and Cast Manager config and entry-point files.
- `gate-push` matches "git push" anywhere in the command text, so it also scanned when the phrase only appeared inside a string. Harmless (an extra 1 s scan), noted as a known false trigger.

## Hooks: built and dry-run tested (2026-12-02)
- Eight hooks in `.kiro/hooks/` (see `docs/hooks.md`).
- Dry runs before enabling: `protect-poc.mjs` with 7 sample PreToolUse inputs. The first run let `Remove-Item -Recurse hardware-poc` through (the folder pattern required a `/` or `\` before the name); fixed, and all 7 cases then matched expectations, including not blocking a docs file that merely mentions the folder.
- Privacy scan self-test: planted fake leaks plus the real Cast app ID (copied from `.env`, never printed) in a temporary file; all five rules fired; repo and full git history are clean.
- The new contract test's first run failed on `stop_family_hq`. Cause: the recording script had not captured `POST /devices/sim-kitchen/stop`, so this was a gap in the test, not drift between Python and TypeScript. Fixed by recording that route.

## Defects found by local smoke runs (not by unit tests)
1. **Cast Manager `/bridge` WebSocket unusable under uvicorn.** The relay tests passed because FastAPI's TestClient does not use uvicorn. Running the real processes showed `No supported WebSocket library detected` and the server's bridge stayed `disconnected`. Fix: `websockets` added to `cast-manager/pyproject.toml`. After the fix the server reported `bridge: connected`.
2. **"Demo" label lost after a failed first start.** The first server start failed on a busy port after it had already seeded the demo data; the second start saw a non-empty database and reported `demo: false`. Fix: the seed now persists a `demo_seeded` setting, with a regression test in `packages/server/src/household/service.test.ts`.

## MCP-assisted hardware interaction
_None yet._

## AI-assisted debugging
_None yet._

## Sweets and over-goal highlights (2026-12-04, owner idea)
- Problem: kids can tap any group as often as they like; the owner wanted a sweets limit with a warning, and a "too much" highlight for food groups as a percentage over the age-based goal.
- Capability: web search. The AHA 2016 statement gives at most 25 g (about 6 tsp) added sugar a day for ages 2-18. One tap is modeled as one small treat (about 8 g), so the default limit of 3 stays under 25 g. This is an approximation for counting, not a measurement.
- MyPlate amounts are targets, not maximums, so no published "too much" threshold exists. The percentage (default 50, editable 10-300) is a household choice, stated as such in the UI. Vegetables never warn.
- Spec 01 extended first (R1.24-R1.26). Migration 004 rebuilds `food_servings` because SQLite cannot change a CHECK constraint in place; the "every later migration keeps v1 data" property covers it. Database copied to `data/backup-before-migration-004-<timestamp>/` before the server ran it on the owner's data; the server logged "Applied migrations: 4" and the live snapshot showed sweets and `warnAbove` for the demo members.
- Warning states use a text note and a border style as well as color. Receiver build 9.
- Validation run: `npm run check` (176 passed, 1 skipped), `npm run build`, `npm run test:cast` (30 passed, 2 skipped), `npm run scan:privacy` (0 errors). Not yet seen on the Hub.

## How-it-works card (2026-12-04, owner idea)
- Problem: undoing a food tap is press-and-hold, which nobody discovers. The owner rejected a visible undo button and asked for a tutorial instead.
- Spec 01 extended first (R1.27-R1.29). The "seen" flag lives in the existing `settings` table, so there is no migration and no backup was needed. The snapshot carries `tutorial: true` until someone dismisses it, so the Hub and every browser agree.
- `tutorial.dismiss` goes over the WebSocket and the Cast relay (Cast Manager `EVENT_TYPES` gained one entry). Showing it again is parent-only: `POST /api/admin/tutorial` behind the PIN guard, from a Settings button. The dashboard cannot re-show it.
- Kept simple on purpose: one dialog with four icon steps and a 72 px "Got it" button, not a guided overlay.
- Validation run: `npm run check` (180 passed, 1 skipped), `npm run build`, `npm run test:cast` (30 passed, 2 skipped), `npm run lint:cast`, `npm run scan:privacy` (0 errors). Server and Cast Manager restarted; the live snapshot reports `tutorial: true`. Not yet seen in a browser or on the Hub (receiver build 10).

## Card tabs (2026-12-04, owner idea)
- Problem: with homework, food chips and sweets, a card could outgrow the 1024x600 Hub and scroll. The owner asked for Food to be its own tab beside the chore list, with homework part of the chores.
- Spec 01 R1.30. Chores (tasks plus homework) and Food are separate scrolling panels; both stay mounted so a food tap that is waiting for the server is not lost when switching tabs. The Food tab shows a warning mark for sweets over the limit or a "Lots!" group. Receiver build 11.
- Validation: `npm run check` (180 passed, 1 skipped) and `npm run build`. Layout not yet seen at 1024x600 or on the Hub.
- Follow-up from the owner while filming: homework and chores should share one scroll bar, with finished items at the bottom. My first reading ("homework in the same tab") was wrong. Homework rows are now items in the same list as tasks (R1.31), ordered by a pure function with a property test (nothing lost, no open item after a finished one). A finished item moving to the bottom as soon as it is tapped is intended.
- Found while filming (owner): the homework due pill ("Tomorrow") covered the title, and card sizes shifted with content. Fix, CSS only: each homework row now stacks the title (wraps, two lines at most) above the due pill, the row is 72 px like a task, and all member cards share one grid row so they are the same size, with the chore and food panels scrolling inside. On a phone each card gets a fixed height and the page scrolls. Receiver build 12. Not yet viewed on the Hub; check long homework titles at 1024x600.
- Correction from the owner: I misread "fixed size". The card size with three kids was right; the problem was more people squeezing the cards. Now every card is a third of the row width (never under 280 px), and a fourth person and beyond scroll sideways, with snap points and ‹ › buttons that appear only when there is more to see (swiping may not be obvious on the Hub). Phones stack the cards and hide the buttons. Receiver build 13. Not yet viewed on the Hub, so whether swiping works on the Hub's touch screen is untested.

## Developer-directed architectural decisions
- The brief mandates: Cast Manager as sole hardware boundary, no publication, no license decision, fictional data only.

## Challenges and limitations
- No Docker on the dev machine; Compose files can't be tested here.
- Existing `LICENSE` is AGPL-3.0, created by the GitHub initial commit. It is unchanged pending the owner's approval.
