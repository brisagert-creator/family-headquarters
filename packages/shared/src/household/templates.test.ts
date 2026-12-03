import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { instantiateTemplate } from './logic';
import { HOUSEHOLD_TYPES, suggestHousehold, templatesFor } from './onboarding';
import { AUDIENCES, MemberSchema, RoutineSchema, TEMPLATE_CATEGORIES, TemplatePackSchema } from './schemas';

const pack = TemplatePackSchema.parse(
  JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'templates', 'starter.json'), 'utf8')),
);

describe('starter template pack (R1.11, R1.12)', () => {
  it('covers every required category', () => {
    const cats = new Set(pack.routines.map((r) => r.category));
    for (const c of TEMPLATE_CATEGORIES) expect(cats, c).toContain(c);
  });

  it('has unique keys and only known categories', () => {
    const keys = pack.routines.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of pack.routines) expect(TEMPLATE_CATEGORIES as readonly string[]).toContain(r.category);
  });

  it('offers at least three templates for every audience', () => {
    for (const a of AUDIENCES) expect(templatesFor(pack, a).length, a).toBeGreaterThanOrEqual(3);
  });

  it('every template instantiates into a valid routine', () => {
    for (const t of pack.routines) {
      let n = 0;
      expect(RoutineSchema.safeParse(instantiateTemplate(t, 'm-x', () => `id-${n++}`)).success, t.key).toBe(true);
    }
  });
});

describe('onboarding suggestions (R1.10)', () => {
  it('for every household type: valid unique members, existing template keys, audience-appropriate', () => {
    fc.assert(
      fc.property(fc.constantFrom(...HOUSEHOLD_TYPES), (type) => {
        const s = suggestHousehold(type, pack);
        expect(s.length).toBeGreaterThan(0);
        expect(new Set(s.map((m) => m.displayName.toLowerCase())).size).toBe(s.length);
        for (const m of s) {
          expect(MemberSchema.safeParse({ id: 'm-x', ...m }).success).toBe(true);
          expect(m.templateKeys.length).toBeGreaterThan(0);
          for (const k of m.templateKeys) {
            const t = pack.routines.find((r) => r.key === k);
            expect(t, k).toBeDefined();
            expect(t?.audience).toContain(m.audience);
          }
        }
        // at least one member can administer the household
        expect(s.some((m) => m.role === 'parent')).toBe(true);
      }),
    );
  });

  it('families with children get child-appropriate routines for the children', () => {
    const s = suggestHousehold('young-children', pack);
    const kid = s.find((m) => m.role === 'child');
    expect(kid?.templateKeys).toContain('morning-little');
    expect(kid?.templateKeys).not.toContain('morning-adult');
  });
});
