import { DEMO_ROUTINES, instancesFor } from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HouseholdService } from './service';
import { makeService } from './test-util';

const todays = instancesFor(DEMO_ROUTINES, '2026-12-02');

describe('HouseholdService', () => {
  it('computes today in the household time zone', () => {
    // 03:00 UTC on Dec 3 is still Dec 2 in Chicago
    expect(makeService(Date.parse('2026-12-03T03:00:00Z')).service.today()).toBe('2026-12-02');
  });

  it('R1.3/R1.4 completing is idempotent and only the first call changes state', () => {
    const { service } = makeService();
    const msg = { memberId: 'm-alex', taskId: 't-alex-teeth-am', done: true };
    expect(service.setTask(msg)).toEqual({ ok: true, changed: true });
    expect(service.setTask(msg)).toEqual({ ok: true, changed: false });
    const alex = service.snapshot().members.find((m) => m.id === 'm-alex');
    expect(alex?.tasks.find((t) => t.taskId === 't-alex-teeth-am')?.done).toBe(true);
    expect(alex?.progress).toBeCloseTo(1 / 5);
  });

  it('R1.14 a task belonging to another member is not_found', () => {
    const { service } = makeService();
    expect(service.setTask({ memberId: 'm-sam', taskId: 't-alex-teeth-am', done: true })).toEqual({
      ok: false,
      error: 'not_found',
    });
  });

  it('a weekday-only task is not_found on a Saturday', () => {
    const { service } = makeService(Date.parse('2026-12-05T18:00:00Z'));
    expect(service.setTask({ memberId: 'm-alex', taskId: 't-alex-bag', done: true }).ok).toBe(false);
  });

  it('the demo label is persisted with the seed, not inferred at startup', () => {
    const { service, repo } = makeService();
    expect(service.snapshot().demo).toBe(true);
    // A second service on the same (now non-empty) database still reports demo data.
    const again = new HouseholdService(repo, { timeZone: 'UTC', householdName: 'Test' });
    expect(again.snapshot().demo).toBe(true);
  });

  it('emits change only when something changed', () => {
    const { service } = makeService();
    let n = 0;
    service.on('change', () => n++);
    service.setTask({ memberId: 'm-alex', taskId: 't-alex-dress', done: false });
    service.setTask({ memberId: 'm-alex', taskId: 't-alex-dress', done: true });
    service.setTask({ memberId: 'm-alex', taskId: 't-alex-dress', done: true });
    expect(n).toBe(1);
  });

  it('property: invalid ids never modify any record; valid ops match a set model', () => {
    const validOp = fc.constantFrom(...todays).map((i) => ({ memberId: i.memberId, taskId: i.taskId }));
    const invalidOp = fc.oneof(
      fc.record({ memberId: fc.string({ maxLength: 12 }), taskId: fc.string({ maxLength: 12 }) }),
      fc.constantFrom(...todays).map((i) => ({ memberId: 'm-nobody', taskId: i.taskId })),
      fc.constantFrom(...todays).map((i) => ({
        memberId: i.memberId === 'm-sam' ? 'm-alex' : 'm-sam',
        taskId: i.taskId,
      })),
    );
    fc.assert(
      fc.property(
        fc.array(fc.record({ op: fc.oneof(validOp, invalidOp), done: fc.boolean() }), { maxLength: 30 }),
        (ops) => {
          const { service, repo } = makeService();
          const model = new Set<string>();
          for (const { op, done } of ops) {
            const valid = todays.some((i) => i.memberId === op.memberId && i.taskId === op.taskId);
            const r = service.setTask({ ...op, done });
            expect(r.ok).toBe(valid);
            if (valid) {
              const key = `${op.memberId}|${op.taskId}`;
              if (done) model.add(key);
              else model.delete(key);
            }
          }
          const actual = new Set(
            repo.listCompletions('2026-12-02').map((c) => `${c.memberId}|${c.taskId}`),
          );
          expect(actual).toEqual(model);
        },
      ),
      { numRuns: 60 },
    );
  });
});
