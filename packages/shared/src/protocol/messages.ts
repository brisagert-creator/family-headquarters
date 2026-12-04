import { z } from 'zod';
import { CHIME_SOUNDS } from '../chime/config';
import { FOOD_GROUPS, FOOD_ITEMS, MAX_SERVINGS } from '../food';
import { SUBJECTS } from '../homework';
import { IdSchema, LocalDateSchema, MEMBER_ROLES } from '../household/schemas';

/** Cast custom messages are limited to 64 KiB; stay well under it. */
export const MAX_MESSAGE_BYTES = 60_000;

export const SnapshotTaskSchema = z.object({
  taskId: IdSchema,
  routineId: IdSchema,
  routineName: z.string().max(60),
  title: z.string().max(80),
  icon: z.string().max(32).optional(),
  done: z.boolean(),
});
export type SnapshotTask = z.infer<typeof SnapshotTaskSchema>;

export const SnapshotMemberSchema = z.object({
  id: IdSchema,
  displayName: z.string().max(40),
  avatar: z.string().max(32),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: z.enum(MEMBER_ROLES),
  progress: z.number().min(0).max(1),
  tasks: z.array(SnapshotTaskSchema).max(100),
  /** Open homework plus items finished today. Present only when there is any. */
  homework: z
    .array(
      z.object({
        id: IdSchema,
        title: z.string().max(80),
        subject: z.enum(SUBJECTS),
        due: LocalDateSchema,
        status: z.enum(['done', 'overdue', 'today', 'tomorrow', 'later']),
      }),
    )
    .max(8)
    .optional(),
  /** Present only when food tracking is on for this person. */
  food: z
    .array(
      z.object({
        group: z.enum(FOOD_GROUPS),
        count: z.number().int().min(0).max(MAX_SERVINGS),
        goal: z.number().int().min(0).max(MAX_SERVINGS),
        /** Highlight "lots" above this count; null or absent means never. */
        warnAbove: z.number().int().min(0).max(MAX_SERVINGS * 4).nullable().optional(),
      }),
    )
    .max(FOOD_GROUPS.length)
    .optional(),
  /** Sweets counter with its limit; present with `food`. */
  sweets: z
    .object({
      count: z.number().int().min(0).max(MAX_SERVINGS),
      limit: z.number().int().min(0).max(10),
      level: z.enum(['ok', 'at-limit', 'over']),
    })
    .optional(),
});
export type SnapshotMember = z.infer<typeof SnapshotMemberSchema>;

export const SnapshotSchema = z.object({
  v: z.literal(1),
  type: z.literal('snapshot'),
  /** Monotonic per server process; clients ignore older revisions. */
  revision: z.number().int().min(0),
  generatedAt: z.string().max(40),
  localDate: LocalDateSchema,
  timeZone: z.string().max(64),
  householdName: z.string().max(60),
  demo: z.boolean(),
  /** True while the how-it-works card should show. Absent means hidden. */
  tutorial: z.boolean().optional(),
  members: z.array(SnapshotMemberSchema).max(12),
  announcements: z.array(z.object({ id: IdSchema, body: z.string().max(500) })).max(10),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;

/** Client -> server (browser WebSocket or receiver via Cast Manager). */
export const TaskSetSchema = z.object({
  v: z.literal(1),
  type: z.literal('task.set'),
  /** Client-generated id, echoed in the result so clients can reconcile. */
  id: z.string().min(1).max(64),
  memberId: IdSchema,
  taskId: IdSchema,
  done: z.boolean(),
});
export type TaskSet = z.infer<typeof TaskSetSchema>;

export const HelloSchema = z.object({ v: z.literal(1), type: z.literal('hello') });

/**
 * Server -> clients when a chime slot is due (R5.13), or for a preview (R5.12).
 * Clients play each slotId at most once.
 */
export const ChimeMessageSchema = z.object({
  v: z.literal(1),
  type: z.literal('chime'),
  slotId: z.string().min(1).max(120),
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  sound: z.enum(CHIME_SOUNDS),
  repetitions: z.number().int().min(1).max(5),
  volume: z.number().min(0).max(1),
  preview: z.boolean(),
});
export type ChimeMessage = z.infer<typeof ChimeMessageSchema>;

/**
 * Set today's servings for one food group. An absolute count, not "+1", so a duplicated or
 * replayed message cannot double-count.
 */
export const FoodSetSchema = z.object({
  v: z.literal(1),
  type: z.literal('food.set'),
  id: z.string().min(1).max(64),
  memberId: IdSchema,
  group: z.enum(FOOD_ITEMS),
  count: z.number().int().min(0).max(MAX_SERVINGS),
});
export type FoodSet = z.infer<typeof FoodSetSchema>;

/** Mark homework done or not done. Absolute, so duplicates are harmless. */
export const HomeworkSetSchema = z.object({
  v: z.literal(1),
  type: z.literal('homework.set'),
  id: z.string().min(1).max(64),
  homeworkId: IdSchema,
  done: z.boolean(),
});
export type HomeworkSet = z.infer<typeof HomeworkSetSchema>;

/** Hide the how-it-works card everywhere. Dismiss only; showing it again is a parent action. */
export const TutorialDismissSchema = z.object({
  v: z.literal(1),
  type: z.literal('tutorial.dismiss'),
  id: z.string().min(1).max(64),
});
export type TutorialDismiss = z.infer<typeof TutorialDismissSchema>;

export const ClientMessageSchema = z.discriminatedUnion('type', [
  TaskSetSchema,
  HelloSchema,
  FoodSetSchema,
  HomeworkSetSchema,
  TutorialDismissSchema,
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** Server -> client. */
export const TaskResultSchema = z.object({
  v: z.literal(1),
  type: z.literal('task.result'),
  id: z.string().max(64),
  ok: z.boolean(),
  error: z.string().max(40).optional(),
});
export type TaskResult = z.infer<typeof TaskResultSchema>;

export const ErrorMessageSchema = z.object({
  v: z.literal(1),
  type: z.literal('error'),
  code: z.enum(['invalid_message', 'too_large', 'not_found', 'internal']),
  message: z.string().max(200),
});
export type ErrorMessage = z.infer<typeof ErrorMessageSchema>;

export type ServerMessage = Snapshot | TaskResult | ErrorMessage | ChimeMessage;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: ErrorMessage };

function err(code: ErrorMessage['code'], message: string): { ok: false; error: ErrorMessage } {
  return { ok: false, error: { v: 1, type: 'error', code, message } };
}

/** Parse untrusted text. Never throws (WebSocket message properties). */
export function parseClientMessage(raw: unknown): ParseResult<ClientMessage> {
  if (typeof raw !== 'string') return err('invalid_message', 'Expected a text frame');
  if (raw.length > MAX_MESSAGE_BYTES) return err('too_large', 'Message too large');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return err('invalid_message', 'Malformed JSON');
  }
  const parsed = ClientMessageSchema.safeParse(data);
  if (!parsed.success) return err('invalid_message', 'Unknown or invalid message');
  return { ok: true, value: parsed.data };
}

export function serialize(msg: ServerMessage | ClientMessage): string {
  return JSON.stringify(msg);
}
