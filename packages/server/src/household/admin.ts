import { randomUUID } from 'node:crypto';
import {
  AVATAR_KEYS,
  type FoodPlan,
  FoodPlanSchema,
  type Homework,
  HomeworkInputSchema,
  instantiateTemplate,
  type Member,
  MEMBER_ROLES,
  type Routine,
} from '@family-hq/shared';
import { z } from 'zod';
import type { HouseholdRepo } from '../db/householdRepo';
import type { HouseholdService } from './service';
import type { TemplateLibrary } from './templates';

export class AdminError extends Error {
  constructor(
    public readonly code: 'invalid_input' | 'not_found' | 'duplicate_name' | 'unknown_template',
    message: string,
  ) {
    super(message);
  }
}

const newId = (prefix: string) => `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 12)}`;

export const MemberInputSchema = z
  .object({
    displayName: z.string().trim().min(1).max(40),
    avatar: z.enum(AVATAR_KEYS),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    role: z.enum(MEMBER_ROLES),
  })
  .strict();

export const SetupSchema = z
  .object({
    householdName: z.string().trim().min(1).max(60),
    members: z
      .array(MemberInputSchema.extend({ templateKeys: z.array(z.string().max(60)).max(30) }).strict())
      .min(1)
      .max(12),
  })
  .strict();

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) {
    throw new AdminError('invalid_input', r.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ').slice(0, 200));
  }
  return r.data;
}

/**
 * Parent-only household management (spec 01 R1.1, R1.2, R1.8, R1.10, R1.14).
 * Every operation validates input, changes nothing on failure, and notifies dashboards.
 */
export class HouseholdAdmin {
  constructor(
    private readonly repo: HouseholdRepo,
    private readonly service: HouseholdService,
    private readonly templates: TemplateLibrary,
  ) {}

  view() {
    return {
      householdName: this.service.householdName(),
      demo: this.service.isDemo(),
      members: this.repo.listMembers(),
      routines: this.repo.listRoutines(),
      announcements: this.repo.listAnnouncements(),
      // Effective plans, so the Family screen shows kids' default-on food groups correctly.
      foodPlans: this.service.foodPlans(),
    };
  }

  /** Replaces the whole household (onboarding). All-or-nothing. */
  setup(input: unknown) {
    const data = parse(SetupSchema, input);
    const names = data.members.map((m) => m.displayName.toLowerCase());
    if (new Set(names).size !== names.length) throw new AdminError('duplicate_name', 'Each person needs a different name.');
    for (const m of data.members) {
      for (const k of m.templateKeys) if (!this.templates.find(k)) throw new AdminError('unknown_template', `Unknown routine template: ${k}`);
    }
    this.repo.transaction(() => {
      this.repo.clearHousehold();
      for (const m of data.members) {
        const member: Member = { id: newId('m'), displayName: m.displayName, avatar: m.avatar, color: m.color, role: m.role };
        this.repo.insertMember(member);
        for (const k of [...new Set(m.templateKeys)]) {
          const t = this.templates.find(k);
          if (t) this.repo.insertRoutine({ ...instantiateTemplate(t, member.id, () => newId('t')), id: newId('r') });
        }
      }
      this.repo.setSetting('household_name', data.householdName);
      this.repo.setSetting('demo_seeded', false);
    });
    this.service.changed();
    return this.view();
  }

  addMember(input: unknown): Member {
    const m = parse(MemberInputSchema, input);
    const member: Member = { id: newId('m'), ...m };
    try {
      this.repo.insertMember(member);
    } catch {
      throw new AdminError('duplicate_name', 'Someone already has that name.');
    }
    this.repo.setSetting('demo_seeded', false);
    this.service.changed();
    return member;
  }

  updateMember(id: string, input: unknown): Member {
    const m = parse(MemberInputSchema, input);
    let ok: boolean;
    try {
      ok = this.repo.updateMember({ id, ...m });
    } catch {
      throw new AdminError('duplicate_name', 'Someone already has that name.');
    }
    if (!ok) throw new AdminError('not_found', 'No such person.');
    this.service.changed();
    return { id, ...m };
  }

  removeMember(id: string): void {
    if (!this.repo.deleteMember(id)) throw new AdminError('not_found', 'No such person.');
    this.service.changed();
  }

  /** Copies a template into a new routine for one member (R1.8: later edits never touch the template). */
  addRoutine(memberId: string, templateKey: unknown): Routine {
    const key = parse(z.string().min(1).max(60), templateKey);
    if (!this.repo.listMembers().some((m) => m.id === memberId)) throw new AdminError('not_found', 'No such person.');
    const t = this.templates.find(key);
    if (!t) throw new AdminError('unknown_template', `Unknown routine template: ${key}`);
    const routine = instantiateTemplate(t, memberId, () => newId('t'));
    routine.id = newId('r');
    this.repo.insertRoutine(routine);
    this.service.changed();
    return routine;
  }

  removeRoutine(id: string): void {
    if (!this.repo.deleteRoutine(id)) throw new AdminError('not_found', 'No such routine.');
    this.service.changed();
  }

  addAnnouncement(body: unknown, now = new Date()) {
    const text = parse(z.string().trim().min(1).max(500), body);
    const a = { id: newId('a'), body: text };
    this.repo.insertAnnouncement(a, now.toISOString());
    this.service.changed();
    return a;
  }

  removeAnnouncement(id: string): void {
    if (!this.repo.deleteAnnouncement(id)) throw new AdminError('not_found', 'No such announcement.');
    this.service.changed();
  }

  /** Food-group tracking for one member: on/off, age band, and daily goals (editable). */
  setFoodPlan(memberId: string, input: unknown): FoodPlan {
    const plan = parse(FoodPlanSchema, input);
    if (!this.repo.listMembers().some((m) => m.id === memberId)) throw new AdminError('not_found', 'No such person.');
    this.repo.setFoodPlan(memberId, plan);
    this.service.changed();
    return plan;
  }

  foodPlans(): Record<string, FoodPlan> {
    return this.repo.listFoodPlans();
  }

  /** Bring the how-it-works card back on every screen. */
  showTutorial(): { ok: true } {
    this.service.setTutorialDismissed(false);
    return { ok: true };
  }

  addHomework(input: unknown, now = new Date()): Homework {
    const h = parse(HomeworkInputSchema, input);
    if (!this.repo.listMembers().some((m) => m.id === h.memberId)) throw new AdminError('not_found', 'No such person.');
    const item: Homework = { id: newId('h'), ...h, done: false, doneOn: null };
    this.repo.insertHomework(item, now.toISOString());
    this.service.changed();
    return item;
  }

  listHomework(today: string): Homework[] {
    return this.repo.listHomework(today);
  }

  removeHomework(id: string): void {
    if (!this.repo.deleteHomework(id)) throw new AdminError('not_found', 'No such homework.');
    this.service.changed();
  }

  setHouseholdName(name: unknown): string {
    const n = parse(z.string().trim().min(1).max(60), name);
    this.repo.setSetting('household_name', n);
    this.service.changed();
    return n;
  }
}
