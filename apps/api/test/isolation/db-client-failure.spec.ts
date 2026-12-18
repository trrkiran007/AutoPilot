// BE-004c QA part: the API survives a database client dying (written blind, before the implementation).
//
// Why it matters: a pooled pg client that loses its connection emits an 'error' event. While it is checked out, nothing
// listens to it, so Node raises an uncaught exception and the whole API process exits, for every tenant. Reachable without
// SQL injection (the pool's own idle_in_transaction_session_timeout fires on any request that stays idle in its transaction
// too long; an operator or the database can also kill a backend). L2/L3 availability, NFR-ISO-01 neighbourhood.
//
// Behaviour only; no mechanism is pinned (a listener at checkout, destroying the client, a wrapper, anything). A test
// that would kill the test runner is contained: process-level 'uncaughtException' and 'unhandledRejection' listeners are
// swapped in for the duration, so a crash is RECORDED (and fails the assertion) instead of taking the worker down.
// Required, in every scenario:
//   1. the failed request gets a generic 5xx envelope, with no SQL and no tenant data in it;
//   2. the process stays up (nothing uncaught), and the next request, for any tenant, succeeds;
//   3. the dead connection is never handed out again;
//   4. a backend killed while its client sits idle in the pool does not crash the process either;
//   5. no SQL text and no tenant data in the logs.
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PG_POOL } from '../../src/platform/database';
import { bootApp, get, internals } from '../support/app';
import { SKIPPED, countTests, psqlOk, seedWorld, type World } from '../support/db';

countTests();

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const CANARY = 'CANARY-SQL-DO-NOT-LOG';

/** Run `fn`; record (never raise) every uncaught exception and unhandled rejection until `settleMs` after it finishes. */
async function contained<T>(fn: () => Promise<T>, settleMs = 1200) {
  const savedU = process.listeners('uncaughtException');
  const savedR = process.listeners('unhandledRejection');
  process.removeAllListeners('uncaughtException');
  process.removeAllListeners('unhandledRejection');
  const uncaught: string[] = [];
  process.on('uncaughtException', (e) => uncaught.push(String(e)));
  process.on('unhandledRejection', (e) => uncaught.push(`rejection: ${String(e)}`));
  try {
    const value = await fn();
    await sleep(settleMs); // a client error event arrives asynchronously, after the socket closes
    return { value, uncaught };
  } finally {
    process.removeAllListeners('uncaughtException');
    process.removeAllListeners('unhandledRejection');
    for (const l of savedU) process.on('uncaughtException', l);
    for (const l of savedR) process.on('unhandledRejection', l);
  }
}

/** Captures what the process writes to stdout and stderr (the structured log and console) while `fn` runs. */
async function logged<T>(fn: () => Promise<T>) {
  const chunks: string[] = [];
  const grab = (c: unknown) => {
    chunks.push(typeof c === 'string' ? c : Buffer.from(c as Uint8Array).toString('utf8'));
    return true;
  };
  const o = vi.spyOn(process.stdout, 'write').mockImplementation(grab as never);
  const e = vi.spyOn(process.stderr, 'write').mockImplementation(grab as never);
  try {
    const value = await fn();
    return { value, text: chunks.join('') };
  } finally {
    o.mockRestore();
    e.mockRestore();
  }
}

const envelopeOk = (res: { status: number; body: unknown }) => {
  expect(res.status, `a 5xx, got ${res.status}`).toBeGreaterThanOrEqual(500);
  expect(res.status).toBeLessThan(600);
  const err = (res.body as { error?: Record<string, unknown> })?.error;
  expect(err, 'the generic error envelope').toBeTruthy();
  expect(typeof err!.code).toBe('string');
  expect(typeof err!.message).toBe('string');
  expect(typeof err!.correlation_id).toBe('string');
};

describe.skipIf(SKIPPED)('BE-004c: the API survives a database client dying', () => {
  let w: World;
  let app: INestApplication | undefined;
  // A crash that lands AFTER the last test (a late client error) would be lost when the worker exits, so the file records
  // every uncaught error itself and `afterAll` drains briefly, then asserts none arrived. (`contained` restores these.)
  const lateUncaught: string[] = [];
  let savedLate:
    { u: NodeJS.UncaughtExceptionListener[]; r: NodeJS.UnhandledRejectionListener[] } | undefined;
  beforeAll(() => {
    w = seedWorld();
    savedLate = {
      u: process.listeners('uncaughtException'),
      r: process.listeners('unhandledRejection'),
    };
    process.removeAllListeners('uncaughtException');
    process.removeAllListeners('unhandledRejection');
    process.on('uncaughtException', (e) => lateUncaught.push(String(e)));
    process.on('unhandledRejection', (e) => lateUncaught.push(`rejection: ${String(e)}`));
  });
  afterAll(async () => {
    await app?.close().catch(() => {});
    await sleep(1500);
    process.removeAllListeners('uncaughtException');
    process.removeAllListeners('unhandledRejection');
    for (const l of savedLate?.u ?? []) process.on('uncaughtException', l);
    for (const l of savedLate?.r ?? []) process.on('unhandledRejection', l);
    expect(
      lateUncaught,
      'no uncaught error outside a contained scenario, including after the last test',
    ).toEqual([]);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.close().catch(() => {});
    app = undefined;
  });

  const poolOf = (a: INestApplication) => a.get<pg.Pool>(PG_POOL, { strict: false });

  /** Wraps the tenant handler: `body` runs inside the request, after the handler's own answer is read. */
  async function inRequest(
    a: INestApplication,
    body: (q: (sql: string) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<void>,
  ) {
    const { requestDb, repo } = await internals(a);
    const original = repo.tenant.bind(repo);
    vi.spyOn(repo, 'tenant').mockImplementation(async () => {
      const row = await original();
      try {
        await body((sql) => requestDb.query(sql));
      } catch {
        /* the handler's own error handling: whatever it does, the request must still end well */
      }
      return row;
    });
  }
  const backendPid = () => async (q: (s: string) => Promise<{ rows: Record<string, unknown>[] }>) =>
    (await q('SELECT pg_backend_pid()::text AS p')).rows[0]!.p as string;

  const bothTenantsStillServed = async (a: INestApplication) => {
    for (const t of [w.A, w.B, w.A]) {
      const r = await get(a, '/tenant', t.editor.token);
      expect(r.status, 'the next request, for any tenant, succeeds').toBe(200);
      expect(r.body.id).toBe(t.id);
    }
  };

  it('control: with no failure, the route is live and nothing is uncaught', async () => {
    app = await bootApp();
    const { value, uncaught } = await contained(() => get(app!, '/tenant', w.A.editor.token), 300);
    expect(value.status).toBe(200);
    expect(uncaught).toEqual([]);
  });

  it('1: a request whose own backend is terminated gets a generic 5xx, the process stays up, and the next request for any tenant succeeds', async () => {
    app = await bootApp();
    await inRequest(app, async (q) => {
      await q('SELECT pg_terminate_backend(pg_backend_pid())');
    });
    const { value: res, uncaught } = await contained(() => get(app!, '/tenant', w.A.editor.token));
    vi.restoreAllMocks();
    envelopeOk(res);
    expect(uncaught, 'nothing uncaught: the process stays up').toEqual([]);
    await bothTenantsStillServed(app);
  });

  it('1: a backend killed from OUTSIDE while the request is running a query gets a generic 5xx and the process stays up', async () => {
    app = await bootApp();
    await inRequest(app, async (q) => {
      await q('SELECT pg_sleep(37)');
    });
    const { value: res, uncaught } = await contained(async () => {
      const pending = get(app!, '/tenant', w.A.editor.token).then((r) => r);
      for (let i = 0; i < 60; i++) {
        const out = psqlOk(
          "SELECT pid FROM pg_stat_activity WHERE usename = 'bp_test_app' AND state = 'active' AND query LIKE '%pg_sleep(37)%' AND pid <> pg_backend_pid()",
        );
        if (out) {
          psqlOk(`SELECT pg_terminate_backend(${out.split('\n')[0]})`);
          break;
        }
        await sleep(100);
      }
      return pending;
    });
    vi.restoreAllMocks();
    envelopeOk(res);
    expect(uncaught, 'nothing uncaught: the process stays up').toEqual([]);
    await bothTenantsStillServed(app);
  });

  it('1: a backend killed from outside while the request is idle in its transaction (between two queries) gets a generic 5xx and the process stays up', async () => {
    app = await bootApp();
    let pid = '';
    await inRequest(app, async (q) => {
      pid = (await q('SELECT pg_backend_pid()::text AS p')).rows[0]!.p as string;
      await sleep(1500); // idle in transaction, in the handler's own code
      await q('SELECT 1');
    });
    const { value: res, uncaught } = await contained(async () => {
      const pending = get(app!, '/tenant', w.A.editor.token).then((r) => r);
      for (let i = 0; i < 40 && !pid; i++) await sleep(50);
      await sleep(300);
      psqlOk(`SELECT pg_terminate_backend(${pid})`);
      return pending;
    });
    vi.restoreAllMocks();
    envelopeOk(res);
    expect(uncaught, 'nothing uncaught: the process stays up').toEqual([]);
    await bothTenantsStillServed(app);
  });

  it('2: the idle-in-transaction timeout firing during a request (shortened to 300 ms in the request) gets a generic 5xx, the process stays up, the next request succeeds', async () => {
    app = await bootApp();
    await inRequest(app, async (q) => {
      await q("SET LOCAL idle_in_transaction_session_timeout = '300ms'");
      await sleep(1500); // idle in the transaction for longer than the timeout
      await q('SELECT 1');
    });
    const { value: res, uncaught } = await contained(() => get(app!, '/tenant', w.A.editor.token));
    vi.restoreAllMocks();
    envelopeOk(res);
    expect(uncaught, 'nothing uncaught: the process stays up').toEqual([]);
    await bothTenantsStillServed(app);
  });

  it.each([
    ['its backend terminated by the handler', 'self'],
    ['the idle-in-transaction timeout', 'timeout'],
  ])(
    '3: after %s, with a pool of ONE connection, the dead connection is never handed out again (the next requests run on a different backend)',
    async (_n, how) => {
      app = await bootApp();
      const pool = poolOf(app);
      // Assumes PG_POOL is a raw `pg.Pool` (its `options.max` is read when a client is requested). If the pool is ever
      // wrapped, this setup and the `totalCount` check below must change with it.
      (pool as unknown as { options: { max: number } }).options.max = 1;
      let pid1 = '';
      await inRequest(app, async (q) => {
        pid1 = await backendPid()(q);
        if (how === 'self') await q('SELECT pg_terminate_backend(pg_backend_pid())');
        else {
          await q("SET LOCAL idle_in_transaction_session_timeout = '300ms'");
          await sleep(1500);
          await q('SELECT 1');
        }
      });
      const { value: res, uncaught } = await contained(() =>
        get(app!, '/tenant', w.A.editor.token),
      );
      vi.restoreAllMocks();
      envelopeOk(res);
      expect(uncaught).toEqual([]);
      const pids: string[] = [];
      const { requestDb, repo } = await internals(app);
      const original = repo.tenant.bind(repo);
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        pids.push(
          (await requestDb.query('SELECT pg_backend_pid()::text AS p')).rows[0]!.p as string,
        );
        return original();
      });
      for (const t of [w.B, w.A, w.B]) {
        const r = await get(app, '/tenant', t.editor.token);
        expect(
          r.status,
          'a one-connection pool serves the next request on a fresh connection',
        ).toBe(200);
        expect(r.body.id).toBe(t.id);
      }
      vi.restoreAllMocks();
      expect(pids).toHaveLength(3);
      expect(pids, 'the dead connection (backend) is never used again').not.toContain(pid1);
      // (same raw `pg.Pool` assumption as above: `totalCount` is the pool's own client count)
      expect(pool.totalCount, 'a one-connection pool').toBeLessThanOrEqual(1);
    },
  );

  it('4: a backend killed while its client sits idle in the pool does not crash the process, and the next requests succeed', async () => {
    app = await bootApp();
    expect((await get(app, '/tenant', w.A.editor.token)).status).toBe(200); // a connection now sits idle in the pool
    const { value: terminated, uncaught } = await contained(async () =>
      Number(
        psqlOk(
          "SELECT count(*) FROM (SELECT pg_terminate_backend(pid) AS t FROM pg_stat_activity WHERE usename = 'bp_test_app' AND datname = 'bp_api' AND pid <> pg_backend_pid()) k WHERE t",
        ),
      ),
    );
    expect(
      terminated,
      'control: at least one idle backend was really terminated',
    ).toBeGreaterThanOrEqual(1);
    expect(uncaught, 'nothing uncaught: the process stays up').toEqual([]);
    await bothTenantsStillServed(app);
  });

  it('5: no SQL text and no tenant data appears in the logs or in the error body, for a terminated backend and for the idle timeout', async () => {
    app = await bootApp();
    await inRequest(app, async (q) => {
      await q(`SELECT '${CANARY}' AS c, pg_terminate_backend(pg_backend_pid())`);
    });
    const first = await logged(() => contained(() => get(app!, '/tenant', w.A.editor.token)));
    vi.restoreAllMocks();
    await inRequest(app, async (q) => {
      await q("SET LOCAL idle_in_transaction_session_timeout = '300ms'");
      await sleep(1500);
      await q(`SELECT '${CANARY}' AS c FROM tenants`);
    });
    const second = await logged(() => contained(() => get(app!, '/tenant', w.B.editor.token)));
    vi.restoreAllMocks();
    for (const [run, tenant] of [
      [first, w.A],
      [second, w.B],
    ] as const) {
      envelopeOk(run.value.value);
      const body = JSON.stringify(run.value.value.body);
      for (const [where, text] of [
        ['the logs', run.text],
        ['the response body', body],
      ] as const) {
        expect(text, `${where}: no SQL text`).not.toContain(CANARY);
        expect(text, `${where}: no SQL text`).not.toMatch(
          /pg_terminate_backend|pg_backend_pid|SET LOCAL|SELECT /i,
        );
        expect(text, `${where}: no tenant name`).not.toContain(tenant.name);
        expect(text, `${where}: no GSTIN`).not.toContain('27AAAAA0000A1Z5');
        expect(text, `${where}: no session token`).not.toContain(tenant.editor.token);
      }
    }
  });
});
