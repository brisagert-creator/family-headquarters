# Spec 05: Tasks

- [x] 5.1 `ChimeConfig` schema. _R5.1-R5.3, R5.5, R5.15_ Tests: `chime/slots.test.ts` (validation block), `chime.property.test.ts` P5.0, P5.6
- [x] 5.2 Local-time to UTC conversion helpers with DST handling. _R5.8-R5.10_ Tests: `chime/slots.test.ts` (DST blocks, P5.8 as deterministic examples for America/New_York)
- [x] 5.3 `slotsBetween`, `isQuiet`, `nextSlot`. _R5.1, R5.4_ Tests: `slots.test.ts`, `chime.property.test.ts` (P5.1-P5.3)
- [x] 5.4 `evaluate` with duplicate prevention and catch-up expiry. _R5.6, R5.7, R5.11_ Tests: `slots.test.ts`, `chime.property.test.ts` (P5.4, P5.5)
- [x] 5.5 Synthesizer. _R5.16_ Tests: `chime/synth.property.test.ts` (P5.7a-c)
- [x] 5.6 Runner, persistence of cursor and last fired slot, `chime` message to browsers and (via `/bridge`) receivers, `/api/scheduler`. _R5.6, R5.7, R5.11, R5.13, R5.14_ Tests: `server/src/chime/runner.property.test.ts`, `server/src/http/chimes.test.ts`, `scripts/contract.test.ts`
- [x] 5.7 Preview action (`POST /api/chimes/preview`), settings (`GET/PUT /api/chimes/config`), Chimes screen. _R5.12, R5.15_ Tests: `chimes.test.ts`, runner property tests
- [x] 5.8 Web client and receiver: Web Audio playback per configured sound, slot-id de-duplication in the store. _R5.13_ Tests: `web/src/store.property.test.ts`
- [x] 5.9 Hardware check: scheduled chimes at 17:00 and 17:01 (America/Chicago) on 2026-12-03 sent once each to browsers and the Nest Hub; owner heard both. Which device produced the sound (Hub, or the PC browser that also plays chimes) was not separately confirmed.

Design notes added during implementation:
- At-most-once delivery: the cursor is persisted before a chime is broadcast; the Cast bridge drops (does not queue) chimes while disconnected.
- Chimes are off on a fresh install; turning them on resets the cursor to now.
- Performance: the runner caches the next slot's instant and skips evaluation until it arrives (a full evaluation costs ~1,700 Intl calls; found by property-test runtime).

Gaps: P5.8 covers only America/New_York deterministically. Lord_Howe, London, and other zones are covered only by the generic properties (P5.1-P5.5).
