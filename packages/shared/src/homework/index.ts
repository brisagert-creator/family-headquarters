import { z } from 'zod';
import { IdSchema, LocalDateSchema } from '../household/schemas';

export const SUBJECTS = ['math', 'reading', 'writing', 'science', 'social-studies', 'language', 'art', 'music', 'other'] as const;
export type Subject = (typeof SUBJECTS)[number];

export const SUBJECT_INFO: Record<Subject, { label: string; icon: string }> = {
  math: { label: 'Math', icon: '📐' },
  reading: { label: 'Reading', icon: '📖' },
  writing: { label: 'Writing', icon: '✏️' },
  science: { label: 'Science', icon: '🔬' },
  'social-studies': { label: 'Social studies', icon: '🌍' },
  language: { label: 'Language', icon: '🗣️' },
  art: { label: 'Art', icon: '🎨' },
  music: { label: 'Music', icon: '🎵' },
  other: { label: 'Other', icon: '📝' },
};

export const HomeworkSchema = z.object({
  id: IdSchema,
  memberId: IdSchema,
  title: z.string().trim().min(1).max(80),
  subject: z.enum(SUBJECTS),
  due: LocalDateSchema,
  done: z.boolean(),
  /** Local date it was marked done; done items stay visible on that day only. */
  doneOn: LocalDateSchema.nullable(),
});
export type Homework = z.infer<typeof HomeworkSchema>;

export const HomeworkInputSchema = z
  .object({
    memberId: IdSchema,
    title: z.string().trim().min(1).max(80),
    subject: z.enum(SUBJECTS),
    due: LocalDateSchema,
  })
  .strict();

export type HomeworkStatus = 'done' | 'overdue' | 'today' | 'tomorrow' | 'later';

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

/** Pure: how a homework item reads on a given day. */
export function homeworkStatus(h: Pick<Homework, 'done' | 'due'>, today: string): HomeworkStatus {
  if (h.done) return 'done';
  const d = dayDiff(h.due, today);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  return 'later';
}

/**
 * Pure: what shows on a member's card today: everything not done, plus items finished today.
 * Overdue first, then by due date, then title. At most `limit`.
 */
export function visibleHomework(items: readonly Homework[], memberId: string, today: string, limit = 8): Homework[] {
  const rank: Record<HomeworkStatus, number> = { overdue: 0, today: 1, tomorrow: 2, later: 3, done: 4 };
  return items
    .filter((h) => h.memberId === memberId && (!h.done || h.doneOn === today))
    .sort(
      (a, b) =>
        rank[homeworkStatus(a, today)] - rank[homeworkStatus(b, today)] ||
        a.due.localeCompare(b.due) ||
        a.title.localeCompare(b.title),
    )
    .slice(0, limit);
}
