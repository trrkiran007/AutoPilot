// The web app's one API client (spec §2.8). Features import `api` and call typed methods only, for example
// `const { data } = await api.GET('/health')`. Every call:
//   - sends `X-Correlation-Id`, a fresh UUID v4 per request;
//   - rejects with `ApiError` on any non-2xx response, its body parsed through the generated `Error` zod schema; a body
//     that is not a valid envelope becomes `internal_error` with the response's status and never reaches a component;
//   - in development and tests only, checks a 2xx body against the operation's generated response schema and rejects
//     with `internal_error` if it breaks the contract (owner ruling D-7; production builds drop the check).
// Network failures (fetch itself throwing) are not mapped here; they reject with the platform's error.
import { createApiClient, type ApiClient } from '@brandpilot/contracts/client';
import { CORRELATION_HEADER, internalError, isUuid, toApiError } from './api-error';
import { checkSuccess } from './success-validation';

/** openapi-fetch's middleware type, as `@brandpilot/contracts/client` exposes it. */
export type Middleware = Parameters<ApiClient['use']>[0];

/** The base path of every contract operation. */
export const API_BASE_URL = '/api/v1';

/** The id this request was sent with, preferring the server's echo when it is a UUID (spec §2.5.4). */
function correlationIdOf(request: Request, response: Response): string {
  const echoed = response.headers.get(CORRELATION_HEADER);
  if (isUuid(echoed)) return echoed;
  return request.headers.get(CORRELATION_HEADER) ?? '';
}

/** Sends a fresh `X-Correlation-Id` (UUID v4) on every request. */
export const correlationIdMiddleware: Middleware = {
  onRequest({ request }) {
    request.headers.set(CORRELATION_HEADER, crypto.randomUUID());
    // SEAM(X-CSRF-Token): when auth lands (ADR-0011 / ADR-0018), unsafe methods (POST, PUT, PATCH, DELETE) on the cookie
    // session send `X-CSRF-Token` with the token the server returns at sign-in. Add it here or in a sibling
    // middleware registered in `createWebApiClient`. Not implemented in ARC-001 B4.
    return request;
  },
};

/** Turns every non-2xx response into a rejected `ApiError`, and (outside production) checks 2xx bodies. */
export const contractMiddleware: Middleware = {
  async onResponse({ request, response, schemaPath }) {
    const correlationId = correlationIdOf(request, response);
    if (!response.ok) {
      throw toApiError(response.status, await response.text(), correlationId);
    }
    if (!import.meta.env.PROD) {
      const violation = await checkSuccess(request.method, schemaPath, response);
      if (violation) throw internalError(response.status, correlationId, violation);
    }
    return undefined;
  },
};

/**
 * Creates a client with the web app's middleware. The app uses the single `api` below; this factory exists so a test
 * can point a client at a different base URL. `fetch` is looked up on each call, so a test may stub `globalThis.fetch`
 * after this module is loaded.
 */
export function createWebApiClient(options: { baseUrl?: string } = {}): ApiClient {
  const client = createApiClient({
    baseUrl: options.baseUrl ?? API_BASE_URL,
    fetch: (input: Request) => globalThis.fetch(input),
  });
  client.use(correlationIdMiddleware, contractMiddleware);
  return client;
}

/** The app's one API client. */
export const api: ApiClient = createWebApiClient();

export { ApiError } from './api-error';
