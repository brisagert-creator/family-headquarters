import type { DatabaseSync } from 'node:sqlite';
import {
  type Homework,
  type FoodCount,
  type FoodGroup,
  type FoodPlan,
  FoodPlanSchema,
  type Completion,
  type Member,
  MemberSchema,
  RecurrenceSchema,
  type Routine,
  RoutineSchema,
} from '@family-hq/shared';

/** SQLite-backed household data. Parameterized statements only (R6.10). */
export class HouseholdRepo {
  constructor(private readonly db: DatabaseSync) {}

  isEmpty(): boolean {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM members').get();
    return Number(row?.['n'] ?? 0) === 0;
  }

  listMembers(): Member[] {
    return this.db
      .prepare('SELECT id, display_name, avatar, color, role FROM members ORDER BY rowid')
      .all()
      .map((r) =>
        MemberSchema.parse({
          id: r['id'],
          displayName: r['display_name'],
          avatar: r['avatar'],
          color: r['color'],
          role: r['role'],
        }),
      );
  }

  listRoutines(): Routine[] {
    const tasks = this.db
      .prepare('SELECT id, routine_id, title, icon FROM tasks ORDER BY routine_id, position')
      .all();
    const byRoutine = new Map<string, { id: string; title: string; icon?: string }[]>();
    for (const t of tasks) {
      const list = byRoutine.get(String(t['routine_id'])) ?? [];
      list.push({
        id: String(t['id']),
        title: String(t['title']),
        ...(t['icon'] == null ? {} : { icon: String(t['icon']) }),
      });
      byRoutine.set(String(t['routine_id']), list);
    }
    return this.db
      .prepare('SELECT id, member_id, name, category, recurrence_json FROM routines ORDER BY rowid')
      .all()
      .map((r) =>
        RoutineSchema.parse({
          id: r['id'],
          memberId: r['member_id'],
          name: r['name'],
          category: r['category'],
          recurrence: RecurrenceSchema.parse(JSON.parse(String(r['recurrence_json']))),
          tasks: byRoutine.get(String(r['id'])) ?? [],
        }),
      );
  }

  listCompletions(localDate: string): Completion[] {
    return this.db
      .prepare('SELECT task_id, member_id, local_date FROM completions WHERE local_date = ?')
      .all(localDate)
      .map((r) => ({
        taskId: String(r['task_id']),
        memberId: String(r['member_id']),
        localDate: String(r['local_date']),
      }));
  }

  listAnnouncements(): { id: string; body: string }[] {
    return this.db
      .prepare('SELECT id, body FROM announcements ORDER BY created_at DESC LIMIT 10')
      .all()
      .map((r) => ({ id: String(r['id']), body: String(r['body']) }));
  }

  /** Owner of a task via its routine, or null if the task does not exist. */
  taskOwner(taskId: string): string | null {
    const row = this.db
      .prepare('SELECT r.member_id AS m FROM tasks t JOIN routines r ON r.id = t.routine_id WHERE t.id = ?')
      .get(taskId);
    return row ? String(row['m']) : null;
  }

  /** Idempotent set. Returns true only if a row was inserted or deleted. */
  setCompletion(c: Completion, done: boolean): boolean {
    const stmt = done
      ? this.db.prepare(
          'INSERT INTO completions (task_id, member_id, local_date) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        )
      : this.db.prepare(
          'DELETE FROM completions WHERE task_id = ? AND member_id = ? AND local_date = ?',
        );
    return Number(stmt.run(c.taskId, c.memberId, c.localDate).changes) > 0;
  }

  insertMember(m: Member): void {
    this.db
      .prepare(
        'INSERT INTO members (id, display_name, display_name_key, avatar, color, role) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(m.id, m.displayName, m.displayName.toLowerCase(), m.avatar, m.color, m.role);
  }

  insertRoutine(r: Routine): void {
    this.db
      .prepare(
        'INSERT INTO routines (id, member_id, name, category, recurrence_json) VALUES (?, ?, ?, ?, ?)',
      )
      .run(r.id, r.memberId, r.name, r.category, JSON.stringify(r.recurrence));
    const t = this.db.prepare(
      'INSERT INTO tasks (id, routine_id, position, title, icon) VALUES (?, ?, ?, ?, ?)',
    );
    r.tasks.forEach((task, i) => t.run(task.id, r.id, i, task.title, task.icon ?? null));
  }

  insertAnnouncement(a: { id: string; body: string }, createdAt: string): void {
    this.db
      .prepare('INSERT INTO announcements (id, body, created_at) VALUES (?, ?, ?)')
      .run(a.id, a.body, createdAt);
  }

  listFoodPlans(): Record<string, FoodPlan> {
    const out: Record<string, FoodPlan> = {};
    for (const r of this.db.prepare('SELECT member_id, plan_json FROM food_plans').all()) {
      const p = FoodPlanSchema.safeParse(JSON.parse(String(r['plan_json'])));
      if (p.success) out[String(r['member_id'])] = p.data;
    }
    return out;
  }

  setFoodPlan(memberId: string, plan: FoodPlan): void {
    this.db
      .prepare(
        'INSERT INTO food_plans (member_id, plan_json) VALUES (?, ?) ON CONFLICT(member_id) DO UPDATE SET plan_json = excluded.plan_json',
      )
      .run(memberId, JSON.stringify(plan));
  }

  listFoodCounts(localDate: string): FoodCount[] {
    return this.db
      .prepare('SELECT member_id, local_date, food_group, count FROM food_servings WHERE local_date = ?')
      .all(localDate)
      .map((r) => ({
        memberId: String(r['member_id']),
        localDate: String(r['local_date']),
        group: String(r['food_group']) as FoodGroup,
        count: Number(r['count']),
      }));
  }

  /** Idempotent set. Returns true if the stored value changed. */
  setFoodCount(c: FoodCount): boolean {
    const r = this.db
      .prepare(
        `INSERT INTO food_servings (member_id, local_date, food_group, count) VALUES (?, ?, ?, ?)
         ON CONFLICT(member_id, local_date, food_group) DO UPDATE SET count = excluded.count WHERE count != excluded.count`,
      )
      .run(c.memberId, c.localDate, c.group, c.count);
    return Number(r.changes) > 0;
  }

  /** Open homework, plus items finished on `today` (what dashboards can show). */
  listHomework(today: string): Homework[] {
    return this.db
      .prepare('SELECT id, member_id, title, subject, due_date, done, done_on FROM homework WHERE done = 0 OR done_on = ? ORDER BY due_date, created_at')
      .all(today)
      .map((r) => ({
        id: String(r['id']),
        memberId: String(r['member_id']),
        title: String(r['title']),
        subject: String(r['subject']) as Homework['subject'],
        due: String(r['due_date']),
        done: Number(r['done']) === 1,
        doneOn: r['done_on'] == null ? null : String(r['done_on']),
      }));
  }

  insertHomework(h: Homework, createdAt: string): void {
    this.db
      .prepare('INSERT INTO homework (id, member_id, title, subject, due_date, done, done_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(h.id, h.memberId, h.title, h.subject, h.due, h.done ? 1 : 0, h.doneOn, createdAt);
  }

  /** Idempotent. Returns null if the item doesn't exist, else whether anything changed. */
  setHomeworkDone(id: string, done: boolean, today: string): boolean | null {
    const row = this.db.prepare('SELECT done FROM homework WHERE id = ?').get(id);
    if (!row) return null;
    if ((Number(row['done']) === 1) === done) return false;
    this.db.prepare('UPDATE homework SET done = ?, done_on = ? WHERE id = ?').run(done ? 1 : 0, done ? today : null, id);
    return true;
  }

  deleteHomework(id: string): boolean {
    return Number(this.db.prepare('DELETE FROM homework WHERE id = ?').run(id).changes) > 0;
  }

  /** Removes every member (cascading to routines, tasks, completions) and every announcement. */
  clearHousehold(): void {
    this.db.exec('DELETE FROM members; DELETE FROM announcements;');
  }

  updateMember(m: Member): boolean {
    const r = this.db
      .prepare('UPDATE members SET display_name = ?, display_name_key = ?, avatar = ?, color = ?, role = ? WHERE id = ?')
      .run(m.displayName, m.displayName.toLowerCase(), m.avatar, m.color, m.role, m.id);
    return Number(r.changes) > 0;
  }

  deleteMember(id: string): boolean {
    return Number(this.db.prepare('DELETE FROM members WHERE id = ?').run(id).changes) > 0;
  }

  deleteRoutine(id: string): boolean {
    return Number(this.db.prepare('DELETE FROM routines WHERE id = ?').run(id).changes) > 0;
  }

  deleteAnnouncement(id: string): boolean {
    return Number(this.db.prepare('DELETE FROM announcements WHERE id = ?').run(id).changes) > 0;
  }

  getSetting(key: string): unknown {
    const row = this.db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key);
    return row ? JSON.parse(String(row['value_json'])) : undefined;
  }

  setSetting(key: string, value: unknown): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json',
      )
      .run(key, JSON.stringify(value));
  }

  transaction(fn: () => void): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}
