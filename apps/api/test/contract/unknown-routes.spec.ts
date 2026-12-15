// Unknown routes and non-JSON bodies (found by bp-security on PR #20). Written by bp-qa AFTER the finding, against the
// spec, not against B3's code.
//
// What the spec says and what it does not:
//  - AC-27 (errors never echo input) and AC-29 (every error is a valid envelope) cover the boundary's errors. B3's stated
//    behaviour (filter header comment, errors.ts) is that an unknown route gets the `not_found` envelope. The contract's
//    ErrorCode enum has `not_found`. Spec §2.5.4 lists only four codes "in this story"; the unknown-route `not_found` is
//    therefore asserted from AC-27/AC-29 plus B3's own statement, not from §2.5.4.
//  - Spec §2.5.2 step 2: on an operation whose requestBody is application/json, any other media type is
//    `415 unsupported_media_type`. That is all the 415 test below asserts (no claim about params count or body parsing).
import type { INestApplication } from '@nestjs/common';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { expectValidEnvelope } from './support/harness';
import { bootStubs, spies, state } from './support/stubs';

let app: INestApplication;
beforeAll(async () => {
  app = await bootStubs();
  await app.listen(0, '127.0.0.1'); // raw sockets need a real port
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  Object.values(spies).forEach((s) => s.mockClear());
  state.jobMode = 'ok';
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = 'SYNTHETIC-token-abc123';

// [raw request path, text that must not appear in any response body]
const PATHS: [string, string[]][] = [
  [`/${TOKEN}`, [TOKEN, `/${TOKEN}`]],
  ['/', []],
  ['/api', []],
  ['/api/v2/x', ['/api/v2/x', 'v2']],
  ['/api/v1\\health', ['api/v1\\health', 'v1\\health']],
  [`/api/v1/${TOKEN}`, [TOKEN]], // inside the prefix: control; must also be the envelope
  [`/api/v2/${TOKEN}`, [TOKEN]],
];

interface Raw {
  status: number;
  headers: Record<string, string>;
  text: string;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
/**
 * Send the request line exactly as written over a raw socket. A client library normalises a backslash or percent-encodes
 * it, which would hide `/api/v1\health`; the server must answer the bytes a hostile client can send.
 */
async function raw(
  path: string,
  method = 'GET',
  headers: Record<string, string> = {},
): Promise<Raw> {
  const port = (app.getHttpServer().address() as AddressInfo).port;
  const extra = Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}\r\n`)
    .join('');
  const out: string = await new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1', () =>
      s.write(
        `${method} ${path} HTTP/1.1\r\nHost: localhost\r\n${extra}Content-Length: 0\r\nConnection: close\r\n\r\n`,
      ),
    );
    let buf = '';
    s.on('data', (d) => (buf += d.toString('utf8')));
    s.on('end', () => resolve(buf));
    s.on('error', reject);
  });
  const [head = '', ...rest] = out.split('\r\n\r\n');
  const text = rest.join('\r\n\r\n');
  const lines = head.split('\r\n');
  const hdrs: Record<string, string> = {};
  for (const l of lines.slice(1)) {
    const i = l.indexOf(':');
    if (i > 0) hdrs[l.slice(0, i).toLowerCase()] = l.slice(i + 1).trim();
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { status: Number(lines[0]!.split(' ')[1]), headers: hdrs, text, body };
}
const rawGet = (path: string, method = 'GET') => raw(path, method);

async function expectNotFoundEnvelope(res: Raw, label: string, mustNot: string[]) {
  expect(res.status, `${label}: status\n${res.text.slice(0, 200)}`).toBe(404);
  expect(res.headers['content-type'] ?? '', `${label}: content-type`).toMatch(/application\/json/);
  expect(res.text, `${label}: no Express default page`).not.toMatch(/Cannot (GET|POST|DELETE)/);
  expect(res.text, `${label}: no HTML`).not.toMatch(/<pre>|<html/i);
  expect(res.body?.error?.code, `${label}: code`).toBe('not_found');
  expect(res.body?.error?.category, `${label}: category`).toBe('not_found');
  expect(res.body?.error?.retryable, `${label}: retryable`).toBe(false);
  const header = res.headers['x-correlation-id'] as string | undefined;
  expect(header, `${label}: X-Correlation-Id header`).toMatch(UUID);
  expect(res.body?.error?.correlation_id, `${label}: error.correlation_id`).toBe(header);
  await expectValidEnvelope(res.body, label);
  for (const s of mustNot)
    expect(res.text, `${label}: body must not contain the request path text ${s}`).not.toContain(s);
}

describe('AC-27/AC-29 an unknown route is the not_found envelope and never echoes the path', () => {
  for (const [path, mustNot] of PATHS) {
    it(`GET ${path} -> 404 not_found envelope, correlation id, no path text`, async () => {
      const res = await rawGet(path);
      await expectNotFoundEnvelope(res, `GET ${path}`, mustNot);
    });
  }

  it(`POST /${TOKEN} (a method other than GET) -> the same 404 not_found envelope`, async () => {
    const res = await rawGet(`/${TOKEN}`, 'POST');
    await expectNotFoundEnvelope(res, `POST /${TOKEN}`, [TOKEN]);
  });

  it(`DELETE /api/v2/${TOKEN} -> the same 404 not_found envelope`, async () => {
    const res = await rawGet(`/api/v2/${TOKEN}`, 'DELETE');
    await expectNotFoundEnvelope(res, `DELETE /api/v2/${TOKEN}`, [TOKEN]);
  });

  it('AC-28: a valid X-Correlation-Id on an unknown route is echoed in the header and in error.correlation_id', async () => {
    const id = '5b0c7a42-3c1e-4f6b-9d28-7e1a4c9f0b13';
    const res = await raw(`/${TOKEN}`, 'GET', { 'X-Correlation-Id': id });
    expect(res.status, res.text).toBe(404);
    expect(res.headers['x-correlation-id']).toBe(id);
    expect(res.body?.error?.correlation_id).toBe(id);
  });

  it('no handler runs for an unknown route', async () => {
    await rawGet(`/${TOKEN}`);
    await rawGet('/api/v2/x');
    for (const [name, spy] of Object.entries(spies))
      expect(spy, `${name} must not be called`).not.toHaveBeenCalled();
  });
});

describe('spec §2.5.2: a non-JSON body on a JSON-body operation is 415 unsupported_media_type', () => {
  const OTP = '/api/v1/auth/otp/start';

  it('a form-encoded body is 415 unsupported_media_type with a valid envelope, and the handler is not called', async () => {
    const res = await request(app.getHttpServer())
      .post(OTP)
      .type('form')
      .send('email=synthetic%2B1%40example.test');
    expect(res.status, res.text).toBe(415);
    expect(res.body?.error?.code).toBe('unsupported_media_type');
    await expectValidEnvelope(res.body, 'form 415');
    expect(res.text).not.toContain('synthetic+1@example.test');
    expect(spies.startOtp).not.toHaveBeenCalled();
  });

  it('a form-encoded body with 1500 parameters is also 415 unsupported_media_type (not malformed_json 422)', async () => {
    const many = Array.from({ length: 1500 }, (_, i) => `p${i}=SYNTHETIC`).join('&');
    const res = await request(app.getHttpServer()).post(OTP).type('form').send(many);
    expect(res.status, res.text.slice(0, 200)).toBe(415);
    expect(res.body?.error?.code).toBe('unsupported_media_type');
    await expectValidEnvelope(res.body, 'form 1500 params 415');
    expect(spies.startOtp).not.toHaveBeenCalled();
  });
});
