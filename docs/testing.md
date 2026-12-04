# Testing

| Command | What | Count (2026-12-03) |
|---|---|---|
| `npm run check` | TypeScript, ESLint, Vitest (unit + fast-check properties + HTTP/WebSocket integration + contract), PoC checksum guard | 151 passing, 1 skipped placeholder |
| `npm run test:cast` | Cast Manager pytest + Hypothesis (simulated adapter); hardware tests skipped unless `FHQ_HARDWARE=1` | 30 passing, 2 hardware skipped |
| `npm run test:contract` | Real Cast Manager replies replayed to the server client and all MCP tools; server snapshot and chime through the real `/bridge` | part of `check` |
| `npm run scan:privacy` | Secrets and personal data in publishable files (`:history` for git history) | clean |
| `npm run build` | Dashboard and receiver bundles | |

## Property-based tests
fast-check (TypeScript) and Hypothesis (Python), derived from spec requirements:
- **Chime scheduler**: slots never in quiet hours, strictly ordered and unique across DST, hourly spacing, no duplicates on repeated evaluation, no replay after outages, invalid configs rejected; the runner never broadcasts a slot twice across restarts, outages, and repeated ticks, and broadcasts every slot exactly once with regular ticks.
- **Synthesizer**: finite samples within [-1, 1], duration within 5 ms, invalid input rejected, every sound valid.
- **Household**: completion set semantics (idempotent), progress in [0, 1], operations on one member never touch another, templates copied not shared, recurrence rules, template round-trip, invalid ids change nothing, admin bodies never crash and rejected ones change nothing.
- **Protocol**: round-trip, malformed and unknown messages rejected without throwing, snapshots fit one Cast message, store reducer idempotent, each chime played at most once.
- **Auth**: hash/verify, unique salts, session expiry for any activity timeline, limiter never exceeds 5 failures per window.
- **Cast Manager**: valid states for any operation sequence, idempotent launch/stop, bounded retries and backoff, invalid ids never reach the adapter, adapter exceptions become structured errors without leaking addresses.
- **MCP**: tools never throw, hardware tools reject missing/invalid ids without calling the backend, no addresses in output, `source` always present.

Counterexamples actually found are recorded in [kiro-development.md](kiro-development.md); most properties found none.

## Hardware tests
`cast-manager/tests/hardware/test_physical.py` (discovery, launch/status/stop) runs only with:
```powershell
$env:FHQ_HARDWARE = "1"; $env:FHQ_TEST_DEVICE_NAME = "<friendly name>"; npm run test:cast
```
The MCP tool `run_hardware_smoke_test` runs a checklist against a selected device and marks display and audio checks as `needs_human_verification`.

Physical results are recorded in [hardware-assumptions.md](hardware-assumptions.md) with date, device, and who observed them.

## Not done
- Browser end-to-end tests (Playwright) and automated checks at the four target viewports.
- Accessibility audit (contrast is designed for WCAG AA but not measured).
- Hardware tests for the original Nest Hub (1024x600).
