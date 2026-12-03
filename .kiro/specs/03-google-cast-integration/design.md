# Spec 03: Design

```
Browser/Admin UI --REST/WS--> Node server --HTTP--> Cast Manager (FastAPI) --adapter--> Cast device
                                                MCP server --HTTP--^
Cast device loads Receiver (HTTPS) --WS--> Node server
```

## Cast Manager (`cast-manager/family_hq_cast/`)
- `adapters/base.py`: `CastAdapter` Protocol. `adapters/simulated.py`: deterministic, fault-injectable. `adapters/pychromecast_adapter.py`: PyChromecast discovery (zeroconf), launch via `start_app(app_id)`, custom namespace messages.
- `service.py`: device registry, state machine, retry policy, timeouts (`asyncio.wait_for`), idempotent launch/stop.
- `api.py`: FastAPI routes, Pydantic models, bound to 127.0.0.1 by default.
- `config.py`: pydantic-settings; app ID, receiver URL, adapter name, timeouts.

## Device state machine
`discovered -> connecting -> connected -> app_launching -> app_running -> stopping -> connected`; any state -> `unreachable` on failure; `unreachable -> connecting` on retry. Illegal transitions raise `InvalidTransition`.

## Receiver
`packages/web/src/receiver/` loads the Cast Web Receiver Framework from Google's CDN, starts the context, registers namespace `urn:x-cast:app.familyhq.control`, and connects to the Node server over WebSocket using a pairing token (spec 04). Dashboard is the same React app in `/receiver` mode.

## Open assumptions to verify on hardware (not yet verified)
- A1: Nest Hub (2nd gen) loads a custom receiver via PyChromecast `start_app`.
- A2: Touch events reach the custom receiver page.
- A3: Web Audio playback is allowed on the receiver without a user gesture.
- A4: PyChromecast and its dependencies install and discover on this machine's Python.
- A5: A Cast developer console account and test device registration are available to the user.
These are listed in `docs/hardware-assumptions.md` and must be marked verified only after observation.

## Receiver data path (decided 2026-12-02, after first hardware launch)

### Problem
The receiver is served from HTTPS (GitHub Pages). A page loaded over HTTPS cannot open `ws://` or `http://` connections to the Family HQ server on the LAN (mixed-content blocking). The Hub also cannot be given a private CA, so a self-signed LAN certificate will not work.

### Options considered
| Option | Exposure | Setup for users | Notes |
|---|---|---|---|
| A. Public tunnel (Cloudflare/ngrok) to the server | Household API on the internet | Account + daemon | Conflicts with "nothing administrative exposed by default" |
| B. Real domain + publicly trusted cert resolving to a LAN IP | None if DNS is private | Domain + DNS-01 automation | Heavy for a household user |
| **C. Relay over the Cast channel** | **None** | **None** | Data flows server -> Cast Manager -> receiver over the Cast connection the Cast Manager already holds |

**Chosen: C.** The receiver page is static and data-free. The Cast Manager keeps the device connection open and relays messages on `urn:x-cast:app.familyhq.control`. This also keeps the Cast Manager as the only hardware boundary.

### Flow
```
Node server --ws /bridge--> Cast Manager --Cast custom namespace--> Receiver (Hub)
            <--receiver events--          <--task.set / hello------
```
- Server -> Cast Manager: `{type: "publish", payload}`. Cast Manager forwards `payload` to every device it knows is running Family HQ. Allowed payload types: `snapshot`, `chime`. Max 60 000 bytes JSON (Cast messages are limited to 64 KiB).
- Receiver -> Cast Manager -> server: `{type: "receiver", deviceId, payload}`. Allowed payload types: `hello`, `task.set`. Everything else is dropped.
- Receiver sends `hello` when a sender connects; the server answers with a fresh snapshot.
- Receiver sends `task.set` replies to the sender that sent the most recent snapshot (not broadcast).

### Security notes and limits (recorded honestly)
- Any device on the LAN can connect to a running receiver as a Cast sender and push a fake snapshot (display spoofing), or see the `task.set` events addressed to it if it sent the latest snapshot. Mitigation planned in spec 04: per-device key from pairing and HMAC-signed messages. Until then this is a LAN-trust model.
- The server validates every `task.set` against existing member/task ids, so spoofed events cannot touch unrelated records.
- While the Cast Manager is disconnected, the receiver shows the last snapshot and a "Waiting for Family HQ" indicator.
