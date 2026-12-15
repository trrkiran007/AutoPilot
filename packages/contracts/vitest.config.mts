// Vitest projects (spec §4):
//   - `contracts`: this package's own tests (test/), including the D-12 type tests (`*.test-d.ts`, typecheck
//     mode) and the negative tests of every contracts:lint validator.
//   - bp-qa's suite in tests/contracts/ (QA-1), added once it exists, run with QA's OWN vitest.config.ts, tsconfig
//     and pinned dependencies (its package.json and lockfile; installed by scripts/qa-deps.ts before `test`). QA's
//     harness is not re-configured here, so its type tests and imports behave exactly as QA wrote them.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkgRoot = dirname(fileURLToPath(import.meta.url));
const qaConfig = resolve(pkgRoot, '../../tests/contracts/vitest.config.ts');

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
      ...(existsSync(qaConfig) ? [qaConfig] : []),
    ],
  },
});
