import { SUBJECT_INFO } from '@family-hq/shared';
import type { HomeworkItem as Item } from './chores';

const STATUS_LABEL = { overdue: 'Overdue', today: 'Due today', tomorrow: 'Tomorrow', done: 'Done', later: '' } as const;

function dueLabel(status: Item['status'], due: string): string {
  if (status !== 'later') return STATUS_LABEL[status];
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${due}T00:00:00Z`),
  );
}

/** One homework row in the chores list. One tap marks it done (or undoes it). */
export function HomeworkRow({ item, done, onSet }: { item: Item; done: boolean; onSet: (done: boolean) => void }) {
  const status = done ? 'done' : item.status === 'done' ? 'today' : item.status;
  return (
    <button
      type="button"
      className={`hw-item hw-${status}`}
      aria-pressed={done}
      aria-label={`Homework, ${SUBJECT_INFO[item.subject].label}: ${item.title}. ${dueLabel(status, item.due)}.`}
      onClick={() => onSet(!done)}
    >
      <span className="hw-icon" aria-hidden="true">
        {SUBJECT_INFO[item.subject].icon}
      </span>
      <span className="hw-text">
        <span className="hw-title">{item.title}</span>
        <span className="hw-due">{dueLabel(status, item.due)}</span>
      </span>
      <span className="task-check" aria-hidden="true">
        {done ? '✓' : ''}
      </span>
    </button>
  );
}
