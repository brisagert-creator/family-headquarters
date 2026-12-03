import {
  buildSnapshot,
  DEMO_ANNOUNCEMENTS,
  DEMO_MEMBERS,
  DEMO_ROUTINES,
  instancesFor,
  type Snapshot,
} from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Action, initialState, PENDING_TIMEOUT_MS, reducer, type State, viewMembers } from './store';

const DATE = '2026-12-02';
const todays = instancesFor(DEMO_ROUTINES, DATE);

function snap(revision: number, done: { memberId: string; taskId: string }[]): Snapshot {
  return buildSnapshot({
    revision,
    generatedAt: `2026-12-02T12:00:${String(revision % 60).padStart(2, '0')}.000Z`,
    localDate: DATE,
    timeZone: 'UTC',
    householdName: 'Test',
    demo: true,
    members: DEMO_MEMBERS,
    routines: DEMO_ROUTINES,
    completions: done.map((d) => ({ ...d, localDate: DATE })),
    announcements: DEMO_ANNOUNCEMENTS,
  });
}

const instanceArb = fc.constantFrom(...todays);
const actionArb: fc.Arbitrary<Action> = fc.oneof(
  fc
    .tuple(fc.integer({ min: 1, max: 50 }), fc.subarray(todays))
    .map(([rev, done]) => ({ type: 'message', msg: snap(rev, done) }) as Action),
  fc
    .tuple(instanceArb, fc.boolean(), fc.integer({ min: 0, max: 20_000 }), fc.string({ minLength: 1, maxLength: 6 }))
    .map(([i, done, at, id]) => ({ type: 'toggle', pending: { id, memberId: i.memberId, taskId: i.taskId, done, at } }) as Action),
  fc.integer({ min: 0, max: 40_000 }).map((now) => ({ type: 'expire', now }) as Action),
  fc
    .tuple(fc.string({ minLength: 1, maxLength: 6 }), fc.boolean())
    .map(([id, ok]) => ({ type: 'message', msg: { v: 1, type: 'task.result', id, ok } }) as Action),
  fc.constantFrom('UTC|2026-12-02T15:00', 'UTC|2026-12-02T16:00', 'UTC|2026-12-02T17:00').map(
    (slotId) =>
      ({
        type: 'message',
        msg: { v: 1, type: 'chime', slotId, localTime: '15:00', sound: 'bell', repetitions: 1, volume: 0.5, preview: false },
      }) as Action,
  ),
);

describe('dashboard store', () => {
  it('P2.2 every action is idempotent when applied twice in a row', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 25 }), actionArb, (prefix, a) => {
        const s = prefix.reduce<State>(reducer, initialState);
        const once = reducer(s, a);
        // toggles are user intents with fresh ids in practice; replaying the same one is still a no-op
        expect(reducer(once, a)).toEqual(once);
      }),
      { numRuns: 300 },
    );
  });

  it('progress stays within [0, 1] and at most one pending entry exists per task', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 40 }), (actions) => {
        const s = actions.reduce<State>(reducer, initialState);
        const keys = s.pending.map((p) => `${p.memberId}|${p.taskId}`);
        expect(new Set(keys).size).toBe(keys.length);
        for (const m of viewMembers(s)) {
          expect(m.progress).toBeGreaterThanOrEqual(0);
          expect(m.progress).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('R5.13 each chime slot is accepted for playback at most once, whatever the delivery order', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 40 }), (actions) => {
        let s = initialState;
        const played: string[] = [];
        for (const a of actions) {
          const next = reducer(s, a);
          if (next.chime !== s.chime && next.chime) played.push(next.chime.slotId);
          s = next;
        }
        expect(new Set(played).size).toBe(played.length);
      }),
      { numRuns: 300 },
    );
  });

  it('R2.5 optimistic toggle shows immediately and is cleared once a snapshot confirms it', () => {
    const t = todays[0];
    if (!t) throw new Error('fixture');
    let s = reducer(initialState, { type: 'message', msg: snap(1, []) });
    s = reducer(s, { type: 'toggle', pending: { id: 'c1', memberId: t.memberId, taskId: t.taskId, done: true, at: 0 } });
    const shown = viewMembers(s).find((m) => m.id === t.memberId)?.tasks.find((x) => x.taskId === t.taskId);
    expect(shown?.done).toBe(true);
    s = reducer(s, { type: 'message', msg: snap(2, [t]) });
    expect(s.pending).toEqual([]);
  });

  it('R2.6 an unconfirmed change is reverted after the timeout with a notice', () => {
    const t = todays[1];
    if (!t) throw new Error('fixture');
    let s = reducer(initialState, { type: 'message', msg: snap(1, []) });
    s = reducer(s, { type: 'toggle', pending: { id: 'c1', memberId: t.memberId, taskId: t.taskId, done: true, at: 0 } });
    s = reducer(s, { type: 'expire', now: PENDING_TIMEOUT_MS + 1 });
    expect(s.pending).toEqual([]);
    expect(s.notice).not.toBeNull();
    const shown = viewMembers(s).find((m) => m.id === t.memberId)?.tasks.find((x) => x.taskId === t.taskId);
    expect(shown?.done).toBe(false);
  });
});
