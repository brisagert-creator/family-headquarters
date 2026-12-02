# Repository Structure Steering

```
family-headquarters/
  .kiro/            steering, specs, hooks, MCP settings
  packages/
    shared/         Zod schemas, types, pure domain logic (no I/O)
    server/         Express API, WebSocket, SQLite, scheduler service
    web/            React app (dashboard, admin, device management) and Cast receiver entry
  cast-manager/     Python FastAPI service, the only code that talks to Cast devices
  mcp-server/       Hardware Diagnostics MCP server (calls Cast Manager API only)
  templates/        Static JSON template packs (data, not code)
  docs/             architecture, install, troubleshooting, kiro-development.md, drafts
  scripts/          validation and guard scripts (privacy scan, poc guard)
```

## Responsibilities
- **shared**: schemas, pure functions (chime scheduling, progress, recurrence). Importable by server and web. No Node or DOM APIs.
- **server**: persistence, auth, REST, WebSocket, chime scheduler runner. Calls the Cast Manager over HTTP via a typed client.
- **web**: UI only. Talks to the server over REST and WebSocket. Never imports from `server` and never contacts Cast devices.
- **cast-manager**: discovery, sessions, adapters (`pychromecast` adapter and `simulated` adapter).
- **mcp-server**: thin tool layer. No Cast logic of its own.

## Dependency direction
`web -> shared`, `server -> shared`, `mcp-server -> cast-manager (HTTP)`, `server -> cast-manager (HTTP)`. No cycles. `shared` imports nothing from the other packages.

## Hardware adapter boundary
Adapters live in `cast-manager/family_hq_cast/adapters/`. Everything outside that directory uses the `CastAdapter` interface.

## Testing conventions
- Co-locate tests: `foo.ts` next to `foo.test.ts`; property tests as `foo.property.test.ts`.
- Python tests in `cast-manager/tests/`, hardware tests in `tests/hardware/`.
- E2E in `packages/web/e2e/`.
- Test data comes from `packages/shared/src/fixtures` (fictional only).

## Configuration
- Environment variables are validated by a Zod schema at startup (`packages/server/src/config.ts`). `.env.example` is committed, `.env` is git-ignored.
- No config values in code except safe defaults.

## Documentation
- `docs/architecture.md`, `docs/install.md`, `docs/troubleshooting.md`, `docs/mcp.md`, `docs/cast-limitations.md`, `docs/testing.md`, `docs/kiro-development.md`, `docs/submission/` for drafts.
- Spec traceability: each task in `.kiro/specs/*/tasks.md` lists requirement IDs and test files.
