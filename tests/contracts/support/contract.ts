// QA's own reading of the contract: its own YAML parser, its own walker, its own operation table. It imports no
// generated file (spec §4 "Oracle").
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { CONTRACT } from './repo';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type J = any;

export const loadDoc = (file: string = CONTRACT): J => YAML.parse(readFileSync(file, 'utf8'));
export const esc = (s: string): string => s.replace(/~/g, '~0').replace(/\//g, '~1');
export const unesc = (s: string): string => s.replace(/~1/g, '/').replace(/~0/g, '~');
export const getPtr = (doc: J, ptr: string): J =>
  ptr
    .replace(/^#\/?/, '')
    .split('/')
    .filter((x) => x !== '')
    .reduce((o: J, k) => o?.[unesc(k)], doc);
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export const Pascal = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

export const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;

export interface Operation {
  id: string;
  method: string;
  path: string;
  op: J;
  pathItem: J;
  base: string; // JSON pointer to the operation
}

export function operations(doc: J): Operation[] {
  const out: Operation[] = [];
  for (const [path, item] of Object.entries<J>(doc.paths ?? {})) {
    for (const m of METHODS) {
      if (item[m]) out.push({ id: item[m].operationId, method: m, path, op: item[m], pathItem: item, base: `#/paths/${esc(path)}/${m}` });
    }
  }
  return out;
}

/** Resolve a local $ref (QA's own resolver; refs in this contract are all local, spec §1.3). */
export function deref(doc: J, node: J): J {
  let n = node;
  const seen = new Set<string>();
  while (n && typeof n === 'object' && typeof n.$ref === 'string') {
    if (seen.has(n.$ref)) throw new Error(`ref cycle ${n.$ref}`);
    seen.add(n.$ref);
    n = getPtr(doc, n.$ref);
  }
  return n;
}

export interface ParamInfo {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  schema: J;
  schemaPtr: string;
}

export function operationParams(doc: J, o: Operation): ParamInfo[] {
  const list: ParamInfo[] = [];
  const add = (arr: J[] | undefined, base: string) =>
    (arr ?? []).forEach((p, i) => {
      const ptr = p.$ref ? `${p.$ref}` : `${base}/${i}`;
      const r = deref(doc, p);
      list.push({ name: r.name, in: r.in, required: r.in === 'path' ? true : r.required === true, schema: r.schema, schemaPtr: `${ptr}/schema` });
    });
  add(o.pathItem.parameters, `#/paths/${esc(o.path)}/parameters`);
  add(o.op.parameters, `${o.base}/parameters`);
  // operation-level overrides path-level by (name,in)
  const m = new Map<string, ParamInfo>();
  for (const p of list) m.set(`${p.in}:${p.name}`, p);
  return [...m.values()];
}

export function jsonBodySchemaPtr(doc: J, o: Operation): string | undefined {
  const rb = o.op.requestBody;
  if (!rb) return undefined;
  const base = rb.$ref ? rb.$ref : `${o.base}/requestBody`;
  const r = deref(doc, rb);
  return r.content?.['application/json'] ? `${base}/content/application~1json/schema` : undefined;
}

export function twoxxJson(doc: J, o: Operation): { code: string; ptr: string }[] {
  const out: { code: string; ptr: string }[] = [];
  for (const [code, r0] of Object.entries<J>(o.op.responses ?? {})) {
    if (!/^2/.test(code)) continue;
    const r = deref(doc, r0);
    if (!r.content?.['application/json']) continue;
    const base = r0.$ref ? r0.$ref : `${o.base}/responses/${esc(code)}`;
    out.push({ code, ptr: `${base}/content/application~1json/schema` });
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------------------- */
/* The walker (AC-53 / AC-54 coverage statement). A $ref is never followed; siblings of $ref are traversed.        */
/* ------------------------------------------------------------------------------------------------------------- */

export interface WalkNode {
  ptr: string;
  kind: 'object' | 'map' | 'oneOf' | 'anyOf' | 'allOf';
  isObject: boolean;
  node: J;
}

const SCHEMA_MAP_KEYS = ['properties', 'patternProperties', 'dependentSchemas', '$defs'] as const;
const SCHEMA_SINGLE_KEYS = ['additionalProperties', 'unevaluatedProperties', 'propertyNames', 'items', 'contains', 'unevaluatedItems', 'not', 'if', 'then', 'else', 'contentSchema'] as const;
const SCHEMA_ARRAY_KEYS = ['prefixItems', 'allOf', 'anyOf', 'oneOf'] as const;

const typesOf = (n: J): string[] => (Array.isArray(n.type) ? n.type : typeof n.type === 'string' ? [n.type] : []);
export const isObjectNode = (n: J): boolean => typesOf(n).includes('object') || n.properties !== undefined;
export const isCompositionNode = (n: J): boolean =>
  !isObjectNode(n) && (n.oneOf !== undefined || n.anyOf !== undefined || n.allOf !== undefined);

export function walkSchemas(doc: J): WalkNode[] {
  const out: WalkNode[] = [];
  const schema = (n: J, ptr: string) => {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return;
    if (isObjectNode(n)) {
      const ap = n.additionalProperties;
      out.push({ ptr, kind: ap && typeof ap === 'object' ? 'map' : 'object', isObject: true, node: n });
    } else if (isCompositionNode(n)) {
      const k = (['oneOf', 'anyOf', 'allOf'] as const).find((x) => n[x] !== undefined)!;
      out.push({ ptr, kind: k, isObject: false, node: n });
    }
    for (const k of SCHEMA_MAP_KEYS) for (const [name, v] of Object.entries<J>(n[k] ?? {})) schema(v, `${ptr}/${k}/${esc(name)}`);
    for (const k of SCHEMA_SINGLE_KEYS) if (n[k] && typeof n[k] === 'object') schema(n[k], `${ptr}/${k}`);
    for (const k of SCHEMA_ARRAY_KEYS) (n[k] ?? []).forEach((v: J, i: number) => schema(v, `${ptr}/${k}/${i}`));
  };
  const media = (m: J, ptr: string) => {
    if (!m || typeof m !== 'object') return;
    schema(m.schema, `${ptr}/schema`);
    for (const [k, e] of Object.entries<J>(m.encoding ?? {})) for (const [hk, h] of Object.entries<J>(e?.headers ?? {})) header(h, `${ptr}/encoding/${esc(k)}/headers/${esc(hk)}`);
  };
  const content = (c: J, ptr: string) => {
    for (const [k, m] of Object.entries<J>(c ?? {})) media(m, `${ptr}/${esc(k)}`);
  };
  const param = (p: J, ptr: string) => {
    if (!p || typeof p !== 'object') return;
    schema(p.schema, `${ptr}/schema`);
    content(p.content, `${ptr}/content`);
  };
  const header = param;
  const reqBody = (b: J, ptr: string) => b && content(b.content, `${ptr}/content`);
  const response = (r: J, ptr: string) => {
    if (!r || typeof r !== 'object') return;
    for (const [k, h] of Object.entries<J>(r.headers ?? {})) header(h, `${ptr}/headers/${esc(k)}`);
    content(r.content, `${ptr}/content`);
  };
  const pathItem = (pi: J, ptr: string) => {
    if (!pi || typeof pi !== 'object') return;
    (pi.parameters ?? []).forEach((p: J, i: number) => param(p, `${ptr}/parameters/${i}`));
    for (const m of METHODS) {
      const op = pi[m];
      if (!op) continue;
      const o = `${ptr}/${m}`;
      (op.parameters ?? []).forEach((p: J, i: number) => param(p, `${o}/parameters/${i}`));
      reqBody(op.requestBody, `${o}/requestBody`);
      for (const [code, r] of Object.entries<J>(op.responses ?? {})) response(r, `${o}/responses/${esc(code)}`);
      callbacks(op.callbacks, `${o}/callbacks`);
    }
  };
  const callbacks = (cbs: J, ptr: string) => {
    for (const [name, cb] of Object.entries<J>(cbs ?? {})) for (const [expr, pi] of Object.entries<J>(cb ?? {})) if (!expr.startsWith('x-')) pathItem(pi, `${ptr}/${esc(name)}/${esc(expr)}`);
  };
  for (const [p, pi] of Object.entries<J>(doc.paths ?? {})) pathItem(pi, `#/paths/${esc(p)}`);
  for (const [p, pi] of Object.entries<J>(doc.webhooks ?? {})) pathItem(pi, `#/webhooks/${esc(p)}`);
  const c = doc.components ?? {};
  for (const [k, v] of Object.entries<J>(c.schemas ?? {})) schema(v, `#/components/schemas/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.parameters ?? {})) param(v, `#/components/parameters/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.requestBodies ?? {})) reqBody(v, `#/components/requestBodies/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.responses ?? {})) response(v, `#/components/responses/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.headers ?? {})) header(v, `#/components/headers/${esc(k)}`);
  callbacks(c.callbacks, '#/components/callbacks');
  for (const [k, v] of Object.entries<J>(c.pathItems ?? {})) pathItem(v, `#/components/pathItems/${esc(k)}`);
  return out;
}

export const objectNodes = (doc: J): WalkNode[] => walkSchemas(doc).filter((w) => w.isObject);
export const objectClassOf = (n: J): string | undefined => n['x-bp-object-class'];
