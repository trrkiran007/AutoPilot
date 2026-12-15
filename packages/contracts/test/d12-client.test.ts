// D-12 proof 3 (spec §2.12, AC-59): the openapi-fetch client, typed by the generated `paths`, against a mocked
// fetch for the seven operations: URL building with path parameters, query serialisation (booleans and defaults),
// headers, JSON bodies, 2xx parsing (through the generated zod schemas), and a non-2xx body parsed through the
// `Error` schema. All data is synthetic.
import { describe, expect, it } from 'vitest';
import { createApiClient, schemas } from '../src/index.ts';

const BASE = 'https://api.example.test/api/v1';
const NOW = '2026-12-15T10:00:00Z';
const UUID = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface Seen {
  method: string;
  url: URL;
  headers: Headers;
  body: unknown;
}

function mock(status: number, payload?: unknown, headers: Record<string, string> = {}) {
  const seen: Seen[] = [];
  const fetch = async (input: Request): Promise<Response> => {
    const text = await input.text();
    seen.push({
      method: input.method,
      url: new URL(input.url),
      headers: input.headers,
      body: text ? JSON.parse(text) : undefined,
    });
    return new Response(payload === undefined ? null : JSON.stringify(payload), {
      status,
      headers: {
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
    });
  };
  return { api: createApiClient({ baseUrl: BASE, fetch }), seen };
}

const job = {
  id: 'job_SYNTH1',
  kind: 'publish_request',
  state: 'running',
  progress: { done: 1, total: 2 },
  result: null,
  error: null,
  created_at: NOW,
  updated_at: NOW,
  started_at: NOW,
  finished_at: null,
  links: { self: '/api/v1/jobs/job_SYNTH1', resource: null },
};

const errorBody = {
  error: {
    code: 'not_found',
    message: 'SYNTHETIC not found',
    category: 'not_found',
    retryable: false,
    correlation_id: 'corr_SYNTH1',
  },
};

describe('D-12 runtime client tests', () => {
  it('startOtp: POST JSON body, 202 with no body', async () => {
    const { api, seen } = mock(202, undefined, { 'X-Correlation-Id': 'corr_SYNTH1' });
    const r = await api.POST('/auth/otp/start', { body: { email: 'synthetic@example.test' } });
    expect(r.response.status).toBe(202);
    expect(seen[0]?.method).toBe('POST');
    expect(seen[0]?.url.href).toBe(`${BASE}/auth/otp/start`);
    expect(seen[0]?.headers.get('content-type')).toBe('application/json');
    expect(seen[0]?.body).toEqual({ email: 'synthetic@example.test' });
    expect(schemas.StartOtpBody.parse(seen[0]?.body)).toEqual({ email: 'synthetic@example.test' });
  });

  it('listSessions: no query when none given; limit serialised; the default lives in the schema', async () => {
    const page = { limit: 25, next_cursor: null, has_more: false };
    const session = { id: UUID(1), created_at: NOW, expires_at: NOW, current: true };
    const { api, seen } = mock(200, { data: [session], page });
    const r = await api.GET('/auth/sessions');
    expect(seen[0]?.url.search).toBe('');
    expect(schemas.ListSessionsQueryParams.parse({})).toEqual({ limit: 25 });
    await api.GET('/auth/sessions', { params: { query: { limit: 10, cursor: 'c_SYNTH' } } });
    expect(Object.fromEntries(seen[1]?.url.searchParams ?? [])).toEqual({
      limit: '10',
      cursor: 'c_SYNTH',
    });
    expect(schemas.ListSessionsResponse.parse(r.data)).toEqual({ data: [session], page });
  });

  it('listPauses: boolean query serialised as true/false', async () => {
    const { api, seen } = mock(200, { data: [], page: { limit: 25, has_more: false } });
    await api.GET('/pauses', { params: { query: { active: true } } });
    await api.GET('/pauses', { params: { query: { active: false } } });
    expect(seen.map((s) => s.url.searchParams.get('active'))).toEqual(['true', 'false']);
  });

  it('getJob: path parameter and Prefer header; 200 parsed by the Job schema', async () => {
    const { api, seen } = mock(200, job);
    const r = await api.GET('/jobs/{jobId}', {
      params: { path: { jobId: 'job_SYNTH1' }, header: { Prefer: 'wait=5' } },
    });
    expect(seen[0]?.url.pathname).toBe('/api/v1/jobs/job_SYNTH1');
    expect(seen[0]?.headers.get('prefer')).toBe('wait=5');
    expect(schemas.GetJobResponse.parse(r.data)).toEqual(job);
    expect(r.data?.progress?.done).toBe(1);
    expect(() => schemas.GetJobParams.parse({ jobId: 'bad id' })).toThrow();
  });

  it('createPublishRequest: path, Idempotency-Key header, complex body; 202 parsed', async () => {
    const accepted = {
      job: { ...job, links: { self: '/api/v1/jobs/job_SYNTH1' } },
      publish_request: {
        id: UUID(10),
        targets: [{ publish_job_id: UUID(11), connected_account_id: UUID(12), state: 'queued' }],
      },
    };
    const { api, seen } = mock(202, accepted, { Location: '/api/v1/jobs/job_SYNTH1' });
    const body = {
      content_version_id: UUID(2),
      approval_request_id: UUID(3),
      targets: [
        {
          connected_account_id: UUID(12),
          format: 'image' as const,
          delivery: 'api' as const,
          platform_options: { ai_disclosure: true },
        },
      ],
    };
    const r = await api.POST('/workspaces/{workspaceId}/publish-jobs', {
      params: { path: { workspaceId: UUID(4) }, header: { 'Idempotency-Key': 'synthetic-key-1' } },
      body,
    });
    expect(seen[0]?.url.pathname).toBe(`/api/v1/workspaces/${UUID(4)}/publish-jobs`);
    expect(seen[0]?.headers.get('idempotency-key')).toBe('synthetic-key-1');
    expect(schemas.CreatePublishRequestBody.parse(seen[0]?.body)).toEqual(body);
    expect(r.response.headers.get('location')).toBe('/api/v1/jobs/job_SYNTH1');
    expect(schemas.CreatePublishRequestResponse.parse(r.data)).toEqual(accepted);
  });

  it('getAuditEvent: open before/after round-trip; an unknown top-level field is rejected', async () => {
    const detail = {
      id: UUID(20),
      event_type: 'synthetic.event',
      actor_kind: 'system',
      entity_type: 'synthetic',
      occurred_at: NOW,
      before: { anything: { nested: [1, 'x'] } },
      after: null,
    };
    const { api, seen } = mock(200, detail);
    const r = await api.GET('/audit-events/{eventId}', { params: { path: { eventId: UUID(20) } } });
    expect(seen[0]?.url.pathname).toBe(`/api/v1/audit-events/${UUID(20)}`);
    expect(schemas.GetAuditEventResponse.parse(r.data)).toEqual(detail);
    expect(() => schemas.GetAuditEventResponse.parse({ ...detail, extra: 1 })).toThrow();
  });

  it('listPostMetrics: query on a path with a parameter; oneOf metric values', async () => {
    const row = {
      platform_post_id: UUID(30),
      as_of: NOW,
      metrics: { likes: 3, reach: { state: 'pending' } },
    };
    const { api, seen } = mock(200, { data: [row], page: { limit: 25, has_more: false } });
    const r = await api.GET('/workspaces/{workspaceId}/analytics/posts', {
      params: { path: { workspaceId: UUID(4) }, query: { from: NOW, limit: 5 } },
    });
    expect(seen[0]?.url.pathname).toBe(`/api/v1/workspaces/${UUID(4)}/analytics/posts`);
    expect(seen[0]?.url.searchParams.get('from')).toBe(NOW);
    expect(seen[0]?.url.searchParams.get('limit')).toBe('5');
    expect(schemas.ListPostMetricsResponse.parse(r.data).data[0]?.metrics).toEqual(row.metrics);
    expect(() =>
      schemas.PostMetricsRow.parse({ ...row, metrics: { reach: { state: 'unknown' } } }),
    ).toThrow();
  });

  it('getExternalApproval: no credentials needed; 404 body parsed through the Error schema', async () => {
    const { api, seen } = mock(404, errorBody);
    const r = await api.GET('/external-approvals/{token}', {
      params: { path: { token: 'tok_SYNTH' } },
    });
    expect(seen[0]?.url.pathname).toBe('/api/v1/external-approvals/tok_SYNTH');
    expect(seen[0]?.headers.get('authorization')).toBeNull();
    expect(r.data).toBeUndefined();
    expect(r.response.status).toBe(404);
    const parsed = schemas.Error.parse(r.error);
    expect(parsed.error.code).toBe('not_found');
    expect(parsed.error.category).toBe('not_found');
  });

  it('a non-2xx body that is not a valid Error envelope fails the Error schema', async () => {
    const { api } = mock(500, { message: 'not an envelope' });
    const r = await api.GET('/jobs/{jobId}', { params: { path: { jobId: 'job_SYNTH1' } } });
    expect(r.response.status).toBe(500);
    expect(schemas.Error.safeParse(r.error).success).toBe(false);
  });
});
