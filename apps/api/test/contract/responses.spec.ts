// R4 response boundary: AC-26, AC-27 (responses), AC-55 (c), AC-56, AC-57. Fail closed, generic 500, redacted diagnostic.
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { captureLogs, expectValidEnvelope, loadBoundary, type J } from './support/harness';
import { bootStubs, spies, state } from './support/stubs';

let app: INestApplication;
beforeAll(async () => {
  app = await bootStubs();
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  Object.values(spies).forEach((s) => s.mockClear());
  state.jobMode = 'ok';
});
const http = () => request(app.getHttpServer());
const GENERIC = (id: string) =>
  `Something went wrong on our side. If it keeps happening, quote reference ${id}.`;
const JOB = '/api/v1/jobs/job_SYNTH1';

async function counter(operationId: string): Promise<number> {
  // ASSUMPTION A-13: readable through prom-client's default registry, or an export of the contract module.
  const { all } = await loadBoundary();
  for (const [k, v] of Object.entries<J>(all)) {
    if (/violation/i.test(k) && typeof v === 'function') {
      const r = await v(operationId);
      if (typeof r === 'number') return r;
    }
    if (/violation/i.test(k) && v && typeof v.get === 'function') {
      const m = await v.get();
      const hit = (m.values ?? []).filter(
        (x: J) => !x.labels || x.labels.operation_id === operationId,
      );
      return hit.reduce((a: number, x: J) => a + x.value, 0);
    }
  }
  const prom = await import(/* @vite-ignore */ 'prom-client' as string).catch(() => undefined);
  if (prom) {
    const m = (prom as J).register.getSingleMetric('contract_response_violations_total');
    if (m)
      return ((await m.get()).values as J[])
        .filter((x) => x.labels?.operation_id === operationId)
        .reduce((a, x) => a + x.value, 0);
  }
  throw new Error('contract_response_violations_total is not readable (assumption A-13)');
}

const cases: [string, 'extra-field' | 'bad-enum', string[]][] = [
  ['an undeclared field (internal_note)', 'extra-field', ['SYNTHETIC-SECRET', 'internal_note']],
  ['an enum value outside the contract (state: exploded)', 'bad-enum', ['exploded']],
];

describe('AC-26 response validation fails closed; AC-57 the redacted diagnostic', () => {
  for (const [name, mode, secrets] of cases) {
    it(`AC-26 (neg): ${name} -> generic 500 internal_error with a valid envelope that leaks nothing`, async () => {
      state.jobMode = mode;
      const res = await http().get(JOB);
      expect(res.status, res.text).toBe(500);
      expect(res.body.error.code).toBe('internal_error');
      expect(res.body.error.category).toBe('internal');
      expect(res.body.error.retryable).toBe(false);
      expect(res.body.error.message).toBe(GENERIC(res.headers['x-correlation-id'] as string));
      expect(res.body.error.details).toBeUndefined();
      await expectValidEnvelope(res.body, `AC-26 ${name}`);
      for (const s of secrets) expect(res.text, `body must not contain ${s}`).not.toContain(s);
    });

    it(`AC-57: ${name}: exactly one contract.response_violation record with the allow-listed fields and no value`, async () => {
      state.jobMode = mode;
      const before = await counter('getJob');
      const { result: res, records, raw } = await captureLogs(() => http().get(JOB));
      const recs = records.filter((r) => r.event === 'contract.response_violation');
      expect(recs, 'exactly one record').toHaveLength(1);
      const r = recs[0]!;
      expect(r.level).toBe('error');
      expect(r.correlation_id).toBe(res.headers['x-correlation-id']);
      expect(r.operation_id).toBe('getJob');
      expect(r.route).toBe('/jobs/{jobId}');
      expect(r.status).toBe(200);
      expect(r.violation_count).toBeGreaterThan(0);
      expect(Array.isArray(r.violations) && r.violations.length > 0).toBe(true);
      const codes = [
        'invalid_type',
        'invalid_value',
        'unrecognized_keys',
        'too_big',
        'too_small',
        'invalid_format',
        'invalid_union',
        'custom',
      ];
      for (const v of r.violations) {
        expect(typeof v.schema_path).toBe('string');
        expect(v.schema_path.startsWith('#/')).toBe(true);
        expect(typeof v.instance_path).toBe('string');
        expect(codes).toContain(v.code);
      }
      if (mode === 'extra-field')
        expect(r.violations.find((v: J) => v.code === 'unrecognized_keys')?.keys).toEqual([
          'internal_note',
        ]);
      // no values, no message, no bodies, no headers, no concrete id, no stack trace
      const text = JSON.stringify(r);
      for (const bad of [
        'SYNTHETIC-SECRET',
        'exploded',
        'job_SYNTH1',
        'Error:',
        ' at ',
        'node_modules',
      ])
        expect(text, `record must not contain ${bad}`).not.toContain(bad);
      for (const f of ['message', 'body', 'headers', 'cookie', 'cookies', 'stack', 'query'])
        expect(Object.keys(r), `record has no ${f} field`).not.toContain(f);
      expect(raw).not.toContain('SYNTHETIC-SECRET');
      expect(await counter('getJob')).toBe(before + 1);
    });
  }

  it('AC-57 (neg): an unrecognised key that is not a safe identifier ("<img src=x>") appears as <redacted-key>, and its value never appears', async () => {
    state.jobMode = 'unsafe-key';
    const before = await counter('getJob');
    const { result: res, records, raw } = await captureLogs(() => http().get(JOB));
    expect(res.status).toBe(500);
    const recs = records.filter((r) => r.event === 'contract.response_violation');
    expect(recs).toHaveLength(1);
    expect(recs[0]!.violations.find((v: J) => v.code === 'unrecognized_keys')?.keys).toEqual([
      '<redacted-key>',
    ]);
    expect(raw).not.toContain('<img src=x>');
    expect(raw).not.toContain('SYNTHETIC-SECRET');
    expect(res.text).not.toContain('<img');
    expect(await counter('getJob')).toBe(before + 1);
  });
});

describe('AC-56 safe error responses', () => {
  it('AC-56 (neg): a handler that throws gets the generic 500 with the fixed message and no trace of the exception', async () => {
    state.jobMode = 'throw';
    const res = await http().get(JOB);
    expect(res.status, res.text).toBe(500);
    expect(res.body?.error?.message).toBe(GENERIC(res.headers['x-correlation-id'] as string));
    await expectValidEnvelope(res.body, 'AC-56 throw');
    for (const bad of [
      'SYNTHETIC-INTERNAL',
      '/srv',
      'Error:',
      'at ',
      'stack',
      'node_modules',
      '.js:',
      '.ts:',
      'getJob',
      'zod',
    ])
      expect(res.text, `body must not contain ${bad}`).not.toContain(bad);
  });

  it('AC-56: every error the boundary can produce (422, 415, 500) is a valid envelope with none of the forbidden strings', async () => {
    const bodies: [string, request.Response][] = [];
    bodies.push([
      '422',
      await http().post('/api/v1/auth/otp/start').send({ email: 'SYNTHETIC-VALUE-NOT-AN-EMAIL' }),
    ]);
    bodies.push([
      '415',
      await http()
        .post('/api/v1/auth/otp/start')
        .set('Content-Type', 'text/plain')
        .send('SYNTHETIC-TEXT'),
    ]);
    state.jobMode = 'extra-field';
    bodies.push(['500', await http().get(JOB)]);
    for (const [label, res] of bodies) {
      await expectValidEnvelope(res.body, `AC-56 ${label}`);
      for (const bad of [
        'SYNTHETIC-VALUE',
        'SYNTHETIC-TEXT',
        'SYNTHETIC-SECRET',
        'node_modules',
        'Error:',
        '\n    at ',
        'getJob',
        'startOtp',
      ])
        expect(res.text, `${label} must not contain ${bad}`).not.toContain(bad);
    }
  });

  it('AC-56 (413): an oversized body gets a payload_too_large (or 422) envelope and never reaches the handler', async () => {
    const res = await http()
      .post('/api/v1/auth/otp/start')
      .send({ email: `${'a'.repeat(2_000_000)}@example.test` });
    expect([413, 422]).toContain(res.status);
    await expectValidEnvelope(res.body, 'AC-56 413');
    expect(spies.startOtp).not.toHaveBeenCalled();
  });
});
