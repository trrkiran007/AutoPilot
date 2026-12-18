// The API's contract boundary (ARC-001 spec §2.5). Owned by bp-backend.
export {
  API_PREFIX,
  CORRELATION_HEADER,
  HEADERS_TIMEOUT_MS,
  JSON_BODY_LIMIT,
  REQUEST_TIMEOUT_MS,
} from './constants';
export { ContractOperation } from './contract-operation.decorator';
export { ContractModule } from './contract.module';
export { ContractRegistry, type BoundRoute } from './registry';
export { ContractInterceptor } from './contract.interceptor';
export { ContractExceptionFilter } from './contract-exception.filter';
export {
  decodeParameter,
  decodeParameters,
  decodeValue,
  type FieldError,
  type RawParameters,
} from './decoder';
export { BOUNDARY_FAULT_COUNTER, readContractViolations, VIOLATION_COUNTER } from './telemetry';
export { UnmatchedRouteHandler } from './unmatched-route';
export { IdempotencyConflictError, InvalidCursorError, UnauthenticatedError } from './errors';
export { successStatusOf } from './status';
