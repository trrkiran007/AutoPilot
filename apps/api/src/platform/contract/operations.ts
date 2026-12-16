// The contract as the boundary sees it: one entry per operation, joining the generated operations table
// (`@brandpilot/contracts/operations`) with the generated zod schemas (`@brandpilot/contracts/zod`). Both come only
// through the package exports (spec §2.4, AC-37).
import {
  contractOperations,
  type ContractOperation as ContractOperationTable,
  type ContractParameter,
  type ParameterLocation,
} from '@brandpilot/contracts/operations';
import * as generated from '@brandpilot/contracts/zod';

/** A zod issue, as far as the boundary reads it. Messages and received values are never read. */
export interface ZodIssueLike {
  code: string;
  path: PropertyKey[];
  keys?: string[];
}
export type SafeParseResult =
  { success: true; data: unknown } | { success: false; error: { issues: ZodIssueLike[] } };
export interface Schema {
  safeParse(value: unknown): SafeParseResult;
}

export type RequestPart = Exclude<ParameterLocation, 'cookie'>;

export interface OperationSpec {
  readonly id: string;
  readonly method: string;
  /** Contract path template, relative to `/api/v1`. */
  readonly path: string;
  readonly parameters: readonly ContractParameter[];
  readonly requestBody: ContractOperationTable['requestBody'];
  readonly responses: readonly string[];
  /** zod schema per request part; absent if the operation declares nothing in that part. */
  readonly schemas: Partial<Record<RequestPart | 'body', Schema>>;
  /** The success status the generated `<Op>Response` schema describes, and that schema. */
  readonly success: { status: string; schema: Schema } | null;
  /** JSON Pointer of the operation in the contract, for example `#/paths/~1jobs~1{jobId}/get`. */
  readonly pointer: string;
  /** Request body validation is skipped (webhooks: the signature is checked on the raw body first, spec §2.5.2). */
  readonly bodyValidationExcluded: boolean;
}

/**
 * Operations whose request body is not validated automatically, and why. The registry lists them; nothing is
 * excluded silently (spec §2.5.2).
 */
export const BODY_VALIDATION_EXCLUSIONS: Readonly<Record<string, string>> = {
  receiveWebhook:
    'Webhook bodies are verified against the provider signature on the raw body first (INT stories).',
};

const zod = generated as unknown as Record<string, unknown>;
const isSchema = (v: unknown): v is Schema =>
  typeof v === 'object' && v !== null && typeof (v as Schema).safeParse === 'function';
const pascal = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
export const escapePointer = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');

/** orval's export name for each part of an operation. */
const PART_SUFFIX: Record<RequestPart | 'body', string> = {
  path: 'Params',
  query: 'QueryParams',
  header: 'Header',
  body: 'Body',
};

function build(id: string, op: ContractOperationTable): OperationSpec {
  const name = pascal(id);
  const schemas: OperationSpec['schemas'] = {};
  for (const part of Object.keys(PART_SUFFIX) as (keyof typeof PART_SUFFIX)[]) {
    const s = zod[`${name}${PART_SUFFIX[part]}`];
    if (isSchema(s)) schemas[part] = s;
  }
  const successStatus = op.responses.find((r) => /^[23][0-9]{2}$/.test(r));
  const responseSchema = zod[`${name}Response`];
  return {
    id,
    method: op.method.toUpperCase(),
    path: op.path,
    parameters: op.parameters,
    requestBody: op.requestBody,
    responses: op.responses,
    schemas,
    success:
      successStatus && isSchema(responseSchema)
        ? { status: successStatus, schema: responseSchema }
        : null,
    pointer: `#/paths/${escapePointer(op.path)}/${op.method.toLowerCase()}`,
    bodyValidationExcluded: id in BODY_VALIDATION_EXCLUSIONS,
  };
}

const table = contractOperations as unknown as Record<string, ContractOperationTable>;

/** Every contract operation, keyed by operationId. */
export const OPERATIONS: ReadonlyMap<string, OperationSpec> = new Map(
  Object.entries(table).map(([id, op]) => [id, build(id, op)]),
);

/** Generated names that belong to an operation part (`GetJobParams`, `GetJobResponse`, ...), not to a component. */
const operationPartNames = new Set(
  [...OPERATIONS.keys()].flatMap((id) =>
    [...Object.values(PART_SUFFIX), 'Response'].map((s) => `${pascal(id)}${s}`),
  ),
);

/**
 * Component schema identity → name. orval emits one `export const <Name>` per component schema and reuses that
 * object wherever the contract `$ref`s it, so a schema met while walking a zod tree can be named, giving the
 * diagnostic a pointer into `#/components/schemas/<Name>` (spec §2.5.3).
 */
export const COMPONENT_NAMES: ReadonlyMap<object, string> = (() => {
  const m = new Map<object, string>();
  for (const [k, v] of Object.entries(zod))
    if (/^[A-Z]/.test(k) && !operationPartNames.has(k) && isSchema(v) && !m.has(v)) m.set(v, k);
  return m;
})();

/** The generated `Error` schema, used to check every envelope the boundary emits before it is sent. */
export const ERROR_SCHEMA: Schema = (() => {
  const s = zod.Error;
  if (!isSchema(s)) throw new Error('the generated contract has no Error schema');
  return s;
})();

/** The generated `ValidationFailedDetails` schema: the `details` of every 422 `validation_failed` the boundary emits. */
export const VALIDATION_FAILED_DETAILS_SCHEMA: Schema = (() => {
  const s = zod.ValidationFailedDetails;
  if (!isSchema(s)) throw new Error('the generated contract has no ValidationFailedDetails schema');
  return s;
})();
