# Quality Steering

## Required validation
- `npm run check` must pass before any task is marked done (typecheck, lint, unit + property tests).
- `npm run test:cast` for any change under `cast-manager/`.
- `npm run build` for changes to web, server, or shared packages that affect the build.
- `npm run test:e2e` before milestones, not on every edit.

## Unit tests
- Deterministic examples for each requirement's acceptance criteria. Test names reference the requirement ID, e.g. `R3.2 ...`.

## Property-based tests
- fast-check (TS) and Hypothesis (Python). Properties derive from spec requirements and are listed in each spec's "Correctness properties" section.
- Set explicit seeds in CI output and keep counterexamples as regression examples (`fc.assert(..., { examples: [...] })`). Only document counterexamples that were actually observed.
- Pure logic takes injected clocks so properties are deterministic.

## Integration tests
- Server + in-memory SQLite + WebSocket client. Cast Manager with the simulated adapter.

## Hardware testing
- Procedure in `docs/testing.md`. Physical results are recorded with date, device model, and operator. Never record a physical result that was not observed.

## Definition of done
1. Requirement and acceptance criteria exist in the spec.
2. Implementation matches the design or the design is updated.
3. Tests cover each acceptance criterion; relevant properties exist.
4. `npm run check` is green.
5. Accessibility rules from product.md are met for UI work.
6. Docs updated; no fictional claims. Spec task checkbox ticked with test file references.

## Accessibility and responsive
- Verify layouts at 1024x600 (Nest Hub), 1280x800 (Nest Hub Max, observed on hardware), 768x1024 (tablet), 390x844 (phone), and 1920x1080.
- Light and dark themes both meet AA contrast. Reduced motion respected.

## Steering in practice
- The "injected clock" rule shaped the scheduler: `evaluate(config, now, lastFired)` is a pure function, which makes DST and duplicate-prevention properties testable.
