// This package's own tests (spec §4): test/, including the D-12 type tests (`*.test-d.ts`, typecheck mode) and the
// negative tests of every contracts:lint validator. bp-qa's independent suite (QA-1) is the workspace package
// @brandpilot/contract-tests in tests/contracts/, run with `pnpm --filter @brandpilot/contract-tests run qa:test`;
// it is deliberately not a project here, so it keeps its own configuration, pins and entry point.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkgRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'contracts',
          root: pkgRoot,
          include: ['test/**/*.test.ts'],
          testTimeout: 120_000,
          hookTimeout: 120_000,
          typecheck: {
            enabled: true,
            include: ['test/**/*.test-d.ts'],
            tsconfig: join(pkgRoot, 'tsconfig.json'),
          },
        },
      },
    ],
  },
});
