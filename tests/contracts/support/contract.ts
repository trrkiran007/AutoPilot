// QA's own reading of the contract: its own YAML parser, its own walker, its own operation table. It imports no
// generated file (spec §4 "Oracle").
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { CONTRACT } from './repo';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type J = any;

export {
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
} from './lib.cjs';
export type { Operation, ParamInfo } from './lib.cjs';
import { esc, METHODS } from './lib.cjs';

export const loadDoc = (file: string = CONTRACT): J => YAML.parse(readFileSync(file, 'utf8'));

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
const SCHEMA_SINGLE_KEYS = [
  'additionalProperties',
  'unevaluatedProperties',
  'propertyNames',
  'items',
  'contains',
  'unevaluatedItems',
  'not',
  'if',
  'then',
  'else',
  'contentSchema',
] as const;
const SCHEMA_ARRAY_KEYS = ['prefixItems', 'allOf', 'anyOf', 'oneOf'] as const;

const typesOf = (n: J): string[] =>
  Array.isArray(n.type) ? n.type : typeof n.type === 'string' ? [n.type] : [];
export const isObjectNode = (n: J): boolean =>
  typesOf(n).includes('object') || n.properties !== undefined;
export const isCompositionNode = (n: J): boolean =>
  !isObjectNode(n) && (n.oneOf !== undefined || n.anyOf !== undefined || n.allOf !== undefined);

export function walkSchemas(doc: J): WalkNode[] {
  const out: WalkNode[] = [];
  const schema = (n: J, ptr: string) => {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return;
    if (isObjectNode(n)) {
      const ap = n.additionalProperties;
      out.push({
        ptr,
        kind: ap && typeof ap === 'object' ? 'map' : 'object',
        isObject: true,
        node: n,
      });
    } else if (isCompositionNode(n)) {
      const k = (['oneOf', 'anyOf', 'allOf'] as const).find((x) => n[x] !== undefined)!;
      out.push({ ptr, kind: k, isObject: false, node: n });
    }
    for (const k of SCHEMA_MAP_KEYS)
      for (const [name, v] of Object.entries<J>(n[k] ?? {})) schema(v, `${ptr}/${k}/${esc(name)}`);
    for (const k of SCHEMA_SINGLE_KEYS)
      if (n[k] && typeof n[k] === 'object') schema(n[k], `${ptr}/${k}`);
    for (const k of SCHEMA_ARRAY_KEYS)
      (n[k] ?? []).forEach((v: J, i: number) => schema(v, `${ptr}/${k}/${i}`));
  };
  const media = (m: J, ptr: string) => {
    if (!m || typeof m !== 'object') return;
    schema(m.schema, `${ptr}/schema`);
    for (const [k, e] of Object.entries<J>(m.encoding ?? {}))
      for (const [hk, h] of Object.entries<J>(e?.headers ?? {}))
        header(h, `${ptr}/encoding/${esc(k)}/headers/${esc(hk)}`);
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
      for (const [code, r] of Object.entries<J>(op.responses ?? {}))
        response(r, `${o}/responses/${esc(code)}`);
      callbacks(op.callbacks, `${o}/callbacks`);
    }
  };
  const callbacks = (cbs: J, ptr: string) => {
    for (const [name, cb] of Object.entries<J>(cbs ?? {}))
      for (const [expr, pi] of Object.entries<J>(cb ?? {}))
        if (!expr.startsWith('x-')) pathItem(pi, `${ptr}/${esc(name)}/${esc(expr)}`);
  };
  for (const [p, pi] of Object.entries<J>(doc.paths ?? {})) pathItem(pi, `#/paths/${esc(p)}`);
  for (const [p, pi] of Object.entries<J>(doc.webhooks ?? {})) pathItem(pi, `#/webhooks/${esc(p)}`);
  const c = doc.components ?? {};
  for (const [k, v] of Object.entries<J>(c.schemas ?? {}))
    schema(v, `#/components/schemas/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.parameters ?? {}))
    param(v, `#/components/parameters/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.requestBodies ?? {}))
    reqBody(v, `#/components/requestBodies/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.responses ?? {}))
    response(v, `#/components/responses/${esc(k)}`);
  for (const [k, v] of Object.entries<J>(c.headers ?? {}))
    header(v, `#/components/headers/${esc(k)}`);
  callbacks(c.callbacks, '#/components/callbacks');
  for (const [k, v] of Object.entries<J>(c.pathItems ?? {}))
    pathItem(v, `#/components/pathItems/${esc(k)}`);
  return out;
}

export const objectNodes = (doc: J): WalkNode[] => walkSchemas(doc).filter((w) => w.isObject);
export const objectClassOf = (n: J): string | undefined => n['x-bp-object-class'];
