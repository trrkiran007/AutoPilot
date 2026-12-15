// `pnpm contracts:lint [--input <file>] [--base <git-ref>] [--today <YYYY-MM-DD>]` (spec §2.1): THE LINT GATE.
//   1. redocly-gate: @redocly/cli 2.91.0, strict redocly.yaml, with .redocly.lint-ignore.yaml.
//   2. lint-baseline.ts, every step mandatory: baseline and exception register (AC-60, AC-61), stale suppressions
//      (AC-67, from a second Redocly run without the ignore file), generation discipline (AC-64(4)), the D-4
//      structural validators (AC-54, AC-65 a-d), copy drift (AC-68) and unsupported constructs part 1 (AC-69).
// Exit 0 clean; 1 on any finding (each printed as `FAIL [<check>] <where>: <message>`) or a usage error.
//
// Configuration files are read from the directory of --input when present there, else from their default place.
// The baseline-shrink check compares with lint-baseline.json at `git merge-base HEAD <base>` (default base
// origin/main). If that cannot be resolved (for example a shallow clone), it compares with HEAD and says so.
// `--today` exists for tests of exception expiry; otherwise today's UTC date is used (the only clock read).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { appendixCChecks } from './lib/appendix-c.ts';
import {
  UsageError,
  configPath,
  fmtFinding,
  parseArgs,
  REPO_ROOT,
  type Finding,
} from './lib/common.ts';
import { runRedoclyLint } from './lib/redocly.ts';
import {
  baselineAtRef,
  baselineChecks,
  generationDisciplineChecks,
  structuralChecks,
} from './lint-baseline.ts';

export interface LintResult {
  ok: boolean;
  findings: Finding[];
  notes: string[];
}

function resolveBase(base: string | undefined, notes: string[]): string | null {
  const ref = base ?? 'origin/main';
  try {
    const mb = execFileSync('git', ['-C', REPO_ROOT, 'merge-base', 'HEAD', ref], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    notes.push(
      `baseline-shrink-only: compared with lint-baseline.json at merge-base(HEAD, ${ref}) = ${mb.slice(0, 12)}`,
    );
    return mb;
  } catch {
    if (base !== undefined) return null;
    notes.push(
      `baseline-shrink-only: merge-base(HEAD, ${ref}) is not available (shallow clone or no such ref); compared with HEAD instead, which does not see baseline growth committed on this branch. CI must fetch full history.`,
    );
    return 'HEAD';
  }
}

export function lint(argv: string[]): LintResult {
  const args = parseArgs(argv, ['input', 'base', 'today']);
  const findings: Finding[] = [];
  const notes: string[] = [];
  let doc: unknown;
  try {
    doc = YAML.parse(readFileSync(args.input, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      findings: [
        { check: 'contract-parse', where: args.input, message: String(err).slice(0, 500) },
      ],
      notes,
    };
  }

  // 1. The Redocly gate, with the reviewed suppressions.
  const gate = runRedoclyLint(args.input, { withIgnoreFile: true });
  if (gate.error) findings.push({ check: 'redocly-gate', where: args.input, message: gate.error });
  for (const p of gate.problems) {
    findings.push({ check: `redocly-gate:${p.rule}`, where: p.pointer, message: p.message });
    // Appendix C: every rule that runs is an `error` in redocly.yaml. A finding at another severity means the source
    // configuration and this gate disagree (a plain `redocly lint` would pass it), so the configuration is fixed.
    if (p.severity !== 'error')
      findings.push({
        check: 'redocly-config-severity',
        where: `redocly.yaml rules.${p.rule}`,
        message: `runs at severity ${p.severity}; Appendix C requires every rule that runs to be error`,
      });
  }
  // Appendix C, statically: a rule turned off or down to warn finds nothing to report on a clean contract, so the
  // per-finding check above cannot see it (bp-reviewer S-3).
  const reported = new Set(
    findings.filter((f) => f.check === 'redocly-config-severity').map((f) => f.where),
  );
  for (const f of appendixCChecks(configPath(args.input, 'redocly.yaml')))
    if (!reported.has(f.where)) findings.push(f);
  if (!gate.error && gate.status !== 0 && gate.problems.length === 0)
    findings.push({
      check: 'redocly-gate',
      where: args.input,
      message: `Redocly CLI exited ${gate.status}`,
    });

  // 2. Everything else, each mandatory.
  const all = runRedoclyLint(args.input, { withIgnoreFile: false });
  if (all.error)
    findings.push({ check: 'stale-suppression', where: args.input, message: all.error });
  const baseRef = resolveBase(args.base, notes);
  const baseBaseline = baseRef ? baselineAtRef(baseRef) : null;
  if (!baseBaseline)
    findings.push({
      check: 'baseline-shrink-only',
      where: `git ${baseRef ?? args.base ?? ''}`,
      message: 'cannot read lint-baseline.json at the merge base; the shrink-only check cannot run',
    });
  const today = args.today ?? new Date().toISOString().slice(0, 10);
  findings.push(
    ...baselineChecks({ input: args.input, doc, allProblems: all.problems, baseBaseline, today }),
    ...generationDisciplineChecks(args.input),
    ...structuralChecks(args.input, doc),
  );
  return { ok: findings.length === 0, findings, notes };
}

if (import.meta.main) {
  try {
    const r = lint(process.argv.slice(2));
    for (const n of r.notes) console.log(`note: ${n}`);
    for (const f of r.findings) console.log(fmtFinding(f));
    console.log(
      r.ok ? 'contracts:lint: OK' : `contracts:lint: FAILED (${r.findings.length} findings)`,
    );
    process.exitCode = r.ok ? 0 : 1;
  } catch (err) {
    console.error(err instanceof UsageError ? `usage: ${err.message}` : err);
    process.exitCode = 1;
  }
}
