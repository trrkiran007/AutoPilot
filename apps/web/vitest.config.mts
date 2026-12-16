// Web unit tests (bp-qa). Extends vite.config.ts so JSX and plugins behave as in the app.
// The aliases (client, operations, zod) resolve the contracts package's subpath exports to its TypeScript source, so the tests do not need
// `pnpm --filter @brandpilot/contracts build` first (the package's `default` condition points at dist/).
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const contracts = resolve(dirname(fileURLToPath(import.meta.url)), '../../packages/contracts/src');

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: [
        { find: /^@brandpilot\/contracts\/client$/, replacement: resolve(contracts, 'client.ts') },
        {
          find: /^@brandpilot\/contracts\/operations$/,
          replacement: resolve(contracts, 'generated/operations.gen.ts'),
        },
        {
          find: /^@brandpilot\/contracts\/zod$/,
          replacement: resolve(contracts, 'generated/zod.gen.ts'),
        },
      ],
    },
    test: {
      include: ['src/**/*.spec.{ts,tsx}'],
      setupFiles: ['./vitest.setup.mts'],
    },
  }),
);
