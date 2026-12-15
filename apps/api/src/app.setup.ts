import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX, JSON_BODY_LIMIT } from './platform/contract';

export { API_PREFIX };

// Shared by main.ts and the tests, so a broken prefix or body limit fails a test. The contract boundary itself
// (registry, interceptor, exception filter) is installed globally by ContractModule.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  const express = app as NestExpressApplication;
  // Registered before init, so Nest does not add its own JSON parser. An oversized body is refused with 413
  // `payload_too_large` before any schema or pattern runs (spec §2.5.4, AC-55).
  express.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  express.disable('x-powered-by');
}
