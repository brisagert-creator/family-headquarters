# Future development ideas

Parked on 2026-12-04 while the demo video is filmed. Nothing here is built. Items under "Owner ideas" come from the owner; items under "Known gaps" are things the code or specs already say are missing. Before building any item, add its requirements to the matching spec in `.kiro/specs/`.

## Owner ideas

### Announcement expiration
- Announcements currently stay until a parent removes them.
- Wanted: an optional expiry per announcement (custom date and time), and/or a household default (for example "expire after 24 hours") that applies when no custom expiry is set.
- Open questions: what the default is out of the box (never, or 24 hours); whether expired announcements are deleted or only hidden; whether the Family screen shows expired ones so a parent can repost them.
- Likely touches: `announcements` table (new migration with a backup first), snapshot builder (filter by the injected clock, so it stays pure and testable), the Family screen's Announcements form, spec 01.

### Routine time windows and grouped routines
- Connect each routine to a time frame (for example Morning 6:00-9:00, After school, Bedtime). While a routine's window is active, "promote" its chores to the top of the person's list.
- Group the chores by routine, with a background color per group, while they are still to do. Finished items still sink to the bottom (R1.31).
- Open questions: where the window is set (routine template or the Family screen); what a routine with no window does (stay in plain order); what happens after the window ends (demote, or flag as late); whether the group color is the routine's own or the person's color; and how colors meet the AA contrast and "never color alone" rules (each group also needs a visible heading).
- Likely touches: routine schema (optional start/end local times, named `local*`), the pure chore-ordering function in `web/src/chores.ts` (it takes the current local time as a parameter, so the property tests stay deterministic), `MemberCard`, the Family screen, spec 01.

### Stars and streaks for kids
- "5 days in a row with every task done." Motivating and very visual on the Hub.
- Needs a rule for what counts as a day (all tasks, or tasks plus homework) and a per-day history; completions are already stored per local date.

### "What's for dinner" widget
- Pairs with the food groups. Not designed yet.

## Known gaps

- **Edit a routine's tasks and schedule in the UI.** Today a parent can add a routine from a template or remove it, not edit it (spec 01, task 1.9).
- **Parent sessions are held in memory.** They are stored hashed with idle and absolute expiry as R7.3 requires, but not in SQLite as the original design planned, so a parent signs in again after a server restart.
- **Receiver is not published.** The Cast receiver runs as an unpublished development app, which works only on devices registered in the Cast Developer Console. Publishing needs the sender details the console asks for, and is a decision for the owner (see `docs/cast-limitations.md`).
- **Layouts are unchecked at the project's target sizes.** Quality steering lists 1024x600, 1280x800, 768x1024, 390x844 and 1920x1080. The card tabs, merged chore list and phone layout of the Family screen were only built and type-checked, not viewed at every size.
- **No browser tests.** There is no `packages/web/e2e` suite yet, so UI behavior (tabs, tutorial card, undo by press-and-hold) is covered only by logic tests.
- **Undo for food taps is press-and-hold.** The how-it-works card explains it. The owner chose not to add a visible undo button; revisit if kids keep missing it.
