import { defineConfig } from 'vitest/config';

// ARC-001 QA-1 (spec §4): Vitest only. Type tests run in Vitest typecheck mode.
export default defineConfig({
  test: {
    include: ['*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 300_000,
    reporters: ['default'],
    typecheck: {
      enabled: true,
      include: ['*.test-d.ts'],
      tsconfig: './tsconfig.json',
    },
  },
});
