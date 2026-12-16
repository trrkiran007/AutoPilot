// ARC-001-B4 (spec CONTRACT-PIPELINE-SPEC.md §2.8, §2.12 item 3; owner ruling D-7). Written by bp-qa from the spec
// alone, before the implementation (D-019). Every fixture is SYNTHETIC. The interface assumptions A1 to A6 are listed
// in the PR body: the spec fixes `createApiClient({ baseUrl: '/api/v1' })`, the `Error` zod schema and the name
// `ApiError`, but not the export name of the client or the shape of the error, so the most literal reading is used.
//
//   A1  `client.ts` exports the one client as `api`, and the class `ApiError`.
//   A2  A non-2xx response, an invalid envelope and an invalid 2xx body all make the call REJECT with an ApiError
//       (a middleware can only replace the Response or throw; throwing is what keeps raw data from the caller).
//   A3  `ApiError extends Error` and carries the envelope's `error` fields under their envelope names
//       (code, message, category, retryable, retry_after_seconds?, correlation_id, details?, docs_url?) plus `status`.
//   A4  The client takes `fetch` from `globalThis` when the module is first evaluated, so a test stubs it first.
//   A5  An invalid 2xx body (D-7: validated in development and tests) is also ApiError `internal_error`, with the
//       status of the response (200), because the spec names no other code for it.
//   A6  A synthesised `internal_error` has category `internal` and a non-empty message that does not echo the body.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type FetchMock = ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_HEADERS = { 'content-type': 'application/json' };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function envelope(over: Record<string, unknown> = {}): { error: Record<string, unknown> } {
  return {
    error: {
      code: 'not_found',
      message: 'SYNTHETIC: no such thing.',
      category: 'not_found',
      retryable: false,
      correlation_id: '00000000-0000-4000-8000-000000000001',
      ...over,
    },
  };
}

/** Stubs `fetch`, then loads a fresh copy of the module under test (A4). */
async function load(respond: (request: Request) => Promise<Response> | Response): Promise<{
  fetchMock: FetchMock;
  mod: typeof import('./client');
}> {
  const fetchMock: FetchMock = vi.fn(async (request: Request) => respond(request));
  vi.stubGlobal('fetch', fetchMock);
  vi.resetModules();
  const mod = await import('./client');
  return { fetchMock, mod };
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the call to reject, but it resolved');
}

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('@brandpilot/contracts/client');
});

describe('B4 web client: construction (spec §2.8)', () => {
  it('creates one client with createApiClient({ baseUrl: "/api/v1" }) from @brandpilot/contracts/client', async () => {
    const original = await vi.importActual<typeof import('@brandpilot/contracts/client')>(
      '@brandpilot/contracts/client',
    );
    const createApiClient = vi.fn(original.createApiClient);
    vi.doMock('@brandpilot/contracts/client', () => ({ ...original, createApiClient }));
    await load(() => json({ status: 'ok' }));
    expect(createApiClient).toHaveBeenCalledTimes(1);
    expect(createApiClient).toHaveBeenCalledWith(expect.objectContaining({ baseUrl: '/api/v1' }));
  });

  it('exports a single client: the same instance on every import', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    const again = await import('./client');
    expect(again.api).toBe(mod.api);
  });

  it('calls the API under /api/v1', async () => {
    const { fetchMock, mod } = await load(() => json({ status: 'ok' }));
    await mod.api.GET('/health');
    const request = fetchMock.mock.calls[0]![0];
    expect(request.method).toBe('GET');
    expect(new URL(request.url).pathname).toBe('/api/v1/health');
  });
});

describe('B4 web client: X-Correlation-Id middleware', () => {
  it('sends an X-Correlation-Id header (a UUID, as the contract declares)', async () => {
    const { fetchMock, mod } = await load(() => json({ status: 'ok' }));
    await mod.api.GET('/health');
    expect(fetchMock.mock.calls[0]![0].headers.get('X-Correlation-Id')).toMatch(UUID);
  });

  it('sends a different id on every request', async () => {
    const { fetchMock, mod } = await load(() => json({ status: 'ok' }));
    await mod.api.GET('/health');
    await mod.api.GET('/health');
    await mod.api.GET('/health');
    const ids = fetchMock.mock.calls.map(([request]) => request.headers.get('X-Correlation-Id'));
    expect(new Set(ids).size).toBe(3);
  });

  it('sends the header on requests that fail too', async () => {
    const { fetchMock, mod } = await load(() => json(envelope(), 404));
    await rejection(mod.api.GET('/health'));
    expect(fetchMock.mock.calls[0]![0].headers.get('X-Correlation-Id')).toMatch(UUID);
  });
});

describe('B4 web client: a non-2xx envelope becomes a typed ApiError (A2, A3)', () => {
  it.each([
    [400, 'validation_failed', 'validation', false],
    [401, 'unauthenticated', 'auth', false],
    [403, 'forbidden', 'forbidden', false],
    [404, 'not_found', 'not_found', false],
    [409, 'conflict', 'conflict', false],
    [429, 'rate_limited', 'rate_limited', true],
    [500, 'internal_error', 'internal', true],
    [503, 'unavailable', 'internal', true],
  ] as const)('status %i, code %s', async (status, code, category, retryable) => {
    const { mod } = await load(() =>
      json(envelope({ code, category, retryable, message: `SYNTHETIC ${code}.` }), status),
    );
    const error = await rejection(mod.api.GET('/health'));
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      code,
      category,
      retryable,
      status,
      message: `SYNTHETIC ${code}.`,
      correlation_id: '00000000-0000-4000-8000-000000000001',
    });
  });

  it('keeps the optional fields: retry_after_seconds, details, docs_url', async () => {
    const { mod } = await load(() =>
      json(
        envelope({
          code: 'rate_limited',
          category: 'rate_limited',
          retryable: true,
          retry_after_seconds: 30,
          details: { limit: 5 },
          docs_url: 'https://example.invalid/docs/rate-limits',
        }),
        429,
      ),
    );
    expect(await rejection(mod.api.GET('/health'))).toMatchObject({
      retry_after_seconds: 30,
      details: { limit: 5 },
      docs_url: 'https://example.invalid/docs/rate-limits',
    });
  });

  it('keeps validation_failed details (field_errors) for the form layer', async () => {
    const details = { field_errors: [{ location: 'body', path: '/email', code: 'invalid' }] };
    const { mod } = await load(() =>
      json(envelope({ code: 'validation_failed', category: 'validation', details }), 400),
    );
    expect(await rejection(mod.api.GET('/health'))).toMatchObject({ details });
  });

  it('never resolves with the error body as data', async () => {
    const { mod } = await load(() => json(envelope(), 404));
    const outcome = await mod.api.GET('/health').then(
      (result) => ({ resolved: result }),
      (error: unknown) => ({ rejected: error }),
    );
    expect(outcome).not.toHaveProperty('resolved');
  });
});

describe('B4 web client: a body that is not a valid envelope becomes internal_error (A2, A6)', () => {
  const SECRET = 'SYNTHETIC-RAW-BODY-MARKER';
  const cases: [string, number, () => Response][] = [
    ['an HTML error page', 502, () => new Response(`<html>${SECRET}</html>`, { status: 502 })],
    [
      'plain text with a JSON content type',
      500,
      () => new Response(SECRET, { status: 500, headers: JSON_HEADERS }),
    ],
    ['an empty body', 503, () => new Response(null, { status: 503 })],
    ['JSON that is not an envelope', 400, () => json({ message: SECRET }, 400)],
    ['an envelope with an unknown code', 400, () => json(envelope({ code: SECRET }), 400)],
    ['an envelope with an unknown category', 400, () => json(envelope({ category: SECRET }), 400)],
    [
      'an envelope missing a required field',
      404,
      () => {
        const body = envelope();
        delete body.error.correlation_id;
        return json(body, 404);
      },
    ],
    [
      'an envelope with an undeclared key (the schema is strict)',
      404,
      () => json(envelope({ stack: SECRET }), 404),
    ],
    ['an envelope of the wrong type', 404, () => json(envelope({ retryable: 'no' }), 404)],
    ['a JSON array', 500, () => json([SECRET], 500)],
    ['a redirect-class status without an envelope', 304, () => new Response(null, { status: 304 })],
  ];

  it.each(cases)('%s', async (_name, status, makeResponse) => {
    const { mod } = await load(makeResponse);
    const error = await rejection(mod.api.GET('/health'));
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toMatchObject({ code: 'internal_error', category: 'internal', status });
    const { message } = error as Error;
    expect(message.length).toBeGreaterThan(0);
    expect(message).not.toContain(SECRET);
  });

  it('never delivers the invalid body to the caller as data', async () => {
    const { mod } = await load(() => json({ message: 'SYNTHETIC raw', extra: 1 }, 500));
    const outcome = await mod.api.GET('/health').then(
      (result) => ({ resolved: result }),
      (error: unknown) => ({ rejected: error }),
    );
    expect(outcome).not.toHaveProperty('resolved');
  });
});

describe('B4 web client: success validation in development and tests (D-7, A5)', () => {
  it('returns the parsed data for a valid 2xx body', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    const result = await mod.api.GET('/health');
    expect(result.data).toEqual({ status: 'ok' });
    expect(result.error).toBeUndefined();
    expect(result.response.status).toBe(200);
  });

  it.each([
    ['a wrong literal', { status: 'degraded' }],
    ['a missing field', {}],
    ['an undeclared key (strict object)', { status: 'ok', uptime: 12 }],
    ['the wrong type', { status: 1 }],
    ['not an object', 'ok'],
  ])('rejects %s with ApiError internal_error carrying the status', async (_name, body) => {
    const { mod } = await load(() => json(body, 200));
    const error = await rejection(mod.api.GET('/health'));
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toMatchObject({ code: 'internal_error', category: 'internal', status: 200 });
  });
});

describe('B4 web client: a typed GET /health compiles and runs (spec §2.8 last bullet, §2.12 item 3)', () => {
  it('is typed by the generated paths', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    const result = await mod.api.GET('/health');
    // The literal type of the 200 body, from the contract: { status: 'ok' }.
    const status: 'ok' | undefined = result.data?.status;
    expect(status).toBe('ok');
  });

  it('rejects wrong use at compile time (checked by pnpm typecheck; never called)', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    const { api } = mod;
    const wrongUse = async (): Promise<void> => {
      // @ts-expect-error  unknown path
      await api.GET('/no-such-path');
      // @ts-expect-error  /health declares no POST
      await api.POST('/health');
      // @ts-expect-error  /health declares no path parameters
      await api.GET('/health', { params: { path: { id: '1' } } });
      // @ts-expect-error  /health declares no request body
      await api.GET('/health', { body: { anything: true } });
      // @ts-expect-error  the 200 body has no such property
      void (await api.GET('/health')).data?.uptime;
      // @ts-expect-error  `status` is the literal 'ok', not any string
      const wrong: 'degraded' | undefined = (await api.GET('/health')).data?.status;
      void wrong;
    };
    expect(wrongUse).toBeTypeOf('function');
  });
});

// ---- Round 2 (reviewer findings on PR #28 at 4d9d8ed). Assumptions A8 to A12 are listed in PR #27's body.
//   A8   A streamed response (`text/event-stream`, called with parseAs: 'stream') is never body-read or body-validated
//        by the client, in development and tests; the caller gets the unread stream.
//   A9   A 2xx with an empty body and no content type is validated as `undefined` (so a `void` operation passes);
//        a 2xx with a JSON body for a `void` operation breaks the contract.
//   A10  The correlation id of a synthesised `internal_error` is the server's echoed `X-Correlation-Id` when it sends a
//        UUID, else the id the request was sent with.
//   A11  A 2xx status the operation does not declare (for example 201 for GET /health) is `internal_error` carrying
//        that status, in development and tests.
//   A12  A call that matches no contract operation (unknown route, or a method the path does not declare) is not passed
//        through in development and tests: it rejects as `internal_error` (status of the response).
//   A13  The message of every client-synthesised `internal_error` is one fixed string: no parser text (a SyntaxError
//        message, a zod issue) and no part of the body.
const SERVER_ID = '11111111-2222-4333-8444-555555555555';
const WORKSPACE = '99999999-8888-4777-8666-555555555555';

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`still pending after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

describe('B4 web client: streamed and bodiless responses (A8, A9)', () => {
  it('GET /events with parseAs "stream" resolves promptly, without reading or validating the open stream', async () => {
    const encoder = new TextEncoder();
    let cancelled = false;
    const { mod } = await load(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            // One frame, then the stream stays open, as a real SSE connection does.
            start(controller) {
              controller.enqueue(encoder.encode('id: 1\nevent: ping\ndata: {}\n\n'));
            },
            cancel() {
              cancelled = true;
            },
          }),
          { status: 200, headers: { 'content-type': 'text/event-stream' } },
        ),
    );
    const result = await within(
      mod.api.GET('/events', {
        params: { query: { workspace_id: WORKSPACE } },
        parseAs: 'stream',
      }),
      1500,
    );
    expect(result.response.bodyUsed).toBe(false);
    expect(result.data).toBeInstanceOf(ReadableStream);
    const reader = (result.data as unknown as ReadableStream<Uint8Array>).getReader();
    const first = await within(reader.read(), 1500);
    expect(new TextDecoder().decode(first.value)).toContain('event: ping');
    await reader.cancel();
    expect(cancelled).toBe(true);
  });

  it('a text/event-stream 200 is not rejected for having no JSON body', async () => {
    const { mod } = await load(
      () =>
        new Response('id: 1\nevent: ping\ndata: {}\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    );
    await expect(
      within(
        mod.api.GET('/events', {
          params: { query: { workspace_id: WORKSPACE } },
          parseAs: 'stream',
        }),
        1500,
      ),
    ).resolves.toMatchObject({ response: { status: 200 } });
  });

  it('a 202 with an empty body and no content type is valid for a void operation (POST /auth/otp/start)', async () => {
    const { mod } = await load(() => new Response(null, { status: 202 }));
    const result = await mod.api.POST('/auth/otp/start', { body: { email: 'qa@example.invalid' } });
    expect(result.response.status).toBe(202);
    expect(result.error).toBeUndefined();
  });

  it('a 202 carrying a JSON body breaks the void contract of POST /auth/otp/start', async () => {
    const { mod } = await load(() => json({ sent: true }, 202));
    const error = await rejection(
      mod.api.POST('/auth/otp/start', { body: { email: 'qa@example.invalid' } }),
    );
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toMatchObject({ code: 'internal_error', status: 202 });
  });

  it('a 204 with no content type is valid for DELETE /auth/session (signOut)', async () => {
    const { mod } = await load(() => new Response(null, { status: 204 }));
    const result = await mod.api.DELETE('/auth/session', {
      params: { header: { 'X-CSRF-Token': 'SYNTHETIC-csrf' } },
    });
    expect(result.response.status).toBe(204);
  });
});

describe('B4 web client: correlation id of a synthesised error (A10)', () => {
  it('uses the id the server echoed in X-Correlation-Id', async () => {
    const { mod } = await load(
      () =>
        new Response('<html>nope</html>', {
          status: 502,
          headers: { 'X-Correlation-Id': SERVER_ID },
        }),
    );
    expect(await rejection(mod.api.GET('/health'))).toMatchObject({
      code: 'internal_error',
      correlation_id: SERVER_ID,
    });
  });

  it('uses the echoed id for an invalid 2xx body too', async () => {
    const { mod } = await load(
      () =>
        new Response(JSON.stringify({ status: 'degraded' }), {
          status: 200,
          headers: { ...JSON_HEADERS, 'X-Correlation-Id': SERVER_ID },
        }),
    );
    expect(await rejection(mod.api.GET('/health'))).toMatchObject({ correlation_id: SERVER_ID });
  });

  it('falls back to the id the request was sent with when the server echoes none', async () => {
    const { fetchMock, mod } = await load(() => new Response('<html>nope</html>', { status: 502 }));
    const error = await rejection(mod.api.GET('/health'));
    const sent = fetchMock.mock.calls[0]![0].headers.get('X-Correlation-Id');
    expect(sent).toMatch(UUID);
    expect(error).toMatchObject({ correlation_id: sent });
  });
});

describe('B4 web client: success responses that break the contract (A11, A12)', () => {
  it.each([201, 202, 204])(
    'an undeclared 2xx status (%i for GET /health) is internal_error',
    async (status) => {
      const { mod } = await load(() =>
        status === 204 ? new Response(null, { status }) : json({ status: 'ok' }, status),
      );
      const error = await rejection(mod.api.GET('/health'));
      expect(error).toBeInstanceOf(mod.ApiError);
      expect(error).toMatchObject({ code: 'internal_error', category: 'internal', status });
    },
  );

  it('an unknown route is not silently passed', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    // @ts-expect-error  not a contract path
    const error = await rejection(mod.api.GET('/no-such-route'));
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toMatchObject({ code: 'internal_error', status: 200 });
  });

  it('a method the path does not declare is not silently passed', async () => {
    const { mod } = await load(() => json({ status: 'ok' }));
    // @ts-expect-error  /health declares GET only
    const error = await rejection(mod.api.POST('/health'));
    expect(error).toBeInstanceOf(mod.ApiError);
    expect(error).toMatchObject({ code: 'internal_error', status: 200 });
  });
});

describe('B4 web client: the message of a synthesised internal_error is fixed (A13)', () => {
  const MARKER = 'SYNTHETIC-LEAK-MARKER';
  const causes: [string, () => Response][] = [
    [
      'a body that is not JSON (SyntaxError)',
      () => new Response(`{ not json ${MARKER}`, { status: 500 }),
    ],
    ['an empty body', () => new Response(null, { status: 502 })],
    ['JSON of the wrong shape', () => json({ error: { code: MARKER } }, 400)],
    ['a valid envelope with an unknown code', () => json(envelope({ code: MARKER }), 400)],
    ['a success body that breaks the schema', () => json({ status: MARKER }, 200)],
    ['an undeclared success status', () => json({ status: 'ok' }, 201)],
  ];

  it.each(causes)('%s: no parser text, no body', async (_name, makeResponse) => {
    const { mod } = await load(makeResponse);
    const { message } = (await rejection(mod.api.GET('/health'))) as Error;
    expect(message).not.toContain(MARKER);
    expect(message).not.toMatch(/unexpected token|JSON|position|expected|invalid|zod|issue/i);
  });

  it('is the same string whatever went wrong', async () => {
    const messages = new Set<string>();
    for (const [, makeResponse] of causes) {
      const { mod } = await load(makeResponse);
      messages.add(((await rejection(mod.api.GET('/health'))) as Error).message);
    }
    expect(messages.size).toBe(1);
    expect([...messages][0]!.length).toBeGreaterThan(0);
  });
});
