# Spec 07: Tasks

- [x] 7.1 Config schema and loader (loopback default, explicit LAN opt-in). _R7.8_
- [x] 7.2 Credentials hashing (scrypt, unique salt, constant-time). _R7.1, R7.2_ Tests: `server/src/auth/auth.property.test.ts` (P7.1)
- [x] 7.3 Session logic + store (30 min idle, 12 h absolute, revoke others on PIN change). _R7.3, R7.11_ Tests: `auth.property.test.ts` (P7.2). Deviation: sessions are in memory, not SQLite (restart signs out; no session material on disk).
- [x] 7.4 Failure limiter (5 per 10 min per client). _R7.4_ Tests: `auth.property.test.ts` (P7.3), `http/admin.test.ts`
- [x] 7.5 Parent guard on admin, devices, and chime settings; Zod validation; Origin check. _R7.5, R7.7, R7.9_ Tests: `http/admin.test.ts` (P7.4), `devices.test.ts`, `chimes.test.ts`
- [ ] 7.6 Backup route. Not built; manual file copy documented in `docs/install.md`. _R7.12_
- [x] 7.7 Security limitations doc. _R7.13_ `docs/security.md`
- [ ] 7.8 Log redaction helper for the server logger (the server logs no tokens or addresses today, but there is no central redactor). _R7.10_
