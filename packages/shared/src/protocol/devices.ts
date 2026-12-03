import { z } from 'zod';

/**
 * What the browser sees about a Cast display (spec 04, R4.1, R4.9).
 * Deliberately has no address, UUID, or serial fields. Zod strips unknown keys, so even if the
 * Cast Manager returned more, it would not pass through.
 */
export const DeviceIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{2,31}$/);

export const DEVICE_STATES = [
  'discovered',
  'connecting',
  'connected',
  'app_launching',
  'app_running',
  'stopping',
  'unreachable',
] as const;

export const DeviceSchema = z.object({
  id: DeviceIdSchema,
  friendly_name: z.string().max(80),
  model: z.string().max(80).nullable(),
  source: z.enum(['simulated', 'physical']),
  state: z.enum(DEVICE_STATES),
  family_hq_running: z.boolean(),
  last_heartbeat: z.string().max(40).nullable(),
  last_error: z.string().max(200).nullable(),
  capabilities: z.record(z.string().max(24), z.string().max(40)),
  /** What the display shows (no app ids): our receiver, nothing, or someone else's app. */
  active_app: z.enum(['family_hq', 'none', 'other', 'unknown']).default('unknown'),
  /** Server-side setting: relaunch Family HQ when this display goes idle. Added by the server. */
  keep_on: z.boolean().default(false),
});
export type Device = z.infer<typeof DeviceSchema>;

export const DeviceActionResultSchema = z.object({
  device_id: DeviceIdSchema,
  source: z.enum(['simulated', 'physical']),
  outcome: z.string().max(24),
  reason: z.string().max(40).nullable().optional(),
  message: z.string().max(200).nullable().optional(),
  state: z.enum(DEVICE_STATES).optional(),
  acknowledged: z.boolean().optional(),
  /** A chime request being acknowledged never proves it was heard. */
  audible: z.literal('unverified').optional(),
  /** Receiver's AudioContext state after the chime request, e.g. "running" or "suspended". */
  audio_state: z.string().max(24).optional(),
});
export type DeviceActionResult = z.infer<typeof DeviceActionResultSchema>;

export const DEVICE_ACTIONS = ['launch', 'stop', 'reconnect', 'display-test', 'chime-test'] as const;
export type DeviceAction = (typeof DEVICE_ACTIONS)[number];

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string().max(40), message: z.string().max(200) }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
