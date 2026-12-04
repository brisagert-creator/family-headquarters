import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AGE_BANDS, defaultFoodGoals, FOOD_GROUPS, FoodGoalsSchema, FoodPlanSchema, MAX_SERVINGS, sweetsLevel, warnAbove } from './index';

describe('food goals', () => {
  it('match the MyPlate table converted to taps (examples)', () => {
    // 4-8: fruit 1 cup -> 2 half-cups, veg 1.5 -> 3, grains 5 oz, protein 4 oz, dairy 2.5 -> 3
    expect(defaultFoodGoals('4-8')).toEqual({ fruit: 2, veg: 3, grains: 5, protein: 4, dairy: 3 });
    expect(defaultFoodGoals('2-3')).toEqual({ fruit: 2, veg: 2, grains: 3, protein: 2, dairy: 2 });
    expect(defaultFoodGoals('14-18')).toEqual({ fruit: 3, veg: 5, grains: 6, protein: 5, dairy: 3 });
  });

  it('every band gives valid, positive goals that never shrink as kids get older', () => {
    let prev = defaultFoodGoals(AGE_BANDS[0]);
    for (const band of AGE_BANDS) {
      const g = defaultFoodGoals(band);
      expect(FoodGoalsSchema.safeParse(g).success).toBe(true);
      for (const k of FOOD_GROUPS) {
        expect(g[k]).toBeGreaterThan(0);
        expect(g[k]).toBeGreaterThanOrEqual(prev[k]);
      }
      prev = g;
    }
  });

  it('plans outside the bounds never parse', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...FOOD_GROUPS),
        fc.oneof(fc.integer({ max: -1 }), fc.integer({ min: MAX_SERVINGS + 1 }), fc.double({ min: 0.1, max: 0.9, noNaN: true })),
        (group, bad) => {
          const plan = { enabled: true, band: '4-8', goals: { ...defaultFoodGoals('4-8'), [group]: bad } };
          expect(FoodPlanSchema.safeParse(plan).success).toBe(false);
        },
      ),
    );
  });
});

describe('over-goal and sweets levels', () => {
  it('R1.25 warnAbove is always above the goal, grows with the percent, and veg/sweets never warn', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20 }), fc.integer({ min: 10, max: 300 }), fc.integer({ min: 0, max: 100 }), (goal, pct, extra) => {
        for (const g of ['fruit', 'grains', 'protein', 'dairy'] as const) {
          const w = warnAbove(g, goal, pct);
          expect(w).not.toBeNull();
          expect(w as number).toBeGreaterThanOrEqual(goal);
          expect(warnAbove(g, goal, pct + extra) as number).toBeGreaterThanOrEqual(w as number);
        }
        expect(warnAbove('veg', goal, pct)).toBeNull();
        expect(warnAbove('sweets', goal, pct)).toBeNull();
      }),
      { seed: 20261202, numRuns: 100 },
    );
  });

  it('R1.24 sweetsLevel is monotonic in the count and examples hold', () => {
    expect(sweetsLevel(2, 3)).toBe('ok');
    expect(sweetsLevel(3, 3)).toBe('at-limit');
    expect(sweetsLevel(4, 3)).toBe('over');
    expect(sweetsLevel(0, 0)).toBe('ok');
    expect(sweetsLevel(1, 0)).toBe('over');
    const rank = { ok: 0, 'at-limit': 1, over: 2 } as const;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 }), fc.integer({ min: 0, max: 19 }), (limit, count) => {
        expect(rank[sweetsLevel(count + 1, limit)]).toBeGreaterThanOrEqual(rank[sweetsLevel(count, limit)]);
      }),
      { seed: 20261202, numRuns: 100 },
    );
  });
});
