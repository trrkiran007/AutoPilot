// Turning zod issues into what may leave the boundary: field errors for a client (422) and violations for the internal
// diagnostic (spec §2.5.3). Both are built from an allow-list (code, path, unrecognised key names); a zod issue's
// message, received value, input and nested errors are never read.
import { REDACTED_KEY, SAFE_KEY } from './constants';
import { safeKey, type FieldError } from './decoder';
import { COMPONENT_NAMES, escapePointer, type ZodIssueLike } from './operations';

/** The issue codes the diagnostic reports (spec §2.5.3); any other zod code is reported as `custom`. */
const REPORTED_CODES = new Set([
  'invalid_type',
  'invalid_value',
  'unrecognized_keys',
  'too_big',
  'too_small',
  'invalid_format',
  'invalid_union',
  'custom',
]);
export const reportedCode = (code: string): string => (REPORTED_CODES.has(code) ? code : 'custom');

export const MAX_FIELD_ERRORS = 50;
export const MAX_VIOLATIONS = 20;

const segment = (s: PropertyKey): string =>
  typeof s === 'number' ? String(s) : safeKey(String(s));

/** Field errors for a client: one per issue, and one per unrecognised key (so `/is_admin`, not `/`). */
export function fieldErrors(
  location: FieldError['location'],
  issues: ZodIssueLike[],
): FieldError[] {
  const out: FieldError[] = [];
  for (const issue of issues) {
    const base = issue.path.map((s) => `/${segment(s)}`).join('');
    const code = reportedCode(issue.code);
    if (issue.code === 'unrecognized_keys' && Array.isArray(issue.keys) && issue.keys.length)
      for (const k of issue.keys)
        out.push({ location, path: `${base}/${safeKey(String(k))}`, code });
    else out.push({ location, path: base, code });
  }
  return out;
}

export interface Violation {
  schema_path: string;
  instance_path: string;
  code: string;
  keys?: string[];
}

/* ---- walking a zod schema along an issue path, to name the contract location (schema_path) ---- */

interface ZodDefLike {
  type: string;
  shape?: Record<string, unknown>;
  catchall?: unknown;
  element?: unknown;
  valueType?: unknown;
  innerType?: unknown;
  in?: unknown;
  getter?: () => unknown;
}
const defOf = (s: unknown): ZodDefLike | undefined =>
  (s as { _zod?: { def?: ZodDefLike } } | undefined)?._zod?.def;
const WRAPPERS = new Set([
  'optional',
  'nullable',
  'default',
  'prefault',
  'nonoptional',
  'readonly',
  'catch',
]);

/**
 * The contract pointer and the redacted instance pointer for an issue path, walking the zod schema that produced it.
 * A component met on the way restarts the pointer at `#/components/schemas/<Name>`. Array indexes and map keys are
 * written `*`; past a union (whose branch is unknown) a key is written as itself only if it is a safe identifier.
 */
export function locate(
  root: unknown,
  rootPointer: string,
  path: PropertyKey[],
): { schema_path: string; instance_path: string } {
  let node: unknown = root;
  let ptr = rootPointer;
  let known = true;
  const inst: string[] = [];
  const settle = () => {
    for (let guard = 0; known && guard < 32; guard++) {
      const name = COMPONENT_NAMES.get(node as object);
      if (name) ptr = `#/components/schemas/${escapePointer(name)}`;
      const def = defOf(node);
      if (!def) return void (known = false);
      if (WRAPPERS.has(def.type)) node = def.innerType;
      else if (def.type === 'pipe') node = def.in;
      else if (def.type === 'lazy' && def.getter) node = def.getter();
      else return;
    }
  };
  settle();
  for (const seg of path) {
    const def = known ? defOf(node) : undefined;
    if (def?.type === 'object' && typeof seg === 'string' && def.shape && seg in def.shape) {
      node = def.shape[seg];
      ptr += `/properties/${escapePointer(seg)}`;
      inst.push(SAFE_KEY.test(seg) ? seg : REDACTED_KEY);
    } else if (def?.type === 'object' && def.catchall && defOf(def.catchall)?.type !== 'never') {
      node = def.catchall;
      ptr += '/additionalProperties';
      inst.push('*');
    } else if (def?.type === 'record') {
      node = def.valueType;
      ptr += '/additionalProperties';
      inst.push('*');
    } else if (def?.type === 'array') {
      node = def.element;
      ptr += '/items';
      inst.push('*');
    } else {
      known = false;
      inst.push(typeof seg === 'number' ? '*' : safeKey(String(seg)));
      continue;
    }
    settle();
  }
  return { schema_path: ptr, instance_path: inst.map((s) => `/${s}`).join('') };
}

/** Diagnostic violations for a response that failed its schema. */
export function violations(
  root: unknown,
  rootPointer: string,
  issues: ZodIssueLike[],
): Violation[] {
  return issues.map((issue) => {
    const v: Violation = {
      ...locate(root, rootPointer, issue.path),
      code: reportedCode(issue.code),
    };
    if (issue.code === 'unrecognized_keys' && Array.isArray(issue.keys))
      v.keys = issue.keys.map((k) => safeKey(String(k)));
    return v;
  });
}
