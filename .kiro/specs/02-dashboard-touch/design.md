# Spec 02: Design

- React 19 + Vite. One `App` with routes: `/` (dashboard), `/admin/*` (parent area), `/receiver` (Cast receiver entry, same dashboard in kiosk mode plus Cast receiver bridge).
- State: a small store fed by REST bootstrap + WebSocket deltas. Optimistic updates for completion (R2.5, R2.6).
- Theming via CSS custom properties; tokens for light/dark; accent chosen from a palette whose contrast with surfaces is checked by a unit test (R2.8).
- Widgets are components registered in a registry keyed by id; layout JSON is validated by Zod (R2.3).
- Demo mode: `?demo=1` or `VITE_DEMO=1` uses `shared/fixtures` and a local in-browser repo, no server needed (R2.12). Simulated devices are labeled.
- Burn-in shift: CSS transform stepped every N minutes (R2.13).
- WebSocket client: reconnect with backoff capped at 30 s, jitter, resubscribe and refetch snapshot on reconnect (R2.7).

## Correctness properties
- **P2.1** Backoff delays are non-decreasing up to the cap and never exceed it (R2.7).
- **P2.2** Applying any WebSocket delta sequence with duplicates yields the same store state as applying it once (idempotent reducer) (R2.5).
- **P2.3** Theme palette: every text/surface pair meets contrast >= 4.5 (large text >= 3) (R2.8).

## Testing strategy
Vitest for reducers and tokens; Playwright smoke at four viewports, with axe checks if available; manual hardware check on Nest Hub recorded in docs/testing.md.
