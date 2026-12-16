import { CORRELATION_HEADER } from './constants';
import { internalError, type Envelope } from './errors';
import { ERROR_SCHEMA, VALIDATION_FAILED_DETAILS_SCHEMA } from './operations';
import { recordBoundaryFault } from './telemetry';

export interface EnvelopeResponse {
  status(code: number): EnvelopeResponse;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
}

/** True if the envelope is a contract `Error`, and, for `validation_failed`, its `details` a `ValidationFailedDetails`. */
export function conformsToContract(body: Envelope): boolean {
  if (!ERROR_SCHEMA.safeParse(body).success) return false;
  if (body.error.code !== 'validation_failed') return true;
  return VALIDATION_FAILED_DETAILS_SCHEMA.safeParse(body.error.details).success;
}

/**
 * Send an error envelope from the boundary: the correlation id header, then the body, but only once the body passes the
 * contract's schemas. One that does not is never sent: the boundary records a `contract.boundary_fault`
 * (`reason: invalid_envelope`) and sends the generic 500 instead.
 */
export function sendEnvelope(
  res: EnvelopeResponse,
  status: number,
  body: Envelope,
  correlationId: string,
): void {
  res.setHeader(CORRELATION_HEADER, correlationId);
  if (!conformsToContract(body)) {
    recordBoundaryFault(correlationId, 'invalid_envelope');
    return void res.status(500).json(internalError(correlationId));
  }
  res.status(status).json(body);
}
