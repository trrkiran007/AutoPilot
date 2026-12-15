// AC-69: the unsupported-construct check (owner's D-3 round-2 ruling: "The mandatory B1 unsupported-construct check
// must detect any newly unsupported OpenAPI construct and fail unless it is covered by an explicitly reviewed
// exception or refinement."). Two mandatory parts, both reading the committed register unsupported-constructs.yaml:
//
//   1. unsupported-static (in contracts:lint): every schema node the zod pipeline validates may use only the
//      keywords, formats and types the register lists as supported (each proven by the B0 round-2 corpus), and
//      every schema the pipeline does not validate must sit in a location class the register lists with a reason.
//      Anything new fails until a reviewed register change covers it.
//   2. unsupported-orval (in contracts:generate, before anything is written): orval 8.53.0 itself, with the locked
//      configuration and `unsupported: 'error'`, must report nothing beyond the register's refinements and
//      exceptions, each listed by pointer. A listed pointer that no longer carries its construct fails as stale.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import { NAME_MAPS, esc, getPtr, isObj, type Finding, type Obj } from './common.ts';
import { runOrval } from './generators.ts';
import { METHODS, walkDocument } from './walker.ts';

export const STATIC_CHECK = 'unsupported-static';
export const ORVAL_CHECK = 'unsupported-orval';
export const REGISTER_CHECK = 'unsupported-register';

export interface OrvalEntry {
  id: string;
  construct: string;
  orval_message: string;
  pointers: string[];
  approved_on: string;
}

/**
 * A location class the zod pipeline does not validate. `scope`, when present, narrows the entry to exact
 * operation / status / media-type pairs: only schemas under those response bodies are covered. Required for
 * `response-2xx-non-json`, so an approval of named bodies never extends to a new one (owner, L-2, 2026-12-15).
 */
export interface LocationEntry {
  id: string;
  class: string;
  approved_on: string;
  scope?: Array<{ operation: string; status: string; media_type: string }>;
}

/** Classes whose entries must name their exact operations (`scope`). */
export const SCOPED_CLASSES = new Set(['response-2xx-non-json']);

/** The schema pointer a scope item covers: `#/paths/<path>/<method>/responses/<status>/content/<media>/schema`. */
export function scopePointer(item: {
  operation: string;
  status: string;
  media_type: string;
}): string {
  const [method = '', path = ''] = item.operation.split(' ');
  return `#/paths/${esc(path)}/${method.toLowerCase()}/responses/${item.status}/content/${esc(item.media_type)}/schema`;
}

export interface RefinementEntry {
  id: string;
  construct: string;
  schema_extension: { type: string; format: string };
  approved_on: string;
}

export interface Register {
  supported: { schema_keywords: string[]; formats: string[]; types: string[] };
  refinements: RefinementEntry[];
  not_validated_locations: LocationEntry[];
  orval_reported: OrvalEntry[];
}

/**
 * An entry is accepted coverage only once approved: `approved_on` is a date. An entry whose approval is pending
 * (any other text) may stay in the register, visibly, but covers nothing: the gate fails as if it were absent.
 */
export const isApproved = (e: { approved_on?: unknown }): boolean =>
  typeof e.approved_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.approved_on);

const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const strList = (v: unknown): v is string[] => Array.isArray(v) && v.every(str);

/** Validates the register's shape: every entry is reviewed (id, reason, approval, decision). */
export function readRegister(
  raw: unknown,
  file: string,
): { register?: Register; findings: Finding[] } {
  const findings: Finding[] = [];
  const fail = (where: string, message: string): void => {
    findings.push({ check: REGISTER_CHECK, where: `${file}${where}`, message });
  };
  if (!isObj(raw)) {
    fail('', 'register is not a mapping');
    return { findings };
  }
  const sup = raw.supported;
  if (!isObj(sup) || !strList(sup.schema_keywords) || !strList(sup.formats) || !strList(sup.types))
    fail('#/supported', 'needs schema_keywords, formats and types, each a list of strings');
  const reviewed = (e: Obj, where: string, extra: string[]): void => {
    for (const k of ['id', 'reason', 'approved_by', 'approved_on', 'decision', ...extra])
      if (!str(e[k]) && !(k === 'pointers' && strList(e[k])))
        fail(where, `entry is missing ${k}; every entry must be reviewed (AC-69)`);
  };
  const locs = Array.isArray(raw.not_validated_locations) ? raw.not_validated_locations : [];
  locs.forEach((e, i) => {
    if (!isObj(e)) return fail(`#/not_validated_locations/${i}`, 'entry is not a mapping');
    reviewed(e, `#/not_validated_locations/${i}`, ['class']);
    const sc = e.scope;
    if (sc !== undefined) {
      const ok =
        Array.isArray(sc) &&
        sc.length > 0 &&
        sc.every(
          (x) =>
            isObj(x) &&
            typeof x.operation === 'string' &&
            /^(GET|PUT|POST|DELETE|PATCH|HEAD|OPTIONS|TRACE) \/\S*$/.test(x.operation) &&
            str(x.status) &&
            str(x.media_type),
        );
      if (!ok)
        fail(
          `#/not_validated_locations/${i}/scope`,
          'scope must be a non-empty list of { operation: "<METHOD> <path>", status, media_type }',
        );
    } else if (SCOPED_CLASSES.has(String(e.class)))
      fail(
        `#/not_validated_locations/${i}`,
        `class ${String(e.class)} needs a scope naming each operation, status and media type it covers`,
      );
  });
  const refinements = Array.isArray(raw.refinements) ? raw.refinements : [];
  const ids = new Set<string>();
  refinements.forEach((e, i) => {
    const where = `#/refinements/${i}`;
    if (!isObj(e)) return fail(where, 'entry is not a mapping');
    reviewed(e, where, ['construct']);
    const se = e.schema_extension;
    if (!isObj(se) || !str(se.type) || typeof se.format !== 'string')
      fail(
        where,
        'entry needs schema_extension { type, format } naming its orval.config.ts refinement',
      );
    if (str(e.id)) ids.add(e.id);
  });
  const orval = Array.isArray(raw.orval_reported) ? raw.orval_reported : [];
  orval.forEach((e, i) => {
    const where = `#/orval_reported/${i}`;
    if (!isObj(e)) return fail(where, 'entry is not a mapping');
    reviewed(e, where, ['construct', 'orval_message', 'handling']);
    if (!strList(e.pointers) || e.pointers.length === 0)
      fail(where, 'entry needs a non-empty pointers list');
    if (e.handling === 'refinement') {
      if (!str(e.refinement) || !refinements.some((r) => isObj(r) && r.id === e.refinement))
        fail(where, 'a refinement entry must name an id from refinements');
    } else if (e.handling !== 'exception') fail(where, 'handling must be refinement or exception');
    if (str(e.id)) {
      if (ids.has(e.id)) fail(where, `duplicate id ${e.id}`);
      ids.add(e.id);
    }
  });
  if (findings.length) return { findings };
  return {
    register: {
      supported: sup as Register['supported'],
      refinements: refinements as RefinementEntry[],
      not_validated_locations: locs as Register['not_validated_locations'],
      orval_reported: orval as OrvalEntry[],
    },
    findings,
  };
}

const ZOD_CLASSES = new Set([
  'component-schema',
  'parameter',
  'request-body-json',
  'response-2xx-json',
]);
const METHOD_RE = METHODS.join('|');
const JSON_MT = 'application~1json';

/**
 * The location class of a schema node, from its pointer. The zod pipeline (orval, locked configuration) validates
 * component schemas, path/query/header parameters, JSON request bodies and 2xx JSON responses; every other class is
 * a place the pipeline does not validate.
 */
export function locationClass(doc: unknown, ptr: string): string {
  if (ptr.startsWith('#/components/schemas/')) return 'component-schema';
  const param = new RegExp(
    `^(#/paths/[^/]+(?:/(?:${METHOD_RE}))?/parameters/\\d+|#/components/parameters/[^/]+)/schema(?:/|$)`,
  ).exec(ptr);
  if (param) {
    const p = getPtr(doc, param[1] ?? '');
    const where = isObj(p) ? p.in : undefined;
    return where === 'path' || where === 'query' || where === 'header'
      ? 'parameter'
      : `parameter-in-${String(where)}`;
  }
  const body = new RegExp(
    `^#/paths/[^/]+/(?:${METHOD_RE})/requestBody/content/([^/]+)/schema(?:/|$)`,
  ).exec(ptr);
  if (body) return body[1] === JSON_MT ? 'request-body-json' : 'request-body-non-json';
  if (
    new RegExp(
      `^(?:#/paths/[^/]+/(?:${METHOD_RE})/responses/[^/]+|#/components/responses/[^/]+)/headers/[^/]+/(?:schema|content)(?:/|$)`,
    ).test(ptr) ||
    /^#\/components\/headers\/[^/]+\/(?:schema|content)(?:\/|$)/.test(ptr)
  )
    return 'response-header';
  const resp = new RegExp(
    `^#/paths/[^/]+/(?:${METHOD_RE})/responses/([^/]+)/content/([^/]+)/schema(?:/|$)`,
  ).exec(ptr);
  if (resp) {
    const ok = /^2/.test(resp[1] ?? '');
    if (ok && resp[2] === JSON_MT) return 'response-2xx-json';
    return ok ? 'response-2xx-non-json' : 'response-non-2xx-body';
  }
  const seg = ptr.split('/').slice(1, 3).join('/');
  return `other:${seg}`;
}

const ANNOTATION_ONLY = new Set(['$ref', 'description', 'summary']);

/** `other:*` classes whose bare `$ref` schemas are checked at the target: component responses and request bodies. */
const REF_TOLERANT_OTHER = new Set([
  'other:components/responses',
  'other:components/requestBodies',
]);

/** Component kinds the pipeline supports. Any other (`pathItems`, `callbacks`, `examples`, `links`...) fails. */
const SUPPORTED_COMPONENTS = new Set([
  'schemas',
  'parameters',
  'requestBodies',
  'responses',
  'headers',
  'securitySchemes',
]);

/**
 * Keywords whose values are data, never OpenAPI objects: a `$ref` key inside them is not a reference. Like `x-*`
 * extensions, they are skipped only in keyword position; as an entry name in a name map (a property called
 * `default`, a response keyed `default`, a component called `enum`) the entry is scanned (final review, area 1).
 */
const DATA_KEYS = new Set(['example', 'examples', 'default', 'const', 'enum']);

/** Name maps scanned entry by entry: NAME_MAPS plus `paths`, whose keys are path templates. */
const ENTRY_MAPS: ReadonlySet<string> = new Set([...NAME_MAPS, 'paths']);

/**
 * Structures the pipeline does not support, and `$ref`s that point anywhere but the component kind their position
 * requires (bp-reviewer round 5, items 1 and 2). Fails closed:
 * - top-level `webhooks`, an operation's `callbacks`, a path item by `$ref`, and component kinds outside
 *   SUPPORTED_COMPONENTS are rejected outright;
 * - a parameter `$ref` must be `#/components/parameters/<name>`, a request body `#/components/requestBodies/<name>`,
 *   a response `#/components/responses/<name>`, a header object `#/components/headers/<name>`, and every other
 *   `$ref` (a schema) `#/components/schemas/<name>`. So a request-header parameter cannot take its schema from
 *   `#/components/headers/…/schema` (a response-header location, L-1), and a body cannot live under `#/x-…`.
 */
export function refDiscipline(doc: unknown): Finding[] {
  const out: Finding[] = [];
  const fail = (where: string, message: string): void => {
    out.push({ check: STATIC_CHECK, where, message });
  };
  if (!isObj(doc)) return out;
  if (doc.webhooks !== undefined)
    fail(
      '#/webhooks',
      'webhooks are not supported by the contract pipeline; nothing validates them',
    );
  const comp = isObj(doc.components) ? doc.components : {};
  for (const k of Object.keys(comp))
    if (!SUPPORTED_COMPONENTS.has(k))
      fail(`#/components/${esc(k)}`, `components.${k} is not supported by the contract pipeline`);
  // An `x-` key where the pipeline reads entries, not extensions: OAS 3.1 calls it an extension and the walker skips
  // it, but orval and openapi-typescript emit `paths` and `responses` keys as entries, and orval drops an `x-` schema
  // name (generator failure). Rejected, so nothing reaches the generated files unvalidated (final review, area 1).
  const extensionEntry = (ptr: string, what: string): void => {
    fail(
      ptr,
      `an x- key here is an OpenAPI extension that the generators read as ${what}; the gate does not validate it, so it is not supported`,
    );
  };
  for (const k of SUPPORTED_COMPONENTS) {
    const m = comp[k];
    if (isObj(m))
      for (const n of Object.keys(m))
        if (n.startsWith('x-'))
          extensionEntry(
            `#/components/${k}/${esc(n)}`,
            `a component (orval 8.53.0 does not export it)`,
          );
  }
  // Positions where a `$ref` names an OpenAPI object other than a schema.
  const want = new Map<string, string>();
  const params = (base: string, list: unknown): void => {
    if (Array.isArray(list))
      list.forEach((_, i) => want.set(`${base}/parameters/${i}`, 'parameters'));
  };
  const response = (base: string, r: unknown): void => {
    want.set(base, 'responses');
    if (isObj(r) && isObj(r.headers))
      for (const h of Object.keys(r.headers)) want.set(`${base}/headers/${esc(h)}`, 'headers');
  };
  for (const [path, item] of Object.entries(isObj(doc.paths) ? doc.paths : {})) {
    const pp = `#/paths/${esc(path)}`;
    if (path.startsWith('x-')) extensionEntry(pp, 'a path');
    if (!isObj(item)) continue;
    if (item.$ref !== undefined)
      fail(`${pp}/$ref`, 'a path item by $ref is not supported by the contract pipeline');
    params(pp, item.parameters);
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      const opp = `${pp}/${m}`;
      if (op.callbacks !== undefined)
        fail(
          `${opp}/callbacks`,
          'callbacks are not supported by the contract pipeline; nothing validates them',
        );
      params(opp, op.parameters);
      want.set(`${opp}/requestBody`, 'requestBodies');
      if (isObj(op.responses))
        for (const [code, r] of Object.entries(op.responses)) {
          if (code.startsWith('x-')) extensionEntry(`${opp}/responses/${esc(code)}`, 'a response');
          response(`${opp}/responses/${esc(code)}`, r);
        }
    }
  }
  for (const n of Object.keys(isObj(comp.parameters) ? comp.parameters : {}))
    want.set(`#/components/parameters/${esc(n)}`, 'parameters');
  for (const n of Object.keys(isObj(comp.requestBodies) ? comp.requestBodies : {}))
    want.set(`#/components/requestBodies/${esc(n)}`, 'requestBodies');
  for (const [n, r] of Object.entries(isObj(comp.responses) ? comp.responses : {}))
    response(`#/components/responses/${esc(n)}`, r);
  for (const n of Object.keys(isObj(comp.headers) ? comp.headers : {}))
    want.set(`#/components/headers/${esc(n)}`, 'headers');
  // `entries`: `v` is a name map, so every key is an entry name (`x-zz`, `default`...), never an extension or data
  // keyword, and every entry is scanned. Otherwise keys are keywords: `x-*` extensions and data values are skipped
  // (the generators ignore them), and a NAME_MAPS keyword's value is scanned as a name map.
  const scan = (v: unknown, ptr: string, entries = false): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => scan(x, `${ptr}/${i}`));
    if (!isObj(v)) return;
    if (v.$ref !== undefined) {
      const kind = want.get(ptr) ?? 'schemas';
      const ok =
        typeof v.$ref === 'string' && new RegExp(`^#/components/${kind}/[^/]+$`).test(v.$ref);
      if (!ok)
        fail(
          `${ptr}/$ref`,
          `$ref ${JSON.stringify(v.$ref)} here must name a #/components/${kind}/<name>; the pipeline validates nothing else in this position`,
        );
    }
    for (const [k, x] of Object.entries(v)) {
      if (entries) scan(x, `${ptr}/${esc(k)}`);
      else if (k !== '$ref' && !DATA_KEYS.has(k) && !k.startsWith('x-'))
        scan(x, `${ptr}/${esc(k)}`, ENTRY_MAPS.has(k));
    }
  };
  scan(doc, '#');
  return out;
}

/** A request/response media type or parameter location, classified whatever its schema is (inline, `$ref`, none). */
interface Location {
  ptr: string;
  cls: string;
}

/**
 * Every location whose class does not depend on the schema's content: non-JSON media types, media types and
 * parameters without a `schema`, and parameters outside path/query/header. Found from the containers, so a `$ref`
 * schema or a missing one is classified like an inline one (bp-reviewer B-1, round 4). A `$ref` container (a
 * response, request body or parameter by reference) is classified where it is defined, under `#/components`.
 * `ptr` is the media type's or parameter's `/schema` pointer, or the media type / parameter itself when it has none.
 */
export function fixedLocations(doc: unknown): Location[] {
  const out: Location[] = [];
  if (!isObj(doc)) return out;
  const own = (v: unknown): v is Obj => isObj(v) && v.$ref === undefined;
  const media = (container: string, node: unknown, kind: (mt: string) => string): void => {
    if (!own(node) || !isObj(node.content)) return;
    for (const [mt, mo] of Object.entries(node.content)) {
      const base = `${container}/content/${esc(mt)}`;
      const hasSchema = isObj(mo) && mo.schema !== undefined;
      const json = mt === 'application/json';
      if (json && hasSchema) continue; // classified per node by the walker, as before
      const cls = json ? `${kind(mt)}-without-schema` : kind(mt);
      out.push({ ptr: hasSchema ? `${base}/schema` : base, cls });
    }
  };
  const params = (container: string, list: unknown): void => {
    if (!Array.isArray(list)) return;
    list.forEach((p, i) => param(`${container}/parameters/${i}`, p));
  };
  const param = (ptr: string, p: unknown): void => {
    if (!own(p)) return;
    const where = p.in;
    if (where !== 'path' && where !== 'query' && where !== 'header')
      out.push({
        ptr: p.schema !== undefined ? `${ptr}/schema` : ptr,
        cls: `parameter-in-${String(where)}`,
      });
    else if (p.schema === undefined) out.push({ ptr, cls: 'parameter-without-schema' });
  };
  const paths = isObj(doc.paths) ? doc.paths : {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isObj(item)) continue;
    const pp = `#/paths/${esc(path)}`;
    params(pp, item.parameters);
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      const opp = `${pp}/${m}`;
      params(opp, op.parameters);
      media(`${opp}/requestBody`, op.requestBody, (mt) =>
        mt === 'application/json' ? 'request-body-json' : 'request-body-non-json',
      );
      if (isObj(op.responses))
        for (const [code, r] of Object.entries(op.responses)) {
          const ok = /^2/.test(code);
          media(`${opp}/responses/${esc(code)}`, r, (mt) =>
            mt === 'application/json'
              ? ok
                ? 'response-2xx-json'
                : 'response-non-2xx-json'
              : ok
                ? 'response-2xx-non-json'
                : 'response-non-2xx-body',
          );
        }
    }
  }
  const comp = isObj(doc.components) ? doc.components : {};
  for (const [n, b] of Object.entries(isObj(comp.requestBodies) ? comp.requestBodies : {}))
    media(`#/components/requestBodies/${esc(n)}`, b, (mt) =>
      mt === 'application/json' ? 'request-body-json' : 'request-body-non-json',
    );
  for (const [n, r] of Object.entries(isObj(comp.responses) ? comp.responses : {}))
    media(`#/components/responses/${esc(n)}`, r, (mt) =>
      mt === 'application/json' ? 'component-response-json' : 'component-response-non-json',
    );
  for (const [n, p] of Object.entries(isObj(comp.parameters) ? comp.parameters : {}))
    param(`#/components/parameters/${esc(n)}`, p);
  return out;
}

/**
 * Part 1 (contracts:lint). `extensions` are the `schemaExtension` entries of the locked orval configuration: each
 * register refinement must still be present there, or the construct it covers is unsupported again.
 */
export function unsupportedStatic(
  doc: unknown,
  register: Register,
  extensions: ReadonlyArray<{ type: string; format: string }>,
): Finding[] {
  const out: Finding[] = [];
  for (const r of register.refinements) {
    if (!isApproved(r))
      out.push({
        check: STATIC_CHECK,
        where: `refinements/${r.id}`,
        message: `refinement ${r.id} is pending owner approval (approved_on: ${String(r.approved_on)}); it covers nothing until approved`,
      });
    if (
      !extensions.some(
        (x) => x.type === r.schema_extension.type && x.format === r.schema_extension.format,
      )
    )
      out.push({
        check: STATIC_CHECK,
        where: `refinements/${r.id}`,
        message: `orval.config.ts has no schemaExtension { type: ${r.schema_extension.type}, format: '${r.schema_extension.format}' }, so ${r.construct} is no longer refined`,
      });
  }
  const kws = new Set(register.supported.schema_keywords);
  const formats = new Set(register.supported.formats);
  const types = new Set(register.supported.types);
  const approved = register.not_validated_locations.filter(isApproved);
  const pending = new Map(
    register.not_validated_locations
      .filter((l) => !isApproved(l))
      .map((l) => [l.class, `${l.id} (approved_on: ${l.approved_on})`]),
  );
  /** The approved entry (and scope item) covering a schema at `ptr` of class `cls`, if any. */
  const usedScopes = new Set<string>();
  const usedClasses = new Set<string>();
  const covered = (cls: string, ptr: string): boolean => {
    for (const l of approved) {
      if (l.class !== cls) continue;
      if (!l.scope) {
        usedClasses.add(l.id);
        return true;
      }
      for (const item of l.scope) {
        const sp = scopePointer(item);
        if (ptr === sp || ptr.startsWith(`${sp}/`)) {
          usedScopes.add(`${l.id} ${sp}`);
          return true;
        }
      }
    }
    return false;
  };
  const fail = (where: string, message: string): void => {
    out.push({ check: STATIC_CHECK, where, message });
  };
  const location = (cls: string, ptr: string): void => {
    if (!covered(cls, ptr))
      fail(
        ptr,
        pending.has(cls)
          ? `schema in a location the zod pipeline does not validate (${cls}); register entry ${pending.get(cls)} is pending owner approval and covers nothing until approved`
          : approved.some((l) => l.class === cls)
            ? `schema in a location the zod pipeline does not validate (${cls}); the approved entry for this class names its operations, and this is not one of them`
            : `schema in a location the zod pipeline does not validate (${cls}); add a reviewed not_validated_locations entry or move it`,
      );
  };
  out.push(...refDiscipline(doc));
  // First the locations themselves, whatever their schema is (inline, `$ref` or absent): bp-reviewer B-1.
  const handled = fixedLocations(doc);
  for (const l of handled) location(l.cls, l.ptr);
  const under = (ptr: string): boolean =>
    handled.some((l) => ptr === l.ptr || ptr.startsWith(`${l.ptr}/`));
  walkDocument(doc, (s, ptr) => {
    if (under(ptr)) return; // the location as a whole was classified above
    const cls = locationClass(doc, ptr);
    if (!ZOD_CLASSES.has(cls)) {
      // A bare `$ref` is validated where its target is defined only in places the pipeline knows: a JSON media type
      // of a path or component response / request body. Anywhere else (`other:*`: callbacks, webhooks, path items
      // by reference, extension locations) it fails closed (bp-reviewer round 5, item 1).
      const bare = Object.keys(s).every((k) => ANNOTATION_ONLY.has(k));
      if (!bare || (cls.startsWith('other:') && !REF_TOLERANT_OTHER.has(cls))) location(cls, ptr);
      return;
    }
    // A bare reference (plus annotations) in a validated class is checked where its target is defined.
    if (Object.keys(s).every((k) => ANNOTATION_ONLY.has(k))) return;
    for (const k of Object.keys(s)) {
      if (k.startsWith('x-')) continue; // vendor extensions: orval ignores them (B0 T11)
      if (!kws.has(k))
        fail(
          `${ptr}/${esc(k)}`,
          `keyword \`${k}\` is not in the supported list (B0 round-2 corpus); unproven for orval 8.53.0`,
        );
    }
    if (s.format !== undefined && !formats.has(String(s.format)))
      fail(`${ptr}/format`, `format \`${String(s.format)}\` is not in the supported list`);
    const t = Array.isArray(s.type) ? s.type : s.type === undefined ? [] : [s.type];
    for (const x of t)
      if (!types.has(String(x)))
        fail(`${ptr}/type`, `type \`${String(x)}\` is not in the supported list`);
  });
  // Stale entries: an approved class-wide entry that covers nothing, or a scope item that matches no schema.
  for (const l of approved) {
    if (!l.scope) {
      if (!usedClasses.has(l.id))
        fail(
          `not_validated_locations/${l.class}`,
          'stale entry: no schema in the contract is in this location class; remove it',
        );
      continue;
    }
    for (const item of l.scope) {
      const sp = scopePointer(item);
      if (!usedScopes.has(`${l.id} ${sp}`))
        fail(
          `not_validated_locations/${l.id}/scope`,
          `stale scope item: no schema at ${sp}; remove it`,
        );
    }
  }
  return out;
}

/** The node an orval message points at, and how to neutralise the construct in a scratch copy. */
function construct(
  message: string,
): { has: (n: Obj) => boolean; neutralise: (n: Obj) => void } | null {
  if (/^`oneOf` is validated like `anyOf`/.test(message))
    return {
      has: (n) => Array.isArray(n.oneOf),
      neutralise: (n) => {
        n.anyOf = n.oneOf;
        delete n.oneOf;
      },
    };
  const fmt = /^`format: ([^`]+)` is not validated\./.exec(message);
  if (fmt)
    return {
      has: (n) => n.format === fmt[1],
      neutralise: (n) => {
        delete n.format;
      },
    };
  const kw = /^`([a-zA-Z$]+)` is not validated\./.exec(message);
  if (kw) {
    const k = kw[1] ?? '';
    return {
      has: (n) => Object.hasOwn(n, k),
      neutralise: (n) => {
        delete n[k];
      },
    };
  }
  return null;
}

const decodePointer = (p: string): string => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};

const ORVAL_ERROR = /\[orval\/zod\] (.+?) At (#\S*?)\.(?: |$)/s;

/** Part 2 (contracts:generate, before generation). Never touches the contract file; works on a scratch copy. */
export async function unsupportedOrval(doc: unknown, register: Register): Promise<Finding[]> {
  const out: Finding[] = [];
  const fail = (where: string, message: string): void => {
    out.push({ check: ORVAL_CHECK, where, message });
  };
  const copy = structuredClone(doc);
  // Registered constructs: each pointer must still carry its construct (else the entry is stale); neutralise it
  // in the copy so orval's error mode reports only what is not registered.
  for (const e of register.orval_reported) {
    const c = construct(e.orval_message);
    if (!c) {
      fail(
        `${e.id}`,
        `register entry has an orval_message this check cannot locate: ${e.orval_message}`,
      );
      continue;
    }
    for (const p of e.pointers) {
      const n = getPtr(copy, p);
      if (!isObj(n) || !c.has(n)) {
        fail(
          p,
          `stale register entry ${e.id}: the contract no longer has ${e.construct} here; remove the pointer`,
        );
        continue;
      }
      // A pending entry covers nothing: the construct stays in the copy, so orval reports it below.
      if (isApproved(e)) c.neutralise(n);
    }
  }
  const work = mkdtempSync(join(tmpdir(), 'bp-contracts-unsupported-'));
  try {
    for (let i = 0; i < 500; i++) {
      const input = join(work, 'scan.yaml');
      writeFileSync(input, YAML.stringify(copy, { aliasDuplicateObjects: false }));
      try {
        await runOrval(input, join(work, 'out'), { unsupportedError: true });
        return out;
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        const m = ORVAL_ERROR.exec(text);
        const c = m ? construct(m[1] ?? '') : null;
        const node2 = m ? getPtr(copy, decodePointer(m[2] ?? '')) : undefined;
        if (!m || !c || !isObj(node2)) {
          fail(
            m?.[2] ?? '(unknown location)',
            `orval reports a construct it does not validate: ${text.slice(0, 500)}`,
          );
          return out;
        }
        fail(
          m[2] ?? '',
          `orval 8.53.0 does not validate this construct: ${m[1]} It is not covered by a reviewed refinement or exception in unsupported-constructs.yaml`,
        );
        c.neutralise(node2);
      }
    }
    fail('(scan)', 'too many unsupported constructs; stopped after 500');
    return out;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
