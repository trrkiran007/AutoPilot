import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// NestJS needs decorator metadata, which esbuild does not emit; SWC does (ADR-0001).
//
// Owner ruling 2026-12-15: wall-clock-bound specs (AC-55 (c) p95 200 ms / max 1000 ms) run in their OWN project, in a later
// group (sequence.groupOrder), one file at a time (fileParallelism: false), after every ordinary spec has finished, so no
// other test file is executing while they measure. `pnpm --filter ... test` (vitest run) stays the one command. The host
// must not run container, database or install jobs at the same time (a B2 CI dependency; .github/ is B2's).
const TIMING = ['test/contract/boundary-regex.spec.ts'];
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'main',
          include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
          exclude: TIMING,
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
    ],
  },
});
