# Security and privacy

## Data
- Everything (people, routines, ticks, settings, PIN hash) is in one local SQLite file. No cloud database, analytics, telemetry, or AI service.
- The repository and demo contain only fictional data. A privacy scan (`npm run scan:privacy`, plus a Kiro hook before `git push`) checks publishable files and git history for credentials, real `.env` values, private IPs, MAC addresses, and an optional personal denylist.

## Parent PIN
- 6 to 12 digits or an 8 to 128 character password, stored as scrypt (N=2^15, r=8, p=1) with a unique salt; compared in constant time.
- First-run creation only from the computer running Family HQ.
- Sessions: 256-bit random tokens, only SHA-256 hashes kept in memory; 30 min idle, 12 h absolute; `HttpOnly`, `SameSite=Strict` cookie. Changing the PIN signs out other sessions. A server restart signs everyone out.
- 5 failed attempts per client address in 10 minutes lock sign-in until the window passes.
- State-changing requests must come from Family HQ's own page (Origin check).

## Network exposure
- Server and Cast Manager listen on `127.0.0.1` unless explicitly configured otherwise (`FHQ_ALLOW_LAN`, `FHQ_CAST_ALLOW_LAN`). The MCP server uses stdio only and refuses non-loopback targets.
- No household data goes to the internet. The receiver page on GitHub Pages is static and data-free; data reaches the Hub over the local Cast connection. The `/demo/` page on the same site is the browser dashboard with fictional in-memory data and no server connection.

## Known limitations (not resolved)
- **No TLS on the LAN.** With `FHQ_ALLOW_LAN=true`, dashboard traffic and the session cookie travel as plain HTTP on your network. Use only on a network you trust, or put a TLS reverse proxy in front.
- **Unauthenticated dashboard on the LAN.** Anyone who can reach the server can view the household and tick tasks (by design for kids; spec R7.6).
- **Cast channel trust.** Any device on the Wi-Fi can connect to the running receiver as a Cast sender and display a fake snapshot, and may see task events sent to it. Planned mitigation: per-device keys from pairing with signed messages (spec 04, not built).
- **Device pairing codes** (spec 04 R4.6-R4.8) are not built.
- **Single household credential**: no per-parent accounts.
- **Forgot-PIN recovery** requires editing the database file (see troubleshooting).
- **Development receiver** visible to anyone who knows the GitHub Pages URL; it contains no data.
