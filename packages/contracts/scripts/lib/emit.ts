// In-repo generators: operations.gen.ts (spec §2.4) and type-conformance.gen.ts (spec §2.7.1). Both are pure
// functions of the parsed contract (and, for the conformance file, the names orval exported), in document order.
import { esc, getPtr, isObj, type Obj } from './common.ts';
import { METHODS } from './walker.ts';

const pascal = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);
const q = (s: string): string => JSON.stringify(s);

const deref = (doc: unknown, v: unknown): unknown => {
  let cur = v;
  const seen = new Set<string>();
  while (isObj(cur) && typeof cur.$ref === 'string' && !seen.has(cur.$ref)) {
    seen.add(cur.$ref);
    cur = getPtr(doc, cur.$ref);
  }
  return cur;
};

const typeOf = (doc: unknown, schema: unknown): string => {
  const s = deref(doc, schema);
  if (!isObj(s)) return 'unknown';
  const t = Array.isArray(s.type)
    ? s.type.filter((x) => x !== 'null')
    : s.type === undefined
      ? []
      : [s.type];
  return t.length === 1 ? String(t[0]) : t.length === 0 ? 'unknown' : t.map(String).join('|');
};

export interface Operation {
  id: string;
  method: string;
  path: string;
  /** Path-item parameters merged with the operation's (the operation wins on name and location). */
  params: Array<{ p: Obj; ptr: string }>;
  requestBody: Obj | undefined;
  responses: Obj;
}

export function operationsOf(doc: unknown): Operation[] {
  const ops: Operation[] = [];
  const paths = isObj(doc) && isObj(doc.paths) ? doc.paths : {};
  for (const path of Object.keys(paths)) {
    const item = paths[path];
    if (!isObj(item)) continue;
    const base = `#/paths/${esc(path)}`;
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op) || typeof op.operationId !== 'string') continue;
      const merged = new Map<string, { p: Obj; ptr: string }>();
      const add = (list: unknown, prefix: string): void => {
        if (!Array.isArray(list)) return;
        list.forEach((raw, i) => {
          const ref = isObj(raw) && typeof raw.$ref === 'string' ? raw.$ref : undefined;
          const p = deref(doc, raw);
          if (isObj(p))
            merged.set(`${String(p.in)} ${String(p.name)}`, { p, ptr: ref ?? `${prefix}/${i}` });
        });
      };
      add(item.parameters, `${base}/parameters`);
      add(op.parameters, `${base}/${m}/parameters`);
      const rb = deref(doc, op.requestBody);
      ops.push({
        id: op.operationId,
        method: m.toUpperCase(),
        path,
        params: [...merged.values()],
        requestBody: isObj(rb) ? rb : undefined,
        responses: isObj(op.responses) ? op.responses : {},
      });
    }
  }
  return ops;
}

/** operations.gen.ts: operationId → method, path, parameters, request body media types, response statuses. */
export function emitOperations(doc: unknown): string {
  const lines: string[] = [
    "export type ParameterLocation = 'path' | 'query' | 'header' | 'cookie';",
    '',
    'export interface ContractParameter {',
    '  readonly name: string;',
    '  readonly in: ParameterLocation;',
    '  readonly required: boolean;',
    "  /** The schema's JSON type (`null` dropped from a type array); `unknown` if it declares none. */",
    '  readonly schemaType: string;',
    '  /** For `schemaType: array`, the JSON type of the items. */',
    '  readonly itemsType?: string;',
    '}',
    '',
    'export interface ContractOperation {',
    '  readonly method: string;',
    "  /** The contract's path template, relative to the server base `/api/v1`. */",
    '  readonly path: string;',
    '  readonly parameters: readonly ContractParameter[];',
    '  readonly requestBody: { readonly mediaTypes: readonly string[]; readonly required: boolean } | null;',
    '  /** Response status keys as the contract lists them (`200`, `4XX`, `default`). */',
    '  readonly responses: readonly string[];',
    '}',
    '',
    '/** Every operation in the contract, keyed by operationId, in document order (spec §2.4, §2.5.1). */',
    'export const contractOperations = {',
  ];
  for (const op of operationsOf(doc)) {
    lines.push(`  ${q(op.id)}: {`);
    lines.push(`    method: ${q(op.method)},`);
    lines.push(`    path: ${q(op.path)},`);
    lines.push('    parameters: [');
    for (const { p } of op.params) {
      const t = typeOf(doc, p.schema);
      const s = deref(doc, p.schema);
      const items = t === 'array' && isObj(s) ? `, itemsType: ${q(typeOf(doc, s.items))}` : '';
      lines.push(
        `      { name: ${q(String(p.name))}, in: ${q(String(p.in))}, required: ${p.required === true}, schemaType: ${q(t)}${items} },`,
      );
    }
    lines.push('    ],');
    const rb = op.requestBody;
    if (rb && isObj(rb.content))
      lines.push(
        `    requestBody: { mediaTypes: [${Object.keys(rb.content).map(q).join(', ')}], required: ${rb.required === true} },`,
      );
    else lines.push('    requestBody: null,');
    lines.push(`    responses: [${Object.keys(op.responses).map(q).join(', ')}],`);
    lines.push('  },');
  }
  lines.push('} as const satisfies Record<string, ContractOperation>;', '');
  lines.push('export type ContractOperationId = keyof typeof contractOperations;', '');
  return lines.join('\n');
}

const JSON_MT = 'application/json';

/**
 * Non-required members of a part that carry a `default` (spec §2.7.1: normalised by DefaultsOptional). zod's
 * `.default()` makes them required in `z.output`. openapi-typescript 7.13.0 (`defaultNonNullable`) makes them
 * required too in schema objects, so there is nothing to normalise, except in parameters and in inline request
 * bodies, where it leaves them optional (B0 round 2 T7, §5.3: 33 query parameters and exportAuditEvents.format).
 * So only those two places are normalised; anything else that differs fails typecheck.
 */
function defaulted(doc: unknown, schema: unknown): string[] {
  if (isObj(schema) && typeof schema.$ref === 'string') return [];
  const s = schema;
  if (!isObj(s) || !isObj(s.properties)) return [];
  const req = Array.isArray(s.required) ? s.required : [];
  return Object.entries(s.properties)
    .filter(([k, v]) => !req.includes(k) && isObj(v) && v.default !== undefined)
    .map(([k]) => k);
}

/**
 * type-conformance.gen.ts (spec §2.7.1): for every operation's JSON request body, path, query and header
 * parameters and 2xx JSON responses, and every component schema, `z.output` of the zod schema and the
 * openapi-typescript type are mutually assignable. Throws if orval did not export a schema the contract needs.
 */
export function emitTypeConformance(doc: unknown, zodExports: Set<string>): string {
  const rows: string[] = [];
  const missing: string[] = [];
  const row = (label: string, zodName: string, ots: string, keys: string[]): void => {
    if (!zodExports.has(zodName)) {
      missing.push(`${zodName} (${label})`);
      return;
    }
    const zo = keys.length
      ? `DefaultsOptional<output<typeof Z.${zodName}>, ${keys.map(q).join(' | ')}>`
      : `output<typeof Z.${zodName}>`;
    rows.push(
      `  ${q(label)}: [Sub<${zo}, ${ots}>, Sub<${ots}, ${zo}>, Sub<Equal<${zo}, ${ots}>, true>];`,
    );
  };
  const schemas =
    isObj(doc) && isObj(doc.components) && isObj(doc.components.schemas)
      ? doc.components.schemas
      : {};
  for (const n of Object.keys(schemas)) row(`schema ${n}`, n, `components['schemas'][${q(n)}]`, []);
  for (const op of operationsOf(doc)) {
    const O = `operations[${q(op.id)}]`;
    for (const loc of ['path', 'query', 'header'] as const) {
      const ps = op.params.filter(({ p }) => p.in === loc);
      if (!ps.length) continue;
      const suffix = { path: 'Params', query: 'QueryParams', header: 'Header' }[loc];
      const keys = ps
        .filter(
          ({ p }) =>
            p.required !== true &&
            isObj(deref(doc, p.schema)) &&
            (deref(doc, p.schema) as Obj).default !== undefined,
        )
        .map(({ p }) => String(p.name));
      row(
        `${op.id} ${loc}`,
        `${pascal(op.id)}${suffix}`,
        `NonNullable<${O}['parameters'][${q(loc)}]>`,
        keys,
      );
    }
    const rb = op.requestBody;
    if (rb && isObj(rb.content) && isObj(rb.content[JSON_MT]))
      row(
        `${op.id} body`,
        `${pascal(op.id)}Body`,
        `JsonBody<${O}['requestBody']>`,
        defaulted(doc, (rb.content[JSON_MT] as Obj).schema),
      );
    for (const [code, r0] of Object.entries(op.responses)) {
      if (!/^2/.test(code)) continue;
      const r = deref(doc, r0);
      if (!isObj(r) || !isObj(r.content) || !isObj(r.content[JSON_MT])) continue;
      const status = /^\d+$/.test(code) ? code : q(code);
      row(
        `${op.id} response ${code}`,
        `${pascal(op.id)}Response`,
        `JsonBody<${O}['responses'][${status}]>`,
        [],
      );
    }
  }
  if (missing.length) throw new Error(`orval did not export these schemas: ${missing.join(', ')}`);
  return [
    "import type { output } from 'zod';",
    "import type { components, operations } from './types.gen.js';",
    "import type * as Z from './zod.gen.js';",
    '',
    '/** `A`, if `A` is assignable to `B`; a compile error naming the row otherwise. */',
    'type Sub<A extends B, B> = A;',
    '/** Flattens intersections, recursively, so two spellings of one type compare equal. */',
    'type Norm<T> = T extends readonly (infer E)[] ? Norm<E>[] : T extends object ? { [K in keyof T]: Norm<T[K]> } : T;',
    '/**',
    ' * Identical types after Norm. Mutual assignability alone misses an extra optional member on one side (AC-42).',
    ' */',
    'type Equal<A, B> =',
    '  (<T>() => T extends Norm<A> ? 1 : 2) extends <T>() => T extends Norm<B> ? 1 : 2 ? true : false;',
    '/** The JSON body of a request body or response object. */',
    "type JsonBody<T> = NonNullable<T> extends { content: { 'application/json': infer B } } ? B : never;",
    '/**',
    ' * Spec §2.7.1 normaliser: a non-required member with a `default` is required in `z.output` and optional in',
    ' * the openapi-typescript type. K lists those members of the part.',
    ' */',
    'type DefaultsOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;',
    '',
    '/**',
    ' * One row per operation part and component schema: `z.output` of the generated zod schema and the',
    ' * openapi-typescript type must be mutually assignable. `pnpm typecheck` fails at the row that disagrees.',
    ' */',
    'export interface TypeConformance {',
    ...rows,
    '}',
    '',
  ].join('\n');
}
