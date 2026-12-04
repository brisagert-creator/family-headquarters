# Architecture

```mermaid
flowchart LR
  subgraph Home network
    B[Browser / tablet / kiosk] -- REST + WebSocket /ws --> S[Family HQ server<br/>Node 24, Express, ws]
    S -- SQLite --> D[(family-hq.sqlite)]
    S -- HTTP + WebSocket /bridge --> CM[Cast Manager<br/>Python, FastAPI, PyChromecast]
    CM -- Cast protocol + custom namespace --> H[Nest Hub<br/>custom Web Receiver]
    MCP[Hardware Diagnostics<br/>MCP server] -- HTTP --> CM
    MCP -- /api/health, /api/scheduler --> S
  end
  K[Kiro] -- stdio --> MCP
  GP[GitHub Pages<br/>receiver page, HTTPS] -. page load .-> H
  G[Google Cast infrastructure<br/>app ID lookup] -. launch .-> H
```

## Components
| Component | Path | Responsibility |
|---|---|---|
| shared | `packages/shared` | Zod schemas (household, chimes, messages), pure logic: recurrence, progress, chime slots and DST, synthesizer, snapshot builder, onboarding suggestions |
| server | `packages/server` | SQLite + migrations, household service, parent auth, admin API, chime runner, keep-alive, REST, WebSocket, Cast bridge client |
| web | `packages/web` | React dashboard, parent screens, and the Cast receiver build (`receiver.html`) |
| Cast Manager | `cast-manager` | The only code that talks to Cast devices. `CastAdapter` with `simulated` and `pychromecast` implementations, device state machine, retries, `/bridge` relay |
| MCP server | `mcp-server` | Nine diagnostic tools for Kiro; calls the Cast Manager and server only |
| templates | `templates/*.json` | Routine template packs (data, not code) |
| hardware PoC | `hardware-poc/` | Frozen first receiver used for hardware discovery |

## Data path to the Nest Hub (key decision)
The receiver page is served over HTTPS, so it cannot call a plain-HTTP server on the LAN (mixed content), and a Nest Hub cannot trust a private certificate. Options considered (spec 03 design): a public tunnel (exposes household data), a real domain with a public certificate (heavy for households), or **relaying over the Cast connection**. Family HQ relays:

1. The server sends `{type:"publish", payload}` over `/bridge` to the Cast Manager.
2. The Cast Manager forwards allowed payloads (`snapshot`, `chime`, ≤ 60 kB) on `urn:x-cast:app.familyhq.control` to every device running Family HQ.
3. The receiver sends `hello` and `task.set` back; the Cast Manager forwards only those types, with only known keys, to the server.

Household data never leaves the home network. Trade-off: anything on the Wi-Fi can connect to the receiver as a Cast sender (see [security.md](security.md)).

## Messages
All messages are versioned (`v: 1`) and validated with Zod on receipt; unknown or malformed messages get an `error` reply and the connection stays open.
- `snapshot`: today's view (members, tasks with done state, progress, announcements). Built by one pure function used by the server and browser demo mode.
- `task.set` / `task.result`: idempotent completion; the server checks the task belongs to that member and is scheduled today.
- `chime`: slot id, sound, repetitions, volume; clients play each slot id once.

## Chimes
`evaluate(config, now, cursor)` is pure. The runner persists the cursor **before** broadcasting (at-most-once), caches the next slot instant so a 1 s tick is nearly free, and the bridge drops chimes while disconnected. DST: a time that does not exist is skipped; a time that occurs twice plays once.

## Persistence
One SQLite file via Node's built-in `node:sqlite`. Versioned migrations in transactions; the server refuses databases newer than itself. Settings (chime config, PIN hash, keep-on list, household name) live in a key-value table, which avoided new migrations.

## Authentication
One household PIN or password (scrypt), many sessions (in-memory, 30 min idle / 12 h absolute), failure limiter per client address. First-run setup only from loopback. Parent routes: `/api/admin`, `/api/devices`, `/api/chimes`. Public: dashboard, `/ws` (view and tick tasks), `/api/templates`, `/api/scheduler`, `/api/health`.

## Ports
Server 18080, Cast Manager 18765, both loopback by default. (8080/8765 were avoided because they are commonly taken; they were on the development machine.)
