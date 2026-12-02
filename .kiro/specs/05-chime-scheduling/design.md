# Spec 05: Design

## Pure core (`packages/shared/src/chime/`)
- `ChimeConfig` Zod schema (R5.1-R5.5, R5.15).
- `slotsBetween(config, fromUtcMs, toUtcMs): Slot[]` enumerates slots with UTC instants in `(from, to]`, ordered ascending, using local wall-clock to UTC conversion with `Intl.DateTimeFormat` (no extra dependency). Gaps are skipped, overlaps resolve to the earlier instant.
- `evaluate(config, nowMs, lastFiredMs): { due: Slot[]; expired: Slot[]; lastFiredMs }` where `due` are slots in `(lastFired, now]` with age <= catch-up window, and `expired` are older. The returned `lastFiredMs` advances to `now`'s newest examined slot so re-evaluation yields nothing new (R5.6, R5.7).
- `nextSlot(config, nowMs)` for status (R5.14).
- `isQuiet(config, localTime)` (R5.4).
- Slot id = `${zone}|${localDate}T${localTime}`; stable and unique within a zone. On zone change the id changes, but `lastFiredMs` is an absolute instant so no replay (R5.11).

## Runner (`packages/server/src/chime/`)
Timer ticks every 1 s with injected clock and persists `lastFiredMs` in SQLite. Broadcasts `chime` messages. Clients de-duplicate by slot id (R5.13).

## Synthesizer (`packages/shared/src/chime/synth.ts`)
Pure `synthesize(spec, sampleRate): Float32Array` generating sine bell tones with an attack/decay envelope. Browser plays through Web Audio. No audio files needed.

## Correctness properties (fast-check)
- **P5.1** Every slot from `slotsBetween` is outside quiet hours and in `(from, to]` (R5.4).
- **P5.2** Slots are strictly increasing in UTC (ordered, no duplicates), including across DST (R5.9).
- **P5.3** For `hourly`, consecutive local slots are 60 local minutes apart; across non-DST days the UTC gap is 3600 s (R5.1).
- **P5.4** Evaluating twice with the returned `lastFired` returns no due slots the second time (R5.6).
- **P5.5** Any slot older than the catch-up window is never in `due` (R5.7). A gap of arbitrary length (simulated reconnect) yields due.length <= 1 or only fresh slots.
- **P5.6** Invalid configs (bad zone, reps out of range, empty custom, malformed time) never parse (R5.2, R5.15).
- **P5.7** Synth output is finite, within [-1, 1], with length matching duration within tolerance (R5.16).
- **P5.8** DST examples (America/New_York 2026-03-08 gap, 2026-11-01 overlap; Europe/London; Australia/Lord_Howe half-hour DST) follow R5.8/R5.9 (deterministic tests).

## Testing strategy
Deterministic DST fixtures + property tests with generated zones from a fixed list, random instants, and random configs.
