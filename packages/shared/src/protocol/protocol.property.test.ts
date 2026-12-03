import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEMO_ANNOUNCEMENTS, DEMO_HOUSEHOLD_NAME, DEMO_MEMBERS, DEMO_ROUTINES } from '../fixtures';
import { applyComplete } from '../household/logic';
import type { Completion } from '../household/schemas';
import {
  MAX_MESSAGE_BYTES,
  parseClientMessage,
  serialize,
  SnapshotSchema,
  type TaskSet,
} from './messages';
import { buildSnapshot } from './snapshot';

const idArb = fc.stringMatching(/^[a-z0-9-]{1,20}$/);
const taskSetArb: fc.Arbitrary<TaskSet> = fc.record({
  v: fc.constant(1 as const),
  type: fc.constant('task.set' as const),
  id: idArb,
  memberId: idArb,
  taskId: idArb,
  done: fc.boolean(),
});

describe('WebSocket message properties', () => {
  it('valid messages survive serialization and parsing', () => {
    fc.assert(
      fc.property(taskSetArb, (m) => {
        const r = parseClientMessage(serialize(m));
        expect(r).toEqual({ ok: true, value: m });
      }),
      { numRuns: 200 },
    );
  });

  it('arbitrary input never throws and is rejected with a structured error', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.anything()), (raw) => {
        const r = parseClientMessage(raw);
        if (!r.ok) {
          expect(r.error.type).toBe('error');
          expect(['invalid_message', 'too_large']).toContain(r.error.code);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('unknown message types are rejected, not crashed on', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 20 }).filter((t) => t !== 'task.set' && t !== 'hello'),
        (type) => {
          const r = parseClientMessage(JSON.stringify({ v: 1, type }));
          expect(r.ok).toBe(false);
        },
      ),
    );
  });

  it('oversized frames are rejected before parsing', () => {
    const r = parseClientMessage('x'.repeat(MAX_MESSAGE_BYTES + 1));
    expect(r.ok === false && r.error.code).toBe('too_large');
  });
});

describe('snapshot', () => {
  const base = {
    revision: 1,
    generatedAt: '2026-12-02T12:00:00.000Z',
    timeZone: 'America/Chicago',
    householdName: DEMO_HOUSEHOLD_NAME,
    demo: true,
    members: DEMO_MEMBERS,
    routines: DEMO_ROUTINES,
    announcements: DEMO_ANNOUNCEMENTS,
  };
  const dateArb = fc
    .integer({ min: 0, max: 400 })
    .map((n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10));

  it('is schema-valid, fits in one Cast message, and keeps tasks with their owner', () => {
    const allTasks = DEMO_ROUTINES.flatMap((r) => r.tasks.map((t) => ({ t, owner: r.memberId })));
    fc.assert(
      fc.property(dateArb, fc.subarray(allTasks), (localDate, doneTasks) => {
        const completions = doneTasks.reduce<Completion[]>(
          (acc, { t, owner }) => applyComplete(acc, { taskId: t.id, memberId: owner, localDate }),
          [],
        );
        const s = buildSnapshot({ ...base, localDate, completions });
        expect(SnapshotSchema.safeParse(s).success).toBe(true);
        expect(JSON.stringify(s).length).toBeLessThan(MAX_MESSAGE_BYTES);
        for (const m of s.members) {
          expect(m.progress).toBeGreaterThanOrEqual(0);
          expect(m.progress).toBeLessThanOrEqual(1);
          for (const task of m.tasks) {
            expect(allTasks.find((x) => x.t.id === task.taskId)?.owner).toBe(m.id);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('weekday-only routines are absent on a Saturday', () => {
    const s = buildSnapshot({ ...base, localDate: '2026-12-05', completions: [] });
    const alex = s.members.find((m) => m.id === 'm-alex');
    expect(alex?.tasks.some((t) => t.routineId === 'r-alex-school')).toBe(false);
  });
});
