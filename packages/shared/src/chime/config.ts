import { z } from 'zod';

export const CHIME_SOUNDS = ['bell', 'soft-bell', 'wood', 'rising'] as const;
export const CHIME_MODES = ['hourly', 'half-hour', 'quarter-hour', 'custom'] as const;

/** Local wall-clock time, 24h `HH:MM`. */
export const LocalTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM (24h)');

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export const TimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, 'Unknown IANA time zone');

export const ChimeConfigSchema = z
  .object({
    enabled: z.boolean(),
    mode: z.enum(CHIME_MODES),
    /** Used only when mode is `custom`. */
    customTimes: z.array(LocalTimeSchema).max(48),
    timeZone: TimeZoneSchema,
    /** start === end means no quiet hours. The window may cross midnight. */
    quietHours: z.object({ start: LocalTimeSchema, end: LocalTimeSchema }),
    sound: z.enum(CHIME_SOUNDS),
    repetitions: z.number().int().min(1).max(5),
    volume: z.number().min(0).max(1),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.mode === 'custom' && cfg.customTimes.length < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['customTimes'],
        message: 'Custom mode needs at least one time',
      });
    }
  });

export type ChimeConfig = z.infer<typeof ChimeConfigSchema>;
export type ChimeMode = (typeof CHIME_MODES)[number];
export type ChimeSound = (typeof CHIME_SOUNDS)[number];

export function parseChimeConfig(input: unknown): ChimeConfig {
  return ChimeConfigSchema.parse(input);
}

export function minutesOfDay(time: string): number {
  const [h, m] = time.split(':');
  return Number(h) * 60 + Number(m);
}
