// Deterministic SYNTHETIC instance builder and mutation corpus, written from the contract and spec §2.7.2 only.
import { deref, esc, getPtr, operations, operationParams, jsonBodySchemaPtr, twoxxJson, Pascal, type J, type Operation } from './contract';

export const SYNTH = {
  uuid: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  dateTime: '2026-12-14T10:00:00Z',
  date: '2026-12-14',
  email: 'synthetic+1@example.test',
  uri: 'https://example.test/synth',
  uriRef: '/synth/path',
};

/** One valid sample per distinct pattern in the contract. An unknown pattern is a corpus defect, reported loudly. */
const PATTERN_SAMPLES: Record<string, string> = {
  '^\\d{4}-\\d{2}$': '2026-12',
  '^job_[0-9A-Za-z]+$': 'job_SYNTH1',
  '^wait=([0-9]|10)$': 'wait=10',
  '^[a-z][a-z0-9_.-]{1,63}$': 'synth.rule-key',
  '^[0-9]{6}$': '123456',
  '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$': '29ABCDE1234F1Z5',
  '^[a-z0-9-]{3,48}$': 'synth-workspace',
  '^([01][0-9]|2[0-3]):[0-5][0-9]$': '09:30',
  '^[a-f0-9]{64}$': 'a'.repeat(64),
};

export class CorpusDefect extends Error {}

const typesOf = (s: J): string[] => (Array.isArray(s.type) ? s.type : typeof s.type === 'string' ? [s.type] : []);

export interface Visit {
  ptr: string; // pointer of the schema node (after following $ref)
  path: (string | number)[]; // location of the instance inside the root instance
  schema: J;
}

export function synth(doc: J, schema0: J, ptr0: string, path0: (string | number)[] = [], visits: Visit[] = [], stack: string[] = []): J {
  let ptr = ptr0;
  let s = schema0;
  while (s && typeof s === 'object' && typeof s.$ref === 'string') {
    ptr = s.$ref;
    s = getPtr(doc, s.$ref);
  }
  visits.push({ ptr, path: path0, schema: s });
  if (s.const !== undefined) return s.const;
  if (Array.isArray(s.enum)) return s.enum.find((x: J) => x !== null) ?? null;
  if (Array.isArray(s.oneOf) && !s.type) {
    // first branch that is not a bare scalar loop; branch 0 is enough for a valid instance
    return synth(doc, s.oneOf[0], `${ptr}/oneOf/0`, path0, visits, stack);
  }
  const types = typesOf(s).filter((t) => t !== 'null');
  const t = types[0] ?? (s.properties ? 'object' : 'string');
  switch (t) {
    case 'string':
      return synthString(s, ptr);
    case 'integer':
    case 'number': {
      let n = typeof s.minimum === 'number' ? s.minimum : typeof s.exclusiveMinimum === 'number' ? s.exclusiveMinimum + 1 : 1;
      if (typeof s.maximum === 'number' && n > s.maximum) n = s.maximum;
      return n;
    }
    case 'boolean':
      return true;
    case 'array': {
      const n = Math.max(1, s.minItems ?? 0);
      return Array.from({ length: n }, () => synth(doc, s.items ?? {}, `${ptr}/items`, [...path0, 0], visits, stack));
    }
    case 'object': {
      const out: Record<string, J> = {};
      const recursing = stack.includes(ptr);
      const props = s.properties ?? {};
      for (const [k, sub] of Object.entries<J>(props)) {
        const required = (s.required ?? []).includes(k);
        if (recursing && !required) continue;
        out[k] = synth(doc, sub, `${ptr}/properties/${esc(k)}`, [...path0, k], visits, [...stack, ptr]);
      }
      const ap = s.additionalProperties;
      if (ap && typeof ap === 'object' && !recursing) {
        out['synth-key'] = synth(doc, ap, `${ptr}/additionalProperties`, [...path0, 'synth-key'], visits, [...stack, ptr]);
      }
      return out;
    }
    default:
      throw new CorpusDefect(`synth: unsupported type ${t} at ${ptr}`);
  }
}

function synthString(s: J, ptr: string): string {
  let v: string;
  if (s.format === 'uuid') v = SYNTH.uuid;
  else if (s.format === 'date-time') v = SYNTH.dateTime;
  else if (s.format === 'date') v = SYNTH.date;
  else if (s.format === 'email') v = SYNTH.email;
  else if (s.format === 'uri') v = SYNTH.uri;
  else if (s.format === 'uri-reference') v = SYNTH.uriRef;
  else if (s.format) throw new CorpusDefect(`synth: unknown format ${s.format} at ${ptr}`);
  else if (typeof s.pattern === 'string') {
    v = PATTERN_SAMPLES[s.pattern]!;
    if (v === undefined) throw new CorpusDefect(`synth: no sample for pattern ${s.pattern} at ${ptr}`);
  } else v = 'synth-value';
  if (typeof s.minLength === 'number') while (v.length < s.minLength) v += 'x';
  if (typeof s.maxLength === 'number' && v.length > s.maxLength) v = v.slice(0, s.maxLength);
  return v;
}

/* ------------------------------------------------------------------------------------------------------------- */
/* Roots: every schema reachable from an operation (AC-30), named as the generated zod exports are named (§2.2).     */
/* ------------------------------------------------------------------------------------------------------------- */

export interface Root {
  id: string;
  op?: string;
  part: 'schema' | 'body' | 'response' | 'path' | 'query' | 'header';
  request: boolean;
  /** pointer of the schema to validate with Ajv (for parameter parts: a synthetic object schema, see ajvSchema) */
  ptr: string;
  /** expected zod export names, in order of preference */
  zodNames: string[];
  /** schema for parameter parts, built by QA from the declared parameters */
  synthSchema?: J;
  baseSchema: J;
  /** parameter parts only: the contract pointer of each parameter's schema and its name in the decoded object */
  params?: { name: string; schemaPtr: string }[];
}

export function roots(doc: J): Root[] {
  const out: Root[] = [];
  for (const name of Object.keys(doc.components.schemas)) {
    const ptr = `#/components/schemas/${esc(name)}`;
    out.push({ id: `schema ${name}`, part: 'schema', request: false, ptr, zodNames: [name], baseSchema: doc.components.schemas[name] });
  }
  for (const o of operations(doc)) {
    const P = Pascal(o.id);
    const params = operationParams(doc, o);
    for (const [loc, suffix, part] of [['path', 'Params', 'path'], ['query', 'QueryParams', 'query'], ['header', 'Header', 'header']] as const) {
      const ps = params.filter((p) => p.in === loc);
      if (!ps.length) continue;
      const synthSchema: J = {
        type: 'object',
        additionalProperties: loc === 'header' ? true : false,
        required: ps.filter((p) => p.required).map((p) => p.name),
        properties: Object.fromEntries(ps.map((p) => [p.name, deref(doc, p.schema) && p.schema])),
      };
      out.push({ id: `${o.id} ${loc}`, op: o.id, part, request: true, ptr: `(${o.id} ${loc})`, zodNames: [`${P}${suffix}`], synthSchema, baseSchema: synthSchema, params: ps.map((p) => ({ name: p.name, schemaPtr: p.schemaPtr })) });
    }
    const bp = jsonBodySchemaPtr(doc, o);
    if (bp) out.push({ id: `${o.id} body`, op: o.id, part: 'body', request: true, ptr: bp, zodNames: [`${P}Body`], baseSchema: getPtr(doc, bp) });
    for (const r of twoxxJson(doc, o)) {
      out.push({ id: `${o.id} response ${r.code}`, op: o.id, part: 'response', request: false, ptr: r.ptr, zodNames: [`${P}Response`, `${P}Response${r.code}`], baseSchema: getPtr(doc, r.ptr) });
    }
  }
  return out;
}

export type { Operation };
