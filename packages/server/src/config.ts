import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { TimeZoneSchema } from '@family-hq/shared';
import { z } from 'zod';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

export const ConfigSchema = z
  .object({
    FHQ_HOST: z.string().min(1).default('127.0.0.1'),
    // 18080 rather than 8080: 8080 is commonly taken (it was on the dev machine).
    FHQ_PORT: z.coerce.number().int().min(1).max(65535).default(18080),
    FHQ_ALLOW_LAN: bool.default(false),
    FHQ_DB_PATH: z.string().min(1).default('./data/family-hq.sqlite'),
    FHQ_TIMEZONE: TimeZoneSchema.default('UTC'),
    FHQ_HOUSEHOLD_NAME: z.string().min(1).max(60).default('The Demo Household'),
    FHQ_CAST_MANAGER_URL: z.url().default('http://127.0.0.1:18765'),
    FHQ_CAST_BRIDGE: bool.default(true),
    FHQ_WEB_DIST: z.string().default('./packages/web/dist'),
    FHQ_TEMPLATES_DIR: z.string().default('./templates'),
  })
  .superRefine((c, ctx) => {
    if (!LOOPBACK.has(c.FHQ_HOST) && !c.FHQ_ALLOW_LAN) {
      ctx.addIssue({
        code: 'custom',
        path: ['FHQ_HOST'],
        message: 'Binding beyond loopback requires FHQ_ALLOW_LAN=true',
      });
    }
  });

export type Config = z.infer<typeof ConfigSchema>;

/** Reads `.env` (if present) then validates. Throws with field names only, never values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env, envFile = '.env'): Config {
  if (env === process.env && existsSync(resolve(envFile))) process.loadEnvFile(envFile);
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${fields}`);
  }
  return parsed.data;
}
