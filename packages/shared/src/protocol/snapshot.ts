import { FOOD_GROUPS, type FoodCount, type FoodGroup, type FoodPlan, sweetsLevel, warnAbove } from '../food';
import { type Homework, homeworkStatus, visibleHomework } from '../homework';
import { completionKey, instancesFor, progress } from '../household/logic';
import type { Completion, Member, Routine } from '../household/schemas';
import type { Snapshot, SnapshotMember } from './messages';

export interface SnapshotInput {
  revision: number;
  generatedAt: string;
  localDate: string;
  timeZone: string;
  householdName: string;
  demo: boolean;
  members: readonly Member[];
  routines: readonly Routine[];
  completions: readonly Completion[];
  announcements: readonly { id: string; body: string }[];
  /** Food plans by member id; only enabled plans are shown. */
  foodPlans?: Readonly<Record<string, FoodPlan>>;
  /** Today's servings. */
  foodCounts?: readonly FoodCount[];
  /** Homework items (any member); the builder picks what each card shows. */
  homework?: readonly Homework[];
  /** Show the how-it-works card. */
  showTutorial?: boolean;
}

/** Pure: today's view of the household. Used by the server and by browser demo mode. */
export function buildSnapshot(input: SnapshotInput): Snapshot {
  const done = new Set(input.completions.map(completionKey));
  const members: SnapshotMember[] = input.members.slice(0, 12).map((m) => {
    const mine = input.routines.filter((r) => r.memberId === m.id);
    const instances = instancesFor(mine, input.localDate);
    const titles = new Map<string, { routineName: string; title: string; icon?: string }>();
    for (const r of mine) {
      for (const t of r.tasks) {
        titles.set(t.id, {
          routineName: r.name,
          title: t.title,
          ...(t.icon === undefined ? {} : { icon: t.icon }),
        });
      }
    }
    const plan = input.foodPlans?.[m.id];
    const countFor = (group: FoodGroup) =>
      input.foodCounts?.find((c) => c.memberId === m.id && c.group === group && c.localDate === input.localDate)?.count ?? 0;
    const food = plan?.enabled
      ? FOOD_GROUPS.map((group) => ({
          group,
          goal: plan.goals[group],
          warnAbove: warnAbove(group, plan.goals[group], plan.overPercent),
          count: countFor(group),
        }))
      : undefined;
    const sweetsCount = plan?.enabled ? countFor('sweets') : 0;
    const sweets = plan?.enabled
      ? { count: sweetsCount, limit: plan.sweetsLimit, level: sweetsLevel(sweetsCount, plan.sweetsLimit) }
      : undefined;
    const hw = visibleHomework(input.homework ?? [], m.id, input.localDate).map((h) => ({
      id: h.id,
      title: h.title,
      subject: h.subject,
      due: h.due,
      status: homeworkStatus(h, input.localDate),
    }));
    return {
      ...(hw.length ? { homework: hw } : {}),
      id: m.id,
      displayName: m.displayName,
      avatar: m.avatar,
      color: m.color,
      role: m.role,
      ...(food ? { food } : {}),
      ...(sweets ? { sweets } : {}),
      progress: progress(instances, input.completions),
      tasks: instances.slice(0, 100).map((i) => {
        const info = titles.get(i.taskId);
        return {
          taskId: i.taskId,
          routineId: i.routineId,
          routineName: info?.routineName ?? '',
          title: info?.title ?? '',
          ...(info?.icon === undefined ? {} : { icon: info.icon }),
          done: done.has(
            completionKey({ taskId: i.taskId, memberId: i.memberId, localDate: i.localDate }),
          ),
        };
      }),
    };
  });
  return {
    v: 1,
    type: 'snapshot',
    revision: input.revision,
    generatedAt: input.generatedAt,
    localDate: input.localDate,
    timeZone: input.timeZone,
    householdName: input.householdName,
    demo: input.demo,
    ...(input.showTutorial ? { tutorial: true } : {}),
    members,
    announcements: input.announcements.slice(0, 10).map((a) => ({ id: a.id, body: a.body })),
  };
}
