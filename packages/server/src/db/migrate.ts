import { DatabaseSync } from 'node:sqlite';

export interface Migration {
  version: number;
  name: string;
  /** Why this migration exists (spec 06, R6.9). */
  reason: string;
  up(db: DatabaseSync): void;
}

export class MigrationError extends Error {
  constructor(
    public readonly version: number,
    public readonly underlying: unknown,
  ) {
    super(
      `Migration ${version} failed: ${underlying instanceof Error ? underlying.message : String(underlying)}`,
      { cause: underlying },
    );
    this.name = 'MigrationError';
  }
}

export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  return db;
}

function assertContiguous(migrations: readonly Migration[]): void {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) {
      throw new Error(`Migrations must be contiguous from 1; found ${m.version} at index ${i}`);
    }
  });
}

export function currentVersion(db: DatabaseSync): number {
  const exists = db
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
    .get();
  if (!exists) return 0;
  const row = db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations').get();
  return Number(row?.['v'] ?? 0);
}

/**
 * Applies pending migrations in order, each in its own transaction (R6.2).
 * Refuses databases newer than the code (R6.4). Safe to run repeatedly (R6.5).
 * Returns the versions applied by this call.
 */
export function migrate(
  db: DatabaseSync,
  migrations: readonly Migration[],
  now: () => Date = () => new Date(),
): number[] {
  assertContiguous(migrations);
  db.exec(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version INTEGER PRIMARY KEY,
       name TEXT NOT NULL,
       applied_at TEXT NOT NULL
     )`,
  );
  const current = currentVersion(db);
  const latest = migrations.length;
  if (current > latest) {
    throw new Error(
      `Database schema version ${current} is newer than this application supports (${latest}). Refusing to start.`,
    );
  }
  const applied: number[] = [];
  for (const m of migrations.slice(current)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      m.up(db);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        m.version,
        m.name,
        now().toISOString(),
      );
      db.exec('COMMIT');
      applied.push(m.version);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new MigrationError(m.version, err);
    }
  }
  return applied;
}
