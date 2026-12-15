// A scratch clone of the repo under test, for mutation tests that must run root scripts (`contracts:drift`,
// `contracts:check`, `pnpm typecheck`) against a modified generated directory or contract without touching the
// working tree (spec §0, §4). The clone is made from the committed state (git clone), then installed offline from
// the pnpm store, so it also acts as a mini fresh-checkout.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { REPO } from './repo';
import { makeTmp, sh, pnpm } from './run';

export interface ScratchRepo {
  dir: string;
  gen: string;
  contract: string;
  cleanup(): void;
}
let cached: ScratchRepo | undefined;

export function getScratchRepo(): ScratchRepo {
  if (cached) return cached;
  const base = makeTmp('bp-qa1-repo-');
  const dir = join(base, 'repo');
  const clone = sh('git', ['clone', '--quiet', '--no-hardlinks', REPO, dir], { timeout: 120_000 });
  if (clone.status !== 0) throw new Error(`scratch clone failed: ${clone.out.slice(0, 400)}`);
  sh('git', ['config', 'user.email', 'qa@example.test'], { cwd: dir });
  sh('git', ['config', 'user.name', 'SYNTHETIC QA'], { cwd: dir });
  const inst = pnpm(['install', '--frozen-lockfile', '--prefer-offline'], {
    cwd: dir,
    timeout: 280_000,
  });
  if (inst.status !== 0) throw new Error(`scratch install failed: ${inst.out.slice(0, 600)}`);
  cached = {
    dir,
    gen: join(dir, 'packages/contracts/src/generated'),
    contract: join(dir, 'docs/03-build-pack/contracts/openapi.yaml'),
    cleanup: () => {
      sh('rm', ['-rf', base]);
    },
  };
  return cached;
}

/** Put the scratch clone back to its committed state (generated directory, contract and package files). */
export function resetScratch(s: ScratchRepo): void {
  sh('git', ['checkout', '--quiet', '--', '.'], { cwd: s.dir });
  sh('git', ['reset', '--quiet'], { cwd: s.dir });
  sh(
    'git',
    [
      'clean',
      '-fdq',
      '--',
      'packages/contracts/src/generated',
      'docs/03-build-pack/contracts',
      'apps/api/src',
      'apps/web/src',
    ],
    { cwd: s.dir },
  );
}

export const sha256 = (buf: string | Buffer): string =>
  createHash('sha256').update(buf).digest('hex');

export function editFile(
  file: string,
  fn: (text: string) => string,
): { before: string; after: string } {
  if (!existsSync(file))
    throw new Error(`MISSING OUTPUT: ${file} does not exist in the scratch clone`);
  const before = readFileSync(file, 'utf8');
  const after = fn(before);
  if (after === before)
    throw new Error(
      `MISSING PRECONDITION: the text this mutation targets is not present in ${file} (the implementation has not put it there yet)`,
    );
  writeFileSync(file, after);
  return { before, after };
}
