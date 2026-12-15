import {
  Injectable,
  RequestMethod,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants.js';
import { catchError, map, throwError, type Observable } from 'rxjs';
import { CORRELATION_HEADER } from './constants';
import { correlationIdOf } from './correlation';
import { decodeParameters, parseQuery } from './decoder';
import {
  RequestValidationError,
  ResponseContractViolation,
  UnsupportedMediaTypeError,
} from './errors';
import { fieldErrors, MAX_VIOLATIONS, violations } from './issues';
import type { OperationSpec, RequestPart } from './operations';
import { ContractRegistry } from './registry';
import {
  countBoundaryFault,
  countViolation,
  RELEASE,
  writeRecord,
  type BoundaryFaultReason,
} from './telemetry';

interface Req {
  method: string;
  url: string;
  originalUrl?: string;
  headers: Record<string, string | string[] | undefined>;
  params: Record<string, string | undefined>;
  body?: unknown;
}
interface Res {
  setHeader(name: string, value: string): void;
}

/**
 * A boundary fault that ends in the generic 500 without a response to validate: one allow-listed record (fixed reason,
 * no request data) and one count on `contract_boundary_faults_total{reason}` (never a response violation).
 */
function boundaryFault(
  id: string,
  reason: BoundaryFaultReason,
  operationId: string,
  op?: OperationSpec,
): void {
  writeRecord({
    event: 'contract.boundary_fault',
    level: 'error',
    correlation_id: id,
    reason,
    operation_id: operationId,
    ...(op ? { method: op.method, route: op.path } : {}),
    release: RELEASE,
  });
  countBoundaryFault(reason);
}

/** Media type of the request body, or undefined when the request has no body. */
function mediaTypeOf(req: Req): string | null | undefined {
  const type = req.headers['content-type'];
  const length = req.headers['content-length'];
  const hasBody =
    req.headers['transfer-encoding'] !== undefined || (length !== undefined && length !== '0');
  if (typeof type !== 'string') return hasBody ? null : undefined;
  return type.split(';', 1)[0]!.trim().toLowerCase();
}

/**
 * The contract boundary for every bound route (spec §2.5.2, §2.5.3). Before the handler: decode parameters, check the
 * media type, validate each request part with its generated zod schema, and hand the handler only the parsed values
 * (through Nest's own `@Body()`, `@Query()`, `@Param()` and `@Headers()`). After it: validate the response body
 * against the schema for its status; a violation is logged (redacted), counted, and replaced by the generic 500.
 */
@Injectable()
export class ContractInterceptor implements NestInterceptor {
  constructor(private readonly registry: ContractRegistry) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Req>();
    const res = context.switchToHttp().getResponse<Res>();
    const id = correlationIdOf(req);
    res.setHeader(CORRELATION_HEADER, id);

    const handler = context.getHandler();
    const op = this.registry.operationFor(handler);
    // Unreachable: the registry refuses to start with an unbound route. Fail closed all the same, and say so.
    if (!op) {
      boundaryFault(id, 'unbound_handler', 'unknown');
      return throwError(() => new ResponseContractViolation());
    }

    const restoreHeaders = this.validateRequest(op, req, id);
    const status = this.statusOf(handler, req.method);
    return next.handle().pipe(
      map((body) => {
        restoreHeaders();
        this.validateResponse(op, status, body, id);
        return body;
      }),
      catchError((e: unknown) => {
        restoreHeaders();
        return throwError(() => e);
      }),
    );
  }

  /** Validate and replace the request parts. Returns a function that gives the platform back the raw headers. */
  private validateRequest(op: OperationSpec, req: Req, id: string): () => void {
    const decoded = decodeParameters(op.parameters, {
      path: req.params ?? {},
      query: parseQuery(req.originalUrl ?? req.url),
      header: req.headers,
    });
    const errors = [...decoded.errors];
    const parsed: Partial<Record<RequestPart | 'body', unknown>> = {};
    for (const part of ['path', 'query', 'header'] as const) {
      const schema = op.schemas[part];
      if (!schema) continue;
      const r = schema.safeParse(decoded.values[part]);
      if (r.success) parsed[part] = r.data;
      else errors.push(...fieldErrors(part, r.error.issues));
    }

    if (op.requestBody && !op.bodyValidationExcluded) {
      const media = mediaTypeOf(req);
      if (media !== undefined && !op.requestBody.mediaTypes.includes(media ?? ''))
        throw new UnsupportedMediaTypeError();
      const schema = op.schemas.body;
      const r = schema?.safeParse(media === undefined ? undefined : req.body);
      if (!r) {
        // A JSON body with no generated schema: refuse, and say so.
        boundaryFault(id, 'missing_body_schema', op.id, op);
        throw new ResponseContractViolation();
      }
      if (r.success) parsed.body = r.data;
      else errors.push(...fieldErrors('body', r.error.issues));
    }
    if (errors.length) throw new RequestValidationError(errors);

    // Hand the handler only what the contract declares, parsed (spec §2.5.2 step 4).
    req.params = (parsed.path ?? {}) as Req['params'];
    Object.defineProperty(req, 'query', {
      value: parsed.query ?? {},
      configurable: true,
      enumerable: true,
      writable: true,
    });
    if (!op.bodyValidationExcluded) req.body = parsed.body;
    const raw = req.headers;
    // Lower-case names, as Node and @Headers('<name>') use them.
    req.headers = Object.fromEntries(
      Object.entries((parsed.header ?? {}) as Record<string, string>).map(([k, v]) => [
        k.toLowerCase(),
        v,
      ]),
    );
    return () => {
      req.headers = raw;
    };
  }

  private statusOf(handler: object, method: string): number {
    const declared: unknown = Reflect.getMetadata(HTTP_CODE_METADATA, handler);
    if (typeof declared === 'number') return declared;
    return method.toUpperCase() === RequestMethod[RequestMethod.POST] ? 201 : 200;
  }

  private validateResponse(op: OperationSpec, status: number, body: unknown, id: string): void {
    const route = { operation_id: op.id, method: op.method, route: op.path, status };
    let found: ReturnType<typeof violations>;
    if (op.success && String(status) === op.success.status) {
      const r = op.success.schema.safeParse(body);
      if (r.success) return;
      const pointer = `${op.pointer}/responses/${op.success.status}/content/application~1json/schema`;
      found = violations(op.success.schema, pointer, r.error.issues);
    } else {
      // A status the contract does not list as this operation's success response.
      found = [{ schema_path: `${op.pointer}/responses`, instance_path: '', code: 'custom' }];
    }
    writeRecord({
      event: 'contract.response_violation',
      level: 'error',
      correlation_id: id,
      ...route,
      violation_count: found.length,
      violations: found.slice(0, MAX_VIOLATIONS),
      release: RELEASE,
    });
    countViolation(op.id, found[0]!.code);
    throw new ResponseContractViolation();
  }
}
