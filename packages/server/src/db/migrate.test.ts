import fc from 'fast-check';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { currentVersion, type Migration, migrate, MigrationError, openDatabase } from './migrate';
import { migrations } from './migrations';

function schemaDump(db: DatabaseSync): string {
  return db
    .prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((r) => `${r['type']}|${r['name']}|${r['sql']}`)
    .join('\n');
}

describe('migrate', () => {
  it('R6.2 applies every migration in order and records each', () => {
    const db = openDatabase(':memory:');
    expect(migrate(db, migrations)).toEqual(migrations.map((m) => m.version));
    expect(currentVersion(db)).toBe(migrations.length);
    const row = db.prepare('SELECT name FROM schema_migrations WHERE version = 1').get();
    expect(row?.['name']).toBe('initial');
  });

  it('P6.2 / R6.5 running twice equals running once', () => {
    const once = openDatabase(':memory:');
    migrate(once, migrations);
    const twice = openDatabase(':memory:');
    migrate(twice, migrations);
    expect(migrate(twice, migrations)).toEqual([]);
    expect(schemaDump(twice)).toBe(schemaDump(once));
  });

  it('R6.4 refuses a database newer than the code and does not modify it', () => {
    const db = openDatabase(':memory:');
    migrate(db, migrations);
    db.prepare('INSERT INTO schema_migrations VALUES (99, ?, ?)').run('future', 'x');
    const before = schemaDump(db);
    expect(() => migrate(db, migrations)).toThrow(/newer/);
    expect(schemaDump(db)).toBe(before);
  });

  it('rejects non-contiguous migration lists', () => {
    const bad: Migration[] = [{ version: 2, name: 'x', reason: 'x', up() {} }];
    expect(() => migrate(openDatabase(':memory:'), bad)).toThrow(/contiguous/);
  });

  it('every migration documents its reason (R6.9)', () => {
    for (const m of migrations) expect(m.reason.length).toBeGreaterThan(10);
  });

  it('P6.3 / R6.3 a migration that fails at any statement leaves the previous state intact', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4 }), (failAt) => {
        const db = openDatabase(':memory:');
        migrate(db, migrations);
        const before = schemaDump(db);
        const failing: Migration = {
          version: migrations.length + 1,
          name: 'fails',
          reason: 'test failure injection',
          up(d) {
            const stmts = [
              'CREATE TABLE a (x INTEGER)',
              'CREATE TABLE b (x INTEGER)',
              'ALTER TABLE members ADD COLUMN nick TEXT',
              'CREATE INDEX idx_a ON a(x)',
              'CREATE TABLE c (x INTEGER)',
            ];
            stmts.forEach((s, i) => {
              if (i === failAt) throw new Error('injected');
              d.exec(s);
            });
          },
        };
        expect(() => migrate(db, [...migrations, failing])).toThrow(MigrationError);
        expect(schemaDump(db)).toBe(before);
        expect(currentVersion(db)).toBe(migrations.length);
      }),
      { numRuns: 25 },
    );
  });
});

describe('schema constraints', () => {
  function fresh(): DatabaseSync {
    const db = openDatabase(':memory:');
    migrate(db, migrations);
    db.exec(`
      INSERT INTO members VALUES ('m1','Alex','alex','fox','#3366cc','child');
      INSERT INTO routines VALUES ('r1','m1','Morning','morning','{"kind":"daily"}');
      INSERT INTO tasks VALUES ('t1','r1',0,'Brush teeth',NULL);
    `);
    return db;
  }

  it('P6.4 / R6.6 duplicate completions are rejected and change nothing', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (extra) => {
        const db = fresh();
        db.exec("INSERT INTO completions VALUES ('t1','m1','2026-03-01')");
        for (let i = 0; i < extra; i++) {
          expect(() => db.exec("INSERT INTO completions VALUES ('t1','m1','2026-03-01')")).toThrow();
        }
        const n = db.prepare('SELECT COUNT(*) AS n FROM completions').get();
        expect(Number(n?.['n'])).toBe(1);
      }),
      { numRuns: 10 },
    );
  });

  it('R6.6 rejects bad color, role, and date; foreign keys are enforced', () => {
    const db = fresh();
    expect(() => db.exec("INSERT INTO members VALUES ('m2','Sam','sam','fox','blue','child')")).toThrow();
    expect(() => db.exec("INSERT INTO members VALUES ('m2','Sam','sam','fox','#112233','admin')")).toThrow();
    expect(() => db.exec("INSERT INTO completions VALUES ('t1','m1','tomorrow')")).toThrow();
    expect(() => db.exec("INSERT INTO completions VALUES ('nope','m1','2026-03-01')")).toThrow();
  });

  it('R1.2 duplicate display names (case-insensitive key) are rejected', () => {
    const db = fresh();
    expect(() => db.exec("INSERT INTO members VALUES ('m2','ALEX','alex','fox','#112233','child')")).toThrow();
  });

  it('deleting a member cascades to its routines, tasks, and completions only', () => {
    const db = fresh();
    db.exec("INSERT INTO members VALUES ('m2','Sam','sam','owl','#112233','child')");
    db.exec("INSERT INTO routines VALUES ('r2','m2','Evening','evening','{\"kind\":\"daily\"}')");
    db.exec("INSERT INTO tasks VALUES ('t2','r2',0,'Read',NULL)");
    db.exec("INSERT INTO completions VALUES ('t1','m1','2026-03-01'),('t2','m2','2026-03-01')");
    db.exec("DELETE FROM members WHERE id = 'm1'");
    const left = db.prepare('SELECT task_id FROM completions').all();
    expect(left.map((r) => r['task_id'])).toEqual(['t2']);
  });
});
