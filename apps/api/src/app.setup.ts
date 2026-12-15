import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  API_PREFIX,
  HEADERS_TIMEOUT_MS,
  JSON_BODY_LIMIT,
  REQUEST_TIMEOUT_MS,
} from './platform/contract';

export { API_PREFIX };

/** Options for `NestFactory.create`: Nest's default body parsers are off; configureApp registers JSON only. */
export const APP_OPTIONS = { bodyParser: false } as const;

// Never matches a request, so no form body is ever parsed (and Nest adds no default urlencoded parser either).
const NO_CONTENT_TYPE = () => false;

// Shared by main.ts and the tests, so a broken prefix, parser or limit fails a test. The contract boundary itself
// (registry, interceptor, exception filter, unmatched-route envelope) is installed globally by ContractModule.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  const express = app as NestExpressApplication;
  // The only body parser: JSON, with an explicit limit. An oversized body is refused with 413 `payload_too_large`
  // before any schema or pattern runs (spec §2.5.4, AC-55). Any other media type stays unparsed and a JSON-body
  // operation answers it with 415 (spec §2.5.2). Registered before init, so even an app created without
  // APP_OPTIONS (as in tests) gets no default JSON or urlencoded parser from Nest.
  express.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  express.useBodyParser('urlencoded', { type: NO_CONTENT_TYPE });
  express.disable('x-powered-by');
  const server = app.getHttpServer() as Server;
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.requestTimeout = REQUEST_TIMEOUT_MS;
}
