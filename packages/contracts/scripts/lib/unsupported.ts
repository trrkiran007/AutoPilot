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
import { esc, getPtr, isObj, type Finding, type Obj } from './common.ts';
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

export interface RefinementEntry {
  id: string;
  construct: string;
  schema_extension: { type: string; format: string };
  approved_on: string;
}

export interface Register {
  supported: { schema_keywords: string[]; formats: string[]; types: string[] };
  refinements: RefinementEntry[];
  not_validated_locations: Array<{ id: string; class: string; approved_on: string }>;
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
  if (/\/headers\/[^/]+\/(schema|content)(\/|$)/.test(ptr)) return 'response-header';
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
  const allLocations = new Set(register.not_validated_locations.map((l) => l.class));
  const locations = new Set(
    register.not_validated_locations.filter(isApproved).map((l) => l.class),
  );
  const pending = new Map(
    register.not_validated_locations
      .filter((l) => !isApproved(l))
      .map((l) => [l.class, `${l.id} (approved_on: ${l.approved_on})`]),
  );
  const fail = (where: string, message: string): void => {
    out.push({ check: STATIC_CHECK, where, message });
  };
  const usedLocations = new Set<string>();
  walkDocument(doc, (s, ptr) => {
    // A bare reference (plus annotations) is checked where its target is defined.
    if (Object.keys(s).every((k) => ANNOTATION_ONLY.has(k))) return;
    const cls = locationClass(doc, ptr);
    if (!ZOD_CLASSES.has(cls)) {
      usedLocations.add(cls);
      if (!locations.has(cls))
        fail(
          ptr,
          pending.has(cls)
            ? `schema in a location the zod pipeline does not validate (${cls}); register entry ${pending.get(cls)} is pending owner approval and covers nothing until approved`
            : `schema in a location the zod pipeline does not validate (${cls}); add a reviewed not_validated_locations entry or move it`,
        );
      return;
    }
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
  for (const l of allLocations)
    if (!usedLocations.has(l))
      fail(
        `not_validated_locations/${l}`,
        'stale entry: no schema in the contract is in this location class; remove it',
      );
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
