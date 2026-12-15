// The differential corpus (spec §2.7.2, AC-30) and the exception evaluator. QA's own code.
import { clone, esc, getPtr, type J } from './contract';
import { roots, synth, type Root, type Visit, CorpusDefect } from './synth';
import type { ZodLike } from './zodload';

export const getAt = (v: J, path: (string | number)[]): J =>
  path.reduce((o: J, k) => (o == null ? undefined : o[k]), v);
export function setAt(v: J, path: (string | number)[], val: J): J {
  if (!path.length) return clone(val);
  const out = clone(v);
  let o = out;
  for (const k of path.slice(0, -1)) o = o[k];
  o[path[path.length - 1]!] = clone(val);
  return out;
}
export function delAt(v: J, path: (string | number)[]): J {
  const out = clone(v);
  let o = out;
  for (const k of path.slice(0, -1)) o = o[k];
  delete o[path[path.length - 1]!];
  return out;
}

export type Kind =
  | 'valid'
  | 'example'
  | 'drop-required'
  | 'unknown-key'
  | 'enum'
  | 'const'
  | 'pattern'
  | 'minLength'
  | 'maxLength'
  | 'minimum'
  | 'maximum'
  | 'maxItems'
  | 'minItems'
  | 'format'
  | 'null'
  | 'wrong-type'
  | 'non-integer'
  | 'minProperties'
  | 'format-value';

export interface Case {
  root: Root;
  kind: Kind;
  at: string;
  path: (string | number)[];
  inst: J;
  /** format-value cases only */
  vname?: string;
  format?: string;
  value?: string;
}

const typesOf = (s: J): string[] =>
  Array.isArray(s.type) ? s.type : typeof s.type === 'string' ? [s.type] : [];
const isObj = (s: J) => typesOf(s).includes('object') || s.properties !== undefined;
const wrongTypeFor = (s: J): J => {
  const t = typesOf(s).filter((x) => x !== 'null')[0] ?? (isObj(s) ? 'object' : undefined);
  return (
    { string: 12345, integer: '12', number: '12', boolean: 'true', object: [], array: {} } as J
  )[t as string];
};

/** The owner's 12 values (V1-V12), keyed by format. Used as cases at every site of that format. */
export const FORMAT_VALUES: Record<string, Record<string, string>> = {
  'date-time': {
    V1: '2016-12-31T23:59:60Z',
    V2: '2026-12-14t10:00:00z',
    V9: '2026-12-14 10:00:00Z',
    V10: '2026-12-14T10:00:00+0530',
    V11: '2026-12-14T10:00:00+05',
  },
  uuid: {
    V3: '00000000-0000-0000-0000-000000000001',
    V4: '6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f',
    V5: '6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f',
    V12: 'urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
    MAXUC: 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
  },
  email: {
    V6: 'synthetic@localhost',
    V7: '"quoted local"@example.test',
    V8: 'synthetic@[192.0.2.1]',
  },
};

export function buildCases(doc: J, R: Root[]): { cases: Case[]; defects: string[] } {
  const cases: Case[] = [];
  const defects: string[] = [];
  for (const r of R) {
    const visits: Visit[] = [];
    let valid: J;
    try {
      valid = synth(doc, r.baseSchema, r.ptr, [], visits);
    } catch (e) {
      defects.push(`${r.id}: ${(e as Error).message}`);
      continue;
    }
    const add = (
      kind: Kind,
      at: string,
      path: (string | number)[],
      inst: J,
      extra: Partial<Case> = {},
    ) => cases.push({ root: r, kind, at, path, inst, ...extra });
    add('valid', '', [], valid);
    const seen = new Set<string>();
    for (const { ptr, path, schema: s } of visits) {
      const key = `${ptr}|${path.join('/')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const here = getAt(valid, path);
      const at = `${ptr} @/${path.join('/')}`;
      if (s.example !== undefined) add('example', at, path, setAt(valid, path, s.example));
      if (Array.isArray(s.examples))
        s.examples.forEach((e: J, i: number) =>
          add('example', `${at}[${i}]`, path, setAt(valid, path, e)),
        );
      const nullable =
        typesOf(s).includes('null') ||
        (Array.isArray(s.enum) && s.enum.includes(null)) ||
        s.const === null;
      if (path.length && !nullable) add('null', at, path, setAt(valid, path, null));
      const wt = wrongTypeFor(s);
      if (wt !== undefined && (path.length || r.part !== 'path'))
        add('wrong-type', at, path, setAt(valid, path, wt));
      if (Array.isArray(s.enum))
        add(
          'enum',
          at,
          path,
          setAt(
            valid,
            path,
            typeof s.enum.find((x: J) => x !== null) === 'number' ? 987654 : '__not_in_enum__',
          ),
        );
      if ('const' in s)
        add(
          'const',
          at,
          path,
          setAt(
            valid,
            path,
            typeof s.const === 'string'
              ? `${s.const}_x`
              : typeof s.const === 'boolean'
                ? !s.const
                : '__not_const__',
          ),
        );
      if (typeof s.pattern === 'string') add('pattern', at, path, setAt(valid, path, '!!'));
      if (typeof s.minLength === 'number' && s.minLength > 0)
        add('minLength', at, path, setAt(valid, path, 'S'.repeat(s.minLength - 1)));
      if (typeof s.maxLength === 'number')
        add('maxLength', at, path, setAt(valid, path, 'S'.repeat(s.maxLength + 1)));
      if (typeof s.minimum === 'number')
        add('minimum', at, path, setAt(valid, path, s.minimum - 1));
      if (typeof s.exclusiveMinimum === 'number')
        add('minimum', at, path, setAt(valid, path, s.exclusiveMinimum));
      if (typeof s.maximum === 'number')
        add('maximum', at, path, setAt(valid, path, s.maximum + 1));
      if (typeof s.exclusiveMaximum === 'number')
        add('maximum', at, path, setAt(valid, path, s.exclusiveMaximum));
      if (typesOf(s).includes('integer'))
        add(
          'non-integer',
          at,
          path,
          setAt(valid, path, (typeof here === 'number' ? here : 1) + 0.5),
        );
      if (typeof s.maxItems === 'number' && Array.isArray(here))
        add(
          'maxItems',
          at,
          path,
          setAt(
            valid,
            path,
            Array.from({ length: s.maxItems + 1 }, () => clone(here[0])),
          ),
        );
      if (typeof s.minItems === 'number' && s.minItems > 0 && Array.isArray(here))
        add('minItems', at, path, setAt(valid, path, here.slice(0, s.minItems - 1)));
      if (
        typeof s.minProperties === 'number' &&
        s.minProperties > 0 &&
        here &&
        typeof here === 'object'
      )
        add('minProperties', at, path, setAt(valid, path, {}));
      if (typeof s.format === 'string') {
        add('format', at, path, setAt(valid, path, `not-a-${s.format}`));
        for (const [vname, value] of Object.entries(FORMAT_VALUES[s.format] ?? {}))
          add('format-value', at, path, setAt(valid, path, value), {
            vname,
            format: s.format,
            value,
          });
      }
      if (isObj(s) && here && typeof here === 'object' && !Array.isArray(here)) {
        for (const k of s.required ?? [])
          add('drop-required', `${at} -${k}`, [...path, k], delAt(valid, [...path, k]));
        if (!(r.part === 'header' && path.length === 0))
          add(
            'unknown-key',
            at,
            [...path, 'synth_unknown_key'],
            setAt(valid, [...path, 'synth_unknown_key'], 'SYNTHETIC'),
          );
      }
    }
    if (r.part === 'schema' || r.part === 'body' || r.part === 'response') {
      // contract examples at the media type and the component
      const holder = r.part === 'schema' ? undefined : getPtr(doc, r.ptr.replace(/\/schema$/, ''));
      if (holder?.example !== undefined) add('example', 'media', [], holder.example);
      for (const [k, e] of Object.entries<J>(holder?.examples ?? {}))
        if (e?.value !== undefined) add('example', `media/${k}`, [], e.value);
    }
  }
  return { cases, defects };
}

export interface CaseResult {
  c: Case;
  zod: boolean;
  ajv: boolean;
}

export function runCases(
  cases: Case[],
  zodFor: (r: Root) => ZodLike | undefined,
  ajvFor: (r: Root) => (v: unknown) => boolean,
): { results: CaseResult[]; missing: string[] } {
  const results: CaseResult[] = [];
  const missing = new Set<string>();
  for (const c of cases) {
    const zs = zodFor(c.root);
    if (!zs) {
      missing.add(`${c.root.id} (${c.root.zodNames.join(' | ')})`);
      continue;
    }
    results.push({ c, zod: zs.safeParse(c.inst).success, ajv: ajvFor(c.root)(c.inst) });
  }
  return { results, missing: [...missing] };
}

/* ---- The owner-accepted exception classes (D-3 closure): instance classes, independent of any pointer ---- */

export interface ExceptionEntry {
  id: string;
  format: string;
  klass: string;
  reason: string;
  pr: number | string;
}

export const OWNER_EXCEPTIONS: ExceptionEntry[] = [
  {
    id: 'X-V1',
    format: 'date-time',
    klass: 'leap-second',
    reason: 'zod rejects second 60; RFC 3339 allows it (owner V1, D-3 2026-12-15)',
    pr: 11,
  },
  {
    id: 'X-V2',
    format: 'date-time',
    klass: 'lower-case-t-or-z',
    reason: 'zod requires upper-case T and Z; RFC 3339 NOTE allows lower case (owner V2)',
    pr: 11,
  },
  {
    id: 'X-V3',
    format: 'uuid',
    klass: 'version-not-1-to-8',
    reason: 'zod accepts only RFC 9562 versions 1-8 (owner V3, V4)',
    pr: 11,
  },
  {
    id: 'X-V5',
    format: 'uuid',
    klass: 'variant-not-10xx',
    reason: 'zod accepts only RFC 9562 variant 10xx (owner V5)',
    pr: 11,
  },
  {
    id: 'X-MAX',
    format: 'uuid',
    klass: 'max-uuid-upper-case',
    reason: 'zod accepts the Max UUID in lower case only (found by the decision-pack probe)',
    pr: 11,
  },
];

export function exceptionClassOf(format: string, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (format === 'date-time') {
    if (/:60(\.\d+)?(Z|z|[+-]\d\d:\d\d)$/.test(value)) return 'leap-second';
    if (/^\d{4}-\d{2}-\d{2}t/.test(value) || /z$/.test(value)) return 'lower-case-t-or-z';
  }
  if (
    format === 'uuid' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    if (/^f{8}-f{4}-f{4}-f{4}-f{12}$/i.test(value))
      return value === value.toLowerCase() ? undefined : 'max-uuid-upper-case';
    if (/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value)) return undefined;
    const ver = value[14]!.toLowerCase();
    const vr = value[19]!.toLowerCase();
    if (!'12345678'.includes(ver)) return 'version-not-1-to-8';
    if (!'89ab'.includes(vr)) return 'variant-not-10xx';
  }
  return undefined;
}

export interface Problems {
  unexplained: string[];
  entryWithoutReason: string[];
  unusedEntries: string[];
  used: Record<string, number>;
}

/** The AC-30 rule: a difference not listed fails; an entry without a reason fails; an entry matching no difference fails. */
export function evaluateExceptions(results: CaseResult[], entries: ExceptionEntry[]): Problems {
  const used: Record<string, number> = Object.fromEntries(entries.map((e) => [e.id, 0]));
  const unexplained: string[] = [];
  for (const { c, zod, ajv } of results) {
    if (zod === ajv) continue;
    const klass =
      c.kind === 'format-value' || c.kind === 'format' || c.kind === 'example'
        ? exceptionClassOf(c.format ?? '', c.value ?? getAt(c.inst, c.path))
        : undefined;
    const entry = klass
      ? entries.find((e) => e.format === c.format && e.klass === klass)
      : undefined;
    // an exception only covers "zod stricter" (zod rejects, Ajv accepts); never a request zod accepts and Ajv rejects
    if (entry && !zod && ajv) used[entry.id]!++;
    else
      unexplained.push(
        `${c.root.id} [${c.kind}] ${c.at}: zod=${zod} ajv=${ajv}${c.vname ? ` ${c.vname}` : ''}`,
      );
  }
  return {
    unexplained,
    entryWithoutReason: entries.filter((e) => !e.reason || !e.reason.trim()).map((e) => e.id),
    unusedEntries: entries.filter((e) => used[e.id] === 0).map((e) => e.id),
    used,
  };
}
export const problemCount = (p: Problems) =>
  p.unexplained.length + p.entryWithoutReason.length + p.unusedEntries.length;

export { roots, CorpusDefect, esc };

export interface Placement {
  root: Root;
  path: (string | number)[];
  valid: J;
}

/**
 * For each wanted schema-node pointer, find a root whose valid SYNTHETIC instance contains that node, and where. A node
 * that is a non-default branch of a oneOf wrapper is placed by substituting that branch's own valid value.
 */
export function findPlacements(
  doc: J,
  R: Root[],
  wanted: { ptr: string; node: J }[],
): Map<string, Placement> {
  const want = new Set(wanted.map((w) => w.ptr));
  const found = new Map<string, Placement>();
  const wrappers = new Map<string, Placement>();
  const order = [...R].sort(
    (a, b) => (a.part === 'schema' ? -1 : 0) - (b.part === 'schema' ? -1 : 0),
  );
  for (const r of order) {
    const visits: Visit[] = [];
    let valid: J;
    try {
      valid = synth(doc, r.baseSchema, r.ptr, [], visits);
    } catch {
      continue;
    }
    for (const p of r.params ?? [])
      if (!found.has(p.schemaPtr) && want.has(p.schemaPtr))
        found.set(p.schemaPtr, { root: r, path: [p.name], valid });
    for (const v of visits) {
      if (Array.isArray(v.schema.oneOf) && !wrappers.has(v.ptr))
        wrappers.set(v.ptr, { root: r, path: v.path, valid });
      if (!found.has(v.ptr) && want.has(v.ptr)) found.set(v.ptr, { root: r, path: v.path, valid });
    }
  }
  for (const n of wanted) {
    const m = /^(.*)\/oneOf\/(\d+)$/.exec(n.ptr);
    if (found.has(n.ptr) || !m) continue;
    const w = wrappers.get(m[1]!);
    if (w)
      found.set(n.ptr, {
        root: w.root,
        path: w.path,
        valid: setAt(w.valid, w.path, synth(doc, n.node, n.ptr)),
      });
  }
  return found;
}
