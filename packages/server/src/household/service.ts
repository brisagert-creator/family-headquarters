import { EventEmitter } from 'node:events';
import {
  buildSnapshot,
  DEMO_ANNOUNCEMENTS,
  DEMO_MEMBERS,
  DEMO_ROUTINES,
  formatDate,
  instancesFor,
  localDateOf,
  addDays,
  defaultFoodPlan,
  type FoodPlan,
  type FoodSet,
  type HomeworkSet,
  type Snapshot,
  type TaskSet,
} from '@family-hq/shared';
import type { HouseholdRepo } from '../db/householdRepo';

export type SetTaskResult = { ok: true; changed: boolean } | { ok: false; error: 'not_found' };

export interface HouseholdServiceOptions {
  timeZone: string;
  householdName: string;
  now?: () => number;
}

/** Household rules on top of the repo. Emits 'change' after any state change. */
export class HouseholdService extends EventEmitter<{ change: [] }> {
  private revision = 0;
  private readonly now: () => number;

  constructor(
    private readonly repo: HouseholdRepo,
    private readonly opts: HouseholdServiceOptions,
  ) {
    super();
    this.now = opts.now ?? Date.now;
  }

  today(): string {
    return formatDate(localDateOf(this.now(), this.opts.timeZone));
  }

  snapshot(): Snapshot {
    const localDate = this.today();
    this.revision += 1;
    return buildSnapshot({
      revision: this.revision,
      generatedAt: new Date(this.now()).toISOString(),
      localDate,
      timeZone: this.opts.timeZone,
      householdName: this.householdName(),
      demo: this.isDemo(),
      members: this.repo.listMembers(),
      routines: this.repo.listRoutines(),
      completions: this.repo.listCompletions(localDate),
      announcements: this.repo.listAnnouncements(),
      foodPlans: this.foodPlans(),
      foodCounts: this.repo.listFoodCounts(localDate),
      homework: this.repo.listHomework(localDate),
      showTutorial: this.tutorialVisible(),
    });
  }

  /** The how-it-works card shows until someone dismisses it (stored in `settings`). */
  tutorialVisible(): boolean {
    return this.repo.getSetting('tutorial_dismissed') !== true;
  }

  /** Dismiss (true) or show again (false). Setting the same value changes nothing. */
  setTutorialDismissed(dismissed: boolean): SetTaskResult {
    const changed = this.tutorialVisible() === dismissed;
    if (changed) {
      this.repo.setSetting('tutorial_dismissed', dismissed);
      this.emit('change');
    }
    return { ok: true, changed };
  }

  /** Mark homework done/undone (from any dashboard or the Hub). Unknown ids change nothing. */
  setHomework(msg: Pick<HomeworkSet, 'homeworkId' | 'done'>): SetTaskResult {
    const changed = this.repo.setHomeworkDone(msg.homeworkId, msg.done, this.today());
    if (changed === null) return { ok: false, error: 'not_found' };
    if (changed) this.emit('change');
    return { ok: true, changed };
  }

  /**
   * Set today's servings for one food group. Only for members with food tracking on; anything
   * else is not_found and changes nothing. Setting the same value twice changes nothing.
   */
  setFood(msg: Pick<FoodSet, 'memberId' | 'group' | 'count'>): SetTaskResult {
    if (!this.foodPlans()[msg.memberId]?.enabled) return { ok: false, error: 'not_found' };
    const changed = this.repo.setFoodCount({ memberId: msg.memberId, localDate: this.today(), group: msg.group, count: msg.count });
    if (changed) this.emit('change');
    return { ok: true, changed };
  }

  /**
   * Mark a task done/undone for today. Unknown ids, a task belonging to another member, or a
   * task not scheduled today return not_found and change nothing (R1.7, R1.14). Idempotent (R1.4).
   */
  setTask(msg: Pick<TaskSet, 'memberId' | 'taskId' | 'done'>): SetTaskResult {
    if (this.repo.taskOwner(msg.taskId) !== msg.memberId) return { ok: false, error: 'not_found' };
    const localDate = this.today();
    const scheduled = instancesFor(
      this.repo.listRoutines().filter((r) => r.memberId === msg.memberId),
      localDate,
    ).some((i) => i.taskId === msg.taskId);
    if (!scheduled) return { ok: false, error: 'not_found' };
    const changed = this.repo.setCompletion(
      { taskId: msg.taskId, memberId: msg.memberId, localDate },
      msg.done,
    );
    if (changed) this.emit('change');
    return { ok: true, changed };
  }

  seedDemo(): void {
    const createdAt = new Date(this.now()).toISOString();
    this.repo.transaction(() => {
      for (const m of DEMO_MEMBERS) this.repo.insertMember(m);
      for (const r of DEMO_ROUTINES) this.repo.insertRoutine(r);
      for (const a of DEMO_ANNOUNCEMENTS) this.repo.insertAnnouncement(a, createdAt);
      // Fictional kids (Alex and Sam) track food groups in the demo.
      for (const m of DEMO_MEMBERS.filter((x) => x.role === 'child')) {
        this.repo.setFoodPlan(m.id, defaultFoodPlan('4-8'));
      }
      // Fictional homework, dated relative to today so the demo always looks current.
      const today = localDateOf(this.now(), this.opts.timeZone);
      const plus = (n: number) => formatDate(addDays(today, n));
      this.repo.insertHomework({ id: 'h-demo-1', memberId: 'm-alex', title: 'Spelling words', subject: 'writing', due: plus(0), done: false, doneOn: null }, createdAt);
      this.repo.insertHomework({ id: 'h-demo-2', memberId: 'm-alex', title: 'Math worksheet p. 12', subject: 'math', due: plus(1), done: false, doneOn: null }, createdAt);
      this.repo.insertHomework({ id: 'h-demo-3', memberId: 'm-sam', title: 'Read 20 minutes', subject: 'reading', due: plus(0), done: false, doneOn: null }, createdAt);
      // Persisted, so the "Demo" label survives restarts (found in a local smoke run).
      this.repo.setSetting('demo_seeded', true);
    });
  }

  /** True while the household still contains the seeded fictional demo data. */
  isDemo(): boolean {
    return this.repo.getSetting('demo_seeded') === true;
  }

  /** Name chosen in setup, else the configured default. */
  householdName(): string {
    const n = this.repo.getSetting('household_name');
    return typeof n === 'string' && n.trim() ? n : this.opts.householdName;
  }

  /**
   * Food plans in effect: a saved plan wins; children without one get food groups on by default
   * (ages 4-8 goals), because the feature was asked for "for each kid". Adults default to off.
   */
  foodPlans(): Record<string, FoodPlan> {
    const saved = this.repo.listFoodPlans();
    const out: Record<string, FoodPlan> = {};
    for (const m of this.repo.listMembers()) {
      const plan = saved[m.id] ?? (m.role === 'child' ? defaultFoodPlan('4-8') : undefined);
      if (plan) out[m.id] = plan;
    }
    return out;
  }

  /** Called by the admin layer after it changes household data. */
  changed(): void {
    this.emit('change');
  }
}
