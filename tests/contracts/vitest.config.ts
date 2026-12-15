import { defineConfig } from 'vitest/config';

// ARC-001 QA-1 (spec §4): Vitest only. Type tests run in Vitest typecheck mode.
// Owner ruling 2026-12-15: the wall-clock-bound files (AC-55 (b) 5 ms per probe, AC-55 (c) p95 200 ms / max 1000 ms) run in
// their OWN project, in a later group (sequence.groupOrder), one file at a time (fileParallelism: false), so no other test
// file is executing while they measure. `pnpm --filter @brandpilot/contract-tests run qa:test` stays the one command.
// The host must not run container, database or install jobs at the same time (README.md).
const TIMING = ['regex.test.ts', 'node-limits.test.ts'];
const common = { testTimeout: 120_000, hookTimeout: 300_000 };
export default defineConfig({
  test: {
    reporters: ['default'],
    projects: [
      {
        extends: false,
        test: {
          ...common,
          name: 'main',
          include: ['*.test.ts'],
          exclude: TIMING,
          sequence: { groupOrder: 1 },
          typecheck: { enabled: true, include: ['*.test-d.ts'], tsconfig: './tsconfig.json' },
        },
      },
      {
        extends: false,
        test: {
          ...common,
          name: 'timing',
          include: TIMING,
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
});
