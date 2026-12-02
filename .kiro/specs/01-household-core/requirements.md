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
