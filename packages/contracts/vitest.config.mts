// Two Vitest projects (spec §4):
//   - `contracts`: this package's own tests (test/), including the D-12 type tests (`*.test-d.ts`, typecheck
//     mode) and the negative tests of every contracts:lint validator.
//   - `qa-contracts`: bp-qa's pipeline tests in tests/contracts/ (QA-1, written separately). They run with this
//     package's pinned devDependencies (ajv 8.20.0, ajv-formats 3.0.1, yaml, zod, openapi-fetch), resolved as if
//     imported from this package, and `@brandpilot/contracts[/<export>]` resolves to the source in src/. Their type
//     tests (`*.test-d.ts`) use tsconfig.qa.json. Until QA-1 lands the directory is absent and nothing runs.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

const pkgRoot = dirname(fileURLToPath(import.meta.url));
const qaRoot = resolve(pkgRoot, '../../tests/contracts');

const aliases = [
  { find: /^@brandpilot\/contracts$/, replacement: join(pkgRoot, 'src/index.ts') },
  {
    find: /^@brandpilot\/contracts\/types$/,
    replacement: join(pkgRoot, 'src/generated/types.gen.ts'),
  },
  { find: /^@brandpilot\/contracts\/zod$/, replacement: join(pkgRoot, 'src/generated/zod.gen.ts') },
  { find: /^@brandpilot\/contracts\/client$/, replacement: join(pkgRoot, 'src/client.ts') },
  {
    find: /^@brandpilot\/contracts\/operations$/,
    replacement: join(pkgRoot, 'src/generated/operations.gen.ts'),
  },
];

/** Bare imports from tests/contracts resolve from this package, so QA's tests use its pinned dependencies. */
const resolveFromPackage: Plugin = {
  name: 'bp-qa-resolve-from-contracts',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !importer.startsWith(qaRoot)) return null;
    if (/^(\.|\/|\0|node:|@brandpilot\/contracts)/.test(source)) return null;
    return this.resolve(source, join(pkgRoot, 'package.json'), { ...options, skipSelf: true });
  },
};

/** bp-qa's project: added once tests/contracts/ exists (QA-1). */
const qaProject = {
  plugins: [resolveFromPackage],
  resolve: { alias: aliases },
  test: {
    name: 'qa-contracts',
    root: qaRoot,
    include: ['**/*.test.ts'],
    passWithNoTests: true,
    testTimeout: 300_000,
    hookTimeout: 300_000,
    typecheck: {
      enabled: true,
      include: ['**/*.test-d.ts'],
      tsconfig: join(pkgRoot, 'tsconfig.qa.json'),
    },
  },
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias: aliases },
        test: {
          name: 'contracts',
          root: pkgRoot,
          include: ['test/**/*.test.ts'],
          testTimeout: 120_000,
          hookTimeout: 120_000,
          typecheck: { enabled: true, include: ['test/**/*.test-d.ts'], tsconfig: 'tsconfig.json' },
        },
      },
      ...(existsSync(qaRoot) ? [qaProject] : []),
    ],
  },
});
