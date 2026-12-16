// The one error type the web client lets reach a component (spec §2.8). Its body is always a valid `Error` envelope:
// either the server's, parsed through the generated `Error` zod schema, or an `internal_error` envelope built here
// when the server's body was not one. Shapes come from the generated contract types; none is written by hand.
import {
  Error as ErrorEnvelope,
  type ErrorCodeOutput,
  type ErrorOutput,
} from '@brandpilot/contracts/zod';

/** The `X-Correlation-Id` header the client sends and the server echoes (spec §2.5.4). */
export const CORRELATION_HEADER = 'X-Correlation-Id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True if `value` is a UUID, the only form the contract's `CorrelationId` header takes (`format: uuid`). */
export const isUuid = (value: string | null | undefined): value is string =>
  typeof value === 'string' && UUID.test(value);

type Envelope = ErrorOutput['error'];

/**
 * A non-2xx response, or a response that broke the contract, as a typed error. It carries the envelope's `error` fields
 * under their contract (snake_case) names, plus the response's `status`; `body` is the whole validated envelope.
 */
export class ApiError extends globalThis.Error {
  override readonly name = 'ApiError';
  /** The HTTP status of the response. */
  readonly status: number;
  /** The full envelope, valid against the generated `Error` schema. */
  readonly body: ErrorOutput;
  readonly code: ErrorCodeOutput;
  readonly category: Envelope['category'];
  readonly retryable: Envelope['retryable'];
  readonly retry_after_seconds?: Envelope['retry_after_seconds'];
  readonly correlation_id: Envelope['correlation_id'];
  readonly details?: Envelope['details'];
  readonly docs_url?: Envelope['docs_url'];

  constructor(status: number, body: ErrorOutput, options?: { cause?: unknown }) {
    super(body.error.message, options);
    const e = body.error;
    this.status = status;
    this.body = body;
    this.code = e.code;
    this.category = e.category;
    this.retryable = e.retryable;
    this.correlation_id = e.correlation_id;
    if (e.retry_after_seconds !== undefined) this.retry_after_seconds = e.retry_after_seconds;
    if (e.details !== undefined) this.details = e.details;
    if (e.docs_url !== undefined) this.docs_url = e.docs_url;
  }
}

/** User-safe text for a response the client could not read as the contract describes it. */
export const INTERNAL_ERROR_MESSAGE = 'The server returned a response the app could not read.';

/**
 * An `internal_error` carrying the response's status, for a body that is not a valid envelope (or a success body
 * that broke the contract). The server's body never reaches a component; it stays on `cause` for debugging only.
 */
export function internalError(status: number, correlationId: string, cause?: unknown): ApiError {
  const body: ErrorOutput = {
    error: {
      code: 'internal_error',
      message: INTERNAL_ERROR_MESSAGE,
      category: 'internal',
      retryable: false,
      correlation_id: correlationId,
    },
  };
  return new ApiError(status, body, { cause });
}

/**
 * Maps the raw text of a non-2xx response through the generated `Error` schema. A valid envelope keeps its own code;
 * anything else (empty, not JSON, JSON of the wrong shape) becomes `internal_error` with the response's status.
 */
export function toApiError(status: number, rawBody: string, correlationId: string): ApiError {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch (cause) {
    return internalError(status, correlationId, cause);
  }
  const parsed = ErrorEnvelope.safeParse(json);
  return parsed.success
    ? new ApiError(status, parsed.data)
    : internalError(status, correlationId, parsed.error);
}
