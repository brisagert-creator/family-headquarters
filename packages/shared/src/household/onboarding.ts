import type { Audience, MEMBER_ROLES, TemplatePack, TemplateRoutine } from './schemas';

export const HOUSEHOLD_TYPES = ['young-children', 'school-age', 'couple', 'roommates', 'individual'] as const;
export type HouseholdType = (typeof HOUSEHOLD_TYPES)[number];

export const HOUSEHOLD_TYPE_INFO: Record<HouseholdType, { title: string; description: string; icon: string }> = {
  'young-children': { title: 'Family with young children', description: 'Picture-friendly routines for little ones', icon: '🧸' },
  'school-age': { title: 'Family with school-age kids', description: 'School prep, homework, and chores', icon: '🎒' },
  couple: { title: 'Couple', description: 'Shared chores and weekly planning', icon: '💞' },
  roommates: { title: 'Roommates', description: 'Fair, visible shared chores', icon: '🏠' },
  individual: { title: 'Just me', description: 'Personal routines and reminders', icon: '🌱' },
};

export const PROFILE_COLORS = ['#7c5cff', '#ff8a3d', '#1fb58f', '#e5484d', '#2f80ed', '#d6409f', '#c99a00', '#12a5b5'] as const;
export const AVATAR_KEYS = ['owl', 'fox', 'turtle', 'bear', 'cat', 'dog', 'panda', 'frog', 'rabbit', 'lion'] as const;

export interface SuggestedMember {
  displayName: string;
  role: (typeof MEMBER_ROLES)[number];
  audience: Audience;
  avatar: string;
  color: string;
  /** Template keys suggested for this member; the user can change them. */
  templateKeys: string[];
}

/** Categories suggested first for each audience, in order. */
const PREFERRED: Record<Audience, string[]> = {
  'young-child': ['morning', 'bedtime', 'hygiene', 'cleaning', 'reading'],
  'school-age': ['morning', 'school-prep', 'homework', 'evening', 'reading'],
  teen: ['morning', 'school-prep', 'homework', 'kitchen'],
  adult: ['morning', 'kitchen', 'evening', 'weekly'],
};

const ROSTER: Record<HouseholdType, { name: string; role: SuggestedMember['role']; audience: Audience; categories?: string[] }[]> = {
  'young-children': [
    { name: 'Parent', role: 'parent', audience: 'adult' },
    { name: 'Child 1', role: 'child', audience: 'young-child' },
    { name: 'Child 2', role: 'child', audience: 'young-child' },
  ],
  'school-age': [
    { name: 'Parent', role: 'parent', audience: 'adult' },
    { name: 'Child 1', role: 'child', audience: 'school-age' },
    { name: 'Child 2', role: 'child', audience: 'school-age' },
  ],
  couple: [
    { name: 'Partner 1', role: 'parent', audience: 'adult', categories: ['kitchen', 'weekly', 'meal-prep'] },
    { name: 'Partner 2', role: 'parent', audience: 'adult', categories: ['evening', 'cleaning', 'laundry'] },
  ],
  roommates: [
    { name: 'Roommate 1', role: 'parent', audience: 'adult', categories: ['kitchen', 'cleaning'] },
    { name: 'Roommate 2', role: 'parent', audience: 'adult', categories: ['kitchen', 'cleaning'] },
    { name: 'Roommate 3', role: 'parent', audience: 'adult', categories: ['kitchen', 'cleaning'] },
  ],
  individual: [{ name: 'Me', role: 'parent', audience: 'adult', categories: ['morning', 'exercise', 'reading', 'weekly'] }],
};

/** Templates in a pack that suit an audience, in pack order. */
export function templatesFor(pack: TemplatePack, audience: Audience): TemplateRoutine[] {
  return pack.routines.filter((r) => r.audience.includes(audience));
}

/** First template per preferred category for the audience. */
export function suggestTemplates(pack: TemplatePack, audience: Audience, categories = PREFERRED[audience]): string[] {
  const fitting = templatesFor(pack, audience);
  const keys: string[] = [];
  for (const c of categories) {
    const t = fitting.find((r) => r.category === c);
    if (t && !keys.includes(t.key)) keys.push(t.key);
  }
  return keys;
}

/** Starting point for onboarding. Pure: the user accepts, edits, or ignores it (R1.10). */
export function suggestHousehold(type: HouseholdType, pack: TemplatePack): SuggestedMember[] {
  return ROSTER[type].map((m, i) => ({
    displayName: m.name,
    role: m.role,
    audience: m.audience,
    avatar: AVATAR_KEYS[(i * 3 + 1) % AVATAR_KEYS.length] ?? 'owl',
    color: PROFILE_COLORS[i % PROFILE_COLORS.length] ?? '#7c5cff',
    templateKeys: suggestTemplates(pack, m.audience, m.categories ?? PREFERRED[m.audience]),
  }));
}
