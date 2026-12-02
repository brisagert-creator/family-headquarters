# Spec 06: Design

- `packages/server/src/db/open.ts`: opens `node:sqlite` `DatabaseSync`, sets `PRAGMA foreign_keys=ON`, `journal_mode=WAL`.
- `packages/server/src/db/migrate.ts`: `migrate(db, migrations, { targetVersion? })`. Each migration is `{ version, name, up(db) }`. Applied inside `BEGIN IMMEDIATE`/`COMMIT`, `ROLLBACK` on error (R6.2, R6.3).
- Migrations in `db/migrations/` and exported as an ordered array; versions must be contiguous (checked at startup).
- Repositories (`SqliteHouseholdRepo`) implement the interface from spec 01.
- Backup: `VACUUM INTO ?` with a timestamped filename; refuse if file exists (R6.7).

## Correctness properties
- **P6.1** For any generated valid household (members, routines, tasks, completions), migrating from version N-1 to N preserves row counts and foreign-key relationships for unchanged tables (R6.8). Added when migration 002 transforms data.
- **P6.2** `migrate` twice equals `migrate` once (schema dump identical) (R6.5).
- **P6.3** A migration that throws at a random statement leaves the database identical to its pre-migration state (R6.3).
- **P6.4** Completion UNIQUE constraint: inserting any duplicate (task, member, date) fails and leaves the table unchanged (R6.6).
- **P6.5** Backups of a random database contain identical logical contents (R6.7).

## Testing strategy
In-memory SQLite (`:memory:`) for most tests; temp-dir files for backup tests.
