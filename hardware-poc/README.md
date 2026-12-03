# Hardware proof of concept (frozen)

`receiver-bootstrap/index.html` is the standalone Cast receiver page used for the first physical tests on a Google Nest Hub Max (2026-12-02). Versions 1-4 established, in order:

1. Launch through a development Custom Receiver app ID (after a device reboot fixed `NOT_FOUND`).
2. Two-way messages on `urn:x-cast:app.familyhq.control` (ping, capabilities).
3. Touch: `touchScreenOptimizedApp: true` is required, and the Cast framework's `<touch-controls>` overlay must be hidden or it captures every touch.

It is kept as evidence and as a known-good fallback. **Do not edit it.** The production receiver is `packages/web/receiver.html`. A guard (`scripts/poc-guard.mjs`) fails if these files change.

Details: `docs/hardware-assumptions.md`, `docs/kiro-development.md`.
