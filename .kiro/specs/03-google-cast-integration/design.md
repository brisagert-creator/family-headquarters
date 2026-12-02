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
