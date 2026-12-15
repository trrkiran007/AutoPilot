// `pnpm contracts:drift [--input <file>] [--dir <dir>]` (spec §2.1, AC-38 to AC-43, AC-51). Runs
// contracts:generate twice, into two temporary directories, and byte-compares them with each other (so a
// generator that embeds anything run-specific fails) and with the committed generated directory (so a hand edit,
// a forged manifest, a missing or extra file, or stale output fails). When the directory is in a git work tree,
// `git status --porcelain` on it must show no untracked or ignored file (AC-43): a generated file that git does
// not track fails. Uncommitted edits to tracked files are left to the byte comparison, which already fails on any
// that differ from regeneration (so a contract change plus contracts:generate passes before commit, AC-40).
// Exit 0 identical and tracked; 1 otherwise.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_GENERATED_DIR, UsageError, parseArgs } from './lib/common.ts';
import { generate } from './generate.ts';

/** Differences between two directories: names, file modes and bytes. */
export function compareDirs(a: string, b: string, labelA: string, labelB: string): string[] {
  const list = (d: string): string[] => (existsSync(d) ? readdirSync(d).sort() : []);
  const la = list(a);
  const lb = list(b);
  const diffs: string[] = [];
  for (const f of la) if (!lb.includes(f)) diffs.push(`${f}: in ${labelA}, not in ${labelB}`);
  for (const f of lb) if (!la.includes(f)) diffs.push(`${f}: in ${labelB}, not in ${labelA}`);
  for (const f of la.filter((x) => lb.includes(x))) {
    const pa = join(a, f);
    const pb = join(b, f);
    if ((statSync(pa).mode & 0o111) !== (statSync(pb).mode & 0o111))
      diffs.push(`${f}: executable bit differs between ${labelA} and ${labelB}`);
    if (!readFileSync(pa).equals(readFileSync(pb)))
      diffs.push(`${f}: bytes differ between ${labelA} and ${labelB}`);
  }
  return diffs;
}

/**
 * AC-43: generated files git does not track (`git status --porcelain` codes `??` untracked, `!!` ignored). Returns
 * null when the directory is not in a git work tree (a scratch copy), so there is nothing to compare with.
 */
export function gitStatus(dir: string): string[] | null {
  if (!existsSync(dir)) return null;
  const inside = spawnSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], {
    encoding: 'utf8',
  });
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') return null;
  const r = spawnSync(
    'git',
    ['-C', dir, 'status', '--porcelain', '--untracked-files=all', '--ignored=matching', '--', '.'],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) return [`git status failed: ${r.stderr.trim()}`];
  return r.stdout
    .split('\n')
    .filter((l) => l.startsWith('?? ') || l.startsWith('!! '))
    .map((l) => {
      const what = l.startsWith('??') ? 'untracked' : 'ignored by git';
      return `${l.slice(3)}: ${what} (not committed); commit the generated directory as contracts:generate writes it`;
    });
}

export async function drift(argv: string[]): Promise<{ code: number; log: string[] }> {
  const args = parseArgs(argv, ['input', 'dir', 'base']);
  const committed = args.dir ?? DEFAULT_GENERATED_DIR;
  const work = mkdtempSync(join(tmpdir(), 'bp-contracts-drift-'));
  const log: string[] = [];
  try {
    const extra = ['--input', args.input, ...(args.base ? ['--base', args.base] : [])];
    for (const run of ['run1', 'run2']) {
      const r = await generate([...extra, '--out', join(work, run)]);
      log.push(...r.log.map((l) => `${run}: ${l}`));
      if (r.code !== 0) {
        log.push(`contracts:drift: generation ${run} failed (exit ${r.code})`);
        return { code: 1, log };
      }
    }
    const diffs = [
      ...compareDirs(join(work, 'run1'), join(work, 'run2'), 'run 1', 'run 2'),
      ...compareDirs(
        join(work, 'run1'),
        committed,
        'the regenerated output',
        'the committed directory',
      ),
    ];
    const git = gitStatus(committed);
    if (git === null)
      log.push(
        `note: ${committed} is not in a git work tree; the git status check (AC-43) is skipped`,
      );
    else diffs.push(...git);
    for (const d of diffs) log.push(`FAIL ${d}`);
    log.push(
      diffs.length
        ? `contracts:drift: FAILED (${diffs.length})`
        : 'contracts:drift: OK (two runs identical, identical to the generated directory in the working tree, which has no untracked or git-ignored files)',
    );
    return { code: diffs.length ? 1 : 0, log };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const r = await drift(process.argv.slice(2));
    for (const l of r.log) console.log(l);
    process.exitCode = r.code;
  } catch (err) {
    console.error(err instanceof UsageError ? `usage: ${err.message}` : err);
    process.exitCode = 1;
  }
}
