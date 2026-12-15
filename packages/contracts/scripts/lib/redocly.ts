// The Redocly CLI lint gate (spec §2.3.1 step 1): @redocly/cli 2.91.0 with the strict redocly.yaml, run in a
// scratch directory holding a copy of the contract (named openapi.yaml, the key the ignore file uses), the strict
// configuration and, for the gate, the ignore file. Telemetry and update checks are off; no network is needed.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { binOf, configPath, isObj } from './common.ts';

export interface Problem {
  rule: string;
  pointer: string;
  message: string;
  /** Redocly's severity for the rule as configured (`error` or `warn`). */
  severity: string;
}

export interface RedoclyRun {
  status: number | null;
  problems: Problem[];
  /** Set when the CLI's output could not be read as its JSON report. */
  error?: string;
}

export function runRedoclyLint(input: string, opts: { withIgnoreFile: boolean }): RedoclyRun {
  const work = mkdtempSync(join(tmpdir(), 'bp-contracts-lint-'));
  try {
    copyFileSync(input, join(work, 'openapi.yaml'));
    copyFileSync(configPath(input, 'redocly.yaml'), join(work, 'redocly.yaml'));
    if (opts.withIgnoreFile)
      copyFileSync(
        configPath(input, '.redocly.lint-ignore.yaml'),
        join(work, '.redocly.lint-ignore.yaml'),
      );
    const r = spawnSync(
      process.execPath,
      [
        binOf('@redocly/cli', 'redocly'),
        'lint',
        'openapi.yaml',
        '--config',
        'redocly.yaml',
        '--format',
        'json',
        '--max-problems',
        '1000000',
      ],
      {
        cwd: work,
        encoding: 'utf8',
        maxBuffer: 1 << 28,
        env: { ...process.env, REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' },
      },
    );
    let report: unknown;
    try {
      report = JSON.parse(r.stdout);
    } catch {
      return {
        status: r.status,
        problems: [],
        error: `Redocly CLI did not produce a JSON report (exit ${r.status}): ${(r.stderr || r.stdout).slice(0, 2000)}`,
      };
    }
    const problems: Problem[] = [];
    const list = isObj(report) && Array.isArray(report.problems) ? report.problems : [];
    for (const p of list) {
      if (!isObj(p)) continue;
      const loc = Array.isArray(p.location) && isObj(p.location[0]) ? p.location[0] : {};
      problems.push({
        rule: String(p.ruleId),
        pointer: typeof loc.pointer === 'string' ? loc.pointer : '#',
        message: String(p.message),
        severity: String(p.severity),
      });
    }
    return { status: r.status, problems };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
