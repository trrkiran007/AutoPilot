// A boundary FAULT (the boundary could not check a request: no bound operation, no generated body schema) is not a
// RESPONSE VIOLATION. It must leave readContractViolations() unchanged and must not touch
// `contract_response_violations_total` (owner ruling on A-13, spec §2.5.3). Written by bp-qa from that ruling.
import { metrics, createNoopMeter, type MeterProvider } from '@opentelemetry/api';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { OPERATIONS } from '../../src/platform/contract/operations';
import { expectValidEnvelope, loadBoundary, makeStubController, startApp } from './support/harness';
import { bootStubs, spies } from './support/stubs';

// A recording OpenTelemetry provider (API only; no SDK dependency): every counter add is logged by metric name.
const adds: { name: string; value: number; attrs: Record<string, unknown> }[] = [];
const provider: MeterProvider = {
  getMeter: () => ({
    ...createNoopMeter(),
    createCounter: (name: string) => ({
      add: (value: number, attrs?: Record<string, unknown>) =>
        void adds.push({ name, value, attrs: attrs ?? {} }),
    }),
  }),
} as unknown as MeterProvider;

const IDS = ['startOtp', 'getJob', 'listSessions', 'listPauses', 'deleteAsset', 'getUsage'];
let read: (id: string) => number | Promise<number>;
const snapshot = async () =>
  Object.fromEntries(await Promise.all(IDS.map(async (i) => [i, await read(i)])));
const apps: INestApplication[] = [];

beforeAll(async () => {
  const { all } = await loadBoundary();
  read = all.readContractViolations;
  expect(typeof read, 'readContractViolations is exported (A-13)').toBe('function');
  expect(metrics.setGlobalMeterProvider(provider), 'a recording provider was installed').toBe(true);
});
afterEach(async () => {
  while (apps.length)
    await apps
      .pop()!
      .close()
      .catch(() => undefined);
});
afterAll(() => metrics.disable());

describe('a boundary fault is not a response violation', () => {
  it('missing generated body schema: generic 500 envelope, the handler is not called, violation counters unchanged', async () => {
    const real = OPERATIONS.get('startOtp')!;
    expect(real.requestBody, 'startOtp has a JSON request body').toBeTruthy();
    const { body: _drop, ...schemas } = real.schemas; // eslint-disable-line @typescript-eslint/no-unused-vars
    (OPERATIONS as Map<string, unknown>).set('startOtp', { ...real, schemas });
    try {
      const app = await bootStubs();
      apps.push(app);
      const before = await snapshot();
      adds.length = 0;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/otp/start')
        .send({ email: 'synthetic+1@example.test' });
      expect(res.status, res.text).toBe(500);
      expect(res.body?.error?.code).toBe('internal_error');
      await expectValidEnvelope(res.body, 'boundary fault 500');
      expect(
        spies.startOtp,
        'the handler never runs for an unchecked request',
      ).not.toHaveBeenCalled();
      expect(await snapshot(), 'readContractViolations is unchanged for every operation').toEqual(
        before,
      );
      expect(
        adds.filter((a) => a.name === 'contract_response_violations_total'),
        'contract_response_violations_total was not touched',
      ).toEqual([]);
    } finally {
      (OPERATIONS as Map<string, unknown>).set('startOtp', real);
    }
  });

  it('no bound operation: the app refuses to start, and no violation counter moves', async () => {
    const before = await snapshot();
    adds.length = 0;
    let error: Error | undefined;
    try {
      const C = await makeStubController([
        { name: 'unboundSYNTH', method: 'get', path: '/unbound', handler: () => undefined },
      ]);
      apps.push(await startApp([C]));
    } catch (e) {
      error = e as Error;
    }
    expect(error, 'an unbound handler must stop the app starting').toBeDefined();
    expect(await snapshot()).toEqual(before);
    expect(adds.filter((a) => a.name === 'contract_response_violations_total')).toEqual([]);
  });
});
