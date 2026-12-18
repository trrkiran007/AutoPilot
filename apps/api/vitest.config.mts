import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// NestJS needs decorator metadata, which esbuild does not emit; SWC does (ADR-0001).
//
// Owner ruling 2026-12-15: wall-clock-bound specs (AC-55 (c) p95 200 ms / max 1000 ms) run in their OWN project, in a later
// group (sequence.groupOrder), one file at a time (fileParallelism: false), after every ordinary spec has finished, so no
// other test file is executing while they measure. `vitest run` stays the one command. The host must not run container,
// database or install jobs at the same time (a B2 CI dependency; .github/ is B2's).
const TIMING = ['test/contract/boundary-regex.spec.ts'];
// BE-004 QA part: database-backed isolation tests. Their own project, in the LAST group (after `timing`), with their own
// globalSetup (a throwaway Postgres container `bp-api-qa-<pid>`). Vitest runs every selected project's globalSetup BEFORE any
// test, so the container is up (idle: no queries, no tests) while AC-55 measures; only the db TESTS run after it. Separate
// workers, so no process state is shared with `timing`.
// The project FAILS without Docker unless BP_DB_TESTS=skip is set explicitly (loud line); CI's `verify` never sets it.
const DB = ['test/isolation/**/*.spec.ts', 'test/idempotency/**/*.spec.ts'];
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'main',
          include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
          exclude: [...TIMING, ...DB],
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'timing',
          include: TIMING,
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
      {
        extends: true,
        test: {
          name: 'db',
          include: DB,
          globalSetup: ['test/support/db-global-setup.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 3 },
          testTimeout: 60_000,
          hookTimeout: 180_000,
        },
      },
    ],
  },
});
