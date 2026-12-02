# Spec 07: Administration and Security. Requirements

**R7.1** On first run, the system shall require creating a parent PIN (6-12 digits) or password (8-128 chars) before any admin function is available.
**R7.2** The system shall store credentials as scrypt hashes with unique salts and compare in constant time.
**R7.3** When a parent logs in, the system shall create a session with a random 256-bit token, store its hash, and set an httpOnly SameSite=Strict cookie with idle (30 min) and absolute (12 h) expiry.
**R7.4** If more than 5 failed logins occur within 10 minutes from one client, then the system shall reject further attempts with increasing delay.
**R7.5** The system shall require a valid parent session for create/update/delete of members, templates, routines, chimes, devices, announcements, backups, and pairing.
**R7.6** The dashboard shall allow unauthenticated users only to view data and mark/unmark tasks, and (per household setting) only on the local network.
**R7.7** The system shall validate every request body, query, and WebSocket message with Zod, with bounded sizes, and reject invalid input with a structured error.
**R7.8** The system shall bind to `127.0.0.1` by default and require explicit configuration for other addresses.
**R7.9** The system shall protect state-changing endpoints against CSRF (SameSite=Strict plus an Origin check).
**R7.10** The system shall redact PINs, tokens, cookies, and device addresses in logs.
**R7.11** When a parent changes the PIN, the system shall invalidate other sessions.
**R7.12** The system shall provide a documented backup and restore procedure.
**R7.13** The documentation shall list security limitations (no TLS by default, receiver HTTPS exposure, single-household trust model).

## Correctness properties
- **P7.1** Hash verify(hash(p), p) is true and verify(hash(p), q) is false for q != p (R7.2).
- **P7.2** Session expiry: for any activity timeline, a session is valid iff neither idle nor absolute limits are exceeded (R7.3).
- **P7.3** Rate limiter never allows more than N attempts per window and recovers after the window (R7.4).
- **P7.4** Arbitrary JSON bodies never crash handlers; invalid ones yield 4xx with a structured body (R7.7).
