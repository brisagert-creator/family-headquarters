# Spec 08: Hardware Diagnostics MCP Server. Requirements

**R8.1** The MCP server shall use the official MCP SDK over stdio and shall call only the Cast Manager (and server health) HTTP APIs.
**R8.2** The MCP server shall expose exactly these tools: `discover_cast_devices`, `get_cast_device_status`, `launch_family_hq`, `stop_family_hq`, `test_chime`, `get_receiver_health`, `get_scheduler_status`, `run_hardware_smoke_test`, `get_application_health`.
**R8.3** Each tool shall validate input with Zod and return structured output or a structured error (`code`, `message`, `retryable`).
**R8.4** Tools that change hardware state (`launch_family_hq`, `stop_family_hq`, `test_chime`, `run_hardware_smoke_test`) shall require an explicit `deviceId` obtained from discovery and shall not run on a default or "all" device.
**R8.5** The MCP server shall not launch applications or play audio unless the specific tool is called.
**R8.6** The MCP server shall not expose shell execution, file access, or arbitrary URL/app-ID casting.
**R8.7** Every tool call shall time out within a bounded duration (default 15 s, smoke test 60 s).
**R8.8** Every result shall carry `source: "simulated" | "physical"` and shall never present simulated results as physical.
**R8.9** `test_chime` shall report `acknowledged` and playback status when available, with `audible: "unverified"`.
**R8.10** `run_hardware_smoke_test` shall report each check separately as `passed`, `failed`, or `needs_human_verification`.
**R8.11** The MCP server shall redact addresses, serials, and tokens from outputs and logs by default.
**R8.12** The repo shall include `.kiro/settings/mcp.json` (workspace) with the server disabled by default or documented, and `docs/mcp.md` explaining enablement.
**R8.13** Development evidence from real MCP use shall be recorded in `docs/kiro-development.md` only after it happens.

## Correctness properties (fast-check)
- **P8.1** For arbitrary inputs, tools never throw; they return structured results/errors (R8.3).
- **P8.2** Hardware-changing tools reject any input lacking a valid `deviceId` (R8.4).
- **P8.3** No tool output contains an IPv4/IPv6 address or serial pattern when redaction is on (R8.11).
- **P8.4** `source` is present on every device-related result (R8.8).
