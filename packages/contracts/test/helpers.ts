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
 * A scratch copy of the committed contract and every committed config file, the unsupported-construct register
 * included, byte for byte. No test fixture approves anything: L-1 and L-2 are the owner's approvals of 2026-12-15.
 */
export function scratch(): Scratch {
  const dir = mkdtempSync(join(tmpdir(), 'bp-contracts-test-'));
  const input = join(dir, 'openapi.yaml');
  cpSync(DEFAULT_CONTRACT, input);
  for (const [name, path] of Object.entries(CONFIG_DEFAULTS)) cpSync(path, join(dir, name));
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
