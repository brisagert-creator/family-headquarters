# Spec 04: Design

- Server routes `/api/devices` (list, discover), `/api/devices/:id/launch|stop|test-display|test-audio|diagnostics`, all parent-protected and proxied to Cast Manager. Responses map Cast Manager results to a UI-safe DTO (opaque `id`, friendly name, `source`, state; addresses omitted unless `?details=1` with parent auth).
- Pairing: server creates `PairingCode { code, deviceId, expiresAt, attempts }` in SQLite. Receiver shows the code (fetched by receiver bootstrap via a short-lived bootstrap nonce passed in the Cast launch message by Cast Manager). Parent enters or confirms the code. Success issues a token to the receiver's WebSocket.
- Codes generated from `crypto.randomInt`; compared constant-time; single use.
- UI: device cards with state chips, a primary Launch button (72 px), step-by-step status ("Finding device", "Launching", "Waiting for pairing", "Connected").

## Correctness properties
- **P4.1** A pairing code is accepted at most once and never after expiry (R4.6, R4.7).
- **P4.2** After 5 failed attempts in the window, every further attempt is rejected regardless of code correctness (R4.7).
- **P4.3** Device DTO never contains address/serial fields without the details flag (R4.9).
- **P4.4** Token storage never contains the plaintext token (R4.8).

## Testing strategy
fast-check on pairing state machine with injected clock; integration tests against simulated adapter; manual hardware test.
