// Development and test only (owner ruling D-7, spec §2.8): every success response is checked against the generated
// `<Operation>Response` zod schema. `client.ts` calls this only behind `!import.meta.env.PROD`, so a production build
// drops the call and everything here. Production shadow validation is ARC-003, not this story.
import { contractOperations, type ContractOperation } from '@brandpilot/contracts/operations';
import * as generated from '@brandpilot/contracts/zod';

interface Schema {
  safeParse(value: unknown): { success: true } | { success: false; error: unknown };
}

const isSchema = (v: unknown): v is Schema =>
  typeof v === 'object' && v !== null && typeof (v as Schema).safeParse === 'function';

const schemas = generated as unknown as Record<string, unknown>;
const pascal = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/**
 * `METHOD /path/template` → the operation's success status and its generated response schema. Built on first use, not
 * at module load, so a production build (which never calls `checkSuccess`) keeps none of it.
 */
let successTable: Map<string, { status: string; schema: Schema }> | undefined;
function successFor(key: string): { status: string; schema: Schema } | undefined {
  successTable ??= new Map(
    Object.entries(contractOperations as unknown as Record<string, ContractOperation>).flatMap(
      ([id, op]) => {
        const status = op.responses.find((r) => /^2[0-9]{2}$/.test(r));
        const schema = schemas[`${pascal(id)}Response`];
        return status && isSchema(schema)
          ? [[`${op.method.toUpperCase()} ${op.path}`, { status, schema }] as const]
          : [];
      },
    ),
  );
  return successTable.get(key);
}

/** Why a success response broke the contract; `undefined` if it did not. */
export type SuccessViolation =
  | { reason: 'unknown_operation' }
  | { reason: 'unexpected_status'; expected: string }
  | { reason: 'invalid_json'; error: unknown }
  | { reason: 'schema_mismatch'; error: unknown };

/**
 * Checks a 2xx response against the contract. The body is read from a clone, so the caller's response is untouched.
 * A body with a non-JSON content type (for example `text/event-stream`, which never ends) is not checked and never
 * read: the zod schemas describe JSON only. A response with no body (202, 204) is checked as `undefined`.
 */
export async function checkSuccess(
  method: string,
  schemaPath: string,
  response: Response,
): Promise<SuccessViolation | undefined> {
  const entry = successFor(`${method.toUpperCase()} ${schemaPath}`);
  if (!entry) return { reason: 'unknown_operation' };
  if (String(response.status) !== entry.status)
    return { reason: 'unexpected_status', expected: entry.status };
  const type = response.headers.get('Content-Type');
  const json = type !== null && /[/+]json\b/i.test(type);
  // Decided from the headers alone, before any read: reading a stream body would wait for it to end.
  if (type !== null && !json) return undefined;
  const raw = response.body === null ? '' : await response.clone().text();
  let body: unknown;
  if (raw !== '') {
    if (!json) return undefined;
    try {
      body = JSON.parse(raw);
    } catch (error) {
      return { reason: 'invalid_json', error };
    }
  }
  const parsed = entry.schema.safeParse(body);
  return parsed.success ? undefined : { reason: 'schema_mismatch', error: parsed.error };
}
