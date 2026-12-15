// Hand-written. A thin openapi-fetch factory typed by the generated `paths` (spec §2.4, §2.8). The web app's
// middleware (correlation id, CSRF, error mapping) lives in apps/web/src/app/api/ (ARC-001 B4), not here.
//
// The runtime client is openapi-fetch's, unchanged. Only its method signatures are narrowed: openapi-fetch infers the
// whole `init` argument as a type parameter, so TypeScript's excess-property check never sees the body literal and
// `{ email, is_admin: true }` compiles. Here `init` has the concrete type for the path and method, so an undeclared
// key in a body (or params) literal is a type error (spec AC-14). Unknown paths and methods stay errors (AC-17).
import createClient, {
  type Client,
  type ClientOptions,
  type FetchResponse,
  type MaybeOptionalInit,
  type Middleware,
} from 'openapi-fetch';
import type { paths } from './generated/types.gen.js';

type Method = 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch' | 'trace';
type Media = `${string}/${string}`;

/** The contract paths that declare `M`. */
export type PathsWithMethod<M extends Method> = {
  [P in keyof paths]: paths[P] extends Record<M, object> ? P : never;
}[keyof paths];

/** The request options of one operation, exactly as the contract declares them. */
export type RequestInitFor<P extends keyof paths, M extends Method> = MaybeOptionalInit<
  paths[P],
  M
>;

type Args<I> = undefined extends I ? [init?: I] : [init: I];

type StrictMethod<M extends Method> = <P extends PathsWithMethod<M>>(
  url: P,
  ...init: Args<RequestInitFor<P, M>>
) => Promise<FetchResponse<paths[P][M] & object, RequestInitFor<P, M>, Media>>;

/** The typed client: openapi-fetch's, with exact request types per operation. */
export interface ApiClient {
  GET: StrictMethod<'get'>;
  PUT: StrictMethod<'put'>;
  POST: StrictMethod<'post'>;
  DELETE: StrictMethod<'delete'>;
  PATCH: StrictMethod<'patch'>;
  HEAD: StrictMethod<'head'>;
  OPTIONS: StrictMethod<'options'>;
  TRACE: StrictMethod<'trace'>;
  use(...middleware: Middleware[]): void;
  eject(...middleware: Middleware[]): void;
}

/** Creates a typed client for the BrandPilot API. `baseUrl` is the API root, for example `/api/v1`. */
export function createApiClient(options: ClientOptions = {}): ApiClient {
  const client: Client<paths> = createClient<paths>(options);
  return client as unknown as ApiClient;
}
