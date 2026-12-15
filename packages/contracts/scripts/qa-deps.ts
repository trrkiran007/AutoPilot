// Installs bp-qa's pinned test dependencies (tests/contracts/package.json and its own lockfile; QA-1) before
// `pnpm test`, so QA's suite runs with exactly the versions QA chose, not this package's. tests/contracts/ is not a
// workspace package, so the root install does not cover it. Does nothing until QA-1 lands. Exit 1 if the install
// fails (a frozen lockfile that does not match its package.json fails here, not later as a missing module).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './lib/common.ts';

const dir = join(REPO_ROOT, 'tests/contracts');
if (import.meta.main && existsSync(join(dir, 'package.json'))) {
  const r = spawnSync(
    'pnpm',
    [
      'install',
      '--dir',
      dir,
      '--ignore-workspace',
      '--frozen-lockfile',
      '--ignore-scripts',
      '--reporter=silent',
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) console.error('qa-deps: installing tests/contracts dependencies failed');
  process.exitCode = r.status ?? 1;
}
