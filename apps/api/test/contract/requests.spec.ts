// R4 request boundary: AC-18 to AC-25, AC-27 (requests), AC-28, AC-29, AC-31, AC-53 (HTTP). Stub handlers on real operations.
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { expectValidEnvelope, synth, doc, type J } from './support/harness';
import { bootStubs, spies, state } from './support/stubs';

let app: INestApplication;
const collected: { label: string; submitted: string[]; body: string }[] = [];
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
const OTP = '/api/v1/auth/otp/start';
const fieldErrors = (b: J): J[] => b?.error?.details?.field_errors ?? [];

/** Common assertions for a 422 validation_failed envelope (AC-19). */
async function expect422(res: request.Response, label: string, location: string, path?: string) {
  expect(res.status, `${label}: status\n${res.text.slice(0, 200)}`).toBe(422);
  const e = res.body?.error;
  expect(e?.code).toBe('validation_failed');
  expect(e.category).toBe('validation');
  expect(e.retryable).toBe(false);
  expect(typeof e.message === 'string' && e.message.length > 0).toBe(true);
  expect(e.correlation_id).toBe(res.headers['x-correlation-id']);
  expect(
    fieldErrors(res.body).some(
      (f) =>
        f.location === location &&
        (path === undefined || f.path === path) &&
        typeof f.code === 'string',
    ),
    `${label}: field error ${location} ${path ?? '*'} in ${JSON.stringify(fieldErrors(res.body))}`,
  ).toBe(true);
  await expectValidEnvelope(res.body, label);
}
const remember = (label: string, res: request.Response, ...submitted: string[]) =>
  collected.push({ label, submitted, body: res.text });

describe('AC-18 a valid request reaches the handler', () => {
  it('AC-18: POST /auth/otp/start with a valid body reaches the stub once with exactly that object', async () => {
    const body = { email: 'synthetic+1@example.test' };
    const res = await http().post(OTP).send(body);
    expect(res.status, res.text).toBe(202);
    expect(spies.startOtp).toHaveBeenCalledTimes(1);
    expect(spies.startOtp.mock.calls[0]![0]).toEqual(body);
  });
});

describe('AC-19 missing required field; AC-20 unknown property; AC-21 wrong type, format, length', () => {
  it('AC-19 (neg): body {} -> 422 validation_failed with a field error at /email; the stub is not called', async () => {
    const res = await http().post(OTP).send({});
    await expect422(res, 'AC-19', 'body', '/email');
    expect(spies.startOtp).not.toHaveBeenCalled();
    remember('AC-19', res);
  });

  it('AC-20 (neg): an unknown property is rejected (mass-assignment guard), not stripped', async () => {
    const res = await http()
      .post(OTP)
      .send({ email: 'synthetic+1@example.test', is_admin: 'SYNTHETIC-ADMIN' });
    await expect422(res, 'AC-20', 'body', '/is_admin');
    expect(spies.startOtp).not.toHaveBeenCalled();
    remember('AC-20', res, 'SYNTHETIC-ADMIN');
  });

  for (const [name, email] of [
    ['a number', 1],
    ['not-an-email', 'not-an-email'],
    ['a 255-character address', `${'a'.repeat(242)}@example.test`],
  ] as const) {
    it(`AC-21 (neg): email as ${name} -> 422 with a field error at /email`, async () => {
      if (name.startsWith('a 255')) expect(String(email).length).toBe(255);
      const res = await http().post(OTP).send({ email });
      await expect422(res, `AC-21 ${name}`, 'body', '/email');
      expect(spies.startOtp).not.toHaveBeenCalled();
      remember(`AC-21 ${name}`, res, String(email));
    });
  }
});

describe('AC-22 query decoding', () => {
  const SESS = '/api/v1/auth/sessions';
  it('AC-22: ?limit=5 reaches the stub with limit === 5 (a number)', async () => {
    const res = await http().get(`${SESS}?limit=5`);
    expect(res.status, res.text).toBe(200);
    expect(spies.listSessions.mock.calls[0]![0].limit).toBe(5);
  });
  it('AC-22: with no limit the stub receives the contract default 25', async () => {
    const res = await http().get(SESS);
    expect(res.status, res.text).toBe(200);
    expect(spies.listSessions.mock.calls[0]![0].limit).toBe(25);
  });
  for (const q of [
    'limit=0',
    'limit=101',
    'limit=abc',
    'limit=',
    'limit=5.5',
    'limit=5&limit=6',
    'foo=1',
  ]) {
    it(`AC-22 (neg): ?${q} -> 422 with location query`, async () => {
      const res = await http().get(`${SESS}?${q}`);
      await expect422(res, `AC-22 ${q}`, 'query');
      expect(spies.listSessions).not.toHaveBeenCalled();
      remember(`AC-22 ${q}`, res, q === 'limit=abc' ? 'abc' : 'zzz-none');
    });
  }
});

describe('AC-23 boolean decoding is not JavaScript truthiness (through stubs bound to listPauses and deleteAsset)', () => {
  // ASSUMPTION A-15: the parameter decoder's export name is not in the spec, so AC-23 is exercised end to end through
  // HTTP on the two real operations the spec names. The decoder is the only code between the string and the zod schema.
  const PAUSES = '/api/v1/pauses';
  it('AC-23: active=false decodes to false and active=true to true', async () => {
    const a = await http().get(`${PAUSES}?active=false`);
    expect(a.status, a.text).toBe(200);
    expect(spies.listPauses.mock.calls[0]![0].active).toBe(false);
    const b = await http().get(`${PAUSES}?active=true`);
    expect(b.status, b.text).toBe(200);
    expect(spies.listPauses.mock.calls[1]![0].active).toBe(true);
  });
  for (const v of ['0', 'False', '']) {
    it(`AC-23 (neg): active=${JSON.stringify(v)} is rejected`, async () => {
      const res = await http().get(`${PAUSES}?active=${v}`);
      await expect422(res, `AC-23 active=${v}`, 'query');
      expect(spies.listPauses).not.toHaveBeenCalled();
    });
  }
  it('AC-23: deleteAsset confirm=true is accepted and confirm=false is rejected', async () => {
    const url = '/api/v1/assets/6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
    const yes = await http().delete(`${url}?confirm=true`);
    expect(yes.status, yes.text).toBe(202);
    expect(spies.deleteAsset.mock.calls[0]![0].confirm).toBe(true);
    const no = await http().delete(`${url}?confirm=false`);
    await expect422(no, 'AC-23 confirm=false', 'query');
  });
});

describe('AC-24 path and header parameters', () => {
  it('AC-24: GET /jobs/job_SYNTH1 reaches the stub', async () => {
    const res = await http().get('/api/v1/jobs/job_SYNTH1');
    expect(res.status, res.text).toBe(200);
    expect(spies.getJob.mock.calls[0]![0].params.jobId).toBe('job_SYNTH1');
  });
  it('AC-24 (neg): /jobs/notajob -> 422 location path', async () => {
    const res = await http().get('/api/v1/jobs/notajob');
    await expect422(res, 'AC-24 path', 'path');
    expect(spies.getJob).not.toHaveBeenCalled();
    remember('AC-24 path', res, 'notajob');
  });
  it('AC-24 (neg): Prefer: wait=11 -> 422 location header; Prefer: wait=10 is accepted', async () => {
    const bad = await http().get('/api/v1/jobs/job_SYNTH1').set('Prefer', 'wait=11');
    await expect422(bad, 'AC-24 header', 'header');
    expect(spies.getJob).not.toHaveBeenCalled();
    const good = await http().get('/api/v1/jobs/job_SYNTH1').set('Prefer', 'wait=10');
    expect(good.status, good.text).toBe(200);
  });
  it('AC-24: an undeclared header (X-Foo: 1) is ignored', async () => {
    const res = await http().get('/api/v1/jobs/job_SYNTH1').set('X-Foo', '1');
    expect(res.status, res.text).toBe(200);
  });
});

describe('AC-25 media type', () => {
  it('AC-25 (neg): Content-Type text/plain -> 415 unsupported_media_type with a valid envelope', async () => {
    const res = await http()
      .post(OTP)
      .set('Content-Type', 'text/plain')
      .send('synthetic+1@example.test');
    expect(res.status, res.text).toBe(415);
    expect(res.body?.error?.code).toBe('unsupported_media_type');
    await expectValidEnvelope(res.body, 'AC-25 415');
    expect(spies.startOtp).not.toHaveBeenCalled();
  });
  it('AC-25 (neg): malformed JSON -> 422 validation_failed with a body-level field error (path "")', async () => {
    const res = await http().post(OTP).set('Content-Type', 'application/json').send('{"email": ');
    await expect422(res, 'AC-25 malformed', 'body', '');
    expect(spies.startOtp).not.toHaveBeenCalled();
  });
});

describe('AC-27 errors never echo input (requests); AC-29 every error is a valid envelope', () => {
  it('AC-27: no response collected above contains a submitted value', () => {
    expect(collected.length).toBeGreaterThan(5);
    for (const c of collected)
      for (const v of c.submitted)
        if (v.length > 2)
          expect(c.body, `${c.label} must not contain ${v.slice(0, 20)}`).not.toContain(v);
  });
});

// Owner ruling (round 2): the contract is normative, and CorrelationId is `format: uuid`, so the "valid id" used here is a
// valid SYNTHETIC uuid. Spec §2.5.4 and AC-28 carry the non-uuid example `synth-corr-0001`; that doc fix is the architect's.
const SYNTH_CORR = '5b0c7a42-3c1e-4f6b-9d28-7e1a4c9f0b13';

describe('AC-28 correlation id', () => {
  it('AC-28: a valid X-Correlation-Id is echoed in the header and in error.correlation_id', async () => {
    const res = await http().post(OTP).set('X-Correlation-Id', SYNTH_CORR).send({});
    expect(res.status).toBe(422);
    expect(res.headers['x-correlation-id']).toBe(SYNTH_CORR);
    expect(res.body.error.correlation_id).toBe(SYNTH_CORR);
  });
  for (const [name, v] of [
    ['<script>', '<script>'],
    ['200 characters', 'a'.repeat(200)],
  ] as const) {
    it(`AC-28 (neg): an invalid id (${name}) is replaced by a fresh UUID v4`, async () => {
      const res = await http().post(OTP).set('X-Correlation-Id', v).send({});
      expect(res.status).toBe(422);
      const id = res.headers['x-correlation-id'];
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(res.body.error.correlation_id).toBe(id);
      expect(res.text).not.toContain('script');
    });
  }
});

describe('AC-31 types alone are not trusted', () => {
  it('AC-31: the stub typed `email: string` cannot be reached with email: 1 (satisfied by AC-21)', async () => {
    const res = await http().post(OTP).send({ email: 1 });
    expect(res.status).toBe(422);
    expect(spies.startOtp).not.toHaveBeenCalled();
  });
});

describe('AC-53 over HTTP: closed and extensible parts of request bodies', () => {
  it('AC-53 (neg): an unknown key inside an extensible part of a request (BrandRuleWrite.body) is accepted and reaches the handler', async () => {
    const op = doc.paths['/brands/{brandId}/rules/{ruleKey}'].put;
    expect(op.operationId).toBe('putBrandRule');
    const body = synth(
      doc,
      doc.components.schemas.BrandRuleWrite,
      '#/components/schemas/BrandRuleWrite',
    );
    body.body = { ...(body.body ?? {}), synth_new_key: 'SYNTHETIC' };
    const url = '/api/v1/brands/6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f/rules/synth.rule-key';
    const res = await http()
      .put(url)
      .set('Idempotency-Key', 'synth-idem-0001')
      .set('If-Match', '"1"')
      .send(body);
    expect(res.status, res.text).toBeLessThan(300);
    expect(spies.putBrandRule.mock.calls[0]![0].body.synth_new_key).toBe('SYNTHETIC');
  });

  it('AC-53 (neg): an unknown key in the closed FieldProvenance object under a named field_provenance property (field_provenance.<field>.<unknown>; no longer a typed map, I3-D12a) -> 422', async () => {
    const body = synth(
      doc,
      doc.components.schemas.BrandProfileVersionCreate,
      '#/components/schemas/BrandProfileVersionCreate',
    );
    const k = Object.keys(body.field_provenance)[0]!;
    body.field_provenance[k] = { ...body.field_provenance[k], synth_unknown_key: 1 };
    const url = '/api/v1/brands/6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f/profile/versions';
    const res = await http().post(url).set('Idempotency-Key', 'synth-idem-0002').send(body);
    await expect422(res, 'AC-53 nested', 'body');
    expect(fieldErrors(res.body).some((f) => String(f.path).includes('synth_unknown_key'))).toBe(
      true,
    );
    expect(spies.createBrandProfileVersion).not.toHaveBeenCalled();
  });
});
