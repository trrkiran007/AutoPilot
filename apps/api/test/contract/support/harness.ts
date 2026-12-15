// HTTP test harness for the contract boundary (spec §3.4: a TEST-ONLY Nest module binds stub handlers, returning canned
// SYNTHETIC data, to real operations). Owned by bp-qa. The stubs are never registered in AppModule (AC-4).
//
// ASSUMPTIONS about B3's surface (spec §2.5 describes behaviour, not import paths); every one is isolated in this file so
// the implementer and QA can agree a rename in one place:
//   A-12  `apps/api/src/platform/contract` (index) exports `ContractOperation` (decorator, §2.5.1) and `ContractModule`
//         (the Nest module that registers the registry, interceptor and exception filter globally).
//   A-14  the interceptor hands the PARSED values to the handler through Nest's own @Body(), @Query(), @Param() and
//         @Headers() parameters (§2.5.2 step 4: "Pass the parsed (output) values to the handler").
//   A-12b `configureApp(app)` from `src/app.setup` installs whatever is global (prefix, filter, interceptor).
//   A-13  `platform/contract` (index) also exports the read-only seam `readContractViolations(operationId: string):
//         number | Promise<number>`, the current total of the `contract_response_violations_total{operation_id, code}` counter
//         (spec §2.5.3) for that operation, summed over `code`. B3 backs it with any telemetry it chooses; the tests call
//         only this export, by this exact name (no scanning, no registry access).
import 'reflect-metadata';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureApp } from '../../../src/app.setup';

export const REPO = resolve(__dirname, '../../../../..');
const CONTRACT_PATH = join(REPO, 'docs/03-build-pack/contracts/openapi.yaml');
// The QA helpers (oracle.cjs: Ajv 2020-12 over the contract; lib.cjs: contract walker and synthetic instance builder) are
// plain CommonJS files next to this one, so these HTTP tests install and run on their own (round 3: they no longer depend on
// tests/contracts). They are byte-identical copies of tests/contracts/support/{oracle,lib}.cjs on the QA-1 branch.
const requireQa = createRequire(__filename);

/* eslint-disable @typescript-eslint/no-explicit-any */
export type J = any;
export interface Operation {
  id: string;
  method: string;
  path: string;
  op: J;
  pathItem: J;
  base: string;
}
const oracleMod = requireQa('./oracle.cjs') as {
  oracleFor(file: string): {
    doc: J;
    validatorAt(p: string): (v: unknown) => boolean;
    compileLocal(s: unknown): (v: unknown) => boolean;
  };
};
const lib = requireQa('./lib.cjs') as {
  operations(doc: J): Operation[];
  roots(doc: J): { id: string; op?: string; part: string; ptr: string; baseSchema: J }[];
  synth(doc: J, schema: J, ptr: string): J;
};
export const oracle = oracleMod.oracleFor(CONTRACT_PATH);
export const doc: J = oracle.doc;
export const synth = lib.synth;
export const OPS = lib.operations(doc);
export const opById = (id: string): Operation => OPS.find((o) => o.id === id)!;

export class MissingOutput extends Error {}

export async function loadBoundary(): Promise<{
  ContractOperation: (id: string) => MethodDecorator;
  ContractModule: any;
  all: Record<string, any>;
}> {
  const dir = process.env.BP_QA_BOUNDARY_DIR ?? join(REPO, 'apps/api/src/platform/contract'); // env override: QA self-check only
  const file = ['index.ts', 'index.js'].map((f) => join(dir, f)).find((f) => existsSync(f));
  if (!file)
    throw new MissingOutput(
      `MISSING OUTPUT: ${dir}/index.ts does not exist (B3 has not built the boundary yet)`,
    );
  const all = await import(/* @vite-ignore */ pathToFileURL(file).href);
  if (typeof all.ContractOperation !== 'function')
    throw new MissingOutput(
      'platform/contract does not export ContractOperation (assumption A-12)',
    );
  if (!all.ContractModule)
    throw new MissingOutput('platform/contract does not export ContractModule (assumption A-12)');
  return { ContractOperation: all.ContractOperation, ContractModule: all.ContractModule, all };
}

export async function loadGeneratedZod(): Promise<
  Record<string, { safeParse(v: unknown): { success: boolean } }>
> {
  const file = join(REPO, 'packages/contracts/src/generated/zod.gen.ts');
  if (!existsSync(file)) throw new MissingOutput(`MISSING OUTPUT: ${file} does not exist`);
  return await import(/* @vite-ignore */ pathToFileURL(file).href);
}

/* ---------------------------------------------------------------------------------------------------------------- */

export interface Binding {
  /** contract operation to bind, or undefined for an UNBOUND handler (AC-3) */
  operationId?: string;
  /** Nest handler method name (what the startup error must name) */
  name: string;
  method?: string;
  path?: string;
  status?: number;
  handler: (args: { body: any; query: any; params: any; headers: any }) => unknown;
}

const verbs: Record<string, (p?: string) => MethodDecorator> = {
  get: Get,
  post: Post,
  put: Put,
  patch: Patch,
  delete: Delete,
};
const nestPath = (p: string) => p.replace(/^\//, '').replace(/\{([^}]+)\}/g, ':$1');

export async function makeStubController(bindings: Binding[]): Promise<new () => unknown> {
  const { ContractOperation } = await loadBoundary();
  class StubController {}
  Controller()(StubController);
  for (const b of bindings) {
    const op = b.operationId ? opById(b.operationId) : undefined;
    const method = b.method ?? op?.method ?? 'get';
    const path = b.path ?? op?.path ?? '/unbound';
    const fn = function (body: unknown, query: unknown, params: unknown, headers: unknown) {
      return b.handler({ body, query, params, headers });
    };
    Object.defineProperty(StubController.prototype, b.name, {
      value: fn,
      writable: true,
      configurable: true,
    });
    const desc = Object.getOwnPropertyDescriptor(StubController.prototype, b.name)!;
    const proto = StubController.prototype;
    verbs[method]!(nestPath(path))(proto, b.name, desc);
    if (b.status) HttpCode(b.status)(proto, b.name, desc);
    if (b.operationId) ContractOperation(b.operationId)(proto, b.name, desc);
    Body()(proto, b.name, 0);
    Query()(proto, b.name, 1);
    Param()(proto, b.name, 2);
    Headers()(proto, b.name, 3);
  }
  return StubController;
}

export async function startApp(controllers: (new () => unknown)[]): Promise<INestApplication> {
  const { ContractModule } = await loadBoundary();
  const moduleRef = await Test.createTestingModule({
    imports: [ContractModule],
    controllers: controllers as any[],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

/** Capture structured log lines (one JSON object per line) written to stdout while `fn` runs. */
export async function captureLogs<T>(
  fn: () => Promise<T>,
): Promise<{ result: T; records: any[]; raw: string }> {
  const orig = process.stdout.write.bind(process.stdout);
  let raw = '';
  (process.stdout as any).write = (chunk: any, ...rest: any[]) => {
    raw += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    return (orig as any)(chunk, ...rest);
  };
  try {
    const result = await fn();
    await new Promise((r) => setTimeout(r, 25));
    const records = raw.split('\n').flatMap((l) => {
      try {
        const j = JSON.parse(l);
        return j && typeof j === 'object' ? [j] : [];
      } catch {
        return [];
      }
    });
    return { result, records, raw };
  } finally {
    (process.stdout as any).write = orig;
  }
}

/* ---- valid SYNTHETIC request parts for any operation, derived from the contract by QA's own synthesiser ---- */

const R = lib.roots(doc);
export function validRequest(opId: string): {
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  query: Record<string, unknown>;
} {
  const o = opById(opId);
  const part = (p: string) => R.find((r) => r.op === opId && r.part === p);
  const sy = (r: (typeof R)[number] | undefined) => (r ? synth(doc, r.baseSchema, r.ptr) : {});
  const params = sy(part('path')) as Record<string, string>;
  const url = `/api/v1${o.path.replace(/\{([^}]+)\}/g, (_, k) => encodeURIComponent(String(params[k])))}`;
  const headers = Object.fromEntries(
    Object.entries(sy(part('header')) as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
  );
  const bodyRoot = part('body');
  return {
    url,
    headers,
    body: bodyRoot ? synth(doc, bodyRoot.baseSchema, bodyRoot.ptr) : undefined,
    query: {},
  };
}

/** Validate a body against the contract's Error schema with Ajv (oracle) and the generated Error zod schema (subject). */
export async function expectValidEnvelope(body: any, label: string): Promise<void> {
  const ajvOk = oracle.validatorAt('#/components/schemas/Error')(body) === true;
  const Z = await loadGeneratedZod();
  const zodOk = Z.Error!.safeParse(body).success;
  const codes: string[] = doc.components.schemas.ErrorCode.enum;
  const problems: string[] = [];
  if (!ajvOk) problems.push('Ajv rejects the envelope');
  if (!zodOk) problems.push('zod Error schema rejects the envelope');
  if (!codes.includes(body?.error?.code))
    problems.push(`code ${body?.error?.code} not in ErrorCode`);
  if (problems.length)
    throw new Error(`${label}: ${problems.join('; ')}: ${JSON.stringify(body).slice(0, 300)}`);
}
