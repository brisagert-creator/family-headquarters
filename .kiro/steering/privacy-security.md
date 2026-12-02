# Privacy and Security Steering

## Data
- Local-first. SQLite file on the host. No cloud services, no telemetry, no analytics.
- Public demos and the repo contain fictional data only (e.g. "Alex", "Sam", "Jordan"). No real names, emails, IPs, serial numbers, or Wi-Fi names.

## Parent administration
- Admin actions (edit profiles, templates, devices, chimes, backups, pairing) require parent authentication.
- PIN or password hashed with scrypt (Node `crypto.scrypt`), unique salt, constant-time compare. Never store plaintext.
- Sessions: random 256-bit tokens, stored hashed, httpOnly + SameSite=Strict cookie, idle and absolute expiry.
- Rate limit login and pairing endpoints, with lockout backoff.
- The kid-facing dashboard allows only task completion and viewing.

## Secure device pairing
- Pairing needs a parent session plus a short-lived one-time code displayed on the receiver, entered or confirmed in the admin UI.
- A paired receiver gets a per-device token. Tokens are revocable and stored hashed.
- Discovery information (IPs, MACs, serial numbers) is shown only to authenticated parents, and is redacted from logs and from MCP output by default (use short opaque IDs and friendly names).

## Input validation
- Every request body, query, WebSocket message, MCP tool input, and env var is parsed with Zod. Reject on failure with a structured error. Bounded string lengths and array sizes.
- Parameterized SQL only.

## Secrets
- Secrets only from environment variables or git-ignored files. `.env.example` has placeholders.
- Log redaction for tokens, PINs, cookies, and addresses.
- Privacy scan (`scripts/privacy-scan`) runs before publication.

## Network exposure
- Server and Cast Manager bind to `127.0.0.1` by default. LAN binding requires explicit configuration and is documented as such.
- MCP server binds locally (stdio by default).
- Nothing administrative is exposed to the public internet by default. The Cast receiver page must be reachable over HTTPS by the Cast device; document how to do that (reverse proxy or tunnel) and flag the exposure trade-off. The receiver must serve only the dashboard shell, with the data API still requiring a pairing token.

## Known limitations (record honestly)
- Cast receiver HTTPS requirement forces some network exposure for the receiver assets.
- Local HTTP on the LAN is not encrypted unless the user adds TLS.
