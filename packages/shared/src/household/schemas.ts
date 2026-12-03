import { z } from 'zod';

export const LocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Not a real calendar date');

export const IdSchema = z.string().min(1).max(64);

export const MEMBER_ROLES = ['parent', 'child', 'guest'] as const;

export const MemberSchema = z.object({
  id: IdSchema,
  displayName: z.string().trim().min(1).max(40),
  avatar: z.string().min(1).max(32),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: z.enum(MEMBER_ROLES),
});
export type Member = z.infer<typeof MemberSchema>;

/** 0 = Sunday ... 6 = Saturday. */
export const WeekdaySchema = z.number().int().min(0).max(6);

export const RecurrenceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }),
  z.object({ kind: z.literal('weekdays') }),
  z.object({ kind: z.literal('weekends') }),
  z.object({
    kind: z.literal('weekly'),
    days: z.array(WeekdaySchema).min(1).max(7),
  }),
  z.object({ kind: z.literal('once'), date: LocalDateSchema }),
]);
export type Recurrence = z.infer<typeof RecurrenceSchema>;

export const TaskSchema = z.object({
  id: IdSchema,
  title: z.string().trim().min(1).max(80),
  icon: z.string().max(32).optional(),
});
export type Task = z.infer<typeof TaskSchema>;

export const RoutineSchema = z.object({
  id: IdSchema,
  memberId: IdSchema,
  name: z.string().trim().min(1).max(60),
  category: z.string().min(1).max(40),
  recurrence: RecurrenceSchema,
  tasks: z.array(TaskSchema).max(50),
});
export type Routine = z.infer<typeof RoutineSchema>;

export const CompletionSchema = z.object({
  taskId: IdSchema,
  memberId: IdSchema,
  localDate: LocalDateSchema,
});
export type Completion = z.infer<typeof CompletionSchema>;

/** Who a template suits; drives onboarding suggestions. */
export const AUDIENCES = ['young-child', 'school-age', 'teen', 'adult'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const TEMPLATE_CATEGORIES = [
  'morning',
  'evening',
  'bedtime',
  'hygiene',
  'school-prep',
  'homework',
  'cleaning',
  'kitchen',
  'laundry',
  'pet-care',
  'weekly',
  'family-activities',
  'maintenance',
  'exercise',
  'reading',
  'meal-prep',
] as const;

export const TemplateRoutineSchema = z.object({
  key: z.string().regex(/^[a-z0-9-]+$/).max(60),
  audience: z.array(z.enum(AUDIENCES)).min(1).max(4).default(['adult']),
  name: z.string().trim().min(1).max(60),
  category: z.string().min(1).max(40),
  recurrence: RecurrenceSchema,
  tasks: z.array(z.object({ title: z.string().trim().min(1).max(80), icon: z.string().max(32).optional() })).min(1).max(50),
});
export type TemplateRoutine = z.infer<typeof TemplateRoutineSchema>;

export const TemplatePackSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).max(60),
  name: z.string().min(1).max(80),
  version: z.number().int().min(1),
  routines: z.array(TemplateRoutineSchema).min(1).max(200),
});
export type TemplatePack = z.infer<typeof TemplatePackSchema>;
