# Spec 06: Local Persistence and Migrations. Requirements

**R6.1** The system shall persist all household data in one local SQLite file at `FHQ_DB_PATH`.
**R6.2** When the server starts, it shall apply all pending migrations in order, each inside a transaction, and record each in `schema_migrations` (version, name, appliedAt).
**R6.3** If a migration fails, then the system shall roll back that migration, leave earlier migrations applied, report the failing version, and refuse to start.
**R6.4** If the database schema version is newer than the application knows, then the system shall refuse to start and not modify the file.
**R6.5** Running migrations on an up-to-date database shall change nothing (idempotent).
**R6.6** The system shall enable foreign keys and enforce UNIQUE and CHECK constraints for completion identity, color format, and role values.
**R6.7** When a parent requests a backup, the system shall write a consistent copy via `VACUUM INTO` to a new timestamped file and never overwrite an existing file.
**R6.8** Where a migration transforms existing rows, the system shall preserve all rows and relationships unless the migration's documentation states a specific transformation.
**R6.9** The system shall not create a migration solely for demonstration. Each migration needs a documented reason.
**R6.10** The system shall use parameterized statements for all queries.

## Initial migrations (reasoned)
- `001_initial`: members, routines, tasks, completions, announcements, settings, schema_migrations.
- Further migrations (chime state, devices, parent auth) arrive with their specs. Property tests for data-preserving transforms are added only when a migration transforms existing rows.
