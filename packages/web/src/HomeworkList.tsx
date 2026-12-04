import { SUBJECT_INFO, type SnapshotMember } from '@family-hq/shared';
import { useState } from 'react';

type Items = NonNullable<SnapshotMember['homework']>;

const STATUS_LABEL = { overdue: 'Overdue', today: 'Due today', tomorrow: 'Tomorrow', done: 'Done', later: '' } as const;

function dueLabel(status: Items[number]['status'], due: string): string {
  if (status !== 'later') return STATUS_LABEL[status];
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${due}T00:00:00Z`),
  );
}

/** Homework on a kid's card. One tap marks it done (or undoes it). */
export function HomeworkList({ items, onSet }: { items: Items; onSet: (id: string, done: boolean) => void }) {
  // Show taps right away; the next snapshot confirms.
  const [local, setLocal] = useState<Record<string, boolean>>({});
  return (
    <div className="homework" aria-label="Homework">
      <div className="food-head">
        <span>📚 Homework</span>
      </div>
      <ul className="homework-list">
        {items.map((h) => {
          const done = local[h.id] ?? h.status === 'done';
          const status = done ? 'done' : h.status === 'done' ? 'today' : h.status;
          return (
            <li key={h.id}>
              <button
                type="button"
                className={`hw-item hw-${status}`}
                aria-pressed={done}
                aria-label={`${SUBJECT_INFO[h.subject].label}: ${h.title}. ${dueLabel(status, h.due)}.`}
                onClick={() => {
                  setLocal((l) => ({ ...l, [h.id]: !done }));
                  onSet(h.id, !done);
                }}
              >
                <span className="hw-icon" aria-hidden="true">
                  {SUBJECT_INFO[h.subject].icon}
                </span>
                <span className="hw-title">{h.title}</span>
                <span className="hw-due">{dueLabel(status, h.due)}</span>
                <span className="task-check" aria-hidden="true">
                  {done ? '✓' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
