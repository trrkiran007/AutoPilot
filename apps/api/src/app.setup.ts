import type { INestApplication } from '@nestjs/common';

export const API_PREFIX = 'api/v1';

// Shared by main.ts and the tests, so a broken prefix fails a test.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
}
