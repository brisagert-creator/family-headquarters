# Hardware Diagnostics MCP server

A small [Model Context Protocol](https://modelcontextprotocol.io) server that lets Kiro inspect and control Family HQ's Cast integration. It is a thin layer over the Cast Manager HTTP API: it never talks to Cast devices itself.

```
Kiro --stdio--> mcp-server --HTTP--> Cast Manager --Cast--> Nest Hub
                           --HTTP--> Family HQ server (/api/health only)
```

## Tools

| Tool | Changes hardware | What it returns |
|---|---|---|
| `discover_cast_devices` | no | Devices on the LAN with opaque ids, names, models, `source` |
| `get_cast_device_status` | no | Connection state, Family HQ running, last contact, last error |
| `get_receiver_health` | no | Receiver version, relay WebSocket state, last contact, last error |
| `get_scheduler_status` | no | Next and last chime, time zone, quiet hours, and the duplicate-prevention cursor, from the server's `/api/scheduler`. Returns `not_implemented` only against a server version without the scheduler |
| `get_application_health` | no | Server and Cast Manager health, allow-listed fields only |
| `launch_family_hq` | **yes** | Real launch outcome from the device |
| `stop_family_hq` | **yes** | Real stop outcome |
| `test_chime` | **yes** | Acknowledgement and AudioContext state; `audible` is always `"unverified"` |
| `run_hardware_smoke_test` | **yes** | Each check as `passed`, `failed`, `needs_human_verification`, or `skipped` |

## Safety rules (spec 08)
- stdio only; it opens no ports. Refuses to start if the Cast Manager or server URL is not loopback.
- Hardware-changing tools require an explicit `deviceId` from discovery. There is no "all devices" option, no arbitrary URL or app id, and no shell access.
- Audio plays only from `test_chime`, or from the smoke test when `includeAudio: true`.
- Every call has a bounded timeout (5-45 s depending on the operation).
- Every result is structured (`ok: true, data` or `ok: false, error {code, message, retryable}`), carries `source: simulated | physical` for device results, and is passed through redaction (IP, IPv6, MAC, UUID, token patterns; `host`, `uuid`, `serial`, `app_id`, ... keys dropped).
- In the provided Kiro config, read-only tools are auto-approved. The four hardware-changing tools always ask.

## Enable it in Kiro
1. `npm install` at the repo root.
2. Put your ports in `.env` (the MCP server reads the same file as the other services): `FHQ_PORT` and `FHQ_CAST_MANAGER_URL`.
3. Start the services: `npm run start:cast` and `npm run start:server`.
4. Copy `mcp-server/kiro-mcp.example.json` to `.kiro/settings/mcp.json` (or merge its `family-hq-hardware` entry into your existing file). Kiro reconnects MCP servers when the file changes; you can also reconnect from the MCP Servers view. The agent is not permitted to write `.kiro/settings/`, so this step is done by a person.

The config uses a path relative to the workspace root (`node_modules/tsx/dist/cli.mjs`). Kiro's docs do not state the working directory for workspace MCP servers; this was tested empirically (see `docs/kiro-development.md`).

## Without Kiro
`npm run start:mcp` starts it on stdio for any MCP client.

## Tests
`mcp-server/src/tools.property.test.ts`: properties P8.1 (never throws), P8.2 (hardware tools reject missing/invalid ids without calling the backend), P8.3 (no addresses/ids in output), P8.4 (`source` always present), plus smoke-test sequencing.
