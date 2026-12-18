// BE-007 QA part: support for the Idempotency-Key tests. Owned by bp-qa. SYNTHETIC data only.
//
// Written from the contract (openapi.yaml: conventions line 23, `components.parameters.IdempotencyKey`, `ErrorCode`), the
// `idempotency_keys` table (0001_baseline.sql) and NFR-IDEM-02, never from an implementation.
//
// The seam (ASSUMPTIONS, each also a question in the PR):
//   A-I1  The middleware is GLOBAL: it is wired into `AppModule` (directly or through a module `AppModule` imports) and is
//         driven by the contract, i.e. it applies to every operation that declares the `IdempotencyKey` header parameter.
//         A handler bound to a real contract operation therefore needs no extra decoration. These tests bind stub handlers
//         (TEST-ONLY; never registered in AppModule) to real operations, on top of the REAL `AppModule` and the real
//         session/tenant transaction, exactly as `test/contract` does for the boundary.
//   A-I2  The record lives in `idempotency_keys` (schema), unique per (tenant_id, principal_id, key), expiring after 24 h.
//   A-I3  The principal is the signed-in user.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NotFoundException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { db, psqlOk } from '../support/db';
import { doc, makeStubController, opById, synth, type J } from '../contract/support/harness';
import { configureApp } from '../../src/app.setup';

export type { J };

export interface Probe {
  app: INestApplication;
  /** Base URL of the listening app (so concurrent requests do not race on supertest's own listen). */
  url: string;
  /** How many times each stub handler ran: the number of SIDE EFFECTS. */
  calls: {
    createBrand: number;
    createPause: number;
    createKnowledgeSource: number;
    createBrandProfileVersion: number;
  };
  /** Bodies each stub handler received. */
  received: { createBrand: J[] };
  /** Milliseconds `createBrand` waits inside the handler (widens the window for concurrency tests). */
  delayMs: number;
  /** The next `createBrand` call throws (a handler fault, 500). */
  failNext: boolean;
  /** The next `createBrand` call throws a 4xx from INSIDE the handler (404), after request validation has passed. */
  rejectNext: boolean;
  reset(): void;
  close(): Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A contract-valid 2xx body for an operation, built by QA's own synthesiser from the contract. */
function canned(opId: string): J {
  const o = opById(opId);
  const code = Object.keys(o.op.responses).find((c) => /^2/.test(c))!;
  const schema = o.op.responses[code].content['application/json'].schema;
  return synth(doc, schema, `${o.base}/responses/${code}/content/application~1json/schema`);
}

export async function bootProbe(): Promise<Probe> {
  process.env.DATABASE_URL = db.url;
  const { AppModule } = await import('../../src/app.module.js');
  const dbPath = pathToFileURL(join(__dirname, '../../src/platform/database/index.ts')).href;
  const { RequestDb } = await import(/* @vite-ignore */ dbPath);

  const ref: { rdb?: { setResponseHeader(n: string, v: string): void } } = {};
  const probe = {
    calls: {
      createBrand: 0,
      createPause: 0,
      createKnowledgeSource: 0,
      createBrandProfileVersion: 0,
    },
    received: { createBrand: [] as J[] },
    delayMs: 0,
    failNext: false,
    rejectNext: false,
  } as unknown as Probe;

  const Stub = await makeStubController([
    {
      operationId: 'createBrand',
      name: 'createBrandStub',
      status: 201,
      handler: async (a) => {
        probe.calls.createBrand++;
        probe.received.createBrand.push(a.body);
        if (probe.delayMs) await sleep(probe.delayMs);
        if (probe.rejectNext) {
          probe.rejectNext = false;
          throw new NotFoundException();
        }
        if (probe.failNext) {
          probe.failNext = false;
          throw new Error('SYNTHETIC-HANDLER-FAULT');
        }
        const id = randomUUID();
        ref.rdb!.setResponseHeader('Location', `/api/v1/brands/${id}`);
        return {
          ...canned('createBrand'),
          id,
          workspace_id: a.params.workspaceId,
          name: a.body.name,
        };
      },
    },
    {
      operationId: 'createPause',
      name: 'createPauseStub',
      status: 201,
      handler: () => {
        probe.calls.createPause++;
        return { ...canned('createPause'), id: randomUUID() };
      },
    },
    {
      operationId: 'createKnowledgeSource',
      name: 'createKnowledgeSourceStub',
      status: 202,
      handler: () => {
        probe.calls.createKnowledgeSource++;
        const id = `job_${randomUUID().replace(/-/g, '')}`;
        ref.rdb!.setResponseHeader('Location', `/api/v1/jobs/${id}`);
        const accepted = canned('createKnowledgeSource');
        return { ...accepted, job: { ...accepted.job, id } };
      },
    },
    {
      // Declares If-Match, NOT Idempotency-Key: the middleware must leave it alone.
      operationId: 'createBrandProfileVersion',
      name: 'createBrandProfileVersionStub',
      status: 201,
      handler: () => {
        probe.calls.createBrandProfileVersion++;
        ref.rdb!.setResponseHeader('ETag', '"1"');
        return canned('createBrandProfileVersion');
      },
    },
  ]);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [Stub as never],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  await app.listen(0, '127.0.0.1');
  ref.rdb = app.get(RequestDb, { strict: false });

  probe.app = app;
  probe.url = await app.getUrl();
  probe.reset = () => {
    probe.calls = {
      createBrand: 0,
      createPause: 0,
      createKnowledgeSource: 0,
      createBrandProfileVersion: 0,
    };
    probe.received.createBrand = [];
    probe.delayMs = 0;
    probe.failNext = false;
    probe.rejectNext = false;
  };
  probe.close = () => app.close();
  return probe;
}

/** A fresh SYNTHETIC key (8..128 chars, as the contract requires). */
export const newKey = (): string => `syn-idem-${randomUUID()}`;

export interface SendOpts {
  token?: string;
  /** Omit the property for "no header"; pass a string (even empty) to send exactly that. */
  key?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/** POST `path` (relative to /api/v1) with the cookie session, the key and the body. */
export function post(p: Probe, path: string, o: SendOpts) {
  let r = request(p.url).post(`/api/v1${path}`);
  if (o.token !== undefined) r = r.set('Cookie', `bp_session=${o.token}`);
  if (o.key !== undefined) r = r.set('Idempotency-Key', o.key);
  if (o.headers) r = r.set(o.headers);
  return r.send(o.body as object);
}

export const brandsPath = (ws: string) => `/workspaces/${ws}/brands`;
export const brandBody = (name: string, extra: Record<string, string> = {}) => ({
  name,
  ...extra,
});
export const sourceBody = (slug: string) => ({
  kind: 'url',
  url: `https://example.test/syn-${slug}`,
});
export const pauseBody = (reason: string) => ({ scope: { level: 'tenant' }, reason });

/** The (principal, seconds-until-expiry) rows the app stored for (tenant, key). Read as the superuser: the truth. */
export function keyRows(
  tenantId: string,
  key: string,
): { principal: string; ttlSeconds: number }[] {
  const out = psqlOk(
    `SELECT principal_id || '|' || floor(extract(epoch FROM (expires_at - now())))::bigint FROM idempotency_keys WHERE tenant_id = '${tenantId}' AND key = '${key}' ORDER BY principal_id;`,
  );
  return out === ''
    ? []
    : out.split('\n').map((l) => {
        const [principal, ttl] = l.split('|');
        return { principal: principal!, ttlSeconds: Number(ttl) };
      });
}

/** Force the stored record(s) for (tenant, key) to be `interval` old/new relative to now (e.g. `-1 minute`). */
export function setExpiry(tenantId: string, key: string, interval: string): void {
  psqlOk(
    `UPDATE idempotency_keys SET expires_at = now() + interval '${interval}' WHERE tenant_id = '${tenantId}' AND key = '${key}';`,
  );
}
