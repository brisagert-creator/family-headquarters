# Spec 07: Design

- `server/src/auth/`: `credentials.ts` (scrypt N=2^15, r=8, p=1, 16-byte salt, 64-byte key, stored as `scrypt$N$r$p$salt$hash`), `sessions.ts` (pure expiry logic with injected clock + SQLite store), `rateLimit.ts` (sliding window, injected clock).
- Express middleware: `requireParent`, `validate(schema)`, `originCheck`.
- Config via Zod-validated env (`FHQ_HOST`, `FHQ_PORT`, `FHQ_DB_PATH`, etc.).
- Log redaction helper applied in the logger, not at call sites.
- Backup route requires parent session; restore is a documented CLI procedure (stop server, replace file), not an HTTP endpoint.
- Express rate limiting implemented in-house (small) to avoid an extra dependency, unless `express-rate-limit` is preferable after review.

## Testing strategy
fast-check for P7.1-P7.4 (scrypt cost lowered in tests via parameter), supertest-style integration tests for protected routes.
