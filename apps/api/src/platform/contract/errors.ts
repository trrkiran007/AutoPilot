// The minimum error envelope of this story (spec §2.5.4, §6.2). Every message is fixed text: nothing a client sent,
// and nothing from an exception, reaches a response.
import type { ErrorOutput } from '@brandpilot/contracts/zod';
import type { FieldError } from './decoder';
import { MAX_FIELD_ERRORS } from './issues';

/** A request part failed its contract schema: 422 `validation_failed`. */
export class RequestValidationError extends Error {
  constructor(readonly fieldErrors: FieldError[]) {
    super('request failed its contract schema');
    this.name = 'RequestValidationError';
  }
}

/** The request body's media type is not one the operation accepts: 415 `unsupported_media_type`. */
export class UnsupportedMediaTypeError extends Error {
  constructor() {
    super('unsupported media type');
    this.name = 'UnsupportedMediaTypeError';
  }
}

/** A handler's response failed its contract schema. Already logged and counted; the client gets the generic 500. */
export class ResponseContractViolation extends Error {
  constructor() {
    super('response failed its contract schema');
    this.name = 'ResponseContractViolation';
  }
}

/** No valid session: 401 `unauthenticated`. Carries nothing: the presented token is never part of an error. */
export class UnauthenticatedError extends Error {
  constructor() {
    super('unauthenticated');
    this.name = 'UnauthenticatedError';
  }
}

/** A cursor this API did not issue (or can no longer read): 422 `invalid_cursor`. */
export class InvalidCursorError extends Error {
  constructor() {
    super('invalid cursor');
    this.name = 'InvalidCursorError';
  }
}

/**
 * The Idempotency-Key was already used by a request that this one cannot replay: a different request (`retryable`
 * false), or one still running whose lock wait ran out (`retryable` true). 409 `idempotency_conflict`.
 */
export class IdempotencyConflictError extends Error {
  constructor(readonly retryable: boolean) {
    super('idempotency conflict');
    this.name = 'IdempotencyConflictError';
  }
}

/** The contract's `Error` envelope (generated type). */
export type Envelope = ErrorOutput;

export const GENERIC_MESSAGE = (correlationId: string) =>
  `Something went wrong on our side. If it keeps happening, quote reference ${correlationId}.`;

export function validationFailed(correlationId: string, errors: FieldError[]): Envelope {
  return {
    error: {
      code: 'validation_failed',
      message: 'The request does not match the API contract. See details.field_errors.',
      category: 'validation',
      retryable: false,
      correlation_id: correlationId,
      details: { field_errors: errors.slice(0, MAX_FIELD_ERRORS) },
    },
  };
}

export const unsupportedMediaType = (correlationId: string): Envelope => ({
  error: {
    code: 'unsupported_media_type',
    message: 'This operation accepts a JSON request body (Content-Type: application/json).',
    category: 'validation',
    retryable: false,
    correlation_id: correlationId,
  },
});

export const payloadTooLarge = (correlationId: string): Envelope => ({
  error: {
    code: 'payload_too_large',
    message: 'The request body is larger than this API accepts.',
    category: 'validation',
    retryable: false,
    correlation_id: correlationId,
  },
});

export const notFound = (correlationId: string): Envelope => ({
  error: {
    code: 'not_found',
    message: 'There is no such resource.',
    category: 'not_found',
    retryable: false,
    correlation_id: correlationId,
  },
});

/** The generic 500 (spec §2.5.3): fixed message, the correlation id, no details. */
export const internalError = (correlationId: string): Envelope => ({
  error: {
    code: 'internal_error',
    message: GENERIC_MESSAGE(correlationId),
    category: 'internal',
    retryable: false,
    correlation_id: correlationId,
  },
});

export const unauthenticated = (correlationId: string): Envelope => ({
  error: {
    code: 'unauthenticated',
    message: 'Sign in to continue.',
    category: 'auth',
    retryable: false,
    correlation_id: correlationId,
  },
});

export const invalidCursor = (correlationId: string): Envelope => ({
  error: {
    code: 'invalid_cursor',
    message: 'The cursor is not valid for this request. Start again without a cursor.',
    category: 'validation',
    retryable: false,
    correlation_id: correlationId,
  },
});

export const idempotencyConflict = (correlationId: string, retryable: boolean): Envelope => ({
  error: {
    code: 'idempotency_conflict',
    message: retryable
      ? 'A request with this Idempotency-Key is still being processed. Retry shortly with the same key and body.'
      : 'This Idempotency-Key was already used for a different request. Use a new key for a new request.',
    category: 'conflict',
    retryable,
    correlation_id: correlationId,
  },
});
