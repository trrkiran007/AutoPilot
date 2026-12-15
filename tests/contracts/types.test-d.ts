// R3 type tests (Vitest typecheck mode): AC-14, AC-15, AC-17, and representative exact types for AC-59(2).
// Each `@ts-expect-error` must be USED: a line that compiles makes the test fail (spec AC-14). Positive controls keep
// the negatives from passing vacuously (if the client degraded to `any`, the expect-error lines would be unused).
// Until B1 generates the package these imports do not resolve, so every assertion here fails with "cannot find module".
// ASSUMPTION A-11: `createApiClient` is exported from packages/contracts/src/client.ts and returns an openapi-fetch
// client (spec §2.4); `paths` and `components` are exported from src/generated/types.gen.ts (openapi-typescript output).
import { describe, expectTypeOf, test } from 'vitest';
import { createApiClient } from '../../packages/contracts/src/client';
import type { components, paths } from '../../packages/contracts/src/generated/types.gen';

const api = createApiClient({ baseUrl: '/api/v1' });

// Guard: when the generated package is missing, the imports above are `any` and every expectTypeOf below would pass
// vacuously. These two assertions fail in that case, so "missing output" shows up as a failure of this file.
describe('guard: the generated types resolve (not any)', () => {
  test('the client and the generated paths are real types', () => {
    expectTypeOf(api).not.toBeAny();
    expectTypeOf<paths>().not.toBeAny();
    expectTypeOf<components>().not.toBeAny();
    expectTypeOf<
      paths['/health']['get']['responses']['200']['content']['application/json']
    >().not.toBeAny();
  });
});

describe('AC-14 a wrong request body type fails typecheck', () => {
  test('AC-14: startOtp, getJob', () => {
    // positive control: the correct call compiles
    void api.POST('/auth/otp/start', { body: { email: 'synthetic+1@example.test' } });
    void api.GET('/jobs/{jobId}', { params: { path: { jobId: 'job_SYNTH1' } } });
    // @ts-expect-error email must be a string
    void api.POST('/auth/otp/start', { body: { email: 1 } });
    // @ts-expect-error email is required
    void api.POST('/auth/otp/start', { body: {} });
    // @ts-expect-error the jobId path parameter is required
    void api.GET('/jobs/{jobId}', { params: { path: {} } });
    // @ts-expect-error params are required when the path has a parameter
    void api.GET('/jobs/{jobId}', {});
  });
});

describe('AC-14 an undeclared key in a body literal fails typecheck', () => {
  test('AC-14: through the client call, as the spec words it (see PR: openapi-fetch may not flag excess properties)', () => {
    // Round 3: the error is reported on the `body:` property line, so the marker sits directly above it.
    void api.POST('/auth/otp/start', {
      // @ts-expect-error undeclared key on a closed body literal
      body: { email: 'synthetic+1@example.test', is_admin: true },
    });
  });
  test('AC-14: through the generated body type itself', () => {
    type Body = components['schemas']['OtpStartRequest'];
    const ok: Body = { email: 'synthetic+1@example.test' };
    void ok;
    // @ts-expect-error undeclared key on a closed body literal
    const bad: Body = { email: 'synthetic+1@example.test', is_admin: true };
    void bad;
  });
});

describe('AC-15 a wrong response use fails typecheck', () => {
  test('AC-15: reading a property the 200 does not declare; assigning outside the enum', async () => {
    const r = await api.GET('/jobs/{jobId}', { params: { path: { jobId: 'job_SYNTH1' } } });
    if (r.data) {
      void r.data.state; // positive control
      // @ts-expect-error `nonexistent` is not a Job property
      void r.data.nonexistent;
    }
    type JobState = components['schemas']['Job']['state'];
    const ok: JobState = 'queued';
    void ok;
    // @ts-expect-error `exploded` is not in the state enum
    const bad: JobState = 'exploded';
    void bad;
    expectTypeOf<JobState>().toEqualTypeOf<
      'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'partially_succeeded'
    >();
  });
});

describe('AC-17 client paths are the contract paths', () => {
  test('AC-17: unknown path and a method not in the contract', () => {
    void api.GET('/health'); // positive control: GET /health is in the contract (getHealth)
    // @ts-expect-error /healthz is not a contract path
    void api.GET('/healthz');
    // @ts-expect-error POST /health is not in the contract
    void api.POST('/health');
  });
});

describe('AC-59 (2) exact property types, optionality and nullability on representative operations', () => {
  test('startOtp: closed body { email: string }', () => {
    expectTypeOf<paths>().not.toBeAny();
    type Body = paths['/auth/otp/start']['post']['requestBody']['content']['application/json'];
    expectTypeOf<Body>().toEqualTypeOf<{ email: string }>();
  });
  test('getHealth: 200 body is exactly { status: "ok" }', () => {
    expectTypeOf<paths>().not.toBeAny();
    type Ok = paths['/health']['get']['responses']['200']['content']['application/json'];
    expectTypeOf<Ok>().toEqualTypeOf<{ status: 'ok' }>();
  });
  test('getJob: path parameter is a string, Prefer header is optional', () => {
    expectTypeOf<paths>().not.toBeAny();
    type P = paths['/jobs/{jobId}']['get']['parameters'];
    expectTypeOf<P['path']['jobId']>().toEqualTypeOf<string>();
    expectTypeOf<NonNullable<P['header']>>().toHaveProperty('Prefer');
    expectTypeOf<NonNullable<P['header']>['Prefer']>().toEqualTypeOf<string | undefined>();
  });
  test('Job: nullable and optional members keep their nullability', () => {
    expectTypeOf<paths>().not.toBeAny();
    type Job = components['schemas']['Job'];
    expectTypeOf<Job['id']>().toEqualTypeOf<string>();
    expectTypeOf<Job['started_at']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<Job['finished_at']>().toEqualTypeOf<string | null | undefined>();
  });
  test('listSessions: limit is an optional number', () => {
    expectTypeOf<paths>().not.toBeAny();
    type Q = NonNullable<paths['/auth/sessions']['get']['parameters']['query']>;
    expectTypeOf<Q['limit']>().toEqualTypeOf<number | undefined>();
  });
  test('Error envelope: error.code is the ErrorCode enum and retryable is boolean', () => {
    expectTypeOf<paths>().not.toBeAny();
    type E = components['schemas']['Error']['error'];
    expectTypeOf<E['retryable']>().toEqualTypeOf<boolean>();
    expectTypeOf<E['code']>().toEqualTypeOf<components['schemas']['ErrorCode']>();
  });
});
