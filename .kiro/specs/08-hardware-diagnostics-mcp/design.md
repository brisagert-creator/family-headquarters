# Spec 08: Design

- `mcp-server/src/index.ts`: `McpServer` from `@modelcontextprotocol/sdk`, stdio transport. Tool definitions with Zod input schemas.
- `mcp-server/src/client.ts`: typed HTTP client for Cast Manager (`FHQ_CAST_MANAGER_URL`, default `http://127.0.0.1:8765`) and Node server health. Timeouts via `AbortSignal.timeout`.
- `mcp-server/src/redact.ts`: strips IPs, MACs, serials, tokens from any string/object.
- `mcp-server/src/tools/*.ts`: one file per tool, each a pure function `(input, client) => Result`, which keeps them testable with a fake client.
- Smoke test checks: Cast Manager reachable; device known; connect; launch; receiver heartbeat; custom namespace round trip; display test message acknowledged (human check); chime acknowledged (human check for audibility); stop.
- Config in `.kiro/settings/mcp.json` uses `node mcp-server/dist/index.js` with `env` for the Cast Manager URL. Server starts with `disabled: true` until the user enables it.

## Testing strategy
Unit tests with fake client for each tool; property tests P8.1-P8.4; integration test against Cast Manager simulated adapter (results must show `source: "simulated"`).
