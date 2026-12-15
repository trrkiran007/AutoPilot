/** The server base of the contract (`servers: /api/v1`), without slashes, as Nest's global prefix takes it. */
export const API_PREFIX = 'api/v1';

/** Reflect-metadata key that `@ContractOperation` writes on a handler. */
export const CONTRACT_OPERATION_METADATA = 'bp:contract-operation';

/** Correlation id header (contract `components/headers/CorrelationId`, `format: uuid`). */
export const CORRELATION_HEADER = 'X-Correlation-Id';

/**
 * Express JSON body limit. Oversized bodies are refused by the parser with 413 `payload_too_large` before any schema
 * or pattern sees them (spec §2.5.4, AC-55).
 */
export const JSON_BODY_LIMIT = '100kb';

/**
 * Key names that may appear in a field error or a diagnostic as they are; any other key is written as
 * `<redacted-key>` (spec §2.5.3). Linear: one character class, one bounded quantifier.
 */
export const SAFE_KEY = /^[A-Za-z0-9_.-]{1,64}$/;
export const REDACTED_KEY = '<redacted-key>';

/**
 * Node HTTP server timeouts (explicit, not Node's defaults of 60 s and 300 s): the whole request head must arrive within
 * `headersTimeout`, and the whole request within `requestTimeout`. OPS may tune them per environment.
 */
export const HEADERS_TIMEOUT_MS = 10_000;
export const REQUEST_TIMEOUT_MS = 30_000;
