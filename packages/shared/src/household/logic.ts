import type { Completion, Recurrence, Routine, TemplateRoutine } from './schemas';

/** Weekday (0 = Sunday) of a `YYYY-MM-DD` calendar date. */
export function weekdayOf(localDate: string): number {
  return new Date(`${localDate}T00:00:00Z`).getUTCDay();
}

export function occursOn(rec: Recurrence, localDate: string): boolean {
  const wd = weekdayOf(localDate);
  switch (rec.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return wd >= 1 && wd <= 5;
    case 'weekends':
      return wd === 0 || wd === 6;
    case 'weekly':
      return rec.days.includes(wd);
    case 'once':
      return rec.date === localDate;
  }
}

export interface TaskInstance {
  routineId: string;
  taskId: string;
  memberId: string;
  localDate: string;
}

/** Task instances are derived, never stored (spec 01 design). */
export function instancesFor(routines: readonly Routine[], localDate: string): TaskInstance[] {
  const out: TaskInstance[] = [];
  for (const r of routines) {
    if (!occursOn(r.recurrence, localDate)) continue;
    for (const t of r.tasks) {
      out.push({ routineId: r.id, taskId: t.id, memberId: r.memberId, localDate });
    }
  }
  return out;
}

export function completionKey(c: Completion): string {
  return JSON.stringify([c.taskId, c.memberId, c.localDate]);
}

/** Marks complete. Idempotent: an existing completion leaves the set unchanged (R1.3, R1.4). */
export function applyComplete(
  completions: readonly Completion[],
  c: Completion,
): Completion[] {
  const key = completionKey(c);
  if (completions.some((x) => completionKey(x) === key)) return [...completions];
  return [...completions, c];
}

/** Removes a completion. Undoing something absent is a no-op (R1.5). */
export function applyUndo(completions: readonly Completion[], c: Completion): Completion[] {
  const key = completionKey(c);
  return completions.filter((x) => completionKey(x) !== key);
}

/** Fraction of instances completed, in [0, 1]; 0 when there are none (R1.6). */
export function progress(
  instances: readonly TaskInstance[],
  completions: readonly Completion[],
): number {
  if (instances.length === 0) return 0;
  const done = new Set(completions.map(completionKey));
  let n = 0;
  for (const i of instances) {
    if (done.has(completionKey({ taskId: i.taskId, memberId: i.memberId, localDate: i.localDate }))) n++;
  }
  return n / instances.length;
}

/** Copy a template into a new routine; the result shares no references with the template (R1.8). */
export function instantiateTemplate(
  template: TemplateRoutine,
  memberId: string,
  newId: () => string,
): Routine {
  return {
    id: newId(),
    memberId,
    name: template.name,
    category: template.category,
    recurrence: structuredClone(template.recurrence),
    tasks: template.tasks.map((t) => ({
      id: newId(),
      title: t.title,
      ...(t.icon === undefined ? {} : { icon: t.icon }),
    })),
  };
}
