import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyComplete,
  applyUndo,
  completionKey,
  instancesFor,
  instantiateTemplate,
  occursOn,
  progress,
  weekdayOf,
} from './logic';
import {
  type Completion,
  LocalDateSchema,
  MemberSchema,
  type Recurrence,
  type Routine,
  type TemplateRoutine,
  TemplatePackSchema,
} from './schemas';

const RUNS = { numRuns: 200 };

const dateArb = fc
  .integer({ min: 0, max: 3 * 365 })
  .map((n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10));

const idArb = fc.constantFrom('a', 'b', 'c', 'd');
const completionArb: fc.Arbitrary<Completion> = fc.record({
  taskId: idArb,
  memberId: fc.constantFrom('m1', 'm2', 'm3'),
  localDate: fc.constantFrom('2026-03-01', '2026-03-02', '2026-03-03'),
});

const recurrenceArb: fc.Arbitrary<Recurrence> = fc.oneof(
  fc.constant({ kind: 'daily' as const }),
  fc.constant({ kind: 'weekdays' as const }),
  fc.constant({ kind: 'weekends' as const }),
  fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { minLength: 1, maxLength: 7 }).map((days) => ({
    kind: 'weekly' as const,
    days,
  })),
  dateArb.map((date) => ({ kind: 'once' as const, date })),
);

const routineArb: fc.Arbitrary<Routine> = fc.record({
  id: fc.uuid(),
  memberId: fc.constantFrom('m1', 'm2', 'm3'),
  name: fc.constant('Routine'),
  category: fc.constant('morning'),
  recurrence: recurrenceArb,
  tasks: fc.array(fc.record({ id: fc.uuid(), title: fc.constant('Task') }), { maxLength: 6 }),
});

type Op = { kind: 'complete' | 'undo'; c: Completion };
const opArb: fc.Arbitrary<Op> = fc.record({
  kind: fc.constantFrom('complete' as const, 'undo' as const),
  c: completionArb,
});

describe('household properties', () => {
  it('P1.1 completion ops match a set model and never duplicate (R1.3-R1.5)', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 40 }), (ops) => {
        let state: Completion[] = [];
        const model = new Set<string>();
        for (const op of ops) {
          const key = completionKey(op.c);
          if (op.kind === 'complete') {
            state = applyComplete(state, op.c);
            model.add(key);
          } else {
            state = applyUndo(state, op.c);
            model.delete(key);
          }
        }
        const keys = state.map(completionKey);
        expect(new Set(keys).size).toBe(keys.length);
        expect(new Set(keys)).toEqual(model);
      }),
      RUNS,
    );
  });

  it('P1.1b completing twice equals completing once', () => {
    fc.assert(
      fc.property(fc.array(completionArb, { maxLength: 10 }), completionArb, (base, c) => {
        const once = applyComplete(base, c);
        expect(applyComplete(once, c)).toEqual(once);
      }),
      RUNS,
    );
  });

  it('P1.2 progress is within [0, 1] and 0 with no instances (R1.6)', () => {
    fc.assert(
      fc.property(
        fc.array(routineArb, { maxLength: 6 }),
        dateArb,
        fc.array(completionArb, { maxLength: 20 }),
        (routines, date, completions) => {
          const inst = instancesFor(routines, date);
          const p = progress(inst, completions);
          expect(p).toBeGreaterThanOrEqual(0);
          expect(p).toBeLessThanOrEqual(1);
          if (inst.length === 0) expect(p).toBe(0);
        },
      ),
      RUNS,
    );
  });

  it('P1.2b completing every instance gives progress 1', () => {
    fc.assert(
      fc.property(fc.array(routineArb, { maxLength: 6 }), dateArb, (routines, date) => {
        const inst = instancesFor(routines, date);
        fc.pre(inst.length > 0);
        const all = inst.reduce<Completion[]>(
          (acc, i) => applyComplete(acc, { taskId: i.taskId, memberId: i.memberId, localDate: i.localDate }),
          [],
        );
        expect(progress(inst, all)).toBe(1);
      }),
      RUNS,
    );
  });

  it('P1.3 operations on one member leave other members unchanged (R1.7)', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 30 }), (ops) => {
        const forM1 = (cs: Completion[]) => cs.filter((c) => c.memberId === 'm1');
        let state: Completion[] = [];
        for (const op of ops.filter((o) => o.c.memberId === 'm1')) {
          state = op.kind === 'complete' ? applyComplete(state, op.c) : applyUndo(state, op.c);
        }
        const before = forM1(state);
        for (const op of ops.filter((o) => o.c.memberId !== 'm1')) {
          state = op.kind === 'complete' ? applyComplete(state, op.c) : applyUndo(state, op.c);
        }
        expect(forM1(state)).toEqual(before);
      }),
      RUNS,
    );
  });

  it('P1.3b instances belong to the routine owner', () => {
    fc.assert(
      fc.property(fc.array(routineArb, { maxLength: 6 }), dateArb, (routines, date) => {
        const owner = new Map<string, string>();
        for (const r of routines) for (const t of r.tasks) owner.set(t.id, r.memberId);
        for (const i of instancesFor(routines, date)) {
          expect(i.memberId).toBe(owner.get(i.taskId));
        }
      }),
      RUNS,
    );
  });

  it('P1.4 editing a routine made from a template never changes the template (R1.8)', () => {
    const templateArb: fc.Arbitrary<TemplateRoutine> = fc.record({
      key: fc.constant('morning-basics'),
      audience: fc.constant(['adult' as const]),
      name: fc.constant('Morning'),
      category: fc.constant('morning'),
      recurrence: recurrenceArb,
      tasks: fc.array(fc.record({ title: fc.constant('Brush teeth') }), { minLength: 1, maxLength: 5 }),
    });
    fc.assert(
      fc.property(templateArb, (tpl) => {
        const snapshot = structuredClone(tpl);
        let n = 0;
        const r = instantiateTemplate(tpl, 'm1', () => `id${n++}`);
        r.name = 'Changed';
        r.tasks.push({ id: 'x', title: 'Extra' });
        if (r.recurrence.kind === 'weekly') r.recurrence.days.push(0);
        if (r.tasks[0]) r.tasks[0].title = 'Edited';
        expect(tpl).toEqual(snapshot);
      }),
      RUNS,
    );
  });

  it('P1.5 occursOn matches each recurrence rule (R1.9)', () => {
    fc.assert(
      fc.property(recurrenceArb, dateArb, (rec, date) => {
        const wd = weekdayOf(date);
        const expected =
          rec.kind === 'daily'
            ? true
            : rec.kind === 'weekdays'
              ? wd >= 1 && wd <= 5
              : rec.kind === 'weekends'
                ? wd === 0 || wd === 6
                : rec.kind === 'weekly'
                  ? rec.days.includes(wd)
                  : rec.date === date;
        expect(occursOn(rec, date)).toBe(expected);
      }),
      RUNS,
    );
  });

  it('P1.6 valid template packs round-trip through JSON (R1.11)', () => {
    const packArb = fc.record({
      id: fc.constant('starter'),
      name: fc.constant('Starter'),
      version: fc.integer({ min: 1, max: 9 }),
      routines: fc.array(
        fc.record({
          key: fc.constantFrom('a-b', 'c-d', 'e-f'),
          name: fc.constant('R'),
          category: fc.constant('morning'),
          recurrence: recurrenceArb,
          tasks: fc.array(fc.record({ title: fc.constant('T') }), { minLength: 1, maxLength: 3 }),
        }),
        { minLength: 1, maxLength: 4 },
      ),
    });
    fc.assert(
      fc.property(packArb, (pack) => {
        const parsed = TemplatePackSchema.parse(pack);
        expect(TemplatePackSchema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
      }),
      RUNS,
    );
  });
});

describe('household examples', () => {
  it('R1.1 member schema accepts valid and rejects invalid', () => {
    const ok = { id: 'm1', displayName: 'Alex', avatar: 'fox', color: '#3366cc', role: 'child' };
    expect(MemberSchema.safeParse(ok).success).toBe(true);
    expect(MemberSchema.safeParse({ ...ok, displayName: '' }).success).toBe(false);
    expect(MemberSchema.safeParse({ ...ok, displayName: 'x'.repeat(41) }).success).toBe(false);
    expect(MemberSchema.safeParse({ ...ok, color: 'blue' }).success).toBe(false);
    expect(MemberSchema.safeParse({ ...ok, role: 'admin' }).success).toBe(false);
  });
  it('local dates must be real calendar dates', () => {
    expect(LocalDateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(LocalDateSchema.safeParse('2028-02-29').success).toBe(true);
  });
  it('weekday of a known date', () => {
    expect(weekdayOf('2026-12-02')).toBe(3); // Wednesday
  });
});
