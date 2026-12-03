import type { ChimeMessage, ServerMessage, Snapshot, SnapshotMember } from '@family-hq/shared';

export type Connection = 'connecting' | 'online' | 'offline' | 'demo';

export interface Pending {
  id: string;
  memberId: string;
  taskId: string;
  done: boolean;
  at: number;
}

export interface State {
  snapshot: Snapshot | null;
  pending: Pending[];
  connection: Connection;
  notice: string | null;
  /** Latest chime to play and show. A new slotId means "play now". */
  chime: ChimeMessage | null;
  /** Recently handled chime slot ids, so a repeated delivery never plays twice (R5.13). */
  chimeSeen: string[];
}

const CHIME_MEMORY = 50;

export type Action =
  | { type: 'message'; msg: ServerMessage }
  | { type: 'toggle'; pending: Pending }
  | { type: 'expire'; now: number }
  | { type: 'connection'; connection: Connection }
  | { type: 'dismiss' };

/** Optimistic changes not confirmed within this window are reverted (R2.6). */
export const PENDING_TIMEOUT_MS = 8000;

export const initialState: State = {
  snapshot: null,
  pending: [],
  connection: 'connecting',
  notice: null,
  chime: null,
  chimeSeen: [],
};

function confirmed(s: Snapshot, p: Pending): boolean {
  const m = s.members.find((x) => x.id === p.memberId);
  const t = m?.tasks.find((x) => x.taskId === p.taskId);
  return t !== undefined && t.done === p.done;
}

/** Pure reducer. Applying the same message twice leaves the same state (P2.2). */
export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'message': {
      const msg = action.msg;
      if (msg.type === 'snapshot') {
        const cur = state.snapshot;
        if (cur && cur.revision === msg.revision && cur.generatedAt === msg.generatedAt) return state;
        return { ...state, snapshot: msg, pending: state.pending.filter((p) => !confirmed(msg, p)) };
      }
      if (msg.type === 'chime') {
        if (state.chimeSeen.includes(msg.slotId)) return state;
        return { ...state, chime: msg, chimeSeen: [...state.chimeSeen, msg.slotId].slice(-CHIME_MEMORY) };
      }
      if (msg.type === 'task.result') {
        if (!state.pending.some((p) => p.id === msg.id)) return state;
        return {
          ...state,
          pending: state.pending.filter((p) => p.id !== msg.id),
          notice: msg.ok ? state.notice : "That change couldn't be saved.",
        };
      }
      return state; // protocol errors are not user-facing
    }
    case 'toggle':
      return {
        ...state,
        // A newer tap on the same task replaces the older optimistic value.
        pending: [
          ...state.pending.filter(
            (p) => !(p.memberId === action.pending.memberId && p.taskId === action.pending.taskId),
          ),
          action.pending,
        ],
      };
    case 'expire': {
      const stale = state.pending.filter((p) => action.now - p.at > PENDING_TIMEOUT_MS);
      if (stale.length === 0) return state;
      return {
        ...state,
        pending: state.pending.filter((p) => !stale.includes(p)),
        notice: "Couldn't reach Family HQ. Your last change was undone.",
      };
    }
    case 'connection':
      return state.connection === action.connection ? state : { ...state, connection: action.connection };
    case 'dismiss':
      return state.notice === null ? state : { ...state, notice: null };
  }
}

/** Snapshot members with optimistic changes applied and progress recomputed. */
export function viewMembers(state: State): SnapshotMember[] {
  if (!state.snapshot) return [];
  return state.snapshot.members.map((m) => {
    const tasks = m.tasks.map((t) => {
      const p = state.pending.find((x) => x.memberId === m.id && x.taskId === t.taskId);
      return p ? { ...t, done: p.done } : t;
    });
    const done = tasks.filter((t) => t.done).length;
    return { ...m, tasks, progress: tasks.length ? done / tasks.length : 0 };
  });
}
