# Spec 05: Tasks

- [x] 5.1 `ChimeConfig` schema. _R5.1-R5.3, R5.5, R5.15_ Tests: `chime/slots.test.ts` (validation block), `chime.property.test.ts` P5.0, P5.6
- [x] 5.2 Local-time to UTC conversion helpers with DST handling. _R5.8-R5.10_ Tests: `chime/slots.test.ts` (DST blocks, P5.8 as deterministic examples for America/New_York)
- [x] 5.3 `slotsBetween`, `isQuiet`, `nextSlot`. _R5.1, R5.4_ Tests: `slots.test.ts`, `chime.property.test.ts` (P5.1-P5.3)
- [x] 5.4 `evaluate` with duplicate prevention and catch-up expiry. _R5.6, R5.7, R5.11_ Tests: `slots.test.ts`, `chime.property.test.ts` (P5.4, P5.5)
- [x] 5.5 Synthesizer. _R5.16_ Tests: `chime/synth.property.test.ts` (P5.7a-c)
- [ ] 5.6 Runner, persistence of `lastFired`, WebSocket `chime` message. _R5.13, R5.14_ Tests: integration
- [ ] 5.7 Preview/test action. _R5.12_
- [ ] 5.8 Web client: Web Audio playback with slot-id de-duplication. _R5.13_

Gaps: P5.8 covers only America/New_York deterministically. Lord_Howe, London, and other zones are covered only by the generic properties (P5.1-P5.5).
