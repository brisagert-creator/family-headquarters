# Spec 04: Tasks

- [ ] 4.1 Pairing state machine (pure) with injected clock. _R4.6-R4.8_ Not built (see docs/security.md, "Cast channel trust").
- [x] 4.2 Device DTO without addresses, UUIDs, or app ids. _R4.9, R4.11_ Tests: `server/src/http/devices.test.ts` (P4.3 property)
- [x] 4.3 Server device routes proxying Cast Manager, behind the parent PIN. _R4.2, R4.4, R4.10_ Tests: `devices.test.ts`, `scripts/contract.test.ts`
- [x] 4.4 Displays screen with loading, empty, error, success states; Physical/Simulated badge. _R4.1-R4.5_ Verified by the owner on a Nest Hub Max (2026-12-02).
- [ ] 4.5 Receiver pairing screen + token flow. _R4.6, R4.8_ Not built.
- [x] 4.6 Hardware run on a Nest Hub: launch, stop, display test, audio test (owner-confirmed).
- [x] 4.7 Keep Family HQ on a display: relaunch only when the display is idle (`active_app == none`), never over another app. Tests: `server/src/cast/keepAlive.test.ts` (property), Cast Manager `test_service.py`. Physical behaviour not yet verified.
