# Spec 01: Tasks

- [x] 1.1 Shared schemas for Member, Task, Routine, Completion, TemplatePack. _R1.1, R1.2, R1.11_ Tests: `household/household.property.test.ts` (examples block)
- [x] 1.2 Pure recurrence `occursOn`/`instancesFor`. _R1.9_ Tests: `recurrence.test.ts`, `recurrence.property.test.ts` (P1.5)
- [x] 1.3 Pure completion and progress functions. _R1.3-R1.6_ Tests: `progress.test.ts`, `progress.property.test.ts` (P1.1, P1.2)
- [ ] 1.4 HouseholdRepo interface + in-memory impl + service. _R1.1-R1.8, R1.14_ Tests: `server/src/household/service.test.ts`, `service.property.test.ts` (P1.3, P1.4)
- [ ] 1.5 Template loader and starter packs (all R1.12 categories). _R1.11, R1.12_ Tests: `templates.test.ts` (P1.6)
- [ ] 1.6 Onboarding suggestions by household type. _R1.10_ Tests: `onboarding.test.ts`
- [ ] 1.7 REST + WebSocket endpoints for the above (spec 02/07 for auth). _R1.14_
- [ ] 1.8 Demo seed data (fictional). _R1.13_
