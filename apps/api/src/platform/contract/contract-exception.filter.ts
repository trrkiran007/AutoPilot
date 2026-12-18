import {
  Catch,
  HttpException,
  NotFoundException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { correlationIdOf } from './correlation';
import {
  IdempotencyConflictError,
  idempotencyConflict,
  internalError,
  invalidCursor,
  InvalidCursorError,
  notFound,
  payloadTooLarge,
  RequestValidationError,
  ResponseContractViolation,
  UnauthenticatedError,
  unauthenticated,
  UnsupportedMediaTypeError,
  unsupportedMediaType,
  validationFailed,
  type Envelope,
} from './errors';
import { sendEnvelope } from './send';
import { RELEASE, writeRecord } from './telemetry';

interface Req {
  headers: Record<string, unknown>;
}
interface Res {
  headersSent: boolean;
  status(code: number): Res;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  end(): void;
}

/** body-parser marks its errors with `type`; Nest wraps them (a SyntaxError or http-error) as the `cause`. */
function parserErrorType(e: unknown): string | undefined {
  for (let c: unknown = e, i = 0; c && i < 4; c = (c as { cause?: unknown }).cause, i++) {
    const t = (c as { type?: unknown }).type;
    if (typeof t === 'string') return t;
    if (c instanceof URIError) return 'uri.malformed';
  }
  return undefined;
}

/**
 * The global exception filter (spec §2.5.4). It emits the envelope for `validation_failed` (422),
 * `unsupported_media_type` (415), `idempotency_conflict` (409), `payload_too_large` (413) and `internal_error` (500), plus `not_found` (404) for a
 * route the app does not have, so the framework's default body (which quotes the URL) is never sent. Anything else is
 * the generic 500: nothing from an exception, a body or the request reaches the client.
 */
@Catch()
export class ContractExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Req>();
    const res = http.getResponse<Res>();
    const id = correlationIdOf(req);
    const [status, body] = this.map(exception, id);
    if (res.headersSent) return void res.end();
    // Checked against Error (and ValidationFailedDetails for a 422) before it is sent; see sendEnvelope.
    sendEnvelope(res, status, body, id);
  }

  private map(e: unknown, id: string): [number, Envelope] {
    if (e instanceof RequestValidationError) return [422, validationFailed(id, e.fieldErrors)];
    if (e instanceof UnauthenticatedError) return [401, unauthenticated(id)];
    if (e instanceof IdempotencyConflictError) return [409, idempotencyConflict(id, e.retryable)];
    if (e instanceof InvalidCursorError) return [422, invalidCursor(id)];
    if (e instanceof UnsupportedMediaTypeError) return [415, unsupportedMediaType(id)];
    if (e instanceof ResponseContractViolation) return [500, internalError(id)];
    if (e instanceof HttpException) {
      switch (parserErrorType(e)) {
        case 'entity.too.large':
          return [413, payloadTooLarge(id)];
        case 'charset.unsupported':
        case 'encoding.unsupported':
          return [415, unsupportedMediaType(id)];
        case 'uri.malformed':
          return [
            422,
            validationFailed(id, [{ location: 'path', path: '', code: 'invalid_encoding' }]),
          ];
        case undefined:
          break;
        default: // entity.parse.failed, request.size.invalid, ...: the body as a whole is not valid JSON
          return [
            422,
            validationFailed(id, [{ location: 'body', path: '', code: 'malformed_json' }]),
          ];
      }
      if (e instanceof NotFoundException) return [404, notFound(id)];
    }
    writeRecord({
      event: 'http.unhandled_exception',
      level: 'error',
      correlation_id: id,
      release: RELEASE,
    });
    return [500, internalError(id)];
  }
}
