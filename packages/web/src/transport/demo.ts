import {
  applyComplete,
  applyUndo,
  buildSnapshot,
  type Completion,
  DEMO_ANNOUNCEMENTS,
  DEMO_HOUSEHOLD_NAME,
  DEMO_MEMBERS,
  DEMO_ROUTINES,
  addDays,
  defaultFoodPlan,
  type Homework,
  type HomeworkSet,
  type FoodCount,
  type FoodPlan,
  type FoodSet,
  formatDate,
  instancesFor,
  localDateOf,
  type TaskSet,
  type TutorialDismiss,
} from '@family-hq/shared';
import type { Transport, TransportHandlers } from './types';

/** Browser demo mode (R2.12): fictional data, in memory, no server. */
export class DemoTransport implements Transport {
  private completions: Completion[] = [];
  private foodCounts: FoodCount[] = [];
  private homework: Homework[] = (() => {
    const today = localDateOf(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    const plus = (n: number) => formatDate(addDays(today, n));
    return [
      { id: 'h-demo-1', memberId: 'm-alex', title: 'Spelling words', subject: 'writing', due: plus(0), done: false, doneOn: null },
      { id: 'h-demo-2', memberId: 'm-alex', title: 'Math worksheet p. 12', subject: 'math', due: plus(1), done: false, doneOn: null },
      { id: 'h-demo-3', memberId: 'm-sam', title: 'Read 20 minutes', subject: 'reading', due: plus(0), done: false, doneOn: null },
    ];
  })();
  // Same as the server's demo seed: the fictional kids track food groups.
  private readonly foodPlans: Record<string, FoodPlan> = Object.fromEntries(
    DEMO_MEMBERS.filter((m) => m.role === 'child').map((m) => [m.id, defaultFoodPlan('4-8')]),
  );
  private tutorial = true;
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
        foodPlans: this.foodPlans,
        foodCounts: this.foodCounts,
        homework: this.homework,
        showTutorial: this.tutorial,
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

  setHomework(msg: HomeworkSet): void {
    const today = this.today();
    const ok = this.homework.some((h) => h.id === msg.homeworkId);
    this.homework = this.homework.map((h) => (h.id === msg.homeworkId ? { ...h, done: msg.done, doneOn: msg.done ? today : null } : h));
    this.h?.onMessage({ v: 1, type: 'task.result', id: msg.id, ok });
    this.publish();
  }

  setFood(msg: FoodSet): void {
    const localDate = this.today();
    const ok = this.foodPlans[msg.memberId]?.enabled === true;
    if (ok) {
      this.foodCounts = [
        ...this.foodCounts.filter((c) => !(c.memberId === msg.memberId && c.group === msg.group && c.localDate === localDate)),
        { memberId: msg.memberId, group: msg.group, localDate, count: msg.count },
      ];
    }
    this.h?.onMessage({ v: 1, type: 'task.result', id: msg.id, ok });
    this.publish();
  }

  dismissTutorial(msg: TutorialDismiss): void {
    this.tutorial = false;
    this.h?.onMessage({ v: 1, type: 'task.result', id: msg.id, ok: true });
    this.publish();
  }

  stop(): void {
    this.h = null;
  }
}
