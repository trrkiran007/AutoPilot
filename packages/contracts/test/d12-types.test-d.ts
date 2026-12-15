// D-12 proof 2 (spec §2.12, AC-59): type-level tests under TypeScript 6.0.3 (Vitest typecheck mode) on the seven
// representative operations. Each asserts exact property types, optionality and nullability, and holds
// `@ts-expect-error` lines for wrong use. All values are synthetic.
import { describe, expectTypeOf, it } from 'vitest';
import type { components, operations, paths } from '../src/index.ts';
import { createApiClient } from '../src/client.ts';

type Schemas = components['schemas'];
type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never;
const api = createApiClient({ baseUrl: 'https://api.example.test/api/v1' });

describe('startOtp (closed body)', () => {
  it('body is exactly { email: string }, response 202 has no body', () => {
    type Body = Json<operations['startOtp']['requestBody']>;
    expectTypeOf<Body>().toEqualTypeOf<{ email: string }>();
    expectTypeOf<Schemas['OtpStartRequest']>().toEqualTypeOf<{ email: string }>();
    expectTypeOf<operations['startOtp']['responses'][202]['content']>().toEqualTypeOf<undefined>();
    void api.POST('/auth/otp/start', { body: { email: 'synthetic@example.test' } });
    // @ts-expect-error unknown property on a closed body type
    const extra: Body = { email: 'synthetic@example.test', phone: '0' };
    void extra;
    // prettier-ignore
    // @ts-expect-error unknown property in a body literal, through the client call (AC-14; src/client.ts)
    void api.POST('/auth/otp/start', { body: { email: 'synthetic@example.test', phone: '0' } });
    // @ts-expect-error email must be a string
    void api.POST('/auth/otp/start', { body: { email: 1 } });
    // @ts-expect-error unknown property in a params literal
    void api.GET('/jobs/{jobId}', { params: { path: { jobId: 'job_SYNTH1', extra: 1 } } });
    // @ts-expect-error unknown path (AC-17)
    void api.GET('/healthz');
    // @ts-expect-error a method the path does not declare (AC-17)
    void api.POST('/health');
    // @ts-expect-error missing required email
    void api.POST('/auth/otp/start', { body: {} });
    // @ts-expect-error wrong method for the path
    void api.GET('/auth/otp/start', {});
  });
});

describe('listSessions (query with default, list envelope)', () => {
  it('query is optional; limit is number; data is Session[] and page PageInfo', () => {
    type Q = operations['listSessions']['parameters']['query'];
    expectTypeOf<Q>().toEqualTypeOf<{ limit?: number; cursor?: string } | undefined>();
    type R = Json<operations['listSessions']['responses'][200]>;
    expectTypeOf<R>().toEqualTypeOf<{ data: Schemas['Session'][]; page: Schemas['PageInfo'] }>();
    expectTypeOf<Schemas['Session']['last_seen_at']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<Schemas['Session']['current']>().toEqualTypeOf<boolean>();
    expectTypeOf<Schemas['PageInfo']>().toEqualTypeOf<{
      limit: number;
      next_cursor?: string | null;
      has_more: boolean;
    }>();
    void api.GET('/auth/sessions');
    void api.GET('/auth/sessions', { params: { query: { limit: 10 } } });
    // @ts-expect-error limit is a number
    void api.GET('/auth/sessions', { params: { query: { limit: '10' } } });
  });
});

describe('getJob (path pattern, header, nullable fields)', () => {
  it('jobId is a required string path parameter; Prefer an optional header; nullable progress', () => {
    type P = operations['getJob']['parameters'];
    expectTypeOf<P['path']>().toEqualTypeOf<{ jobId: string }>();
    expectTypeOf<P['header']>().toEqualTypeOf<{ Prefer?: string } | undefined>();
    type Job = Json<operations['getJob']['responses'][200]>;
    expectTypeOf<Job>().toEqualTypeOf<Schemas['Job']>();
    expectTypeOf<Job['progress']>().toEqualTypeOf<
      { done?: number; total?: number } | null | undefined
    >();
    expectTypeOf<Job['state']>().toEqualTypeOf<
      'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'partially_succeeded'
    >();
    expectTypeOf<Job['finished_at']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<Job['links']>().toEqualTypeOf<{ self?: string; resource?: string | null }>();
    void api.GET('/jobs/{jobId}', {
      params: { path: { jobId: 'job_SYNTH1' }, header: { Prefer: 'wait=5' } },
    });
    // @ts-expect-error path parameter missing
    void api.GET('/jobs/{jobId}', { params: {} });
    // @ts-expect-error state is a closed enum
    const s: Job['state'] = 'done';
    void s;
  });
});

describe('createPublishRequest (complex body, idempotency header)', () => {
  it('Idempotency-Key is required; targets are typed; 202 returns PublishRequestAccepted', () => {
    type P = operations['createPublishRequest']['parameters'];
    expectTypeOf<P['header']>().toEqualTypeOf<{
      'X-CSRF-Token'?: string;
      'Idempotency-Key': string;
    }>();
    expectTypeOf<P['path']>().toEqualTypeOf<{ workspaceId: string }>();
    type Body = Json<operations['createPublishRequest']['requestBody']>;
    expectTypeOf<Body>().toEqualTypeOf<Schemas['PublishRequestCreate']>();
    expectTypeOf<Body['publish_at']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<Schemas['PublishTargetRequest']['delivery']>().toEqualTypeOf<'api' | 'assisted'>();
    expectTypeOf<Schemas['PublishTargetRequest']['platform_options']>().toEqualTypeOf<
      { alt_text?: string; ai_disclosure: boolean } | undefined
    >();
    type R = Json<operations['createPublishRequest']['responses'][202]>;
    expectTypeOf<R>().toEqualTypeOf<Schemas['PublishRequestAccepted']>();
    const target = {
      connected_account_id: '00000000-0000-4000-8000-000000000001',
      format: 'image',
      delivery: 'api',
    } as const;
    const body = {
      content_version_id: '00000000-0000-4000-8000-000000000002',
      approval_request_id: '00000000-0000-4000-8000-000000000003',
      targets: [target],
    };
    const path = { workspaceId: '00000000-0000-4000-8000-000000000004' };
    void api.POST('/workspaces/{workspaceId}/publish-jobs', {
      params: { path, header: { 'Idempotency-Key': 'synthetic-key-1' } },
      body,
    });
    // @ts-expect-error Idempotency-Key is required
    void api.POST('/workspaces/{workspaceId}/publish-jobs', { params: { path, header: {} }, body });
    // @ts-expect-error format is a closed enum
    const f: Schemas['PublishTargetRequest']['format'] = 'gif';
    void f;
  });
});

describe('getAuditEvent (flattened AuditEventDetail, open before/after)', () => {
  it('has the eleven AuditEvent fields plus four, with before/after open and nullable', () => {
    type D = Json<operations['getAuditEvent']['responses'][200]>;
    expectTypeOf<D>().toEqualTypeOf<Schemas['AuditEventDetail']>();
    expectTypeOf<D['before']>().toEqualTypeOf<{ [key: string]: unknown } | null | undefined>();
    expectTypeOf<D['after']>().toEqualTypeOf<{ [key: string]: unknown } | null | undefined>();
    expectTypeOf<D['actor_kind']>().toEqualTypeOf<'user' | 'agent' | 'system' | 'external'>();
    expectTypeOf<D['summary']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<D['approval_request_id']>().toEqualTypeOf<string | null | undefined>();
    // Every AuditEvent field is in AuditEventDetail with the same type (the flattening kept them).
    expectTypeOf<Pick<D, keyof Schemas['AuditEvent']>>().toEqualTypeOf<Schemas['AuditEvent']>();
    // @ts-expect-error eventId is required
    void api.GET('/audit-events/{eventId}', { params: { path: {} } });
  });
});

describe('listPostMetrics (typed map with a oneOf value)', () => {
  it('metrics values are a number or a capability state', () => {
    type Row = Schemas['PostMetricsRow'];
    expectTypeOf<Row['metrics'][string]>().toEqualTypeOf<
      number | { state: 'unavailable_permission' | 'unavailable_error' | 'pending' }
    >();
    type Q = operations['listPostMetrics']['parameters']['query'];
    expectTypeOf<Q>().toEqualTypeOf<
      | {
          from?: string;
          to?: string;
          connected_account_id?: string;
          limit?: number;
          cursor?: string;
        }
      | undefined
    >();
    const ok: Row['metrics'] = { likes: 3, reach: { state: 'pending' } };
    void ok;
    // @ts-expect-error a string is not a metric value
    const bad: Row['metrics'] = { likes: '3' };
    void bad;
    // @ts-expect-error unknown capability state
    const bad2: Row['metrics'] = { reach: { state: 'unknown' } };
    void bad2;
  });
});

describe('getExternalApproval (public, security: [])', () => {
  it('has 200, 404 and 410 and no default; the 404 and 410 bodies are Error', () => {
    type Rs = operations['getExternalApproval']['responses'];
    expectTypeOf<keyof Rs>().toEqualTypeOf<200 | 404 | 410>();
    expectTypeOf<Json<Rs[404]>>().toEqualTypeOf<Schemas['Error']>();
    expectTypeOf<Json<Rs[200]>['choices']>().toEqualTypeOf<
      ('approve' | 'request_changes' | 'reject')[]
    >();
    expectTypeOf<Json<Rs[200]>['recipient_label']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<paths['/external-approvals/{token}']['get']>().toEqualTypeOf<
      operations['getExternalApproval']
    >();
    // @ts-expect-error there is no POST on this path
    void api.POST('/external-approvals/{token}', { params: { path: { token: 'synthetic' } } });
  });
});
