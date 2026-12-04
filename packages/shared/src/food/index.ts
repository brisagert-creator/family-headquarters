import { z } from 'zod';

/**
 * Food-group goals for kids, as tap counts.
 *
 * Source: USDA MyPlate daily food-group amounts (Dietary Guidelines for Americans 2020-2025), as
 * tabulated by age at https://www.superkidsnutrition.com/food-portion-sizes-for-children-toddlers-to-teens/
 * and consistent with USDA's "MyPlate Plan" sheets for ages 4-8.
 *
 * One tap ("serving") = 1/2 cup fruit, 1/2 cup vegetables, 1 oz-equivalent grains,
 * 1 oz-equivalent protein, 1 cup dairy. Where boys' and girls' amounts differ, the lower
 * amount is used; parents can change every goal. General guidance, not medical advice.
 */
export const FOOD_GROUPS = ['fruit', 'veg', 'grains', 'protein', 'dairy'] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number];

export const FOOD_GROUP_INFO: Record<FoodGroup, { label: string; icon: string; serving: string }> = {
  fruit: { label: 'Fruit', icon: '🍎', serving: '½ cup fruit (a small apple, a banana half, 16 grapes)' },
  veg: { label: 'Veggies', icon: '🥦', serving: '½ cup vegetables (about a handful), or 1 cup leafy greens' },
  grains: { label: 'Grains', icon: '🍞', serving: '1 slice bread, ½ cup rice or pasta, 1 cup cereal' },
  protein: { label: 'Protein', icon: '🍗', serving: '1 oz meat or fish, 1 egg, ¼ cup beans, 1 Tbsp peanut butter' },
  dairy: { label: 'Dairy', icon: '🥛', serving: '1 cup milk or yogurt, 1½ oz cheese' },
};

export const AGE_BANDS = ['2-3', '4-8', '9-13', '14-18'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export type FoodGoals = Record<FoodGroup, number>;

/** MyPlate daily amounts in their native units, for display and traceability. */
export const MYPLATE_DAILY: Record<AgeBand, Record<FoodGroup, string>> = {
  '2-3': { fruit: '1 cup', veg: '1 cup', grains: '3 oz', protein: '2 oz', dairy: '2 cups' },
  '4-8': { fruit: '1-1½ cups', veg: '1½ cups', grains: '5 oz', protein: '4 oz', dairy: '2½ cups' },
  '9-13': { fruit: '1½ cups', veg: '2-2½ cups', grains: '5-6 oz', protein: '5 oz', dairy: '3 cups' },
  '14-18': { fruit: '1½-2 cups', veg: '2½-3 cups', grains: '6-8 oz', protein: '5-6½ oz', dairy: '3 cups' },
};

/** Lower bound of each range, in cups (fruit, veg, dairy) or ounce-equivalents (grains, protein). */
const BASE: Record<AgeBand, FoodGoals> = {
  '2-3': { fruit: 1, veg: 1, grains: 3, protein: 2, dairy: 2 },
  '4-8': { fruit: 1, veg: 1.5, grains: 5, protein: 4, dairy: 2.5 },
  '9-13': { fruit: 1.5, veg: 2, grains: 5, protein: 5, dairy: 3 },
  '14-18': { fruit: 1.5, veg: 2.5, grains: 6, protein: 5, dairy: 3 },
};

/** Taps per unit: fruit and veg are counted in half cups. */
const TAPS_PER_UNIT: FoodGoals = { fruit: 2, veg: 2, grains: 1, protein: 1, dairy: 1 };

/** Default tap goals for an age band. Dairy half cups round up (2½ cups -> 3 taps). */
export function defaultFoodGoals(band: AgeBand): FoodGoals {
  const base = BASE[band];
  const out = {} as FoodGoals;
  for (const g of FOOD_GROUPS) out[g] = Math.ceil(base[g] * TAPS_PER_UNIT[g]);
  return out;
}

export const MAX_SERVINGS = 20;

export const FoodGoalsSchema = z.object({
  fruit: z.number().int().min(0).max(MAX_SERVINGS),
  veg: z.number().int().min(0).max(MAX_SERVINGS),
  grains: z.number().int().min(0).max(MAX_SERVINGS),
  protein: z.number().int().min(0).max(MAX_SERVINGS),
  dairy: z.number().int().min(0).max(MAX_SERVINGS),
});

export const FoodPlanSchema = z
  .object({
    enabled: z.boolean(),
    band: z.enum(AGE_BANDS),
    goals: FoodGoalsSchema,
  })
  .strict();
export type FoodPlan = z.infer<typeof FoodPlanSchema>;

export interface FoodCount {
  memberId: string;
  localDate: string;
  group: FoodGroup;
  count: number;
}
