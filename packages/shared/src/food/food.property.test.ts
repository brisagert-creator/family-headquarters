import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AGE_BANDS, defaultFoodGoals, FOOD_GROUPS, FoodGoalsSchema, FoodPlanSchema, MAX_SERVINGS } from './index';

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
