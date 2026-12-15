import { randomUUID } from 'node:crypto';

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const ids = new WeakMap<object, string>();

/**
 * The request's correlation id: a valid UUID from `X-Correlation-Id`, or a new UUID v4 (spec §2.5.4). The contract's
 * `CorrelationId` header is `format: uuid`, so any other value (too long, markup, repeated header) is never echoed.
 * Computed once per request.
 */
export function correlationIdOf(req: { headers?: Record<string, unknown> }): string {
  const known = ids.get(req);
  if (known) return known;
  const sent = req.headers?.['x-correlation-id'];
  const id =
    typeof sent === 'string' && sent.length === 36 && UUID.test(sent) ? sent : randomUUID();
  ids.set(req, id);
  return id;
}
