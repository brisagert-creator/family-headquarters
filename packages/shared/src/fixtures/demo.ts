/**
 * Fictional demo household. No real people, places, or devices.
 * Used by browser demo mode and by `npm run seed:demo`.
 */
import type { Member, Routine } from '../household/schemas';

export const DEMO_HOUSEHOLD_NAME = 'The Demo Household';

export const DEMO_MEMBERS: Member[] = [
  { id: 'm-morgan', displayName: 'Morgan', avatar: 'owl', color: '#7c5cff', role: 'parent' },
  { id: 'm-alex', displayName: 'Alex', avatar: 'fox', color: '#ff8a3d', role: 'child' },
  { id: 'm-sam', displayName: 'Sam', avatar: 'turtle', color: '#1fb58f', role: 'child' },
];

const daily = { kind: 'daily' } as const;
const weekdays = { kind: 'weekdays' } as const;

export const DEMO_ROUTINES: Routine[] = [
  {
    id: 'r-alex-morning',
    memberId: 'm-alex',
    name: 'Morning',
    category: 'morning',
    recurrence: daily,
    tasks: [
      { id: 't-alex-teeth-am', title: 'Brush teeth', icon: 'tooth' },
      { id: 't-alex-dress', title: 'Get dressed', icon: 'shirt' },
      { id: 't-alex-bed', title: 'Make bed', icon: 'bed' },
    ],
  },
  {
    id: 'r-alex-school',
    memberId: 'm-alex',
    name: 'School prep',
    category: 'school-prep',
    recurrence: weekdays,
    tasks: [
      { id: 't-alex-bag', title: 'Pack school bag', icon: 'backpack' },
      { id: 't-alex-lunch', title: 'Grab lunch box', icon: 'lunch' },
    ],
  },
  {
    id: 'r-sam-morning',
    memberId: 'm-sam',
    name: 'Morning',
    category: 'morning',
    recurrence: daily,
    tasks: [
      { id: 't-sam-teeth-am', title: 'Brush teeth', icon: 'tooth' },
      { id: 't-sam-breakfast', title: 'Eat breakfast', icon: 'bowl' },
      { id: 't-sam-shoes', title: 'Shoes on', icon: 'shoe' },
    ],
  },
  {
    id: 'r-sam-pets',
    memberId: 'm-sam',
    name: 'Pet care',
    category: 'pet-care',
    recurrence: daily,
    tasks: [{ id: 't-sam-feed-cat', title: 'Feed the cat', icon: 'paw' }],
  },
  {
    id: 'r-morgan-home',
    memberId: 'm-morgan',
    name: 'Household',
    category: 'cleaning',
    recurrence: daily,
    tasks: [
      { id: 't-morgan-dishes', title: 'Run the dishwasher', icon: 'dish' },
      { id: 't-morgan-laundry', title: 'Start a laundry load', icon: 'laundry' },
    ],
  },
];

export const DEMO_ANNOUNCEMENTS = [
  { id: 'a-1', body: 'Pizza night on Friday! 🍕' },
  { id: 'a-2', body: 'Library books are due Thursday.' },
];
