# Hardware-Dependent Assumptions

Status values: `unverified`, `verified (date, device, operator)`, `refuted`. Nothing here is verified yet.

| ID | Assumption | Status | How to verify |
|---|---|---|---|
| A1 | A Nest Hub loads a custom Cast receiver when launched by PyChromecast `start_app` with our app ID | unverified | Run hardware smoke test on a registered device |
| A2 | Touch events reach the receiver page and work with our 56/72 px targets | unverified | Tap tasks on the device |
| A3 | Web Audio can play on the receiver without a user gesture | unverified | `test_chime`, then a human listens |
| A4 | PyChromecast and its dependencies install on this machine's Python (3.14.8 installed; 3.12/3.13 targeted) | unverified | `pip install` in venv |
| A5 | The user has a Cast Developer Console account, a registered test device serial, and an HTTPS URL for the receiver | unverified, needs user | See below |
| A6 | mDNS discovery works on the user's network segment | unverified | Run discovery |
| A7 | `node:sqlite` is stable enough on Node 24 for this app | verified 2026-12-02 on dev machine (Node 24.21, SQLite 3.53.4): in-memory DB, migrations, constraints and foreign keys tested | Task 6.1 |

## What the user must do (external services)
Registering a Cast app and device serial changes an external Google service and may involve a one-time fee. I will not do this on your behalf. Steps are in `docs/cast-limitations.md` once written. A development receiver works only on registered devices until published.

## Simulated coverage
Until A1-A3 are verified, all Cast behavior is exercised only against the simulated adapter. Results are labeled `source: simulated`.
