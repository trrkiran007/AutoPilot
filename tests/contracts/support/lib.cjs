'use strict';
// Shared, dependency-free QA helpers in plain CommonJS, so BOTH Vitest packages can use them (tests/contracts and
// apps/api, whose tsconfig is CommonJS and rooted at apps/api and so cannot import this directory's TypeScript).
// QA's own reading of the contract; it imports no generated file.
const esc = (s) => s.replace(/~/g, '~0').replace(/\//g, '~1');
const unesc = (s) => s.replace(/~1/g, '/').replace(/~0/g, '~');
const getPtr = (doc, ptr) =>
  ptr
    .replace(/^#\/?/, '')
    .split('/')
    .filter((x) => x !== '')
    .reduce((o, k) => (o == null ? undefined : o[unesc(k)]), doc);
const clone = (x) => JSON.parse(JSON.stringify(x));
const Pascal = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

function operations(doc) {
  const out = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const m of METHODS) {
      if (item[m])
        out.push({
          id: item[m].operationId,
          method: m,
          path,
          op: item[m],
          pathItem: item,
          base: `#/paths/${esc(path)}/${m}`,
        });
    }
  }
  return out;
}

function deref(doc, node) {
  let n = node;
  const seen = new Set();
  while (n && typeof n === 'object' && typeof n.$ref === 'string') {
    if (seen.has(n.$ref)) throw new Error(`ref cycle ${n.$ref}`);
    seen.add(n.$ref);
    n = getPtr(doc, n.$ref);
  }
  return n;
}

function operationParams(doc, o) {
  const list = [];
  const add = (arr, base) =>
    (arr ?? []).forEach((p, i) => {
      const ptr = p.$ref ? `${p.$ref}` : `${base}/${i}`;
      const r = deref(doc, p);
      list.push({
        name: r.name,
        in: r.in,
        required: r.in === 'path' ? true : r.required === true,
        schema: r.schema,
        schemaPtr: `${ptr}/schema`,
      });
    });
  add(o.pathItem.parameters, `#/paths/${esc(o.path)}/parameters`);
  add(o.op.parameters, `${o.base}/parameters`);
  const m = new Map();
  for (const p of list) m.set(`${p.in}:${p.name}`, p);
  return [...m.values()];
}

function jsonBodySchemaPtr(doc, o) {
  const rb = o.op.requestBody;
  if (!rb) return undefined;
  const base = rb.$ref ? rb.$ref : `${o.base}/requestBody`;
  const r = deref(doc, rb);
  return r.content?.['application/json'] ? `${base}/content/application~1json/schema` : undefined;
}

function twoxxJson(doc, o) {
  const out = [];
  for (const [code, r0] of Object.entries(o.op.responses ?? {})) {
    if (!/^2/.test(code)) continue;
    const r = deref(doc, r0);
    if (!r.content?.['application/json']) continue;
    const base = r0.$ref ? r0.$ref : `${o.base}/responses/${esc(code)}`;
    out.push({ code, ptr: `${base}/content/application~1json/schema` });
  }
  return out;
}

/* ------------------------- deterministic SYNTHETIC instance builder ------------------------- */
const SYNTH = {
  uuid: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  dateTime: '2026-12-14T10:00:00Z',
  date: '2026-12-14',
  email: 'synthetic+1@example.test',
  uri: 'https://example.test/synth',
  uriRef: '/synth/path',
};
const PATTERN_SAMPLES = {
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
class CorpusDefect extends Error {}
const typesOf = (s) =>
  Array.isArray(s.type) ? s.type : typeof s.type === 'string' ? [s.type] : [];

function synthString(s, ptr) {
  let v;
  if (s.format === 'uuid') v = SYNTH.uuid;
  else if (s.format === 'date-time') v = SYNTH.dateTime;
  else if (s.format === 'date') v = SYNTH.date;
  else if (s.format === 'email') v = SYNTH.email;
  else if (s.format === 'uri') v = SYNTH.uri;
  else if (s.format === 'uri-reference') v = SYNTH.uriRef;
  else if (s.format) throw new CorpusDefect(`synth: unknown format ${s.format} at ${ptr}`);
  else if (typeof s.pattern === 'string') {
    v = PATTERN_SAMPLES[s.pattern];
    if (v === undefined)
      throw new CorpusDefect(`synth: no sample for pattern ${s.pattern} at ${ptr}`);
  } else v = 'synth-value';
  if (typeof s.minLength === 'number') while (v.length < s.minLength) v += 'x';
  if (typeof s.maxLength === 'number' && v.length > s.maxLength) v = v.slice(0, s.maxLength);
  return v;
}

function synth(doc, schema0, ptr0, path0 = [], visits = [], stack = []) {
  let ptr = ptr0;
  let s = schema0;
  while (s && typeof s === 'object' && typeof s.$ref === 'string') {
    ptr = s.$ref;
    s = getPtr(doc, s.$ref);
  }
  visits.push({ ptr, path: path0, schema: s });
  if (s.const !== undefined) return s.const;
  if (Array.isArray(s.enum)) return s.enum.find((x) => x !== null) ?? null;
  if (Array.isArray(s.oneOf) && !s.type)
    return synth(doc, s.oneOf[0], `${ptr}/oneOf/0`, path0, visits, stack);
  const types = typesOf(s).filter((t) => t !== 'null');
  const t = types[0] ?? (s.properties ? 'object' : 'string');
  switch (t) {
    case 'string':
      return synthString(s, ptr);
    case 'integer':
    case 'number': {
      let n =
        typeof s.minimum === 'number'
          ? s.minimum
          : typeof s.exclusiveMinimum === 'number'
            ? s.exclusiveMinimum + 1
            : 1;
      if (typeof s.maximum === 'number' && n > s.maximum) n = s.maximum;
      return n;
    }
    case 'boolean':
      return true;
    case 'array': {
      const n = Math.max(1, s.minItems ?? 0);
      return Array.from({ length: n }, () =>
        synth(doc, s.items ?? {}, `${ptr}/items`, [...path0, 0], visits, stack),
      );
    }
    case 'object': {
      const out = {};
      const recursing = stack.includes(ptr);
      for (const [k, sub] of Object.entries(s.properties ?? {})) {
        const required = (s.required ?? []).includes(k);
        if (recursing && !required) continue;
        out[k] = synth(doc, sub, `${ptr}/properties/${esc(k)}`, [...path0, k], visits, [
          ...stack,
          ptr,
        ]);
      }
      const ap = s.additionalProperties;
      if (ap && typeof ap === 'object' && !recursing)
        out['synth-key'] = synth(
          doc,
          ap,
          `${ptr}/additionalProperties`,
          [...path0, 'synth-key'],
          visits,
          [...stack, ptr],
        );
      return out;
    }
    default:
      throw new CorpusDefect(`synth: unsupported type ${t} at ${ptr}`);
  }
}

function roots(doc) {
  const out = [];
  for (const name of Object.keys(doc.components.schemas)) {
    out.push({
      id: `schema ${name}`,
      part: 'schema',
      request: false,
      ptr: `#/components/schemas/${esc(name)}`,
      zodNames: [name],
      baseSchema: doc.components.schemas[name],
    });
  }
  for (const o of operations(doc)) {
    const P = Pascal(o.id);
    const params = operationParams(doc, o);
    for (const [loc, suffix] of [
      ['path', 'Params'],
      ['query', 'QueryParams'],
      ['header', 'Header'],
    ]) {
      const ps = params.filter((p) => p.in === loc);
      if (!ps.length) continue;
      const synthSchema = {
        type: 'object',
        additionalProperties: loc === 'header' ? true : false,
        required: ps.filter((p) => p.required).map((p) => p.name),
        properties: Object.fromEntries(ps.map((p) => [p.name, p.schema])),
      };
      out.push({
        id: `${o.id} ${loc}`,
        op: o.id,
        part: loc,
        request: true,
        ptr: `(${o.id} ${loc})`,
        zodNames: [`${P}${suffix}`],
        synthSchema,
        baseSchema: synthSchema,
        params: ps.map((p) => ({ name: p.name, schemaPtr: p.schemaPtr })),
      });
    }
    const bp = jsonBodySchemaPtr(doc, o);
    if (bp)
      out.push({
        id: `${o.id} body`,
        op: o.id,
        part: 'body',
        request: true,
        ptr: bp,
        zodNames: [`${P}Body`],
        baseSchema: getPtr(doc, bp),
      });
    for (const r of twoxxJson(doc, o)) {
      out.push({
        id: `${o.id} response ${r.code}`,
        op: o.id,
        part: 'response',
        request: false,
        ptr: r.ptr,
        zodNames: [`${P}Response`, `${P}Response${r.code}`],
        baseSchema: getPtr(doc, r.ptr),
      });
    }
  }
  return out;
}

module.exports = {
  esc,
  unesc,
  getPtr,
  clone,
  Pascal,
  METHODS,
  operations,
  deref,
  operationParams,
  jsonBodySchemaPtr,
  twoxxJson,
  SYNTH,
  CorpusDefect,
  synth,
  roots,
};
