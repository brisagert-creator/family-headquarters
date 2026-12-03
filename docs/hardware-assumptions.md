# Hardware-Dependent Assumptions

Status values: `unverified`, `verified (date, device, operator)`, `refuted`. Nothing here is verified yet.

| ID | Assumption | Status | How to verify |
|---|---|---|---|
| A1 | A Nest Hub loads a custom Cast receiver when launched by PyChromecast `start_app` with our app ID | verified 2026-12-02 (physical, Google Nest Hub Max, operator: project owner): PyChromecast launch accepted, state app_running with a session id; custom namespace ping and capabilities round trips acknowledged by the receiver | Run hardware smoke test on a registered device |
| A2 | Touch events reach the receiver page and work with our 56/72 px targets | verified 2026-12-02 (physical, Google Nest Hub Max, operator: project owner): with receiver v4, 4 taps registered on the button (pointerdown, touchstart, click each 4), read back over the Cast channel. Required hiding the framework touch-controls overlay | Tap tasks on the device |
| A3 | Web Audio can play on the receiver without a user gesture | verified 2026-12-02 (physical, Nest Hub Max): owner heard the test chime triggered from the Displays screen (owner-reported) | `test_chime`, then a human listens |
| A4 | PyChromecast and its dependencies install on this machine's Python (3.14.8 installed; 3.12/3.13 targeted) | partly verified 2026-12-02: PyChromecast 14.1.1, zeroconf 0.154.0, protobuf 7.36.2 install and import on Python 3.14.8 (Windows). discovery and connection also work on 3.14.8 (see A6); supported target stays 3.12/3.13 until more is verified | `pip install` in venv |
| A5 | The user has a Cast Developer Console account, a registered test device serial, and an HTTPS URL for the receiver | verified 2026-12-02: owner has a Cast Developer Console account, a registered test device, and a development Custom Receiver app pointing at the GitHub Pages URL; launch accepted (A1) | See below |
| A6 | mDNS discovery works on the user's network segment | verified 2026-12-02 (physical): discovery from this Windows PC found one Google Nest Hub Max on the LAN via the PyChromecast adapter | Run discovery |
| A7 | `node:sqlite` is stable enough on Node 24 for this app | verified 2026-12-02 on dev machine (Node 24.21, SQLite 3.53.4): in-memory DB, migrations, constraints and foreign keys tested | Task 6.1 |

## What the user must do (external services)
Registering a Cast app and device serial changes an external Google service and may involve a one-time fee. I will not do this on your behalf. Steps are in `docs/cast-limitations.md` once written. A development receiver works only on registered devices until published.

## Simulated coverage
Until A1-A3 are verified, all Cast behavior is exercised only against the simulated adapter. Results are labeled `source: simulated`.

## Receiver hosting (added when the receiver URL was needed)
- A8 (partly verified 2026-12-02: the Pages URL returns HTTP 200 and serves the receiver script; the Cast Console accepted it per the user; loading on the Hub is NOT yet observed): a static page on GitHub Pages is accepted by the Cast Developer Console as the receiver URL and loads on a registered Nest Hub.
- Known limitation: an HTTPS receiver page cannot open plain `ws://` or `http://` connections to a LAN server (browsers block mixed content). The bootstrap receiver therefore carries no household data. The full dashboard on the Hub will need the Family HQ server reachable over `https://`/`wss://` (for example through a tunnel or a local certificate). Not yet designed or tested.
- The bootstrap page is at `packages/web/receiver-bootstrap/`. It only reports screen size, touch/audio API presence, and a tap counter. "touch: reported" means the browser reports touch points, not that touches were observed; the tap button is the actual test.

## Open issues (hardware run, 2026-12-02)
- Launch rejected with `NOT_FOUND`: the Nest Hub Max does not recognize the app ID in the local `.env`. The device was already running another receiver app whose display name is "Family HQ" (a different app ID). Which app that belongs to, and whether the `.env` value matches the new application in the Cast Console, is unconfirmed. Possible causes: wrong or old ID in `.env`, console registration not yet propagated (can take several minutes), device not rebooted after registration.
- A2 (touch) and A3 (audio) remain unverified: they need the receiver to run.
- 2026-12-02, after the Hub was rebooted: launch result changed from NOT_FOUND to CANCELLED, so the Hub now recognizes the app ID. The launch is still not accepted. Checked from outside the Hub: the deployed Pages page equals the repo file, its script passes `node --check`, and Google's receiver framework script returns HTTP 200. Not yet known: whether the receiver URL in the Cast Console is exactly the Pages URL, and what the Hub's screen shows during the attempt.

## First successful launch (2026-12-02, Google Nest Hub Max)
- Sequence: reboot fixed NOT_FOUND; launch then returned CANCELLED while the owner's separate private Cast app could be active; after the owner stopped that app and its server, the launch was accepted. This is consistent with a competing launch causing CANCELLED, but that cause is not proven.
- Receiver reported: screen 1280x800, touch "reported" (navigator.maxTouchPoints > 0), audio "api-present", taps 0. These are what the page observes about itself. Touch input (A2) was later verified with receiver v4 (see table); audio output (A3) is not verified until a person hears it.
- The Nest Hub Max viewport is 1280x800, not the 1024x600 assumed in quality.md (that is the smaller Nest Hub). Both must be supported.
