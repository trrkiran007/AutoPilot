// Boots the REAL AppModule in-process against the db project's Postgres. Owned by bp-qa.
// The seam: the app reads DATABASE_URL (a login that is a member of brandpilot_app) and the `bp_session` cookie.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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
