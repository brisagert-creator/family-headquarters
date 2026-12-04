import type { SnapshotTask } from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type HomeworkItem, orderChores } from './chores';

const task = (id: string, done: boolean): SnapshotTask => ({ taskId: id, routineId: 'r', routineName: 'R', title: id, done });
const hw = (id: string, status: HomeworkItem['status']): HomeworkItem => ({ id, title: id, subject: 'math', due: '2026-12-04', status });
const ids = (list: ReturnType<typeof orderChores>) => list.map((i) => (i.kind === 'task' ? i.task.taskId : i.homework.id));

describe('R1.31 chore ordering', () => {
  it('puts finished tasks and homework after open ones, keeping each group in order', () => {
    const out = orderChores([task('t1', true), task('t2', false)], [hw('h1', 'done'), hw('h2', 'today')]);
    expect(ids(out)).toEqual(['t2', 'h2', 't1', 'h1']);
  });

  it('a pending local tap wins over the server status in both directions', () => {
    const out = orderChores([], [hw('h1', 'done'), hw('h2', 'today')], { h1: false, h2: true });
    expect(ids(out)).toEqual(['h1', 'h2']);
  });

  it('property: nothing is lost or duplicated and no open item follows a finished one', () => {
    const tasksArb = fc.array(fc.boolean(), { maxLength: 12 }).map((bs) => bs.map((d, i) => task(`t${i}`, d)));
    const hwArb = fc
      .array(fc.constantFrom('done', 'today', 'overdue', 'later') as fc.Arbitrary<HomeworkItem['status']>, { maxLength: 8 })
      .map((ss) => ss.map((s, i) => hw(`h${i}`, s)));
    fc.assert(
      fc.property(tasksArb, hwArb, (tasks, homework) => {
        const out = orderChores(tasks, homework);
        expect(ids(out).sort()).toEqual([...tasks.map((t) => t.taskId), ...homework.map((h) => h.id)].sort());
        const firstDone = out.findIndex((i) => i.done);
        if (firstDone >= 0) expect(out.slice(firstDone).every((i) => i.done)).toBe(true);
      }),
      { seed: 20261204, numRuns: 100 },
    );
  });
});
