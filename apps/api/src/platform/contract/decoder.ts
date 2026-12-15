// Parameter decoding (spec §2.5.2 step 1). Path, query and header values arrive as strings; they are decoded with the
// schema type the contract declares, by this code and not by zod coercion. A value that does not decode stays a
// string, so the zod schema rejects it. Every pattern here is linear and every input is bounded by Node's 16 KiB
// request-head limit before it gets here.
import type { ContractParameter } from '@brandpilot/contracts/operations';
import type { ValidationFailedDetailsOutput } from '@brandpilot/contracts/zod';
import { REDACTED_KEY, SAFE_KEY } from './constants';
import type { RequestPart } from './operations';

/**
 * One entry of the contract's `ValidationFailedDetails.field_errors` (generated type). `path` is a JSON Pointer within
 * the location and never contains a submitted value.
 */
export type FieldError = ValidationFailedDetailsOutput['field_errors'][number];

const INTEGER = /^-?[0-9]+$/;
const JSON_NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;
// Longest JSON number text worth parsing; anything longer is left as a string for zod to reject.
const MAX_NUMBER_TEXT = 64;

/** A key as it may appear in a pointer sent to a client or written to a log. */
export const safeKey = (key: string): string => (SAFE_KEY.test(key) ? key : REDACTED_KEY);

/**
 * Decode one raw value with the parameter's declared schema type. Returns the decoded value, or the raw string
 * unchanged when it does not decode (zod then rejects it).
 * - `integer`: only `-?[0-9]+`, within the safe-integer range
 * - `number`: a JSON number literal
 * - `boolean`: only `true` or `false` (not JavaScript truthiness)
 * - `string` and anything else: unchanged
 */
export function decodeValue(schemaType: string, raw: string): unknown {
  switch (schemaType) {
    case 'integer': {
      if (raw.length > 17 || !INTEGER.test(raw)) return raw;
      const n = Number(raw);
      return Number.isSafeInteger(n) ? n : raw;
    }
    case 'number': {
      if (raw.length > MAX_NUMBER_TEXT || !JSON_NUMBER.test(raw)) return raw;
      const n = Number(raw);
      return Number.isFinite(n) ? n : raw;
    }
    case 'boolean':
      return raw === 'true' ? true : raw === 'false' ? false : raw;
    default:
      return raw;
  }
}

/** Decode one parameter from its raw occurrences (a query key may repeat). */
export function decodeParameter(
  param: Pick<ContractParameter, 'name' | 'schemaType' | 'itemsType'>,
  raw: readonly string[],
): { value?: unknown; error?: string } {
  if (raw.length === 0) return {};
  if (param.schemaType === 'array')
    return { value: raw.map((r) => decodeValue(param.itemsType ?? 'string', r)) };
  if (raw.length > 1) return { error: 'repeated_parameter' };
  return { value: decodeValue(param.schemaType, raw[0]!) };
}

export interface RawParameters {
  path: Record<string, string | undefined>;
  /** Every query key with all its values, in order. */
  query: Map<string, string[]>;
  /** Node's lower-cased header map. */
  header: Record<string, string | string[] | undefined>;
}
export interface DecodedParameters {
  values: Record<RequestPart, Record<string, unknown>>;
  errors: FieldError[];
}

/**
 * Decode the path, query and header parameters of one operation. Declared parameters are decoded under their contract
 * name; undeclared query keys are rejected (strict); undeclared headers are ignored (proxies add headers); header
 * names match case-insensitively.
 */
export function decodeParameters(
  parameters: readonly ContractParameter[],
  raw: RawParameters,
): DecodedParameters {
  const values: DecodedParameters['values'] = { path: {}, query: {}, header: {} };
  const errors: FieldError[] = [];
  const declaredQuery = new Set<string>();
  for (const p of parameters) {
    if (p.in === 'cookie') continue;
    let occurrences: string[];
    if (p.in === 'path') {
      const v = raw.path[p.name];
      occurrences = v === undefined ? [] : [v];
    } else if (p.in === 'query') {
      declaredQuery.add(p.name);
      occurrences = raw.query.get(p.name) ?? [];
    } else {
      const v = raw.header[p.name.toLowerCase()];
      occurrences = v === undefined ? [] : Array.isArray(v) ? v : [v];
    }
    const d = decodeParameter(p, occurrences);
    if (d.error) errors.push({ location: p.in, path: `/${safeKey(p.name)}`, code: d.error });
    else if ('value' in d) values[p.in][p.name] = d.value;
  }
  for (const key of raw.query.keys())
    if (!declaredQuery.has(key))
      errors.push({ location: 'query', path: `/${safeKey(key)}`, code: 'unrecognized_keys' });
  return { values, errors };
}

/** Every query key with all its values, from the raw request target (never from a framework query parser). */
export function parseQuery(target: string): Map<string, string[]> {
  const q = new Map<string, string[]>();
  const i = target.indexOf('?');
  if (i < 0) return q;
  for (const [k, v] of new URLSearchParams(target.slice(i + 1))) {
    const list = q.get(k);
    if (list) list.push(v);
    else q.set(k, [v]);
  }
  return q;
}
