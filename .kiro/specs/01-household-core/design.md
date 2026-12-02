# Spec 01: Design

## Layers
- `packages/shared/src/household/`: Zod schemas (`Member`, `Task`, `Routine`, `Completion`, `TemplatePack`) and pure functions: `occursOn(recurrence, localDate)`, `instancesFor(routines, localDate)`, `progress(instances, completions)`, `applyComplete(completions, key)`, `applyUndo`.
- `packages/server/src/household/`: repository interface `HouseholdRepo` with a SQLite implementation (spec 06) and an in-memory implementation for tests. Service layer enforces rules R1.x and returns typed results.
- `templates/*.json`: static packs. Loader in server validates with `TemplatePack` schema.

## Key decisions
- A **task instance** is derived (routine + date), not stored. Only Completions are stored. This makes recurrence generation pure and prevents drift.
- Completion identity is `(taskId, memberId, localDate)`, enforced by a UNIQUE constraint and by the pure `applyComplete` (set semantics). This gives idempotency for R1.3 and R1.4.
- `localDate` is `YYYY-MM-DD` in the household time zone. The server computes it; clients never send it for "today".
- Copy-on-instantiate for templates (R1.8): routine rows store their own tasks.

## Correctness properties (fast-check)
- **P1.1** For any sequence of complete/undo operations, the completion set equals the set-model result and has no duplicates (R1.3-1.5).
- **P1.2** `progress` is always in [0, 1] and is 0 when there are no instances (R1.6).
- **P1.3** Operations on member A never change records of member B (R1.7, R1.14).
- **P1.4** Editing a routine created from a template leaves the template unchanged, and the reverse (R1.8).
- **P1.5** `occursOn` matches the recurrence rule for every date: daily always, weekdays Mon-Fri, weekly(days) only listed days, once(date) only that date (R1.9).
- **P1.6** Any template pack that passes the schema loads and round-trips through JSON (R1.11).

## Testing strategy
Unit examples for each R; fast-check for P1.x; integration test through the service with the in-memory repo, then again with SQLite (spec 06).
