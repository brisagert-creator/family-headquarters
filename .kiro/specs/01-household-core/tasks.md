# Spec 01: Tasks

- [x] 1.1 Shared schemas for Member, Task, Routine, Completion, TemplatePack (with audience tags). _R1.1, R1.2, R1.11_ Tests: `household/household.property.test.ts` (examples block)
- [x] 1.2 Pure recurrence `occursOn`/`instancesFor`. _R1.9_ Tests: `household.property.test.ts` (P1.5)
- [x] 1.3 Pure completion and progress functions. _R1.3-R1.6_ Tests: `household.property.test.ts` (P1.1, P1.2)
- [x] 1.4 Household repo (SQLite) + service. _R1.1-R1.8, R1.14_ Tests: `server/src/household/service.test.ts` (set-model property, invalid ids change nothing)
- [x] 1.5 Template loader and starter pack: 36 routines, all 16 R1.12 categories, every audience. _R1.11, R1.12_ Tests: `shared/src/household/templates.test.ts`, `server/src/household/templates.test.ts` (P1.6)
- [x] 1.6 Onboarding suggestions by household type + wizard UI. _R1.10_ Tests: `templates.test.ts` (suggestions property), `server/src/http/admin.test.ts` (setup from a suggestion)
- [x] 1.7 REST + WebSocket endpoints; admin API behind the parent PIN. _R1.14_ Tests: `server/src/http/app.test.ts`, `admin.test.ts` (arbitrary bodies never crash; rejected ones change nothing)
- [x] 1.8 Demo seed data (fictional). _R1.13_
- [ ] 1.9 Edit a routine's tasks and schedule in the UI (today: add from template, remove). Not built.
- [x] 1.11 Homework: shared visibility/status rules, migration 003, `homework.set` over WebSocket and the Cast relay, card list, parent quick-add screen. _R1.20-R1.23_ Tests: `shared/src/homework/homework.property.test.ts`, `server/src/household/homework.test.ts`, `server/src/db/migrate002.property.test.ts` (now covers every later migration), `cast-manager/tests/test_relay.py`. Not yet used on the Hub.
- [x] 1.15 One chores list: tasks and homework merged, finished items sorted to the bottom (`web/src/chores.ts`). _R1.31_ Tests: `web/src/chores.test.ts` (examples and a property).
- [x] 1.14 Card tabs (Chores with homework, Food) in `App.tsx` `MemberCard`; UI only, no new tests (no component test setup; checked by typecheck, build, and a look in the browser/Hub). _R1.30_
- [x] 1.13 How-it-works card: `tutorial` snapshot flag from the existing `settings` table (no migration), `tutorial.dismiss` over WebSocket and the Cast relay, parent-only `POST /api/admin/tutorial` to show it again, `TutorialCard`, Settings button. _R1.27-R1.29_ Tests: `server/src/household/tutorial.test.ts`, `cast-manager/tests/test_relay.py`.
- [x] 1.12 Sweets limit and "Lots!" highlights: shared `warnAbove`/`sweetsLevel`, migration 004 (adds `sweets` to the `food_servings` CHECK by table rebuild), snapshot `sweets` and `warnAbove`, chips with amber/red states and a text note, plan-editor fields. _R1.24-R1.26_ Tests: `shared/src/food/food.property.test.ts`, `server/src/household/food.test.ts`, `server/src/db/migrate004.property.test.ts`.
- [x] 1.10 Food groups: shared goals from MyPlate, migration 002 (food_plans, food_servings), `food.set` over WebSocket and the Cast relay, dashboard chips (tap +1, hold -1), Family-screen plan editor. _R1.15-R1.19_ Tests: `shared/src/food/food.property.test.ts`, `server/src/household/food.test.ts` (set-model property, duplicate delivery, per-day reset, bridge), `server/src/db/migrate002.property.test.ts` (P6.1), `cast-manager/tests/test_relay.py` (food.set relayed with only known keys). Not yet used on the Hub.
