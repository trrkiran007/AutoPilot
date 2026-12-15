// Appendix C of the contract pipeline spec, checked statically against redocly.yaml (bp-reviewer S-3, round 4).
// The Redocly gate reports a severity only for a rule that finds something, so a rule set to `off` or `warn` on a
// clean contract would otherwise pass unnoticed. Appendix C is the source: every row's "Ours" severity must be the
// severity redocly.yaml gives that rule, and redocly.yaml may not configure a rule Appendix C does not list.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { REPO_ROOT, isObj, type Finding } from './common.ts';

export const SPEC_PATH = join(REPO_ROOT, 'docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md');
export const CHECK = 'redocly-config-severity';

/**
 * Appendix C's rows: rule name to the severity in its "Ours" column. `tableRows` counts every row of the table
 * (header and separator excluded), parsed or not, so a row the pattern cannot read is detected, not skipped.
 */
export function appendixCTable(specText: string): { rows: Map<string, string>; tableRows: number } {
  const start = specText.indexOf('\n## Appendix C.');
  if (start < 0) throw new Error('the spec has no "## Appendix C." section');
  const end = specText.indexOf('\n## ', start + 1);
  const rows = new Map<string, string>();
  let tableRows = 0;
  for (const line of specText.slice(start, end < 0 ? undefined : end).split('\n')) {
    if (!line.startsWith('|') || /^\|\s*Rule\s*\|/.test(line) || /^\|[\s|:-]+\|?\s*$/.test(line))
      continue;
    tableRows++;
    const m = /^\| `([^`]+)`[^|]*\|[^|]*\| \*\*(error|warn|off)\*\* \|/.exec(line);
    if (m) rows.set(m[1]!, m[2]!);
  }
  return { rows, tableRows };
}

/** Appendix C's parsed rows (see appendixCTable). */
export function appendixC(specText: string): Map<string, string> {
  return appendixCTable(specText).rows;
}

/** The severity redocly.yaml gives a rule (a string, or an object with `severity`). */
function severityOf(v: unknown): string {
  if (typeof v === 'string') return v;
  if (isObj(v) && typeof v.severity === 'string') return v.severity;
  return 'error'; // Redocly's default for a configurable rule without one
}

export function appendixCChecks(redoclyYamlPath: string, specPath = SPEC_PATH): Finding[] {
  const out: Finding[] = [];
  const { rows, tableRows } = appendixCTable(readFileSync(specPath, 'utf8'));
  if (rows.size === 0)
    return [{ check: CHECK, where: specPath, message: 'Appendix C lists no rules' }];
  // Fail closed (bp-reviewer round 5, NIT 2): a row that cannot be read (or a duplicate) would otherwise drop its
  // rule from the check, and with the rule also deleted from redocly.yaml, `extends: recommended` would decide.
  if (rows.size !== tableRows)
    out.push({
      check: CHECK,
      where: `${specPath} Appendix C`,
      message: `the table has ${tableRows} rows but ${rows.size} could be read as \`rule\` | default | **severity**; fix the table so every rule is checked`,
    });
  const cfg = YAML.parse(readFileSync(redoclyYamlPath, 'utf8')) as unknown;
  const rules = isObj(cfg) && isObj(cfg.rules) ? cfg.rules : {};
  for (const [rule, want] of rows) {
    const got = rule in rules ? severityOf(rules[rule]) : 'missing';
    if (got !== want)
      out.push({
        check: CHECK,
        where: `redocly.yaml rules.${rule}`,
        message: `is ${got}; Appendix C requires ${want}`,
      });
  }
  for (const rule of Object.keys(rules))
    if (!rows.has(rule))
      out.push({
        check: CHECK,
        where: `redocly.yaml rules.${rule}`,
        message: 'is not listed in Appendix C; a rule change is a D-11 change to Appendix C first',
      });
  return out;
}
