// Boots the REAL AppModule in-process against the db project's Postgres. Owned by bp-qa.
// The seam: the app reads DATABASE_URL (a login that is a member of brandpilot_app) and the `bp_session` cookie.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import request from 'supertest';
import { db } from './db';

export async function bootApp(): Promise<INestApplication> {
  process.env.DATABASE_URL = db.url;
  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/app.setup.js');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function get(
  app: INestApplication,
  path: string,
  token?: string,
  headers: Record<string, string> = {},
) {
  let r = request(app.getHttpServer()).get(`/api/v1${path}`).set(headers);
  if (token !== undefined) r = r.set('Cookie', `bp_session=${token}`);
  return r;
}

/** Error bodies compared byte for byte after the per-request correlation id is blanked. */
export function normalised(body: unknown): string {
  return JSON.stringify(body).replace(/"correlation_id":"[^"]*"/g, '"correlation_id":"-"');
}

/**
 * The two seams the lifecycle tests reach into (BE-004's implementation names, from the delivery lead's brief): the request-scoped
 * `RequestDb` (platform/database) and the tenancy repository. Loaded by a computed path so that this file type-checks on `main`,
 * where neither exists (those tests are red there, correctly).
 */
export async function internals(app: INestApplication): Promise<{
  requestDb: {
    query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  };
  repo: {
    tenant(): Promise<unknown>;
    workspace(id: string): Promise<unknown>;
    workspaces(limit: number): Promise<unknown>;
  };
}> {
  const dbPath = pathToFileURL(join(__dirname, '../../src/platform/database/index.ts')).href;
  const repoPath = pathToFileURL(
    join(__dirname, '../../src/modules/tenancy/tenancy.repository.ts'),
  ).href;
  const { RequestDb } = await import(/* @vite-ignore */ dbPath);
  const { TenancyRepository } = await import(/* @vite-ignore */ repoPath);
  return {
    requestDb: app.get(RequestDb, { strict: false }),
    repo: app.get(TenancyRepository, { strict: false }),
  };
}
