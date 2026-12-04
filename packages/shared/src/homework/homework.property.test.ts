import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Homework, homeworkStatus, SUBJECTS, visibleHomework } from './index';

const dateArb = fc.integer({ min: 0, max: 60 }).map((n) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10));
const hwArb: fc.Arbitrary<Homework> = fc
  .record({
    id: fc.uuid(),
    memberId: fc.constantFrom('m-alex', 'm-sam'),
    title: fc.string({ minLength: 1, maxLength: 20 }),
    subject: fc.constantFrom(...SUBJECTS),
    due: dateArb,
    done: fc.boolean(),
    doneOn: fc.option(dateArb, { nil: null }),
  })
  .map((h) => ({ ...h, doneOn: h.done ? h.doneOn : null }));

describe('homework visibility', () => {
  it('shows only that member, never old done items, at most the limit, overdue first', () => {
    fc.assert(
      fc.property(fc.array(hwArb, { maxLength: 30 }), dateArb, fc.integer({ min: 1, max: 10 }), (items, today, limit) => {
        const shown = visibleHomework(items, 'm-alex', today, limit);
        expect(shown.length).toBeLessThanOrEqual(limit);
        for (const h of shown) {
          expect(h.memberId).toBe('m-alex');
          if (h.done) expect(h.doneOn).toBe(today);
        }
        const firstNonOverdue = shown.findIndex((h) => homeworkStatus(h, today) !== 'overdue');
        if (firstNonOverdue >= 0) {
          expect(shown.slice(firstNonOverdue).some((h) => homeworkStatus(h, today) === 'overdue')).toBe(false);
        }
        // Every open item is shown when there is room for it.
        const open = items.filter((h) => h.memberId === 'm-alex' && !h.done);
        if (open.length <= limit) for (const h of open) expect(shown).toContain(h);
      }),
    );
  });

  it('status labels', () => {
    expect(homeworkStatus({ done: false, due: '2026-12-03' }, '2026-12-04')).toBe('overdue');
    expect(homeworkStatus({ done: false, due: '2026-12-04' }, '2026-12-04')).toBe('today');
    expect(homeworkStatus({ done: false, due: '2026-12-05' }, '2026-12-04')).toBe('tomorrow');
    expect(homeworkStatus({ done: false, due: '2026-12-09' }, '2026-12-04')).toBe('later');
    expect(homeworkStatus({ done: true, due: '2026-12-01' }, '2026-12-04')).toBe('done');
  });
});
