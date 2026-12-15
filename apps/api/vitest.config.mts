import swc from 'unplugin-swc';
import { configDefaults, defineConfig } from 'vitest/config';

// NestJS needs decorator metadata, which esbuild does not emit; SWC does (ADR-0001).
//
// test/contract/ holds the ARC-001-B3 HTTP contract tests. They are written test-first and stay RED until B3's
// implementation lands, so they are excluded from this default run (the one root `pnpm test` and CI require) and run
// through their own config instead: `pnpm --filter @brandpilot/api test:contract` (vitest.contract.config.mts). They are
// not hidden: the script exists, and B3's PR must delete this exclusion (tracked: ARC-001-B3).
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    exclude: [...configDefaults.exclude, 'test/contract/**'],
  },
});
