import type { SnapshotMember, SnapshotTask } from '@family-hq/shared';

export type HomeworkItem = NonNullable<SnapshotMember['homework']>[number];

export type ChoreItem =
  | { kind: 'task'; done: boolean; task: SnapshotTask }
  | { kind: 'homework'; done: boolean; homework: HomeworkItem };

/** Whether a homework item shows as done: a tap not yet confirmed by the server wins. */
export function homeworkDone(h: HomeworkItem, local: Readonly<Record<string, boolean>>): boolean {
  return local[h.id] ?? h.status === 'done';
}

/**
 * One list for tasks and homework. Open items first (tasks, then homework, each in the order
 * given), finished items after them in the same order. Pure and stable.
 */
export function orderChores(
  tasks: readonly SnapshotTask[],
  homework: readonly HomeworkItem[],
  local: Readonly<Record<string, boolean>> = {},
): ChoreItem[] {
  const items: ChoreItem[] = [
    ...tasks.map((task): ChoreItem => ({ kind: 'task', done: task.done, task })),
    ...homework.map((h): ChoreItem => ({ kind: 'homework', done: homeworkDone(h, local), homework: h })),
  ];
  return [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
}
