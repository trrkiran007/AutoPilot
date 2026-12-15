// `pnpm contracts:drift [--input <file>] [--dir <dir>]` (spec §2.1, AC-38 to AC-43, AC-51). Runs
// contracts:generate twice, into two temporary directories, and byte-compares them with each other (so a
// generator that embeds anything run-specific fails) and with the committed generated directory (so a hand edit,
// a forged manifest, a missing, extra or untracked file, or stale output fails). Exit 0 identical; 1 otherwise.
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
    for (const d of diffs) log.push(`FAIL ${d}`);
    log.push(
      diffs.length
        ? `contracts:drift: FAILED (${diffs.length})`
        : 'contracts:drift: OK (two runs identical, and identical to the committed directory)',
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
