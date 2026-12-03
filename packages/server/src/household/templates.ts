import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TemplatePack, TemplatePackSchema, type TemplateRoutine } from '@family-hq/shared';

export interface TemplateLibrary {
  packs: TemplatePack[];
  find(key: string): TemplateRoutine | undefined;
  warnings: string[];
}

/**
 * Loads every templates/*.json pack. Invalid packs are skipped with a warning rather than
 * failing startup (R1.11). Later packs cannot override keys from earlier ones.
 */
export function loadTemplates(dir: string): TemplateLibrary {
  const packs: TemplatePack[] = [];
  const warnings: string[] = [];
  const byKey = new Map<string, TemplateRoutine>();
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  for (const f of files) {
    try {
      const pack = TemplatePackSchema.parse(JSON.parse(readFileSync(join(dir, f), 'utf8')));
      packs.push(pack);
      for (const r of pack.routines) {
        if (byKey.has(r.key)) warnings.push(`${f}: duplicate template key "${r.key}" ignored`);
        else byKey.set(r.key, r);
      }
    } catch (e) {
      warnings.push(`${f}: invalid template pack (${e instanceof Error ? e.message.slice(0, 120) : 'error'})`);
    }
  }
  return { packs, warnings, find: (key) => byKey.get(key) };
}
