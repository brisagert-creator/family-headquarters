import fc from 'fast-check';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { migrate, openDatabase } from './migrate';
import { migrations } from './migrations';

/** Every row of every pre-existing table, in a stable order. */
function dump(db: DatabaseSync, tables: string[]): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  for (const t of tables) out[t] = db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all().map((r) => ({ ...r }));
  return out;
}

const V1_TABLES = ['members', 'routines', 'tasks', 'completions', 'announcements', 'settings'];

const householdArb = fc
  .uniqueArray(fc.stringMatching(/^[A-Za-z][A-Za-z ]{0,14}$/), { minLength: 1, maxLength: 6, selector: (s) => s.toLowerCase().trim() })
  .filter((names) => names.every((n) => n.trim().length > 0))
  .chain((names) =>
    fc.record({
      names: fc.constant(names),
      routinesPerMember: fc.array(fc.integer({ min: 0, max: 3 }), { minLength: names.length, maxLength: names.length }),
      tasksPerRoutine: fc.integer({ min: 1, max: 4 }),
      doneDates: fc.array(fc.integer({ min: 0, max: 60 }), { maxLength: 10 }),
      announcements: fc.array(fc.string({ minLength: 1, maxLength: 40 }), { maxLength: 5 }),
      settings: fc.dictionary(fc.stringMatching(/^[a-z_]{1,12}$/), fc.jsonValue(), { maxKeys: 5 }),
    }),
  );

describe('migration 002 (food) preserves existing data (P6.1, R6.8)', () => {
  it('for any valid v1 household: rows, relationships, and constraints are unchanged after migrating', () => {
    fc.assert(
      fc.property(householdArb, (h) => {
        const db = openDatabase(':memory:');
        migrate(db, migrations.slice(0, 1)); // a database created by the previous release
        const taskIds: { task: string; member: string }[] = [];
        h.names.forEach((name, i) => {
          const mid = `m${i}`;
          db.prepare('INSERT INTO members VALUES (?, ?, ?, ?, ?, ?)').run(mid, name.trim(), name.trim().toLowerCase(), 'fox', '#112233', i === 0 ? 'parent' : 'child');
          for (let r = 0; r < (h.routinesPerMember[i] ?? 0); r++) {
            const rid = `r${i}-${r}`;
            db.prepare('INSERT INTO routines VALUES (?, ?, ?, ?, ?)').run(rid, mid, `Routine ${r}`, 'morning', '{"kind":"daily"}');
            for (let t = 0; t < h.tasksPerRoutine; t++) {
              const tid = `t${i}-${r}-${t}`;
              db.prepare('INSERT INTO tasks VALUES (?, ?, ?, ?, NULL)').run(tid, rid, t, `Task ${t}`);
              taskIds.push({ task: tid, member: mid });
            }
          }
        });
        for (const [k, d] of h.doneDates.entries()) {
          const t = taskIds[k % Math.max(1, taskIds.length)];
          if (!t) continue;
          const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
          db.prepare('INSERT OR IGNORE INTO completions VALUES (?, ?, ?)').run(t.task, t.member, date);
        }
        h.announcements.forEach((body, i) => db.prepare('INSERT INTO announcements VALUES (?, ?, ?)').run(`a${i}`, body, '2026-01-01T00:00:00Z'));
        for (const [k, v] of Object.entries(h.settings)) db.prepare('INSERT INTO settings VALUES (?, ?)').run(k, JSON.stringify(v));

        const before = dump(db, V1_TABLES);
        // Every later migration (002 food, 003 homework, ...) must keep v1 data intact.
        expect(migrate(db, migrations)).toEqual(migrations.slice(1).map((m) => m.version));
        expect(dump(db, V1_TABLES)).toEqual(before);
        expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
        expect(db.prepare('PRAGMA integrity_check').get()?.['integrity_check']).toBe('ok');
        // New tables start empty and enforce their constraints.
        expect(db.prepare('SELECT COUNT(*) AS n FROM food_servings').get()?.['n']).toBe(0);
        expect(() => db.prepare('INSERT INTO food_servings VALUES (?, ?, ?, ?)').run('m0', '2026-01-01', 'candy', 1)).toThrow();
        expect(() => db.prepare('INSERT INTO food_servings VALUES (?, ?, ?, ?)').run('m0', '2026-01-01', 'fruit', 21)).toThrow();
        expect(() => db.prepare('INSERT INTO food_servings VALUES (?, ?, ?, ?)').run('nobody', '2026-01-01', 'fruit', 1)).toThrow();
        // Homework table constraints.
        expect(() => db.prepare("INSERT INTO homework VALUES ('h1','m0','T','gym','2026-01-01',0,NULL,'x')").run()).toThrow();
        expect(() => db.prepare("INSERT INTO homework VALUES ('h1','m0','','math','2026-01-01',0,NULL,'x')").run()).toThrow();
        db.prepare("INSERT INTO homework VALUES ('h1','m0','Worksheet','math','2026-01-01',0,NULL,'x')").run();
        // Deleting a member cascades to its food and homework rows only.
        db.prepare('INSERT INTO food_servings VALUES (?, ?, ?, ?)').run('m0', '2026-01-01', 'fruit', 2);
        db.prepare('DELETE FROM members WHERE id = ?').run('m0');
        expect(db.prepare('SELECT COUNT(*) AS n FROM food_servings').get()?.['n']).toBe(0);
        expect(db.prepare('SELECT COUNT(*) AS n FROM homework').get()?.['n']).toBe(0);
      }),
      { numRuns: 60 },
    );
  });
});
