# Spec 05: Time Awareness and Chime Scheduling. Requirements

## Glossary
- **Slot**: a scheduled local wall-clock time (date + HH:MM) in the household IANA time zone.
- **Quiet hours**: local window `[start, end)` that may cross midnight. Chimes whose slot falls inside it never play.
- **Catch-up window**: maximum age (default 60 s) of a due slot that may still play. Older slots are expired.

## Requirements (EARS)

**R5.1** The system shall support chime modes `hourly`, `half-hour`, `quarter-hour`, and `custom` (a list of 1-48 local `HH:MM` times).
**R5.2** The system shall store a time zone as an IANA name and reject unknown names.
**R5.3** The system shall store quiet hours as local `HH:MM` start and end, where start equals end means "no quiet hours".
**R5.4** While a slot's local time is inside quiet hours, the system shall not play a chime for it.
**R5.5** The system shall store per chime: sound id (from a fixed list), repetitions (integer 1-5), volume (0-1), and enabled flag.
**R5.6** When the scheduler evaluates the same state more than once, it shall return each due slot at most once (duplicate prevention via `lastFired`).
**R5.7** If a due slot is older than the catch-up window at evaluation time, then the system shall mark it expired and shall not play it (no replay after reconnect or restart).
**R5.8** Where a slot's local time does not exist because of a DST spring-forward gap, the system shall skip that slot.
**R5.9** Where a slot's local time occurs twice because of a DST fall-back overlap, the system shall fire it once, on the first occurrence.
**R5.10** When the date changes at local midnight, the system shall continue to produce correct slots (a slot at 00:00 belongs to the new date).
**R5.11** When the time zone setting changes, the system shall compute future slots in the new zone and shall not replay or suppress slots because of the change alone.
**R5.12** The system shall provide a preview/test action that plays one chime on request. It shall not alter `lastFired`.
**R5.13** When a chime is due, the server shall send a `chime` WebSocket message to connected clients with a unique slot id. A client shall play each slot id at most once.
**R5.14** The system shall expose scheduler status: next slot, last fired slot, zone, quiet hours, and `lastFired` key.
**R5.15** If chime configuration is invalid, then the system shall reject it with a structured error and keep the previous valid configuration.
**R5.16** The chime synthesizer shall produce finite samples in [-1, 1] with duration within +/-5 ms of the configured duration, and reject repetitions outside 1-5 and durations outside 50-5000 ms.

## DST policy (decided during spec authoring)
Interval and custom slots are defined by local wall-clock time. Gaps skip, overlaps fire once. Rationale: a household expects "3:00 PM" to chime once; shifting a skipped slot would produce a chime at a time nobody scheduled.
