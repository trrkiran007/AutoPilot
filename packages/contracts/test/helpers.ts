// Test helpers. Every mutation test works on a scratch copy in the OS temp directory: the contract and, so they
// can be mutated too, its configuration files. The working tree is never modified.
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import {
  CONFIG_DEFAULTS,
  DEFAULT_CONTRACT,
  getPtr,
  isObj,
  type Obj,
} from '../scripts/lib/common.ts';
import { lint, type LintResult } from '../scripts/lint.ts';

export const TODAY = '2026-12-15';

export interface Scratch {
  dir: string;
  input: string;
  doc: Obj;
  /** Writes `doc` (or a replacement) to the scratch contract. */
  save(next?: unknown): void;
  readYaml(name: string): Obj;
  writeYaml(name: string, v: unknown): void;
  readJson(name: string): Obj;
  writeJson(name: string, v: unknown): void;
  lint(...extra: string[]): LintResult;
}

/**
 * Marks the register's pending entries (L-1, L-2: not approved by the owner, 2026-12-15) as approved IN THE SCRATCH
 * COPY ONLY, so a test of some other validator starts from a clean gate. This is a test fixture, not an approval:
 * the committed register is untouched, and `scratch({ committedRegister: true })` tests the real, red state.
 */
export const FIXTURE_APPROVAL = {
  approved_by: 'SYNTHETIC test fixture: not an owner approval',
  approved_on: '2026-12-15',
};

export function scratch(opts: { committedRegister?: boolean } = {}): Scratch {
  const dir = mkdtempSync(join(tmpdir(), 'bp-contracts-test-'));
  const input = join(dir, 'openapi.yaml');
  cpSync(DEFAULT_CONTRACT, input);
  for (const [name, path] of Object.entries(CONFIG_DEFAULTS)) cpSync(path, join(dir, name));
  if (!opts.committedRegister) {
    const regPath = join(dir, 'unsupported-constructs.yaml');
    const reg = YAML.parse(readFileSync(regPath, 'utf8')) as Obj;
    for (const e of (reg.not_validated_locations as Obj[] | undefined) ?? [])
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.approved_on))) Object.assign(e, FIXTURE_APPROVAL);
    writeFileSync(regPath, YAML.stringify(reg));
  }
  const s: Scratch = {
    dir,
    input,
    doc: YAML.parse(readFileSync(input, 'utf8')) as Obj,
    save(next) {
      writeFileSync(input, YAML.stringify(next ?? s.doc, { aliasDuplicateObjects: false }));
    },
    readYaml: (name) => YAML.parse(readFileSync(join(dir, name), 'utf8')) as Obj,
    writeYaml: (name, v) => writeFileSync(join(dir, name), YAML.stringify(v)),
    readJson: (name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Obj,
    writeJson: (name, v) => writeFileSync(join(dir, name), JSON.stringify(v, null, 2)),
    lint: (...extra) => lint(['--input', input, '--base', 'HEAD', '--today', TODAY, ...extra]),
  };
  return s;
}

/** A mutable node of the scratch document. */
export function node(doc: unknown, ptr: string): Obj {
  const n = getPtr(doc, ptr);
  if (!isObj(n)) throw new Error(`no object at ${ptr}`);
  return n;
}

export const checks = (r: LintResult): string[] => r.findings.map((f) => `${f.check} ${f.where}`);
