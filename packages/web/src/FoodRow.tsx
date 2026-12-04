import { FOOD_GROUP_INFO, type FoodGroup, MAX_SERVINGS, type SnapshotMember } from '@family-hq/shared';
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
      for (const f of member.food) {
        const local = next[f.group];
        if (local && (local.count === f.count || Date.now() - local.at > PENDING_MS)) delete next[f.group];
      }
      return next;
    });
  }, [member.food]);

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
        {member.food.map((f) => (
          <FoodChip
            key={f.group}
            group={f.group}
            count={countOf(f.group, f.count)}
            goal={f.goal}
            onAdd={() => change(f.group, f.count, +1)}
            onRemove={() => change(f.group, f.count, -1)}
          />
        ))}
      </div>
    </div>
  );
}

function FoodChip({ group, count, goal, onAdd, onRemove }: { group: FoodGroup; count: number; goal: number; onAdd: () => void; onRemove: () => void }) {
  const info = FOOD_GROUP_INFO[group];
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const done = goal > 0 && count >= goal;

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
      className={`food-chip${done ? ' done' : ''}`}
      aria-label={`${info.label}: ${count} of ${goal}. Tap to add one, hold to take one away.`}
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
      <span className="food-dots" aria-hidden="true">
        {Array.from({ length: Math.min(goal, 8) }, (_, i) => (
          <i key={i} className={i < count ? 'on' : ''} />
        ))}
      </span>
    </button>
  );
}
