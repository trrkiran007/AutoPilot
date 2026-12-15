// AC-55 (c) / F4 (round 2): what the PINNED Node actually does with a request line or header block that is too large.
// Reproducible and independent of B1: a plain `node:http` server in a child process started with DEFAULT flags (the header
// limit is NOT raised), probed over a raw TCP socket so that nothing in a client library trims or rewrites the request.
//
// EXPECTED API BEHAVIOUR this test pins (the spec revision itself is the architect's):
//   1. Transport rejection. A request line plus header block larger than Node's `--max-http-header-size` (16 KiB = 16384
//      bytes by default) is refused by Node's HTTP parser BEFORE any application code runs: status 431, header
//      `Connection: close`, NO body, hence NO contract `Error` envelope and NO X-Correlation-Id. This applies to a
//      1 MB query, path or header value alike. It is a transport rejection, not a contract response.
//   2. Application-level validation. A value that fits in the head (here ~12 KiB) reaches the application, and a
//      malformed or over-long value is answered with the contract envelope: 422 `validation_failed` (location query,
//      path or header) without running the pattern on the whole value; an oversized BODY gets 413 `payload_too_large`
//      from the body parser's limit. (Those are asserted over HTTP in apps/api/test/contract/boundary-regex.spec.ts.)
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import net from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO } from './support/repo';

const SERVER = `
const http = require('node:http');
let handled = 0;
const s = http.createServer((req, res) => { if (req.url === '/__count') { res.end(String(handled)); return; } handled++; res.setHeader('content-type','text/plain'); res.end('REACHED-APPLICATION'); });
s.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: s.address().port, maxHeaderSize: http.maxHeaderSize, version: process.version, execArgv: process.execArgv })));
`;

let child: ChildProcess;
let info: { port: number; maxHeaderSize: number; version: string; execArgv: string[] };

beforeAll(async () => {
  child = spawn(process.execPath, ['-e', SERVER], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_OPTIONS: '' },
  });
  info = await new Promise((resolve, reject) => {
    child.stdout!.once('data', (b: Buffer) => resolve(JSON.parse(b.toString())));
    child.once('error', reject);
  });
});
afterAll(() => {
  child?.kill();
});

interface Probe {
  status: number | null;
  statusLine: string;
  headers: string;
  body: string;
  ms: number;
  err?: string;
}
function raw(requestHead: string): Promise<Probe> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const sock = net.connect(info.port, '127.0.0.1');
    let data = '';
    sock.setEncoding('utf8');
    sock.on('data', (d) => (data += d));
    let err: string | undefined;
    sock.on('error', (e: NodeJS.ErrnoException) => {
      // the server resets the connection after replying 431 while we are still writing 1 MB: keep what we have
      err = e.code;
    });
    const done = () => {
      const [head = '', ...rest] = data.split('\r\n\r\n');
      const [statusLine = '', ...hs] = head.split('\r\n');
      resolve({
        status: /^HTTP\/1\.1 (\d{3})/.exec(statusLine)?.[1]
          ? Number(/^HTTP\/1\.1 (\d{3})/.exec(statusLine)![1])
          : null,
        statusLine,
        headers: hs.join('\n'),
        body: rest.join('\r\n\r\n'),
        ms: performance.now() - t0,
        err,
      });
    };
    sock.on('close', done);
    sock.on('connect', () => {
      sock.write(requestHead, () => undefined);
    });
    setTimeout(() => sock.destroy(), 5000).unref();
  });
}
/**
 * AC-55 (c) timing (owner ruling 2026-12-15, replaces "median of 9 after one warm-up"): W = 5 unmeasured warm-up requests,
 * then N = 40 measured requests, sent one after another to the same server. EVERY measured request asserts its own specified
 * outcome (`check`). The handler-invocation counter, read before and after the 40, must not move. The nearest-rank 95th
 * percentile (the 38th smallest of 40) must be under 200 ms and the slowest request under 1000 ms. No other relaxation.
 * This file runs in the serial `timing` Vitest project (vitest.config.ts), after the ordinary tests; it must not share the
 * host with container, database or install jobs (see README.md).
 */
const W = 5;
const N = 40;
const P95_MS = 200;
const MAX_MS = 1000;
const nearestRank = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1]!;
const handledCount = async () => Number((await raw(req('/__count'))).body);
async function rejectedFast(
  requestHead: string,
  label: string,
  check: (r: Probe) => void,
): Promise<Probe[]> {
  for (let i = 0; i < W; i++) await raw(requestHead); // warm-ups, not measured
  const before = await handledCount();
  const runs: Probe[] = [];
  for (let i = 0; i < N; i++) {
    const r = await raw(requestHead);
    check(r); // every measured request asserts its own outcome
    runs.push(r);
  }
  expect(await handledCount(), `${label}: the handler ran for a rejected request`).toBe(before);
  const ms = runs.map((r) => r.ms);
  const sorted = [...ms].sort((a, b) => a - b);
  const p95 = nearestRank(ms, 0.95);
  const max = sorted[sorted.length - 1]!;
  expect(
    p95,
    `${label}: p95 (38th of ${N}) was ${p95.toFixed(1)} ms (sorted ${sorted.map((x) => x.toFixed(1)).join(', ')})`,
  ).toBeLessThan(P95_MS);
  expect(max, `${label}: slowest of ${N} was ${max.toFixed(1)} ms`).toBeLessThan(MAX_MS);
  return runs;
}

const req = (target: string, extraHeaders = '') =>
  `GET ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n${extraHeaders}\r\n`;
const MB = 'a'.repeat(1_000_000);

describe('F4: the pinned Node and its default header limit', () => {
  it('the Node running this probe is the version spec 2.2 pins (24.18.0) and the probe server uses default flags', () => {
    expect(info.version).toBe('v24.18.0');
    expect(info.execArgv.join(' ')).not.toContain('max-http-header-size');
  });

  it('.nvmrc names that exact version (spec 2.2; fails until the pipeline pins it)', () => {
    expect(readFileSync(join(REPO, '.nvmrc'), 'utf8').trim()).toBe('24.18.0');
  });

  it('http.maxHeaderSize is 16384 bytes (16 KiB) by default', () => {
    expect(info.maxHeaderSize).toBe(16384);
  });

  it('a request whose head is well under the limit reaches the application (control)', async () => {
    const r = await raw(req(`/?q=${'a'.repeat(8000)}`));
    expect(r.status).toBe(200);
    expect(r.body).toBe('REACHED-APPLICATION');
  });

  it('the boundary is 16384 bytes (within 64) of request line plus headers (request line + header block, measured by bisection)', async () => {
    const headBytes = (n: number) => Buffer.byteLength(req(`/?q=${'a'.repeat(n)}`)) - 2; // minus the final CRLF
    let lo = 1000;
    let hi = 40_000; // lo accepted, hi rejected
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      const r = await raw(req(`/?q=${'a'.repeat(mid)}`));
      if (r.status === 200) lo = mid;
      else hi = mid;
    }
    const accepted = headBytes(lo);
    const rejected = headBytes(hi);

    console.info(
      `F4 measured: largest accepted head ${accepted} bytes (query ${lo}), first rejected ${rejected} bytes (query ${hi})`,
    );
    // Node counts slightly differently from our byte count (measured: 22 bytes over), so the bound is 16384 +/- 64
    expect(accepted).toBeLessThanOrEqual(16384 + 64);
    expect(accepted).toBeGreaterThan(16384 - 64);
    expect(rejected).toBeGreaterThan(accepted);
  });

  const cases: [string, string, string][] = [
    ['query value', `/?q=${MB}`, ''],
    ['path segment', `/${MB}`, ''],
    ['header value', '/', `X-Probe: ${MB}\r\n`],
    ['header value on the contract Prefer header', '/api/v1/jobs/job_SYNTH1', `Prefer: ${MB}\r\n`],
  ];
  const transportRejected = (r: Probe) => {
    // Node writes 431 and destroys the socket while the client is still sending: the client either reads the 431 or sees
    // ECONNRESET/EPIPE first. Both are transport-level; the test pins that nothing else is possible.
    expect(
      r.status === 431 || (r.status === null && ['ECONNRESET', 'EPIPE'].includes(r.err ?? '')),
    ).toBe(true);
    expect(r.body).not.toContain('REACHED-APPLICATION');
    expect(r.headers.toLowerCase()).not.toContain('x-correlation-id');
    expect(r.headers.toLowerCase()).not.toContain('application/json');
  };
  for (const [name, target, hdr] of cases) {
    it(`${name}: a head of 1 MB (sent in full, as a client would) is rejected by Node (431 or reset), no envelope, never reaches the handler; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms`, async () => {
      await rejectedFast(req(target, hdr), `${name} full`, transportRejected);
    });
    it(`${name}: deterministic form, only the first 20000 bytes of the 1 MB head are sent: 431 Request Header Fields Too Large, Connection: close, empty body; 40 sequential requests each asserted, p95 under 200 ms, max under 1000 ms`, async () => {
      await rejectedFast(req(target, hdr).slice(0, 20000), `${name} 20000`, (r) => {
        expect(r.statusLine).toBe('HTTP/1.1 431 Request Header Fields Too Large');
        expect(r.headers.toLowerCase()).toContain('connection: close');
        expect(r.headers.toLowerCase()).not.toContain('x-correlation-id');
        expect(r.body).toBe('');
      });
    });
  }
});
