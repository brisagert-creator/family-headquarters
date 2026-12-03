import {
  applyComplete,
  applyUndo,
  buildSnapshot,
  type Completion,
  DEMO_ANNOUNCEMENTS,
  DEMO_HOUSEHOLD_NAME,
  DEMO_MEMBERS,
  DEMO_ROUTINES,
  formatDate,
  instancesFor,
  localDateOf,
  type TaskSet,
} from '@family-hq/shared';
import type { Transport, TransportHandlers } from './types';

/** Browser demo mode (R2.12): fictional data, in memory, no server. */
export class DemoTransport implements Transport {
  private completions: Completion[] = [];
  private revision = 0;
  private h: TransportHandlers | null = null;
  private readonly zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  start(h: TransportHandlers): void {
    this.h = h;
    h.onConnection('demo');
    this.publish();
  }

  private today(): string {
    return formatDate(localDateOf(Date.now(), this.zone));
  }

  private publish(): void {
    this.h?.onMessage(
      buildSnapshot({
        revision: ++this.revision,
        generatedAt: new Date().toISOString(),
        localDate: this.today(),
        timeZone: this.zone,
        householdName: DEMO_HOUSEHOLD_NAME,
        demo: true,
        members: DEMO_MEMBERS,
        routines: DEMO_ROUTINES,
        completions: this.completions,
        announcements: DEMO_ANNOUNCEMENTS,
      }),
    );
  }

  setTask(msg: TaskSet): void {
    const localDate = this.today();
    const valid = instancesFor(DEMO_ROUTINES, localDate).some(
      (i) => i.memberId === msg.memberId && i.taskId === msg.taskId,
    );
    if (valid) {
      const c = { taskId: msg.taskId, memberId: msg.memberId, localDate };
      this.completions = msg.done ? applyComplete(this.completions, c) : applyUndo(this.completions, c);
    }
    this.h?.onMessage({ v: 1, type: 'task.result', id: msg.id, ok: valid });
    this.publish();
  }

  stop(): void {
    this.h = null;
  }
}
