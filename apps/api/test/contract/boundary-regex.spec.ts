// AC-55 (c) over HTTP. Owner ruling 2026-12-15 fixes what each oversized input gets (spec: CONTRACT-PIPELINE-SPEC.md AC-55
// "AC-55 expected responses" and "Timing measurement"). Fails until B3 builds the boundary.
//
//   1 MB query / path / header value        transport rejection by Node (431 or a reset connection), NO envelope
//   1 MB body, over the body-parser limit   413 `payload_too_large` envelope
//   12 KB query / path / header value       fits in the request head: 422 `validation_failed` envelope
//   any request head over 16 KiB            431 or a reset connection, NO envelope (here: a 20000-byte value)
//
// Node's HTTP parser rejects a request line plus header block larger than --max-http-header-size (16 KiB by default) before
// any Nest code runs, so an application envelope is never expected for an input Node rejects at the transport layer.
// tests/contracts/node-limits.test.ts pins that Node behaviour independently of B3.
//
// Timing (each case): 5 unmeasured warm-up requests, then 40 measured requests sent one after another. EVERY measured
// request asserts its own specified response; the handler-invocation counter (all stub spies) is read before and after the 40
// and must not change; the nearest-rank p95 (38th smallest of 40) must be under 200 ms and the slowest under 1000 ms.
// This file runs in the serial `timing` Vitest project (vitest.contract.config.mts until B3 moves it into vitest.config.mts), after the ordinary specs, and must not share the
// host with container, database or install jobs (a B2 CI dependency).
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectValidEnvelope } from './support/harness';
import { bootStubs, spies } from './support/stubs';

let app: INestApplication;
beforeAll(async () => {
  app = await bootStubs();
});
afterAll(async () => {
  await app?.close();
});
const MB = 'a'.repeat(1_000_000);
const KB12 = 'a'.repeat(12_000);
const OVER_HEAD = 'a'.repeat(20_000); // request head > 16 KiB (16384 bytes)

const W = 5;
const N = 40;
const P95_MS = 200;
const MAX_MS = 1000;

interface Outcome {
  res?: request.Response;
  err?: Error;
  ms: number;
}
async function timed(p: Promise<request.Response>): Promise<Outcome> {
  const t0 = performance.now();
  try {
    const res = await p;
    return { res, ms: performance.now() - t0 };
  } catch (e) {
    return { err: e as Error, ms: performance.now() - t0 };
  }
}
const nearestRank = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1]!;
/** The handler-invocation counter: every stub handler records its call in a spy. */
const handlerCalls = () => Object.values(spies).reduce((n, spy) => n + spy.mock.calls.length, 0);

async function measured(
  label: string,
  make: () => Promise<request.Response>,
  check: (o: Outcome) => Promise<void> | void,
): Promise<void> {
  for (let i = 0; i < W; i++) await timed(make()); // warm-ups, not measured
  const before = handlerCalls();
  const runs: number[] = [];
  for (let i = 0; i < N; i++) {
    const o = await timed(make());
    await check(o); // every measured request asserts its own response
    runs.push(o.ms);
  }
  expect(handlerCalls(), `${label}: the handler ran for a rejected request`).toBe(before);
  const sorted = [...runs].sort((a, b) => a - b);
  const p95 = nearestRank(runs, 0.95);
  const max = sorted[sorted.length - 1]!;
  expect(
    p95,
    `${label}: p95 (38th of ${N}) was ${p95.toFixed(1)} ms (sorted ${sorted.map((x) => x.toFixed(1)).join(', ')})`,
  ).toBeLessThan(P95_MS);
  expect(max, `${label}: slowest of ${N} was ${max.toFixed(1)} ms`).toBeLessThan(MAX_MS);
}

const get = (target: string) =>
  request(app.getHttpServer()).get(target) as unknown as Promise<request.Response>;
const getWithPrefer = (value: string) =>
  request(app.getHttpServer())
    .get('/api/v1/jobs/job_SYNTH1')
    .set('Prefer', value) as unknown as Promise<request.Response>;

/** Transport rejection: Node answers 431 or resets the connection while the client is still sending; never an envelope. */
const transportRejected = (o: Outcome) => {
  if (o.res) {
    expect(o.res.status).toBe(431);
    expect(o.res.body?.error, 'no contract envelope').toBeUndefined();
    expect(
      o.res.headers['x-correlation-id'],
      'no correlation id from a transport rejection',
    ).toBeUndefined();
  } else {
    expect(o.err?.message).toMatch(/ECONNRESET|EPIPE|socket hang up/);
  }
};
/** The contract envelope with the given status and code. */
const envelope = (status: number, code: string, what: string) => async (o: Outcome) => {
  expect(o.err?.message, 'the server answered (no socket error)').toBeUndefined();
  expect(o.res!.status).toBe(status);
  expect(o.res!.body?.error?.code).toBe(code);
  await expectValidEnvelope(o.res!.body, what);
};

describe('AC-55 (c) a 1 MB query, path or header value is a transport rejection (431 or reset), no envelope', () => {
  const cases: [string, () => Promise<request.Response>][] = [
    ['1 MB patterned query parameter (getUsage period)', () => get(`/api/v1/usage?period=${MB}`)],
    ['1 MB patterned path parameter (jobId)', () => get(`/api/v1/jobs/${MB}`)],
    ['1 MB patterned header parameter (Prefer)', () => getWithPrefer(MB)],
  ];
  for (const [name, call] of cases) {
    it(`${name}: 431 or reset, no envelope, handler never runs; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms`, async () => {
      await measured(name, call, transportRejected);
    });
  }
});

describe('AC-55 (c) a 1 MB body over the parser limit is 413 payload_too_large', () => {
  it('1 MB patterned body field (OtpVerifyRequest.code): 413 payload_too_large envelope, handler never runs; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms', async () => {
    await measured(
      'body 1 MB',
      () =>
        request(app.getHttpServer()).post('/api/v1/auth/otp/verify').send({
          email: 'synthetic+1@example.test',
          code: MB,
        }) as unknown as Promise<request.Response>,
      envelope(413, 'payload_too_large', 'AC-55c body 1 MB'),
    );
    expect(spies.startOtp).not.toHaveBeenCalled();
    expect(spies.verifyOtp).not.toHaveBeenCalled();
  });
});

describe('AC-55 (c) a 12 KB query, path or header value fits in the head: 422 validation_failed', () => {
  const fit: [string, () => Promise<request.Response>][] = [
    ['12 KB patterned query parameter', () => get(`/api/v1/usage?period=${KB12}`)],
    ['12 KB patterned path parameter', () => get(`/api/v1/jobs/${KB12}`)],
    ['12 KB patterned header parameter', () => getWithPrefer(KB12)],
  ];
  for (const [name, call] of fit) {
    it(`${name}: 422 validation_failed envelope, handler never runs; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms`, async () => {
      await measured(name, call, envelope(422, 'validation_failed', `AC-55c ${name}`));
    });
  }
});

describe('AC-55 (c) any request head over 16 KiB is a transport rejection (431 or reset), no envelope', () => {
  const over: [string, () => Promise<request.Response>][] = [
    ['20000-byte query value (head over 16 KiB)', () => get(`/api/v1/usage?period=${OVER_HEAD}`)],
    ['20000-byte path segment (head over 16 KiB)', () => get(`/api/v1/jobs/${OVER_HEAD}`)],
    ['20000-byte Prefer header value (head over 16 KiB)', () => getWithPrefer(OVER_HEAD)],
  ];
  for (const [name, call] of over) {
    it(`${name}: 431 or reset, no envelope, handler never runs; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms`, async () => {
      await measured(name, call, transportRejected);
    });
  }
});
