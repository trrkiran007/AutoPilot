// D-12 proof 1 (spec §2.12, AC-59), run as part of the package tests: scripts/proof-ts5.ts must report
// byte-identical types.gen.ts under TypeScript 5.9.3 (isolated install from proofs/ts5/) and 6.0.3.
// Needs the npm registry or a warm pnpm store for the isolated install.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { PACKAGE_ROOT } from '../scripts/lib/common.ts';

it('types.gen.ts is byte-identical under TypeScript 5.9.3 and 6.0.3', () => {
  const r = spawnSync(process.execPath, [join(PACKAGE_ROOT, 'scripts/proof-ts5.ts')], {
    encoding: 'utf8',
  });
  const out = `${r.stdout}${r.stderr}`;
  expect(out).toContain('TypeScript under the hook: 5.9.3; repo TypeScript: 6.0.3');
  expect(out).toContain('D-12 proof 1: OK (byte-identical)');
  expect(r.status, out).toBe(0);
});
