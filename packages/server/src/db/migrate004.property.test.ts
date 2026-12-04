import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { migrate, MigrationError, openDatabase } from './migrate';
import { migrations } from './migrations';

const GROUPS = ['fruit', 'veg', 'grains', 'protein', 'dairy'] as const;
const rowsArb = fc.uniqueArray(
  fc.record({
    member: fc.constantFrom('m0', 'm1', 'm2'),
    day: fc.integer({ min: 1, max: 28 }),
    group: fc.constantFrom(...GROUPS),
    count: fc.integer({ min: 0, max: 20 }),
  }),
  { selector: (r) => `${r.member}|${r.day}|${r.group}`, maxLength: 60 },
);

function v3WithFood(rows: { member: string; day: number; group: string; count: number }[]) {
  const db = openDatabase(':memory:');
  migrate(db, migrations.slice(0, 3));
  for (const m of ['m0', 'm1', 'm2']) db.prepare("INSERT INTO members VALUES (?, ?, ?, 'fox', '#112233', 'child')").run(m, m, m);
  for (const r of rows) {
    db.prepare('INSERT INTO food_servings VALUES (?, ?, ?, ?)').run(r.member, `2026-12-${String(r.day).padStart(2, '0')}`, r.group, r.count);
  }
  return db;
}
const all = (db: ReturnType<typeof openDatabase>) =>
  db.prepare('SELECT * FROM food_servings ORDER BY member_id, local_date, food_group').all().map((r) => ({ ...r }));

describe('migration 004 (sweets) rebuilds food_servings without losing rows (P6.1, P6.3)', () => {
  it('every food row survives unchanged; sweets is accepted afterwards; constraints and cascade still hold', () => {
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const db = v3WithFood(rows);
        const before = all(db);
        expect(migrate(db, migrations)).toEqual([4]);
        expect(all(db)).toEqual(before);
        expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
        db.prepare("INSERT INTO food_servings VALUES ('m0', '2026-12-31', 'sweets', 2)").run();
        expect(() => db.prepare("INSERT INTO food_servings VALUES ('m0', '2026-12-31', 'soda', 1)").run()).toThrow();
        expect(() => db.prepare("INSERT INTO food_servings VALUES ('m0', '2026-12-30', 'sweets', 21)").run()).toThrow();
        expect(() => db.prepare("INSERT INTO food_servings VALUES ('nobody', '2026-12-30', 'sweets', 1)").run()).toThrow();
        db.prepare("DELETE FROM members WHERE id = 'm0'").run();
        expect(all(db).some((r) => r['member_id'] === 'm0')).toBe(false);
      }),
      { numRuns: 60 },
    );
  });

  it('if the rebuild fails part-way, the original table and rows are intact', () => {
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const db = v3WithFood(rows);
        const before = all(db);
        const broken = { ...migrations[3]!, up: (d: typeof db) => {
          migrations[3]!.up(d);
          throw new Error('injected after rebuild');
        } };
        expect(() => migrate(db, [...migrations.slice(0, 3), broken])).toThrow(MigrationError);
        expect(all(db)).toEqual(before);
        expect(() => db.prepare("INSERT INTO food_servings VALUES ('m1', '2026-12-31', 'sweets', 1)").run()).toThrow(); // old CHECK still in force
      }),
      { numRuns: 30 },
    );
  });
});
