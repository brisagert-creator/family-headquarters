# Spec 01: Household Management Core. Requirements

Scope: profiles, tasks, routines, templates, onboarding, progress. Fictional data only.

## Glossary
- **Member**: a household profile (name, avatar, color, role).
- **Task**: a single checkable item assigned to a member.
- **Routine**: an ordered list of tasks on a recurrence (e.g. "Morning").
- **Completion**: record that a task instance was done on a local date.
- **Template pack**: static JSON file in `templates/` with routine and task suggestions.

## Requirements (EARS)

**R1.1** When a parent creates a member, the system shall store a display name (1-40 chars), avatar id, color from the palette, and role (`parent` | `child` | `guest`).
**R1.2** The system shall reject members with duplicate display names (case-insensitive) within a household.
**R1.3** When a task instance is marked complete, the system shall create exactly one Completion per (task, member, localDate).
**R1.4** If a task instance that is already complete is marked complete again, then the system shall leave state unchanged and report success (idempotent).
**R1.5** When a Completion is undone, the system shall remove it, and undoing a non-existent Completion shall succeed without change.
**R1.6** The system shall compute a member's daily progress as completed / total scheduled task instances for that local date, as a number in [0, 1], and 0 when total is 0.
**R1.7** The system shall keep every task instance associated with the member it was assigned to, including after edits to other members, tasks, or templates.
**R1.8** When a routine is created from a template, the system shall copy the template content so that later edits to either do not change the other.
**R1.9** While a routine has recurrence `daily`, `weekdays`, `weekends`, `weekly(days)`, or `once(date)`, the system shall generate task instances only for local dates matching the rule.
**R1.10** When onboarding, the system shall offer a household type (`young-children`, `school-age`, `couple`, `roommates`, `individual`) with suggested members' roles and template selections, and the user may accept, edit, or skip each suggestion.
**R1.11** The system shall load template packs from `templates/*.json`, validate them with the shared schema, and ignore (with a logged warning) any invalid pack without failing startup.
**R1.12** The template library shall cover: morning, evening, bedtime, hygiene, school prep, homework, cleaning, kitchen, laundry, pet care, weekly, family activities, maintenance, exercise, reading, meal prep.
**R1.13** The system shall work without any network access or external AI service.
**R1.14** If a request references an unknown member or task id, then the system shall return a `not_found` error and shall not modify any record.

## Acceptance criteria
Each requirement above is accepted when its test (see tasks.md traceability) passes and the corresponding property in design.md holds.

## Food groups (added 2026-12-04, owner request)
Source for defaults: USDA MyPlate daily food-group amounts by age (Dietary Guidelines for Americans 2020-2025).

**R1.15** Where a parent turns on food tracking for a member, the system shall show five food groups (fruit, vegetables, grains, protein, dairy) with today's count and a daily goal on that member's card.
**R1.16** The system shall derive default goals from the member's age band (2-3, 4-8, 9-13, 14-18) as taps of ½ cup fruit or vegetables, 1 oz-equivalent grains or protein, and 1 cup dairy, using the lower amount where MyPlate differs by sex, and shall let a parent change each goal (0-20).
**R1.17** When a food chip is tapped, the system shall set that group's count for today to an absolute value (0-20), so a repeated or duplicated message cannot double-count.
**R1.18** If a food update names a member without food tracking, an unknown group, or an out-of-range count, then the system shall reject it and change nothing.
**R1.19** The system shall state that goals are general guidance and not medical advice.

## Homework (added 2026-12-04, owner request)
**R1.20** When a parent adds homework for a member (title 1-80 chars, subject from a fixed list, due date), the system shall show it on that member's card until it is done.
**R1.21** The system shall label open homework as Overdue, Due today, Tomorrow, or its due day, and list overdue items first.
**R1.22** When homework is marked done, the system shall show it as done for the rest of that day, then stop showing it. Marking done is absolute and idempotent, and works from any dashboard or the Hub.
**R1.23** If a homework update names an unknown item, then the system shall change nothing.

## Sweets and "too much" highlights (added 2026-12-04, owner request)
Source for the sweets default: American Heart Association scientific statement (2016), children 2-18 at most 25 g (about 6 tsp) of added sugar a day, none under age 2.

**R1.24** Where food tracking is on, the system shall show a sweets counter (one tap is one small treat, about 8 g added sugar) with a per-member daily limit (0-10, default 3), and shall mark it at-limit when the count equals the limit and over when it exceeds it.
**R1.25** The system shall let a member tap any food group as many times as they like, and shall highlight a group as "Lots!" when its count exceeds its goal by more than a household percentage (10-300, default 50). Vegetables never get this highlight.
**R1.26** A food plan saved before sweets existed shall still load, using the default limit and percentage.

## How-it-works card (added 2026-12-04, owner request)
Motivation: undoing a food tap works by press-and-hold, which nobody discovers unaided. The owner chose a tutorial over a visible undo button.

**R1.27** Until it is dismissed, the system shall show a short "How it works" card on every dashboard and on the Hub, with icon-led steps for ticking a task, adding and undoing a food serving (press and hold), and the sweets limit.
**R1.28** When anyone dismisses the card on any screen, the system shall store that on the server and stop showing it on every screen. Dismissing is idempotent. The dashboard can only dismiss the card, never bring it back.
**R1.29** When a signed-in parent chooses "Show tutorial" in Settings, the system shall show the card again on every screen.

## Card tabs (added 2026-12-04, owner request)
**R1.30** Where a member has food tracking on, the card shall show two tabs, Chores and Food, with Chores selected first. Chores holds the task list and that member's homework; Food holds the food chips and the sweets counter. Each panel scrolls on its own, and the Food tab shows a warning mark when sweets are over the limit or any group is flagged "Lots!". Cards without food tracking show the chores list with no tabs.

**R1.31** The Chores tab shall show tasks and homework in one list with one scroll bar. Open items come first (tasks, then homework), and finished items move to the bottom, each group keeping its order. A tap moves the item at once, before the server confirms.
