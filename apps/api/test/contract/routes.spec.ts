// AC-3 every route is a contract operation; AC-4 production routes; AC-5 health conforms.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import {
  OPS,
  REPO,
  doc,
  loadBoundary,
  loadGeneratedZod,
  makeStubController,
  oracle,
  startApp,
  type Binding,
} from './support/harness';

const apps: INestApplication[] = [];
afterEach(async () => {
  while (apps.length)
    await apps
      .pop()!
      .close()
      .catch(() => undefined);
});

/** Start an app and report how it failed to start (or return it). Startup failure may come from compile() or init(). */
async function tryStart(bindings: Binding[]): Promise<{ app?: INestApplication; error?: Error }> {
  try {
    const C = await makeStubController(bindings);
    const app = await startApp([C]);
    apps.push(app);
    return { app };
  } catch (e) {
    if ((e as Error).message?.startsWith('MISSING OUTPUT')) throw e;
    return { error: e as Error };
  }
}
const ok = (name: string, operationId: string): Binding => ({
  name,
  operationId,
  handler: () => undefined,
});

describe('AC-3 every route is a contract operation (the app refuses to start)', () => {
  it('AC-3 (neg): a handler without @ContractOperation fails to start, naming the handler', async () => {
    await loadBoundary();
    const r = await tryStart([
      { name: 'unboundHandlerSYNTH', method: 'get', path: '/unbound', handler: () => undefined },
    ]);
    expect(r.error, 'the app must refuse to start').toBeDefined();
    expect(r.error!.message).toContain('unboundHandlerSYNTH');
  });

  it('AC-3 (neg): a handler bound to noSuchOperation fails to start, naming it', async () => {
    await loadBoundary();
    const r = await tryStart([
      {
        name: 'ghostHandlerSYNTH',
        operationId: 'noSuchOperation' as string,
        method: 'get',
        path: '/ghost',
        handler: () => undefined,
      },
    ]);
    expect(r.error, 'the app must refuse to start').toBeDefined();
    expect(r.error!.message).toMatch(/noSuchOperation|ghostHandlerSYNTH/);
  });

  it('AC-3 (neg): a handler bound to getJob but mounted at POST /jobs/:jobId fails to start (method mismatch)', async () => {
    await loadBoundary();
    const r = await tryStart([
      {
        name: 'wrongMethodSYNTH',
        operationId: 'getJob',
        method: 'post',
        path: '/jobs/{jobId}',
        handler: () => undefined,
      },
    ]);
    expect(r.error, 'the app must refuse to start').toBeDefined();
    expect(r.error!.message).toMatch(/wrongMethodSYNTH|getJob/);
  });

  it('AC-3 (neg): a handler bound to getJob but mounted at GET /job/:jobId fails to start (path mismatch)', async () => {
    await loadBoundary();
    const r = await tryStart([
      {
        name: 'wrongPathSYNTH',
        operationId: 'getJob',
        method: 'get',
        path: '/job/{jobId}',
        handler: () => undefined,
      },
    ]);
    expect(r.error, 'the app must refuse to start').toBeDefined();
    expect(r.error!.message).toMatch(/wrongPathSYNTH|getJob/);
  });

  it('AC-3 (neg): two handlers bound to one operationId fail to start', async () => {
    await loadBoundary();
    const r = await tryStart([ok('firstSYNTH', 'getJob'), ok('secondSYNTH', 'getJob')]);
    expect(r.error, 'the app must refuse to start').toBeDefined();
    expect(r.error!.message).toMatch(/getJob|firstSYNTH|secondSYNTH/);
  });

  it('AC-3 (control): correctly bound handlers DO start (so the refusals above are about binding, not about the harness)', async () => {
    await loadBoundary();
    const r = await tryStart([
      { name: 'okSYNTH', operationId: 'getJob', handler: () => undefined },
      { name: 'ok2SYNTH', operationId: 'startOtp', status: 202, handler: () => undefined },
    ]);
    expect(r.error?.message).toBeUndefined();
    expect(r.app).toBeDefined();
  });
});

/** Every Express route as "METHOD /path". Express 5 keeps the router at `app.router`, Express 4 at `app._router`. */
function routeTable(app: INestApplication): string[] {
  const inst: any = app.getHttpAdapter().getInstance(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const stack: any[] = (inst.router ?? inst._router)?.stack ?? []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: string[] = [];
  for (const l of stack)
    if (l.route)
      for (const m of Object.keys(l.route.methods)) out.push(`${m.toUpperCase()} ${l.route.path}`);
  return out.sort();
}

// The implemented set grows with each story: add the story's routes here, in the same PR (reason: AC-4 must not forbid every
// new route; the structural test below is what stops an unbound or invented route).
const IMPLEMENTED = [
  'GET /api/v1/health',
  'GET /api/v1/tenant', // BE-004
  'GET /api/v1/workspaces', // BE-004
  'GET /api/v1/workspaces/:workspaceId', // BE-004
].sort();

describe('AC-4 production routes are exactly the contract implemented set', () => {
  async function prodApp(): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    apps.push(app);
    return app;
  }

  it('AC-4: the production AppModule starts and its route table is exactly the implemented set', async () => {
    expect(routeTable(await prodApp())).toEqual(IMPLEMENTED);
  });

  it('AC-4 (structural, needs no edit per story): every production route is a method and path of the contract', async () => {
    const contract = new Set(
      OPS.map((o) => `${o.method.toUpperCase()} /api/v1${o.path.replace(/\{([^}]+)\}/g, ':$1')}`),
    );
    for (const r of routeTable(await prodApp()))
      expect(contract.has(r), `${r} is not in the contract`).toBe(true);
  });

  it('AC-4: the health handler is bound to getHealth by @ContractOperation (source check)', () => {
    const src = readFileSync(join(REPO, 'apps/api/src/health.controller.ts'), 'utf8');
    expect(src).toMatch(/@ContractOperation\(\s*['"]getHealth['"]\s*\)/);
  });

  it('AC-4: no stub operation (startOtp, listSessions, getJob) is registered in AppModule', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    apps.push(app);
    for (const p of [
      '/api/v1/auth/otp/start',
      '/api/v1/auth/sessions',
      '/api/v1/jobs/job_SYNTH1',
    ]) {
      const r = await request(app.getHttpServer()).get(p);
      expect(r.status, p).toBe(404);
    }
  });
});

describe('AC-5 health conforms', () => {
  it('AC-5: GET /api/v1/health returns 200, a body that the generated getHealth response schema and Ajv accept, and X-Correlation-Id', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    apps.push(app);
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    const ptr = '#/paths/~1health/get/responses/200/content/application~1json/schema';
    expect(oracle.validatorAt(ptr)(res.body)).toBe(true);
    const Z = await loadGeneratedZod();
    expect(Z.GetHealthResponse!.safeParse(res.body).success).toBe(true);
    expect(res.headers['x-correlation-id'], 'X-Correlation-Id header').toBeTruthy();
    // the contract declares the header as a uuid (components/headers/CorrelationId)
    expect(doc.components.headers.CorrelationId.schema.format).toBe('uuid');
    expect(res.headers['x-correlation-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
