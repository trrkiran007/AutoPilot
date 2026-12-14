#!/usr/bin/env node
// ARC-001 B0 round 2 evidence tooling (not pipeline code; never run in CI). Shared corpus builder for T5 and T6.
// Roots: every component schema, and every operation part (JSON request body; path, query and header parameters
// as one decoded object each, per spec §2.5.2; each operation's 2xx JSON response as orval exports it).
// For each root: Ajv 2020-12 (with ajv-formats) validator on the contract = the oracle; orval zod export = subject.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.cwd(), 'noop.js'));
export const YAML = require('yaml');
const Ajv2020 = require('ajv/dist/2020').default;
const addFormats = require('ajv-formats').default;

export async function load(contractPath, zodPath) {
  const doc = YAML.parse(readFileSync(contractPath, 'utf8'));
  const Z = await import(pathToFileURL(resolve(zodPath)).href);
  const ajv = new Ajv2020({ strict: false, allErrors: false, validateFormats: true });
  addFormats(ajv);
  ajv.addSchema(doc, 'urn:bp:c');
  return { doc, Z, ajv };
}

export const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
export const unesc = (s) => s.replace(/~1/g, '/').replace(/~0/g, '~');
export const getPtr = (doc, ptr) => ptr.replace(/^#\//, '').split('/').reduce((o, s) => o?.[unesc(s)], doc);
const P = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace'];

export function roots(ctx) {
  const { doc, Z, ajv } = ctx;
  const out = [];
  const v = (ptr) => ajv.getSchema(`urn:bp:c${ptr}`);
  for (const n of Object.keys(doc.components.schemas)) {
    const ptr = `#/components/schemas/${esc(n)}`;
    if (Z[n]?.safeParse) out.push({ id: `schema ${n}`, part: 'schema', request: false, ptr, zod: Z[n], ajv: v(ptr), zodName: n });
    else out.push({ id: `schema ${n}`, part: 'schema', missing: true, zodName: n });
  }
  for (const [p, item] of Object.entries(doc.paths)) {
    for (const m of METHODS) {
      const op = item[m];
      if (!op?.operationId) continue;
      const base = `#/paths/${esc(p)}`;
      const params = [];
      (item.parameters ?? []).forEach((x, i) => params.push([x, `${base}/parameters/${i}`]));
      (op.parameters ?? []).forEach((x, i) => params.push([x, `${base}/${m}/parameters/${i}`]));
      for (const loc of ['path', 'query', 'header']) {
        const ps = params.map(([x, ptr]) => (x.$ref ? [getPtr(doc, x.$ref), x.$ref] : [x, ptr])).filter(([x]) => x.in === loc);
        if (!ps.length) continue;
        const name = `${P(op.operationId)}${{ path: 'Params', query: 'QueryParams', header: 'Header' }[loc]}`;
        const schema = {
          type: 'object',
          properties: Object.fromEntries(ps.map(([x, ptr]) => [x.name, { $ref: `urn:bp:c${ptr}/schema` }])),
          required: ps.filter(([x]) => x.required).map(([x]) => x.name),
          additionalProperties: false,
        };
        const synthSchema = { type: 'object', properties: Object.fromEntries(ps.map(([x, ptr]) => [x.name, { $ref: `${ptr}/schema` }])), required: schema.required, additionalProperties: false };
        const examples = ps.flatMap(([x]) => [...(x.example !== undefined ? [[x.name, x.example]] : []), ...Object.values(x.examples ?? {}).map((e) => [x.name, e.value])]);
        out.push({ id: `${op.operationId} ${loc}`, op: op.operationId, part: loc, request: true, zodName: name, zod: Z[name], ajv: ajv.compile(schema), synthSchema, paramExamples: examples, missing: !Z[name] });
      }
      const rb = op.requestBody?.$ref ? getPtr(doc, op.requestBody.$ref) : op.requestBody;
      const rbBase = op.requestBody?.$ref ? op.requestBody.$ref : `${base}/${m}/requestBody`;
      if (rb?.content?.['application/json']) {
        const ptr = `${rbBase}/content/application~1json/schema`;
        const name = `${P(op.operationId)}Body`;
        out.push({ id: `${op.operationId} body`, op: op.operationId, part: 'body', request: true, ptr, zodName: name, zod: Z[name], ajv: v(ptr), media: rb.content['application/json'], missing: !Z[name] });
      }
      const ok = Object.entries(op.responses ?? {}).filter(([c]) => /^2/.test(c));
      for (const [code, r0] of ok) {
        const r = r0.$ref ? getPtr(doc, r0.$ref) : r0;
        if (!r?.content?.['application/json']) continue;
        const rBase = r0.$ref ? r0.$ref : `${base}/${m}/responses/${esc(code)}`;
        const ptr = `${rBase}/content/application~1json/schema`;
        const name = `${P(op.operationId)}Response`;
        out.push({ id: `${op.operationId} response ${code}`, op: op.operationId, part: 'response', request: false, ptr, zodName: name, zod: Z[name], ajv: v(ptr), media: r.content['application/json'], missing: !Z[name] });
      }
    }
  }
  return out;
}

// ---- valid-instance synthesiser: maximal (every optional property present), branch 0 of each oneOf ----------
export const PATTERN_VALUES = {
  '^([01][0-9]|2[0-3]):[0-5][0-9]$': '09:30',
  '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$': '29ABCDE1234F1Z5',
  '^[0-9]{6}$': '123456',
  '^[a-f0-9]{64}$': 'a'.repeat(64),
  '^[a-z0-9-]{3,48}$': 'synthetic-slug',
  '^[a-z][a-z0-9_.-]{1,63}$': 'synthetic_key',
  '^\\d{4}-\\d{2}$': '2026-12',
  '^job_[0-9A-Za-z]+$': 'job_SYNTH1',
  '^wait=([0-9]|10)$': 'wait=5',
};
export const FORMAT_VALUES = {
  uuid: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  'date-time': '2026-12-14T10:00:00+05:30',
  date: '2026-12-14',
  email: 'synthetic+1@example.test',
  uri: 'https://example.test/synthetic',
  'uri-reference': '/synthetic',
};
const typesOf = (s) => (Array.isArray(s.type) ? s.type : s.type === undefined ? [] : [s.type]);
export const isObjectNode = (s) => typesOf(s).includes('object') || (s.properties && typeof s.properties === 'object');

// Returns the instance; `visits` receives { ptr, path, schema } for every schema node visited (after $ref).
export function synth(doc, s, ptr, path, visits, depth = 0) {
  if (depth > 40) throw new Error(`too deep at ${ptr}`);
  if (s.$ref) {
    const r = s.$ref.replace(/^urn:bp:c/, '');
    return synth(doc, getPtr(doc, r), r, path, visits, depth + 1);
  }
  visits.push({ ptr, path, schema: s });
  if ('const' in s) return s.const;
  if (Array.isArray(s.enum)) return s.enum.find((x) => x !== null);
  if (s.oneOf) return synth(doc, s.oneOf[0], `${ptr}/oneOf/0`, path, visits, depth + 1);
  if (s.anyOf) return synth(doc, s.anyOf[0], `${ptr}/anyOf/0`, path, visits, depth + 1);
  if (s.allOf) {
    const o = {};
    s.allOf.forEach((x, i) => Object.assign(o, synth(doc, x, `${ptr}/allOf/${i}`, path, visits, depth + 1)));
    return o;
  }
  if (isObjectNode(s)) {
    const o = {};
    for (const [k, sub] of Object.entries(s.properties ?? {})) o[k] = synth(doc, sub, `${ptr}/properties/${esc(k)}`, [...path, k], visits, depth + 1);
    const ap = s.additionalProperties;
    if (ap && typeof ap === 'object') o.k1 = synth(doc, ap, `${ptr}/additionalProperties`, [...path, 'k1'], visits, depth + 1);
    else if (ap === true && !s.properties) o.k1 = 'SYNTHETIC';
    return o;
  }
  const t = typesOf(s).filter((x) => x !== 'null')[0];
  if (t === 'array') {
    const n = Math.max(1, s.minItems ?? 0);
    return Array.from({ length: n }, (_, i) => synth(doc, s.items ?? {}, `${ptr}/items`, [...path, i], i === 0 ? visits : [], depth + 1));
  }
  if (t === 'string') {
    if (s.pattern) {
      if (!(s.pattern in PATTERN_VALUES)) throw new Error(`no value for pattern ${s.pattern} at ${ptr}`);
      return PATTERN_VALUES[s.pattern];
    }
    if (s.format && FORMAT_VALUES[s.format]) return FORMAT_VALUES[s.format];
    const n = Math.min(Math.max(s.minLength ?? 0, 9), s.maxLength ?? 1e9);
    return 'S'.repeat(n) || 'S';
  }
  if (t === 'integer' || t === 'number') {
    let x = s.minimum ?? (s.exclusiveMinimum !== undefined ? s.exclusiveMinimum + 1 : 1);
    if (s.maximum !== undefined && x > s.maximum) x = s.maximum;
    return x;
  }
  if (t === 'boolean') return true;
  if (t === 'null') return null;
  return 'SYNTHETIC';
}

export const clone = (v) => structuredClone(v);
export function setAt(obj, path, val) {
  if (!path.length) return val;
  const o = clone(obj);
  let cur = o;
  for (const k of path.slice(0, -1)) cur = cur[k];
  cur[path[path.length - 1]] = val;
  return o;
}
export function delAt(obj, path) {
  const o = clone(obj);
  let cur = o;
  for (const k of path.slice(0, -1)) cur = cur[k];
  delete cur[path[path.length - 1]];
  return o;
}
export const getAt = (obj, path) => path.reduce((o, k) => o?.[k], obj);
