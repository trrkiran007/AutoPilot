// The baseline, exception and structural checks of `contracts:lint` (spec §2.3.3, §2.3.4, AC-54, AC-60, AC-61,
// AC-64(4), AC-65, AC-67, AC-68, AC-69). Every check is mandatory: lint.ts runs all of them after the Redocly gate
// and fails if any reports a finding. None is a diagnostic or a report.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import YAML from 'yaml';
import {
  PACKAGE_ROOT,
  REPO_ROOT,
  canonicalJson,
  configPath,
  esc,
  getPtr,
  isObj,
  readYaml,
  sha256,
  type Finding,
  NAME_MAPS,
} from './lib/common.ts';
import { copyDriftValidator } from './lib/copy-drift.ts';
import { METHODS } from './lib/walker.ts';
import { d4Validators } from './lib/d4.ts';
import type { Problem } from './lib/redocly.ts';
import { readRegister, unsupportedStatic } from './lib/unsupported.ts';
import { orvalOptions } from '../orval.config.ts';

export const CHECKS = {
  ignoreShape: 'ignore-file-shape',
  registered: 'suppression-registered',
  agree: 'register-in-ignore-file',
  stale: 'stale-suppression',
  baseline: 'baseline-integrity',
  shrink: 'baseline-shrink-only',
  exception: 'exception-entry',
  trigger: 'exception-review-trigger',
  generateConfig: 'generate-config',
  generatorCalls: 'generator-invocation',
} as const;

const key = (rule: string, pointer: string): string => `${rule} ${pointer}`;
const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const days = (a: string, b: string): number =>
  (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000;

/**
 * Keys removed before fingerprinting a review scope (owner, E-2 vs AC-6, option (a), 2026-12-15): documentation
 * only, never behaviour. Exactly these five; everything else (parameters, request bodies, response codes and
 * schemas, security, operationId, validation keywords, `$ref`s, vendor extensions) stays in the fingerprint.
 */
export const ANNOTATION_KEYS: ReadonlySet<string> = new Set([
  'description',
  'summary',
  'example',
  'examples',
  'externalDocs',
]);

/** Keywords whose values are data, kept byte for byte (as are `x-` extensions). `example` is dropped whole. */
const OPAQUE_VALUES: ReadonlySet<string> = new Set(['default', 'const', 'enum']);

/**
 * The value with every annotation key removed at every depth, name maps and data values excepted. When `refs` is
 * given, every reference the normalised value makes is pushed onto it: each `$ref` in keyword position, and each
 * security scheme a `security` requirement names (as `#/components/securitySchemes/<name>`). References inside data
 * values (`default`, `const`, `enum`, `x-*`) are data, not references: kept in the value, never collected. Those inside
 * an annotation (`example`, `examples`...) are removed with it. A `$ref` key directly in a name map is an entry name.
 */
export function withoutAnnotations(v: unknown, nameMap = false, refs?: unknown[]): unknown {
  if (Array.isArray(v)) return v.map((x) => withoutAnnotations(x, false, refs));
  if (!isObj(v)) return v;
  if (refs && !nameMap) {
    if (Object.hasOwn(v, '$ref')) refs.push(v.$ref);
    refs.push(...securitySchemeRefs(v.security));
  }
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (!nameMap && ANNOTATION_KEYS.has(k)) continue;
    // Data values are opaque: a `description` key inside a `default`, `const` or `enum` value, or inside a vendor
    // extension, is data, and a change to it is a behavioural change (bp-reviewer S-2, round 4).
    if (!nameMap && (OPAQUE_VALUES.has(k) || k.startsWith('x-'))) {
      out[k] = x;
      continue;
    }
    // Inside a name map each value is a definition (schema, media type, response...), so its keys are keywords.
    out[k] = withoutAnnotations(x, !nameMap && NAME_MAPS.has(k), refs);
  }
  return out;
}

/** The security schemes a list of security requirements names, as pointers. */
function securitySchemeRefs(security: unknown): string[] {
  if (!Array.isArray(security)) return [];
  return security.flatMap((req) =>
    isObj(req) ? Object.keys(req).map((n) => `#/components/securitySchemes/${esc(n)}`) : [],
  );
}

const METHOD_SET: ReadonlySet<string> = new Set(METHODS);

/**
 * The implicit inputs of a scope pointer that is an operation (`#/paths/<p>/<method>`) or a whole path item
 * (`#/paths/<p>`): values outside the pointer that still decide the operation's behaviour. Always root `servers`.
 * For an operation, also its path item's `parameters` and `servers` (a whole path item already contains them).
 * Root `security` when the operation, or any operation of the path item, has no `security` of its own and so
 * inherits it. Any other pointer has none.
 */
export function implicitInputs(doc: unknown, ptr: string): string[] {
  const m = /^#\/paths\/([^/]+)(?:\/([^/]+))?$/.exec(ptr);
  if (!m) return [];
  const item = `#/paths/${m[1]}`;
  const method = m[2];
  if (method !== undefined && !METHOD_SET.has(method)) return [];
  const out = ['#/servers'];
  if (method !== undefined) out.push(`${item}/parameters`, `${item}/servers`);
  const ops =
    method !== undefined ? [getPtr(doc, ptr)] : METHODS.map((x) => getPtr(doc, `${item}/${x}`));
  if (ops.some((op) => isObj(op) && !Object.hasOwn(op, 'security'))) out.push('#/security');
  return out;
}

/** A review scope that cannot be fingerprinted: a reference that is external, malformed or does not resolve. */
export class ReviewScopeError extends Error {}

/**
 * The review closure of `scope`: the normalised value of each scope pointer (absent pointers as null); then of each
 * implicit input of an operation or path-item scope (`implicitInputs`; absent ones as null, so adding one fires),
 * sorted by pointer, the security schemes a root `security` names included; then of every local target all of those
 * reference, transitively (owner's hold on PR #15, 2026-12-15: "Transitive $ref
 * dependencies included in review fingerprints"). Targets are keyed by their pointer and sorted, each listed once,
 * so a cycle terminates and the order of discovery does not matter. A scope pointer that is also referenced is not
 * listed again. Fails closed: a reference that is not a string, not local (`#/...`), or that does not resolve throws
 * ReviewScopeError. The register's refDiscipline (unsupported-static) rejects non-local refs too; this check does
 * not depend on it.
 */
export function reviewClosure(
  doc: unknown,
  scope: string[],
): {
  scope: Array<[string, unknown]>;
  implicit: Array<[string, unknown]>;
  refs: Array<[string, unknown]>;
} {
  const seen = new Set(scope);
  const pending: Array<{ ref: unknown; from: string }> = [];
  const normalise = (value: unknown, from: string): unknown => {
    const found: unknown[] = [];
    const out = withoutAnnotations(value, false, found);
    for (const ref of found) pending.push({ ref, from });
    return out;
  };
  const scoped = scope.map((p): [string, unknown] => [p, normalise(getPtr(doc, p) ?? null, p)]);
  const implicitPtrs = [...new Set(scope.flatMap((p) => implicitInputs(doc, p)))]
    .filter((p) => !seen.has(p))
    .sort();
  const implicit = implicitPtrs.map((p): [string, unknown] => {
    seen.add(p);
    const value = getPtr(doc, p) ?? null;
    // Root security is a bare list of requirements, so name its schemes here (withoutAnnotations finds the
    // `security` keyword of an object).
    if (p === '#/security')
      for (const ref of securitySchemeRefs(value)) pending.push({ ref, from: p });
    return [p, normalise(value, p)];
  });
  const refs: Array<[string, unknown]> = [];
  while (pending.length > 0) {
    const { ref, from } = pending.pop()!;
    if (typeof ref !== 'string')
      throw new ReviewScopeError(
        `$ref ${JSON.stringify(ref)} is not a string (reached from ${from})`,
      );
    if (!ref.startsWith('#'))
      throw new ReviewScopeError(
        `$ref ${JSON.stringify(ref)} is not a local reference (reached from ${from}); only #/... refs can be fingerprinted`,
      );
    if (seen.has(ref)) continue;
    seen.add(ref);
    const target = getPtr(doc, ref);
    if (target === undefined)
      throw new ReviewScopeError(
        `$ref ${JSON.stringify(ref)} does not resolve (reached from ${from})`,
      );
    refs.push([ref, normalise(target, ref)]);
  }
  refs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return { scope: scoped, implicit, refs };
}

/**
 * sha256 over the review closure: one line `<pointer>=<canonical JSON>` per scope pointer, in scope order, then one
 * line `implicit <pointer>=<canonical JSON>` per implicit input, then one line `ref <pointer>=<canonical JSON>` per
 * referenced target, each sorted by pointer. Every value is normalised by
 * `withoutAnnotations`, so a description, summary, example, examples or externalDocs edit, in the scope or in a
 * referenced component or an implicit input, does not fire a review trigger; any behavioural change in any of
 * them does. A component scope that references nothing hashes exactly as before references were followed. Throws ReviewScopeError (fail closed).
 */
export function scopeFingerprint(doc: unknown, scope: string[]): string {
  const c = reviewClosure(doc, scope);
  return sha256(
    [
      ...c.scope.map(([p, v]) => `${p}=${canonicalJson(v)}`),
      ...c.implicit.map(([p, v]) => `implicit ${p}=${canonicalJson(v)}`),
      ...c.refs.map(([p, v]) => `ref ${p}=${canonicalJson(v)}`),
    ].join('\n'),
  );
}

interface Entry {
  rule: string;
  pointer: string;
}

export interface BaselineInputs {
  input: string;
  doc: unknown;
  /** Findings of Redocly with no ignore file (every finding the contract produces). */
  allProblems: Problem[];
  /** Baseline entries at the merge base, or null when the base could not be read (see lint.ts). */
  baseBaseline: Entry[] | null;
  today: string;
}

function readIgnoreFile(path: string, out: Finding[]): Entry[] {
  const raw: unknown = YAML.parse(readFileSync(path, 'utf8'));
  const entries: Entry[] = [];
  const fail = (message: string): void => {
    out.push({ check: CHECKS.ignoreShape, where: path, message });
  };
  if (!isObj(raw)) {
    fail('not a mapping');
    return entries;
  }
  for (const file of Object.keys(raw)) {
    if (file !== 'openapi.yaml') {
      fail(`unexpected top-level key ${JSON.stringify(file)}; only openapi.yaml may be suppressed`);
      continue;
    }
    const rules = raw[file];
    if (!isObj(rules)) {
      fail('openapi.yaml: is not a mapping of rule to pointers');
      continue;
    }
    for (const rule of Object.keys(rules)) {
      const ptrs = rules[rule];
      if (!Array.isArray(ptrs) || !ptrs.every(str)) {
        fail(`${rule}: is not a list of pointers`);
        continue;
      }
      for (const p of ptrs) entries.push({ rule, pointer: p });
    }
  }
  return entries;
}

function readBaseline(raw: unknown, where: string, out: Finding[]): Entry[] {
  const entries: Entry[] = [];
  if (!isObj(raw) || !Array.isArray(raw.entries)) {
    out.push({ check: CHECKS.baseline, where, message: 'needs an entries list' });
    return entries;
  }
  for (const e of raw.entries)
    if (isObj(e) && str(e.rule) && str(e.pointer))
      entries.push({ rule: e.rule, pointer: e.pointer });
    else
      out.push({ check: CHECKS.baseline, where, message: `malformed entry ${JSON.stringify(e)}` });
  return entries;
}

/** Reads lint-baseline.json as it is at a git ref, or null if git cannot provide it. */
export function baselineAtRef(ref: string): Entry[] | null {
  try {
    const text = execFileSync(
      'git',
      ['-C', REPO_ROOT, 'show', `${ref}:docs/03-build-pack/contracts/lint-baseline.json`],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 1 << 26,
      },
    );
    const sink: Finding[] = [];
    return readBaseline(JSON.parse(text), ref, sink);
  } catch {
    return null;
  }
}

/** §2.3.3 and §2.3.4: baseline, exception register, ignore file, stale suppressions, review triggers. */
export function baselineChecks(x: BaselineInputs): Finding[] {
  const out: Finding[] = [];
  const ignorePath = configPath(x.input, '.redocly.lint-ignore.yaml');
  const baselinePath = configPath(x.input, 'lint-baseline.json');
  const exceptionsPath = configPath(x.input, 'lint-exceptions.yaml');

  const ignore = readIgnoreFile(ignorePath, out);
  const baselineRaw: unknown = JSON.parse(readFileSync(baselinePath, 'utf8'));
  const baseline = readBaseline(baselineRaw, baselinePath, out);
  const exRaw = readYaml(exceptionsPath);
  const exceptions = isObj(exRaw) && Array.isArray(exRaw.exceptions) ? exRaw.exceptions : [];

  const ignoreKeys = new Set<string>();
  for (const e of ignore) {
    const k = key(e.rule, e.pointer);
    if (ignoreKeys.has(k))
      out.push({
        check: CHECKS.ignoreShape,
        where: e.pointer,
        message: `duplicate ignore entry for ${e.rule}`,
      });
    ignoreKeys.add(k);
  }

  // Baseline integrity: unique entries, and the count field states the number of entries.
  const baseKeys = new Set<string>();
  for (const e of baseline) {
    const k = key(e.rule, e.pointer);
    if (baseKeys.has(k))
      out.push({
        check: CHECKS.baseline,
        where: e.pointer,
        message: `duplicate baseline entry for ${e.rule}`,
      });
    baseKeys.add(k);
  }
  if (isObj(baselineRaw) && baselineRaw.count !== baseline.length)
    out.push({
      check: CHECKS.baseline,
      where: baselinePath,
      message: `count is ${JSON.stringify(baselineRaw.count)} but the file has ${baseline.length} entries`,
    });

  // Exception entries (AC-61).
  const exKeys = new Map<string, string>();
  const ids = new Set<string>();
  exceptions.forEach((e, i) => {
    const where = `${exceptionsPath}#/exceptions/${i}`;
    const fail = (message: string): void => {
      out.push({ check: CHECKS.exception, where, message });
    };
    if (!isObj(e)) return fail('entry is not a mapping');
    for (const f of ['id', 'rule', 'pointer', 'reason', 'approved_by', 'approved_on', 'pr'])
      if (!(str(e[f]) || (f === 'pr' && typeof e[f] === 'number'))) fail(`missing ${f}`);
    const id = String(e.id);
    if (ids.has(id)) fail(`duplicate id ${id}`);
    ids.add(id);
    if (str(e.rule) && str(e.pointer)) {
      const k = key(e.rule, e.pointer);
      if (exKeys.has(k)) fail(`duplicate exception for ${k}`);
      exKeys.set(k, id);
      if (baseKeys.has(k))
        fail(`${id} is also a baseline entry; exceptions are never baseline entries`);
    }
    const approved = String(e.approved_on ?? '');
    if (str(e.approved_on) && !DATE.test(approved)) fail('approved_on is not a YYYY-MM-DD date');
    const hasExpiry = e.expires_on !== undefined;
    const hasTrigger = e.review_trigger !== undefined;
    if (!hasExpiry && !hasTrigger) fail('needs expires_on or review_trigger');
    if (hasExpiry) {
      const exp = String(e.expires_on);
      if (!DATE.test(exp)) fail('expires_on is not a YYYY-MM-DD date');
      else {
        if (DATE.test(approved) && days(approved, exp) > 90)
          fail(`expires_on ${exp} is more than 90 days after approved_on ${approved}`);
        if (x.today >= exp)
          fail(`expired: expires_on ${exp} is on or before today (${x.today}); renew or fix`);
      }
    }
    if (hasTrigger) {
      // A review_trigger entry fails on any behavioural change in its review closure (the scope pointers and every
      // local component they reference, transitively; annotations excluded), until the PR re-confirms it by
      // recording the new fingerprint (spec §2.3.4; AC-61's oauthCallback case).
      const scope = e.review_scope;
      if (!str(e.review_trigger)) fail('review_trigger is empty');
      if (!Array.isArray(scope) || scope.length === 0 || !scope.every(str))
        fail(
          'a review_trigger entry needs review_scope: the pointers whose change fires the trigger',
        );
      else {
        let now: string;
        try {
          now = scopeFingerprint(x.doc, scope);
        } catch (err) {
          if (!(err instanceof ReviewScopeError)) throw err;
          // Fails closed: a scope whose references cannot be followed is never treated as unchanged.
          out.push({
            check: CHECKS.trigger,
            where,
            message: `cannot fingerprint the review_scope of ${id}: ${err.message}. Fix the reference; the review trigger cannot be evaluated until it resolves`,
          });
          return;
        }
        if (!str(e.reviewed_sha256))
          fail(`needs reviewed_sha256 (current fingerprint of its review_scope: ${now})`);
        else if (now !== e.reviewed_sha256)
          out.push({
            check: CHECKS.trigger,
            where,
            message: `review trigger fired for ${id} ("${String(e.review_trigger)}"): ${scope.join(', ')} or a component it references changed since it was reviewed. Re-confirm the exception (owner approval in the PR) by setting reviewed_sha256 to ${now}, or fix the finding`,
          });
      }
    }
  });

  // The two registers and the ignore file agree (§2.3.4).
  for (const e of ignore) {
    const k = key(e.rule, e.pointer);
    if (!baseKeys.has(k) && !exKeys.has(k))
      out.push({
        check: CHECKS.registered,
        where: e.pointer,
        message: `ignore-file entry for ${e.rule} is in neither lint-baseline.json nor lint-exceptions.yaml`,
      });
  }
  for (const e of baseline)
    if (!ignoreKeys.has(key(e.rule, e.pointer)))
      out.push({
        check: CHECKS.agree,
        where: e.pointer,
        message: `baseline entry for ${e.rule} is missing from the ignore file`,
      });
  for (const [k, id] of exKeys)
    if (!ignoreKeys.has(k))
      out.push({
        check: CHECKS.agree,
        where: k,
        message: `exception ${id} is missing from the ignore file`,
      });

  // AC-67: every suppression must still match a real finding (Redocly run without the ignore file).
  const found = new Set(x.allProblems.map((p) => key(p.rule, p.pointer)));
  for (const e of ignore)
    if (!found.has(key(e.rule, e.pointer))) {
      const id = exKeys.get(key(e.rule, e.pointer));
      out.push({
        check: CHECKS.stale,
        where: e.pointer,
        message: `stale suppression: ${e.rule} no longer reports this pointer; remove it from .redocly.lint-ignore.yaml and from ${id ? `lint-exceptions.yaml (${id})` : 'lint-baseline.json'}`,
      });
    }

  // AC-60: the baseline only shrinks.
  if (x.baseBaseline) {
    const before = new Set(x.baseBaseline.map((e) => key(e.rule, e.pointer)));
    for (const e of baseline)
      if (!before.has(key(e.rule, e.pointer)))
        out.push({
          check: CHECKS.shrink,
          where: e.pointer,
          message: `baseline grew: ${e.rule} is not in the baseline at the merge base; a new finding needs an approved exception, never a baseline entry`,
        });
  }
  return out;
}

/** AC-64(4) and §2.3.1: the generation configuration cannot become a hidden gate bypass. */
export function generationDisciplineChecks(input: string): Finding[] {
  const out: Finding[] = [];
  const genPath = configPath(input, 'redocly.generate.yaml');
  const gen: unknown = YAML.parse(readFileSync(genPath, 'utf8'));
  if (canonicalJson(gen) !== canonicalJson({ extends: ['minimal'] }))
    out.push({
      check: CHECKS.generateConfig,
      where: genPath,
      message: `must be exactly { extends: [minimal] } (spec §2.3.1); found ${JSON.stringify(gen)}`,
    });

  // No package.json script anywhere in the workspace runs a generator directly: the only way in is
  // contracts:generate. Only scripts/lib/generators.ts runs them, and it passes redocly.generate.yaml, never the
  // strict redocly.yaml, to openapi-typescript.
  const GEN = /\b(openapi-typescript|orval)\b/;
  const pkgs = [
    'package.json',
    ...['apps', 'packages'].flatMap((d) =>
      listDirs(join(REPO_ROOT, d)).map((p) => join(d, p, 'package.json')),
    ),
  ];
  for (const rel of pkgs) {
    let meta: unknown;
    try {
      meta = JSON.parse(readFileSync(join(REPO_ROOT, rel), 'utf8'));
    } catch {
      continue;
    }
    const scripts = isObj(meta) && isObj(meta.scripts) ? meta.scripts : {};
    for (const [name, cmd] of Object.entries(scripts))
      if (typeof cmd === 'string' && GEN.test(cmd))
        out.push({
          check: CHECKS.generatorCalls,
          where: `${rel}#/scripts/${name}`,
          message: 'runs a generator directly; generators run only inside contracts:generate',
        });
  }
  const allowed = new Set(['scripts/lib/generators.ts']);
  for (const file of listFiles(join(PACKAGE_ROOT, 'scripts'))) {
    const rel = relative(PACKAGE_ROOT, file);
    if (!file.endsWith('.ts') || allowed.has(rel)) continue;
    const text = readFileSync(file, 'utf8');
    if (
      /from ['"]orval['"]|import\(['"]orval['"]\)|binOf\(['"](openapi-typescript|orval)['"]/.test(
        text,
      )
    )
      out.push({
        check: CHECKS.generatorCalls,
        where: `packages/contracts/${rel}`,
        message: 'invokes a generator; only scripts/lib/generators.ts may (spec §2.3.1)',
      });
  }
  const gens = readFileSync(join(PACKAGE_ROOT, 'scripts/lib/generators.ts'), 'utf8');
  if (!gens.includes("'redocly.generate.yaml'") || /['"/]redocly\.yaml['"]/.test(gens))
    out.push({
      check: CHECKS.generatorCalls,
      where: 'packages/contracts/scripts/lib/generators.ts',
      message:
        'openapi-typescript must be given redocly.generate.yaml and never the strict redocly.yaml',
    });
  return out;
}

function listDirs(dir: string): string[] {
  try {
    return readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory());
  } catch {
    return [];
  }
}

function listFiles(dir: string): string[] {
  const files: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) files.push(...listFiles(p));
    else files.push(p);
  }
  return files.sort();
}

/** The structural validators: D-4 (AC-54, AC-65), copy drift (AC-68), unsupported constructs part 1 (AC-69). */
export function structuralChecks(input: string, doc: unknown): Finding[] {
  const registerPath = configPath(input, 'unsupported-constructs.yaml');
  const { register, findings } = readRegister(readYaml(registerPath), registerPath);
  const extensions = orvalOptions('', '').output.override.zod.schemaExtension.map((e) => ({
    type: e.type,
    format: e.format,
  }));
  return [
    ...d4Validators(doc),
    ...copyDriftValidator(doc),
    ...findings,
    ...(register ? unsupportedStatic(doc, register, extensions) : []),
  ];
}
