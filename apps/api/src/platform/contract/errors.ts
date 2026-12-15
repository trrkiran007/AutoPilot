// The minimum error envelope of this story (spec §2.5.4, §6.2). Every message is fixed text: nothing a client sent,
// and nothing from an exception, reaches a response.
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

export interface Envelope {
  error: {
    code: string;
    message: string;
    category: string;
    retryable: boolean;
    correlation_id: string;
    details?: Record<string, unknown>;
  };
}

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
