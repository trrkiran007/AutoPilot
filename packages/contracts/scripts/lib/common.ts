// Shared helpers for the contract pipeline scripts (ARC-001 B1). Node 24 runs these files directly (type
// stripping), so they use erasable TypeScript syntax only.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export type Obj = Record<string, unknown>;

export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const REPO_ROOT = resolve(PACKAGE_ROOT, '..', '..');
export const CONTRACTS_DIR = join(REPO_ROOT, 'docs', '03-build-pack', 'contracts');
export const DEFAULT_CONTRACT = join(CONTRACTS_DIR, 'openapi.yaml');
export const DEFAULT_GENERATED_DIR = join(PACKAGE_ROOT, 'src', 'generated');
/** Repo-relative path of the contract, as it appears in the banner and the manifest. */
export const CONTRACT_REPO_PATH = 'docs/03-build-pack/contracts/openapi.yaml';

/**
 * Configuration files the pipeline reads. Each is taken from the directory of `--input` when a file of that name
 * exists there (so a scratch copy can carry its own mutated configuration), and otherwise from its default place.
 */
export const CONFIG_DEFAULTS = {
  'redocly.yaml': join(CONTRACTS_DIR, 'redocly.yaml'),
  '.redocly.lint-ignore.yaml': join(CONTRACTS_DIR, '.redocly.lint-ignore.yaml'),
  'lint-baseline.json': join(CONTRACTS_DIR, 'lint-baseline.json'),
  'lint-exceptions.yaml': join(CONTRACTS_DIR, 'lint-exceptions.yaml'),
  'redocly.generate.yaml': join(CONTRACTS_DIR, 'redocly.generate.yaml'),
  'unsupported-constructs.yaml': join(PACKAGE_ROOT, 'unsupported-constructs.yaml'),
} as const;
export type ConfigName = keyof typeof CONFIG_DEFAULTS;

export function configPath(input: string, name: ConfigName): string {
  const local = join(dirname(input), name);
  return existsSync(local) ? local : CONFIG_DEFAULTS[name];
}

export const isObj = (v: unknown): v is Obj =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

export const esc = (s: string): string => s.replace(/~/g, '~0').replace(/\//g, '~1');
export const unesc = (s: string): string => s.replace(/~1/g, '/').replace(/~0/g, '~');

/** Resolves a local JSON pointer (`#/a/b`) in a document; undefined if any segment is missing. */
export function getPtr(doc: unknown, ptr: string): unknown {
  if (ptr === '#' || ptr === '#/') return doc;
  if (!ptr.startsWith('#/')) return undefined;
  let cur: unknown = doc;
  for (const raw of ptr.slice(2).split('/')) {
    const seg = unesc(raw);
    if (Array.isArray(cur)) cur = cur[Number(seg)];
    else if (isObj(cur)) cur = Object.hasOwn(cur, seg) ? cur[seg] : undefined;
    else return undefined;
  }
  return cur;
}

export const sha256 = (data: string | Buffer): string =>
  createHash('sha256').update(data).digest('hex');

/** JSON with object keys sorted at every level: a stable fingerprint of a parsed value. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isObj(v))
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v);
}

export function readYaml(path: string): unknown {
  return YAML.parse(readFileSync(path, 'utf8'));
}

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export interface Args {
  input: string;
  out?: string;
  dir?: string;
  base?: string;
  today?: string;
}

/** Parses `--name value` pairs. Relative paths are resolved against the current working directory. */
export function parseArgs(argv: string[], allowed: readonly string[]): Args {
  const raw: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (!m || !allowed.includes(m[1] ?? '')) throw new UsageError(`unknown argument: ${a}`);
    const key = m[1] ?? '';
    const value = m[2] ?? argv[++i];
    if (value === undefined || value === '') throw new UsageError(`--${key} needs a value`);
    raw[key] = value;
  }
  const abs = (p: string | undefined): string | undefined =>
    p === undefined ? undefined : isAbsolute(p) ? p : resolve(process.cwd(), p);
  const args: Args = { input: abs(raw.input) ?? DEFAULT_CONTRACT };
  if (raw.out !== undefined) args.out = abs(raw.out) ?? '';
  if (raw.dir !== undefined) args.dir = abs(raw.dir) ?? '';
  if (raw.base !== undefined) args.base = raw.base;
  if (raw.today !== undefined) args.today = raw.today;
  return args;
}

export class UsageError extends Error {}

/** One failed check: the validator's name, the place (a JSON pointer or a file) and what is wrong. */
export interface Finding {
  check: string;
  where: string;
  message: string;
}

export const fmtFinding = (f: Finding): string =>
  `FAIL [${f.check}] ${f.where.split(`${REPO_ROOT}/`).join('')}: ${f.message.split(`${REPO_ROOT}/`).join('')}`;

/** The pinned version of an installed package, read from its own package.json. */
export function installedVersion(pkg: string): string {
  const meta: unknown = JSON.parse(
    readFileSync(join(PACKAGE_ROOT, 'node_modules', pkg, 'package.json'), 'utf8'),
  );
  return isObj(meta) && typeof meta.version === 'string' ? meta.version : 'unknown';
}

export function binOf(pkg: string, name: string): string {
  const dir = join(PACKAGE_ROOT, 'node_modules', pkg);
  const meta: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const bin = isObj(meta) ? meta.bin : undefined;
  const rel = typeof bin === 'string' ? bin : isObj(bin) ? bin[name] : undefined;
  if (typeof rel !== 'string') throw new Error(`${pkg} has no bin ${name}`);
  return join(dir, rel);
}

/**
 * OpenAPI / JSON Schema mappings whose keys are names, not keywords: a property called `description`, a media type,
 * a status code or a header name is part of the contract, so annotation keys are not removed directly inside these (lint-baseline.ts),
 * and an entry is scanned for `$ref`s whatever its name, `x-*` and `default` included (unsupported.ts).
 */
export const NAME_MAPS: ReadonlySet<string> = new Set([
  'properties',
  'patternProperties',
  '$defs',
  'definitions',
  'dependentSchemas',
  'dependentRequired',
  'content',
  'encoding',
  'headers',
  'responses',
  'links',
  'callbacks',
  'variables',
  'scopes',
  'mapping',
  'schemas',
  'parameters',
  'requestBodies',
  'securitySchemes',
  'pathItems',
]);
