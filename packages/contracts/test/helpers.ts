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

/**
 * Re-confirms every review trigger that fires on the scratch copy, as the owner's PR would, by recording the
 * fingerprint lint prints. Fails if any other finding is present. Returns the ids re-confirmed, sorted.
 */
export function reconfirm(s: Scratch): string[] {
  const findings = s.lint().findings;
  const other = findings.filter((f) => f.check !== 'exception-review-trigger');
  if (other.length > 0)
    throw new Error(`findings other than review triggers: ${JSON.stringify(other)}`);
  const ex = s.readYaml('lint-exceptions.yaml');
  const ids: string[] = [];
  for (const f of findings) {
    const id = /fired for (E-\d)/.exec(f.message)?.[1];
    const fp = /reviewed_sha256 to ([0-9a-f]{64})/.exec(f.message)?.[1];
    const e = (ex.exceptions as Obj[]).find((x) => x.id === id);
    if (!id || !fp || !e)
      throw new Error(`not a review trigger that can be re-confirmed: ${f.message}`);
    e.reviewed_sha256 = fp;
    ids.push(id);
  }
  s.writeYaml('lint-exceptions.yaml', ex);
  return ids.sort();
}

/** The reviewer's round-5 repros, each applied to a fresh scratch copy of the committed contract. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a scratch OpenAPI document, mutated freely
export const ROUND5: Record<string, (d: Record<string, any>) => void> = {
  callback: (d) => {
    d.paths['/health'].get.callbacks = {
      zcb: {
        '{$request.query.url}': {
          post: {
            operationId: 'zCallback',
            summary: 'SYNTHETIC',
            requestBody: {
              content: { 'text/plain': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            responses: { '200': { description: 'SYNTHETIC' } },
          },
        },
      },
    };
  },
  webhook: (d) => {
    d.webhooks = {
      evt: {
        post: {
          operationId: 'zWebhook',
          summary: 'SYNTHETIC',
          requestBody: {
            content: { 'text/plain': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          responses: { '200': { description: 'SYNTHETIC' } },
        },
      },
    };
  },
  pathItem: (d) => {
    d.components.pathItems = {
      PI: {
        post: {
          operationId: 'zPathItem',
          summary: 'SYNTHETIC',
          tags: ['Health'],
          requestBody: {
            content: { 'text/plain': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          responses: {
            '200': { description: 'SYNTHETIC' },
            default: { $ref: '#/components/responses/Error' },
          },
        },
      },
    };
    d.paths['/zpi'] = { $ref: '#/components/pathItems/PI' };
  },
  extensionBody: (d) => {
    d['x-bodies'] = {
      B: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    };
    d.paths['/auth/otp/start'].post.requestBody = { $ref: '#/x-bodies/B' };
  },
  headerBorrow: (d) => {
    d.components.headers.HH = {
      description: 'SYNTHETIC',
      schema: { type: 'string', format: 'ipv4', maxLength: 15 },
    };
    d.paths['/health'].get.parameters = [
      { name: 'X-H', in: 'header', schema: { $ref: '#/components/headers/HH/schema' } },
    ];
  },
};
