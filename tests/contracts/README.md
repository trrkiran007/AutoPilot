# tests/contracts (ARC-001 QA-1)

`pnpm --filter @brandpilot/contract-tests run qa:test` runs everything.

## Timing phase (owner ruling 2026-12-15)

`regex.test.ts` (AC-55 (b): 5 ms per probe, one warm-up per exact input then one measured run) and `node-limits.test.ts`
(AC-55 (c): 5 warm-ups, 40 sequential measured requests each asserted, nearest-rank p95 < 200 ms, max < 1000 ms) are
wall-clock tests. `vitest.config.ts` runs them in a separate `timing` project, after every ordinary test file, one file at a
time.

That only removes competition from other test files. **The timing phase must not run at the same time as container,
database or install jobs on the same host.** CI step design (a separate step or a runner with no concurrent jobs) is B2's
(`.github/`), not this package's: B2 dependency.
