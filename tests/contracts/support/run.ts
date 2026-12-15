import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTRACTS_DIR, REPO } from './repo';
import YAML from 'yaml';
import { readFileSync } from 'node:fs';

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  out: string;
  timedOut: boolean;
}

export function sh(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string | undefined>; timeout?: number } = {},
): RunResult {
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd ?? REPO,
    env: { ...process.env, ...opts.env } as NodeJS.ProcessEnv,
    encoding: 'utf8',
    timeout: opts.timeout ?? 280_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  const stdout = r.stdout ?? '';
  const stderr = r.stderr ?? '';
  return {
    status: r.status,
    stdout,
    stderr,
    out: `${stdout}\n${stderr}`,
    timedOut: r.error !== undefined && (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT',
  };
}

export function pnpm(args: string[], opts: Parameters<typeof sh>[2] = {}): RunResult {
  return sh('pnpm', args, opts);
}

/** True when pnpm reports the script itself is absent (the pipeline is not built yet), not a real failure. */
export function commandIsMissing(r: RunResult): boolean {
  return /ERR_PNPM_NO_SCRIPT|ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL|Command "[^"]+" not found|Missing script|Cannot find module .[^ ]*\/scripts\/|None of the selected packages has a/i.test(
    r.out,
  );
}

/**
 * Guard for negative tests: a non-zero exit only counts when the command exists. Otherwise "missing command"
 * would pass every "must fail" test for the wrong reason.
 */
export function expectGenuineFailure(r: RunResult, label: string): void {
  if (commandIsMissing(r)) {
    throw new Error(
      `${label}: the command does not exist yet (missing script), so it cannot genuinely fail.\n${r.out.slice(0, 400)}`,
    );
  }
  if (r.timedOut) throw new Error(`${label}: timed out`);
  if (r.status === 0)
    throw new Error(`${label}: expected a non-zero exit, got 0.\n${r.out.slice(0, 600)}`);
}

export function expectSuccess(r: RunResult, label: string): void {
  if (r.status !== 0) {
    throw new Error(
      `${label}: expected exit 0, got ${r.status}${commandIsMissing(r) ? ' (MISSING SCRIPT)' : ''}.\n${r.out.slice(0, 1200)}`,
    );
  }
}

export function makeTmp(prefix = 'bp-qa1-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function rmTmp(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export interface Scratch {
  dir: string;
  input: string;
  out: string;
  cleanup(): void;
}

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Mutation scratch (spec §0, §4): copies the contract directory (contract, redocly configs, ignore file, baseline
 * and exceptions register, all together, so the configuration sits next to `--input`) into a temp dir and applies
 * `edit` to the parsed contract. The working tree is never touched.
 * ASSUMPTION A-1: lint finds `redocly.yaml`, `.redocly.lint-ignore.yaml`, `lint-baseline.json` and
 * `lint-exceptions.yaml` next to `--input`. Spec §2.1 names those files but not how `--input` locates them.
 */
export function scratchContract(
  edit?: (doc: Json) => void,
  files?: { edit?: (dir: string) => void },
): Scratch {
  const dir = makeTmp();
  const cdir = join(dir, 'contracts');
  mkdirSync(cdir);
  for (const name of readdirSync(CONTRACTS_DIR)) {
    if (name === '.gitkeep') continue;
    cpSync(join(CONTRACTS_DIR, name), join(cdir, name), { recursive: true });
  }
  const input = join(cdir, 'openapi.yaml');
  if (edit) {
    const doc = YAML.parse(readFileSync(input, 'utf8'));
    edit(doc);
    writeFileSync(input, YAML.stringify(doc, { lineWidth: 0 }));
  }
  files?.edit?.(cdir);
  const out = join(dir, 'out');
  return { dir, input, out, cleanup: () => rmTmp(dir) };
}

export function lintScratch(s: Scratch): RunResult {
  return pnpm(['contracts:lint', '--input', s.input]);
}

export function generateTo(
  out: string,
  input?: string,
  env?: Record<string, string | undefined>,
  cwd?: string,
): RunResult {
  const args = ['contracts:generate', '--out', out];
  if (input) args.push('--input', input);
  return pnpm(args, { env, cwd });
}

export function dirIsEmptyOrAbsent(dir: string): boolean {
  return !existsSync(dir) || readdirSync(dir).length === 0;
}

export { CONTRACTS_DIR };

/** Async variant, so mutation cases can run concurrently (each in its own scratch directory). */
export function shA(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string | undefined>; timeout?: number } = {},
): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd ?? REPO,
      env: { ...process.env, ...opts.env } as NodeJS.ProcessEnv,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, opts.timeout ?? 280_000);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, out: `${stdout}\n${stderr}`, timedOut });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ status: null, stdout, stderr: String(e), out: String(e), timedOut });
    });
  });
}
export const pnpmA = (args: string[], opts: Parameters<typeof shA>[2] = {}) =>
  shA('pnpm', args, opts);
export const lintScratchA = (s: Scratch) => pnpmA(['contracts:lint', '--input', s.input]);
