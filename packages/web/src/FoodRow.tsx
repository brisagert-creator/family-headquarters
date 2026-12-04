import { FOOD_GROUP_INFO, type FoodGroup, MAX_SERVINGS, SWEETS_INFO, type SnapshotMember, sweetsLevel } from '@family-hq/shared';
import { useEffect, useRef, useState } from 'react';

type Food = NonNullable<SnapshotMember['food']>;

const HOLD_MS = 550;
const PENDING_MS = 8000;

/**
 * Food-group chips for one person. Tap adds a serving, press-and-hold removes one
 * (Backspace/Delete or "-" with a keyboard). Counts are absolute, so a repeated message can
 * never double-count. Taps show immediately and reconcile with the next snapshot.
 */
export function FoodRow({
  member,
  onSet,
}: {
  member: SnapshotMember & { food: Food };
  onSet: (group: FoodGroup, count: number) => void;
}) {
  const [pending, setPending] = useState<Partial<Record<FoodGroup, { count: number; at: number }>>>({});

  // Drop local values once the server agrees, or after a while if it never does.
  useEffect(() => {
    setPending((p) => {
      const next = { ...p };
      const server: { group: FoodGroup; count: number }[] = [...member.food];
      if (member.sweets) server.push({ group: 'sweets', count: member.sweets.count });
      for (const f of server) {
        const local = next[f.group];
        if (local && (local.count === f.count || Date.now() - local.at > PENDING_MS)) delete next[f.group];
      }
      return next;
    });
  }, [member.food, member.sweets]);

  const countOf = (group: FoodGroup, server: number) => pending[group]?.count ?? server;
  const change = (group: FoodGroup, server: number, delta: number) => {
    const next = Math.max(0, Math.min(MAX_SERVINGS, countOf(group, server) + delta));
    if (next === countOf(group, server)) return;
    setPending((p) => ({ ...p, [group]: { count: next, at: Date.now() } }));
    onSet(group, next);
  };

  const met = member.food.filter((f) => countOf(f.group, f.count) >= f.goal && f.goal > 0).length;

  return (
    <div className="food" aria-label={`${member.displayName}'s food groups`}>
      <div className="food-head">
        <span>Food groups</span>
        <span className="muted">
          {met === member.food.length ? 'All groups done! 🌈' : `${met} of ${member.food.length} done`}
        </span>
      </div>
      <div className="food-chips">
        {member.food.map((f) => {
          const count = countOf(f.group, f.count);
          const lots = f.warnAbove != null && count > f.warnAbove;
          return (
            <FoodChip
              key={f.group}
              group={f.group}
              count={count}
              goal={f.goal}
              state={lots ? 'over' : count >= f.goal && f.goal > 0 ? 'done' : 'ok'}
              note={lots ? 'Lots!' : undefined}
              onAdd={() => change(f.group, f.count, +1)}
              onRemove={() => change(f.group, f.count, -1)}
            />
          );
        })}
        {member.sweets ? (
          (() => {
            const s = member.sweets;
            const count = countOf('sweets', s.count);
            const level = sweetsLevel(count, s.limit);
            return (
              <FoodChip
                group="sweets"
                count={count}
                goal={s.limit}
                limit
                state={level === 'over' ? 'over' : level === 'at-limit' ? 'warn' : 'ok'}
                note={level === 'over' ? 'Too many!' : level === 'at-limit' ? 'At limit' : undefined}
                onAdd={() => change('sweets', s.count, +1)}
                onRemove={() => change('sweets', s.count, -1)}
              />
            );
          })()
        ) : null}
      </div>
    </div>
  );
}

type ChipState = 'ok' | 'done' | 'warn' | 'over';

function FoodChip({
  group,
  count,
  goal,
  state,
  note,
  limit = false,
  onAdd,
  onRemove,
}: {
  group: FoodGroup;
  count: number;
  goal: number;
  state: ChipState;
  note?: string | undefined;
  /** True when `goal` is a limit (sweets) rather than a target. */
  limit?: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const info = group === 'sweets' ? SWEETS_INFO : FOOD_GROUP_INFO[group];
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const down = () => {
    held.current = false;
    timer.current = setTimeout(() => {
      held.current = true;
      onRemove();
    }, HOLD_MS);
  };
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <button
      type="button"
      className={`food-chip${state === 'ok' ? '' : ` ${state}`}`}
      aria-label={`${info.label}: ${count} ${limit ? 'with a limit of' : 'of'} ${goal}${note ? `. ${note}` : ''}. Tap to add one, hold to take one away.`}
      title={`One serving: ${info.serving}`}
      onPointerDown={down}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onAdd();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '-') {
          e.preventDefault();
          onRemove();
        }
      }}
    >
      <span className="food-icon" aria-hidden="true">
        {info.icon}
      </span>
      <span className="food-count">
        {count}
        <span className="food-goal">/{goal}</span>
      </span>
      {note ? <span className="food-note">{note}</span> : null}
      <span className="food-dots" aria-hidden="true">
        {Array.from({ length: Math.min(goal, 8) }, (_, i) => (
          <i key={i} className={i < count ? 'on' : ''} />
        ))}
      </span>
    </button>
  );
}
