# Spec 06: Tasks

- [x] 6.1 Verify `node:sqlite` works on Node 24 on this machine (record result). _R6.1_
- [x] 6.2 `open` + `migrate` runner with contiguity check. _R6.2-R6.5_ Tests: `db/migrate.test.ts`, `migrate.property.test.ts` (P6.2, P6.3)
- [x] 6.3 Migration 001 initial schema with constraints. _R6.6_ Tests: `db/schema.property.test.ts` (P6.4)
- [ ] 6.4 SQLite household repo. _R6.10_ Tests: shared repo contract tests run against in-memory and SQLite
- [ ] 6.5 Backup command. _R6.7_ Tests: `db/backup.test.ts` (P6.5)
- [x] 6.6 Property test for migration 002 (food): random v1 households keep every row, relationships, and integrity; new constraints and cascades hold. _R6.8, R6.9_ Tests: `server/src/db/migrate002.property.test.ts` (P6.1). No counterexample found. Applied to the owner's database on 2026-12-04 after a file backup.
