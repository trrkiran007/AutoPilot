// Hand-written. A thin openapi-fetch factory typed by the generated `paths` (spec §2.4, §2.8). The web app's
// middleware (correlation id, CSRF, error mapping) lives in apps/web/src/app/api/ (ARC-001 B4), not here.
import createClient, { type ClientOptions } from 'openapi-fetch';
import type { paths } from './generated/types.gen.js';

export type ApiClient = ReturnType<typeof createClient<paths>>;

/** Creates a typed client for the BrandPilot API. `baseUrl` is the API root, for example `/api/v1`. */
export function createApiClient(options: ClientOptions = {}): ApiClient {
  return createClient<paths>(options);
}
