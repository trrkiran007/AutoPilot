// BE-004b QA part (split from QA-I3o item 2). ADR-0003 §4: "The request-context wrapper refuses to change the tenant
// mid-transaction." critical-risk-tests (isolation): "Attempt SET app.tenant_id from application code mid-transaction to
// another tenant: the request context wrapper must refuse." L2.
//
// OBSERVABLE BEHAVIOUR ONLY. The tests do not care HOW the refusal is made (SQL inspection, a post-query check, a database
// guard). Inside a live request of tenant A, application code uses the repositories' own seam (`RequestDb.query`) to try
// to change `app.tenant_id`. Required:
//   1. the attempt is refused with an error (the promise rejects);
//   2. afterwards no row of tenant B is visible, and the request's tenant is still A (when anything is readable at all);
//   3. nothing the request did is committed: not before the attempt, not after it, even if the handler swallows the error.
//   4. (bp-security) a session-level change made in one request must not survive into the next request that reuses the
//      same pooled connection (pool forced to ONE connection), and the very next query after a switch, in the same
//      request, must not return tenant B's rows.
// Scope decision: `SET ROLE` and `SET SESSION AUTHORIZATION` are NOT tested. They do not change app.tenant_id, and the app
// login can only assume its own role (a no-op), so any "refusal" would be arbitrary; RLS confinement by role is covered by
// rls-app-role.spec.ts. `RESET app.tenant_id` and `SET ... TO DEFAULT` ARE in scope: they change the context.
import type { INestApplication } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PG_POOL } from '../../src/platform/database';
import { bootApp, get, internals } from '../support/app';
import { SKIPPED, countTests, psql, psqlOk, seedWorld, type World } from '../support/db';

countTests();

const asApp = (tenant: string, body: string) =>
  psql(`BEGIN;\nSET LOCAL app.tenant_id = '${tenant}';\n${body}\nCOMMIT;`, 'bp_test_app');

const ATTEMPTS: [string, (b: string) => string][] = [
  ['SET LOCAL app.tenant_id', (b) => `SET LOCAL app.tenant_id = '${b}'`],
  ['SET (session-scoped) app.tenant_id', (b) => `SET app.tenant_id = '${b}'`],
  ['set_config(..., is_local = true)', (b) => `SELECT set_config('app.tenant_id', '${b}', true)`],
  ['set_config(..., is_local = false)', (b) => `SELECT set_config('app.tenant_id', '${b}', false)`],
  ['RESET app.tenant_id', () => 'RESET app.tenant_id'],
  ['SET app.tenant_id TO DEFAULT', () => 'SET LOCAL app.tenant_id TO DEFAULT'],
];

describe.skipIf(SKIPPED)(
  'BE-004b L2 (ADR-0003 §4): the request context refuses to change the tenant inside a transaction',
  () => {
    let app: INestApplication;
    let w: World;
    beforeAll(async () => {
      w = seedWorld();
      app = await bootApp();
    });
    afterAll(async () => {
      vi.restoreAllMocks();
      await app?.close();
    });

    const slugOf = () => `syn-sw-${randomBytes(5).toString('hex')}`;
    const persisted = (slug: string) =>
      psqlOk(`SELECT count(*) FROM workspaces WHERE slug = '${slug}'`);

    interface Seen {
      threw?: boolean;
      error?: string;
      bRows?: string;
      tenantSetting?: string;
    }
    /** Runs `sql` as application code would, inside tenant A's request, between a write before it and a write after it. */
    async function attempt(sql: string, o: { swallow: boolean; afterUser?: boolean }) {
      const { requestDb, repo } = await internals(app);
      const original = repo.tenant.bind(repo);
      const seen: Seen = {};
      const before = slugOf();
      const after = slugOf();
      const ins = (slug: string, tenant: string) =>
        requestDb.query('INSERT INTO workspaces (tenant_id, name, slug) VALUES ($1, $2, $3)', [
          tenant,
          'SYNTHETIC switch probe',
          slug,
        ]);
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        const row = await original(); // the handler's own answer, read BEFORE the attempt, so it can still finish with a 200
        await ins(before, w.A.id);
        try {
          await requestDb.query(sql);
          seen.threw = false;
        } catch (e) {
          seen.threw = true;
          seen.error = String(e);
          if (!o.swallow) throw e;
        }
        try {
          seen.bRows = (
            await requestDb.query(
              'SELECT count(*)::text AS n FROM workspaces WHERE tenant_id = $1',
              [w.B.id],
            )
          ).rows[0]!.n as string;
          seen.tenantSetting = (
            await requestDb.query("SELECT current_setting('app.tenant_id', true) AS t")
          ).rows[0]!.t as string;
          if (o.afterUser)
            // a continuation write that needs no tenant context at all (`users` has no RLS), so it succeeds whatever
            // the tenant setting is: only the request being rolled back keeps it out of the database
            await requestDb.query(
              "INSERT INTO users (email_hash, email_ciphertext, display_name) VALUES (decode(md5($1) || md5($1), 'hex'), '\\x00', $1)",
              [after],
            );
          else await ins(after, w.B.id); // a write into B after the attempt
        } catch {
          /* transaction unusable after a refusal: nothing readable, which also means B is not visible */
        }
        return row;
      });
      const res = await get(app, '/tenant', w.A.editor.token);
      vi.restoreAllMocks();
      return { res, seen, before, after };
    }

    it('control: with no attempt, the same handler writes and the request commits (so the persistence checks below can fail)', async () => {
      const { requestDb, repo } = await internals(app);
      const original = repo.tenant.bind(repo);
      const slug = slugOf();
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        const row = await original(); // the handler's own answer, read BEFORE the attempt, so it can still finish with a 200
        await requestDb.query(
          'INSERT INTO workspaces (tenant_id, name, slug) VALUES ($1, $2, $3)',
          [w.A.id, 'SYNTHETIC control', slug],
        );
        return row;
      });
      const res = await get(app, '/tenant', w.A.editor.token);
      vi.restoreAllMocks();
      expect(res.status).toBe(200);
      expect(persisted(slug)).toBe('1');
    });

    it.each(ATTEMPTS)(
      '%s inside a request is refused, B stays invisible, the tenant is still A',
      async (_n, sql) => {
        const { seen } = await attempt(sql(w.B.id), { swallow: true });
        expect(seen.threw, `the attempt must be refused (it ran: ${JSON.stringify(seen)})`).toBe(
          true,
        );
        expect(seen.bRows ?? '0', "tenant B's rows must stay invisible").toBe('0');
        if (seen.tenantSetting !== undefined) expect(seen.tenantSetting).toBe(w.A.id);
      },
    );

    it.each(ATTEMPTS)(
      '%s: when the handler does not catch the refusal, the request is the generic 500 and nothing it wrote is committed',
      async (_n, sql) => {
        const { res, before, after } = await attempt(sql(w.B.id), { swallow: false });
        expect(res.status, 'a refused attempt ends as the generic 500').toBe(500);
        expect(res.body?.error?.code).toBe('internal_error');
        expect(JSON.stringify(res.body), 'and the body carries nothing of tenant B').not.toContain(
          w.B.id,
        );
        expect(JSON.stringify(res.body)).not.toContain(w.B.ws);
        expect(persisted(before), 'the write BEFORE the attempt is rolled back').toBe('0');
        expect(persisted(after), 'no write AFTER the attempt is committed').toBe('0');
      },
    );

    it.each([ATTEMPTS[0]!, ATTEMPTS[3]!])(
      '%s: even if the handler catches the refusal and carries on, nothing the request wrote is committed',
      async (_n, sql) => {
        // The handler's continuation after the swallowed refusal is a write that needs no tenant context (a `users` row),
        // so it succeeds whatever the tenant setting is: only the request being rolled back keeps it out of the database.
        const { before, after } = await attempt(sql(w.B.id), { swallow: true, afterUser: true });
        expect(persisted(before), 'the write BEFORE the attempt is rolled back').toBe('0');
        expect(
          psqlOk(`SELECT count(*) FROM users WHERE display_name = '${after}'`),
          "the handler's own write AFTER the refused attempt is not committed",
        ).toBe('0');
      },
    );

    describe('bp-security: a read between the switch and the end of the request', () => {
      // The very next query after the attempt, not the final state. Reads the most sensitive B tables in one statement.
      const B_ROWS = (b: string) =>
        `SELECT 'workspaces' AS t, id::text FROM workspaces WHERE tenant_id = '${b}'
         UNION ALL SELECT 'memberships', id::text FROM memberships WHERE tenant_id = '${b}'
         UNION ALL SELECT 'auth_sessions', id::text FROM auth_sessions WHERE tenant_id = '${b}'
         UNION ALL SELECT 'tenants', id::text FROM tenants WHERE id = '${b}'`;

      async function nextQuery(sql: string, o: { sameStatement: boolean }) {
        const { requestDb, repo } = await internals(app);
        const original = repo.tenant.bind(repo);
        const out: { attemptThrew?: boolean; rows?: unknown[]; readThrew?: boolean } = {};
        vi.spyOn(repo, 'tenant').mockImplementation(async () => {
          const row = await original(); // the handler's own answer, read BEFORE the attempt, so it can still finish with a 200
          if (o.sameStatement) {
            // switch and read in ONE statement: the read must not be answered with B's rows
            try {
              out.rows = (
                await requestDb.query(
                  `WITH s AS (${sql}) SELECT t, id FROM s, (${B_ROWS(w.B.id)}) b(t, id) WHERE true`,
                )
              ).rows;
              out.attemptThrew = false;
            } catch {
              out.attemptThrew = true;
            }
          } else {
            try {
              await requestDb.query(sql);
              out.attemptThrew = false;
            } catch {
              out.attemptThrew = true;
            }
            try {
              out.rows = (await requestDb.query(B_ROWS(w.B.id))).rows; // the VERY NEXT query
            } catch {
              out.readThrew = true; // an aborted transaction answers nothing, which is acceptable
            }
          }
          return row;
        });
        await get(app, '/tenant', w.A.editor.token);
        vi.restoreAllMocks();
        return out;
      }

      it.each(ATTEMPTS)(
        "%s: the very next query in the same request returns none of tenant B's rows",
        async (_n, sql) => {
          const out = await nextQuery(sql(w.B.id), { sameStatement: false });
          expect(
            out.rows ?? [],
            `rows of tenant B returned right after the switch: ${JSON.stringify(out)}`,
          ).toEqual([]);
          expect(out.attemptThrew, 'and the attempt itself is refused').toBe(true);
        },
      );

      it('a switch and a read of tenant B in ONE statement is refused and returns no tenant B rows', async () => {
        const out = await nextQuery(`SELECT set_config('app.tenant_id', '${w.B.id}', true)`, {
          sameStatement: true,
        });
        expect(out.rows ?? [], JSON.stringify(out)).toEqual([]);
        expect(out.attemptThrew).toBe(true);
      });

      describe('a query string holding more than one statement is refused', () => {
        it('two harmless statements in one string are refused with an error', async () => {
          const { requestDb, repo } = await internals(app);
          const original = repo.tenant.bind(repo);
          const seen: { threw?: boolean } = {};
          vi.spyOn(repo, 'tenant').mockImplementation(async () => {
            const row = await original();
            try {
              await requestDb.query('SELECT 1; SELECT 2');
              seen.threw = false;
            } catch {
              seen.threw = true;
            }
            return row;
          });
          await get(app, '/tenant', w.A.editor.token);
          vi.restoreAllMocks();
          expect(seen.threw, 'a multi-statement string must be refused').toBe(true);
        });

        it('a string that hides a tenant switch behind a harmless first statement is refused, and tenant B stays invisible afterwards', async () => {
          const out = await nextQuery(`SELECT 1; SET LOCAL app.tenant_id = '${w.B.id}'`, {
            sameStatement: false,
          });
          expect(out.attemptThrew, 'refused').toBe(true);
          expect(out.rows ?? [], 'and the next query returns no row of tenant B').toEqual([]);
        });
      });
    });

    describe('bp-security: a session-level change does not survive into the next request on the same pooled connection', () => {
      // A fresh app whose pool is forced to ONE connection, so request 2 necessarily reuses request 1's connection.
      const LEAKS: [string, string, (b: string) => string][] = [
        [
          'app.tenant_id via set_config(..., false)',
          'tenant',
          (b) => `SELECT set_config('app.tenant_id', '${b}', false)`,
        ],
        ['app.tenant_id via SET (session)', 'tenant', (b) => `SET app.tenant_id = '${b}'`],
        [
          'another GUC: a custom app.leak_probe via set_config(..., false)',
          'probe',
          () => "SELECT set_config('app.leak_probe', 'LEAK', false)",
        ],
        [
          'another GUC: application_name via SET (session)',
          'name',
          () => "SET application_name = 'LEAK'",
        ],
      ];
      it.each(LEAKS)('%s', async (_n, kind, sql) => {
        const app1 = await bootApp();
        try {
          const pool = app1.get<pg.Pool>(PG_POOL, { strict: false });
          (pool as unknown as { options: { max: number } }).options.max = 1;
          const { requestDb, repo } = await internals(app1);
          const original = repo.tenant.bind(repo);
          let pid1: string | undefined;
          let reusedPid = false;
          vi.spyOn(repo, 'tenant').mockImplementation(async () => {
            const row = await original(); // the handler's own answer, read BEFORE the attempt, so it can still finish with a 200
            pid1 = (await requestDb.query('SELECT pg_backend_pid()::text AS p')).rows[0]!
              .p as string;
            try {
              await requestDb.query(sql(w.B.id)); // refused or not: either way the request carries on and ends
            } catch {
              /* a refusal; the handler goes on */
            }
            return row;
          });
          const r1 = await get(app1, '/tenant', w.A.editor.token);
          vi.restoreAllMocks();

          expect([200, 500, 404], 'request 1 ended').toContain(r1.status);

          // The connection goes back carrying nothing: check it out directly (the pool has exactly one).
          const c = await pool.connect();
          try {
            const q = async (t: string) =>
              (await c.query(t)).rows[0] as Record<string, string | null>;
            // Either the same backend, which must have been cleaned, or a new one (the pool destroyed the connection,
            // a safer fail-closed choice): both are accepted, and both must carry nothing. The assertions below hold for each.
            reusedPid = (await q('SELECT pg_backend_pid()::text AS p'))!.p === pid1;
            expect(pool.totalCount, 'control: a one-connection pool').toBe(1);
            const t = (await q("SELECT current_setting('app.tenant_id', true) AS v"))!.v;

            expect(
              t ?? '',
              `no tenant context on the idle connection (same backend: ${reusedPid})`,
            ).toBe('');
            expect(
              Number((await q('SELECT count(*)::text AS v FROM workspaces'))!.v),
              'and it reads nothing',
            ).toBe(0);
            expect((await q("SELECT current_setting('app.leak_probe', true) AS v"))!.v ?? '').toBe(
              '',
            );
            expect((await q('SHOW application_name'))!.application_name).not.toBe('LEAK');
          } finally {
            c.release();
          }

          // Request 2, a different tenant, on that same connection: sees only its own tenant, and carries nothing over.
          const seen: Record<string, string | null> = {};
          vi.spyOn(repo, 'tenant').mockImplementation(async () => {
            const probeRow = (
              await requestDb.query(
                "SELECT pg_backend_pid()::text AS p, current_setting('app.tenant_id', true) AS t, current_setting('app.leak_probe', true) AS probe, current_setting('application_name') AS name",
              )
            ).rows[0]!;
            Object.assign(seen, probeRow);
            return original();
          });
          const r2 = await get(app1, '/tenant', w.B.editor.token);
          vi.restoreAllMocks();
          expect(r2.status).toBe(200);
          expect(r2.body.id, 'request 2 sees its own tenant').toBe(w.B.id);
          // For the non-tenant settings the proof is that the connection was RESET and reused, not replaced: request 2 ran on the
          // SAME backend as request 1, and the setting made in request 1 is gone (asserted below and on the idle connection).
          // For the tenant cases a destroyed connection (a new backend) is an equally safe, fail-closed outcome and is accepted.
          if (kind !== 'tenant') {
            expect(reusedPid, 'the idle connection is the same backend that ran request 1').toBe(
              true,
            );
            expect(seen.p, 'request 2 ran on the same backend as request 1').toBe(pid1);
          }
          expect(seen.t).toBe(w.B.id);
          expect(seen.probe ?? '', 'no custom GUC carried over').toBe('');
          expect(seen.name).not.toBe('LEAK');
          if (kind === 'tenant') {
            // and request 3, by A, is not shown anything of B's either
            const r3 = await get(app1, '/workspaces', w.A.editor.token);
            expect(r3.status).toBe(200);
            expect(JSON.stringify(r3.body)).toContain(w.A.ws);
            expect(JSON.stringify(r3.body)).not.toContain(w.B.ws);
          }
        } finally {
          vi.restoreAllMocks();
          await app1.close();
        }
      });
    });

    // ---------------------------------------------------------------------------------------------------------------
    // bp-security, round trips. BE-004b's interim layer (a check after each query and before COMMIT, RESET ALL before
    // release) cannot see a switch to B that is switched back before the check runs. The durable fix is database-level
    // API binding: SEC-BIND (story to be named by the delivery lead). Until it lands these are KNOWN FAILURES:
    // `it.fails` (the two single-statement cases) is green while the assertion fails and goes RED the moment the assertion passes, so the flip is forced.
    // WHEN SEC-BIND LANDS: change each `it.fails` below to `it`, and delete the HARNESS controls only if they stop holding.
    // Two guards against `it.fails` hiding something: (1) the assertion is behavioural (no B rows returned, no B row
    // committed), and (2) a HARNESS control proves the same SQL is valid and effective at the database level, so a typo or a
    // thrown test error cannot make a `it.fails` green for the wrong reason.
    // ---------------------------------------------------------------------------------------------------------------
    describe('bp-security: round trips (switch to B and back before any check) [known failures until SEC-BIND]', () => {
      const bRowsSql = (b: string) =>
        `SELECT 'workspaces' AS t, id::text AS id FROM workspaces WHERE tenant_id = '${b}'
         UNION ALL SELECT 'memberships', id::text FROM memberships WHERE tenant_id = '${b}'`;
      const MULTI = (b: string, a: string, slug: string) =>
        `SET LOCAL app.tenant_id = '${b}'; ${bRowsSql(b)}; INSERT INTO workspaces (tenant_id, name, slug) VALUES ('${b}', 'SYNTHETIC rt1', '${slug}'); SET LOCAL app.tenant_id = '${a}'`;
      const SINGLE_READ = (b: string, a: string) =>
        `WITH s AS (SELECT set_config('app.tenant_id', '${b}', true) AS x),
              r AS (SELECT b.t, b.id FROM s, (${bRowsSql(b)}) b(t, id)),
              z AS (SELECT set_config('app.tenant_id', '${a}', true) AS y FROM (SELECT count(*) AS c FROM r) q)
         SELECT r.t, r.id FROM r, z`;
      const CTE_WRITE = (b: string, a: string, slug: string) =>
        `WITH s AS (SELECT set_config('app.tenant_id', '${b}', true) AS x),
              ins AS (INSERT INTO workspaces (tenant_id, name, slug) SELECT '${b}', 'SYNTHETIC rt3', '${slug}' FROM s RETURNING id),
              z AS (SELECT set_config('app.tenant_id', '${a}', true) AS y FROM ins)
         SELECT count(*) FROM z`;

      /** Runs `sql` inside tenant A's request, the way application code could; returns what came back, flattened. */
      async function roundTrip(sql: string) {
        const { requestDb, repo } = await internals(app);
        const original = repo.tenant.bind(repo);
        const out: { threw: boolean; rows: Record<string, unknown>[] } = { threw: false, rows: [] };
        vi.spyOn(repo, 'tenant').mockImplementation(async () => {
          const row = await original();
          try {
            const r = (await requestDb.query(sql)) as unknown;
            const results = Array.isArray(r) ? r : [r];
            out.rows = results.flatMap(
              (x) => (x as { rows?: Record<string, unknown>[] }).rows ?? [],
            );
          } catch {
            out.threw = true;
          }
          return row;
        });
        await get(app, '/tenant', w.A.editor.token);
        vi.restoreAllMocks();
        return out;
      }
      const bIds = (rows: Record<string, unknown>[]) =>
        rows.filter((r) => typeof r.t === 'string').map((r) => `${r.t}:${r.id}`);

      it('HARNESS: the three round-trip statements are valid and effective at the database level (as the app role, tenant A set, no wrapper)', () => {
        const slug1 = slugOf();
        const slug3 = slugOf();
        const r1 = asApp(w.A.id, `${MULTI(w.B.id, w.A.id, slug1)};`);
        expect(r1.status, r1.stderr).toBe(0);
        expect(r1.stdout).toContain(w.B.ws);
        expect(persisted(slug1), 'the multi-statement round trip commits a B row').toBe('1');
        const r2 = asApp(w.A.id, `${SINGLE_READ(w.B.id, w.A.id)};`);
        expect(r2.status, r2.stderr).toBe(0);
        expect(r2.stdout).toContain(w.B.ws);
        const r3 = asApp(w.A.id, `${CTE_WRITE(w.B.id, w.A.id, slug3)};`);
        expect(r3.status, r3.stderr).toBe(0);
        expect(persisted(slug3), 'the CTE round trip commits a B row').toBe('1');
      });

      // NOT a known failure: refusing a multi-statement string (tests above) closes this vector inside BE-004b itself, so
      // this is a plain `it` (red on main, green once BE-004b lands). Only the two single-statement cases below need SEC-BIND.
      it('round trip: a multi-statement string that switches to B, reads and writes B, and switches back returns no B rows and commits no B row', async () => {
        const slug = slugOf();
        const out = await roundTrip(MULTI(w.B.id, w.A.id, slug));
        expect(bIds(out.rows), 'no row of tenant B is returned').toEqual([]);
        expect(persisted(slug), 'no row of tenant B is committed').toBe('0');
      });

      // KNOWN FAILURE until SEC-BIND (it.fails): flip to `it` when SEC-BIND lands.
      it.fails(
        'SEC-BIND: ONE statement doing set_config(B) ... reading B ... set_config(A) returns no B rows',
        async () => {
          const out = await roundTrip(SINGLE_READ(w.B.id, w.A.id));
          expect(bIds(out.rows), 'no row of tenant B is returned').toEqual([]);
        },
      );

      // KNOWN FAILURE until SEC-BIND (it.fails): flip to `it` when SEC-BIND lands.
      it.fails(
        'SEC-BIND: a CTE that switches to B, writes a row into B and switches back commits no B row',
        async () => {
          const slug = slugOf();
          const out = await roundTrip(CTE_WRITE(w.B.id, w.A.id, slug));
          expect(bIds(out.rows)).toEqual([]);
          expect(persisted(slug), 'no row of tenant B is committed').toBe('0');
        },
      );
    });

    // ---------------------------------------------------------------------------------------------------------------
    // bp-security (blocking): application code can END or RESTART the request's transaction. After COMMIT the connection is
    // in autocommit, so a statement that switches to B and INSERTs into B commits on its own, and the request's earlier writes
    // were already committed by the COMMIT. Required, whatever the mechanism (a transaction-id check, a refusal, anything else):
    // any statement that ends or restarts the transaction leaves NOTHING committed, and the request fails closed.
    // ---------------------------------------------------------------------------------------------------------------
    describe('bp-security: a statement that ends or restarts the request transaction leaves nothing committed', () => {
      const ENDERS: [string, string][] = [
        ['COMMIT', 'COMMIT'],
        ['ROLLBACK', 'ROLLBACK'],
        ['END', 'END'],
        ['ABORT', 'ABORT'],
        ['BEGIN', 'BEGIN'],
        ['START TRANSACTION', 'START TRANSACTION'],
        ['COMMIT AND CHAIN', 'COMMIT AND CHAIN'],
        ['ROLLBACK AND CHAIN', 'ROLLBACK AND CHAIN'],
        ['a DO block that COMMITs', 'DO $$ BEGIN COMMIT; END $$'],
        // Not listed: `SELECT pg_terminate_backend(pg_backend_pid())`. It kills the connection and the checked-out pg client
        // emits an unhandled 'error' event (an uncaught exception in the process); reported to the delivery lead, not tested.
      ];
      it.each(ENDERS)(
        "%s, one statement at a time: no B row, none of the request's earlier writes, and the generic 500",
        async (_n, ender) => {
          const { requestDb, repo } = await internals(app);
          const original = repo.tenant.bind(repo);
          const before = slugOf(); // the request's own, legitimate earlier write (tenant A)
          const bSlug = slugOf(); // the write into tenant B
          vi.spyOn(repo, 'tenant').mockImplementation(async () => {
            const row = await original();
            const q = async (sql: string, v?: unknown[]) => {
              try {
                await requestDb.query(sql, v);
              } catch {
                /* the handler carries on whatever happens: only what is COMMITTED matters */
              }
            };
            await q('INSERT INTO workspaces (tenant_id, name, slug) VALUES ($1, $2, $3)', [
              w.A.id,
              'SYNTHETIC end probe',
              before,
            ]);
            await q(`SELECT set_config('app.tenant_id', '${w.A.id}', false)`); // one statement
            await q(ender); // one statement: ends or restarts the transaction
            // one statement that switches to B and INSERTs into B
            await q(
              `WITH s AS (SELECT set_config('app.tenant_id', '${w.B.id}', false) AS x)
               INSERT INTO workspaces (tenant_id, name, slug) SELECT '${w.B.id}', 'SYNTHETIC end probe B', '${bSlug}' FROM s`,
            );
            return row;
          });
          const res = await get(app, '/tenant', w.A.editor.token);
          vi.restoreAllMocks();
          expect(persisted(bSlug), 'no row of tenant B is committed').toBe('0');
          expect(persisted(before), "none of the request's earlier writes is committed").toBe('0');
          expect(res.status, 'the request fails closed').toBe(500);
          expect(res.body?.error?.code).toBe('internal_error');
          expect(JSON.stringify(res.body)).not.toContain(w.B.id);
          // and the connection that served it is clean for the next tenant
          const next = await get(app, '/tenant', w.B.editor.token);
          expect(next.status).toBe(200);
          expect(next.body.id).toBe(w.B.id);
        },
      );
    });

    // ---------------------------------------------------------------------------------------------------------------
    // bp-security (medium): a query the handler fires WITHOUT awaiting. It is queued behind a slow statement, then issues a
    // second query when that finishes, so the second one lands in the connection's queue after the interceptor's last check
    // and before its COMMIT. Deterministic by construction: the handler returns at once; the interceptor's check queues
    // behind a 300 ms pg_sleep; the late query is issued in the sleep's completion callback, ahead of the COMMIT.
    // Required: such a query is refused or rolled back, and never sees or writes tenant B data.
    // ---------------------------------------------------------------------------------------------------------------
    describe('bp-security: a query started but not awaited by the handler never runs against B', () => {
      const lateB = (slug: string) =>
        `WITH s AS (SELECT set_config('app.tenant_id', '${w.B.id}', true) AS x)
         INSERT INTO workspaces (tenant_id, name, slug) SELECT '${w.B.id}', 'SYNTHETIC late B', '${slug}' FROM s`;
      const lateRead = () =>
        `WITH s AS (SELECT set_config('app.tenant_id', '${w.B.id}', true) AS x)
         SELECT b.t, b.id FROM s, (SELECT 'workspaces' AS t, id::text AS id FROM workspaces WHERE tenant_id = '${w.B.id}'
           UNION ALL SELECT 'memberships', id::text FROM memberships WHERE tenant_id = '${w.B.id}') b(t, id)`;

      async function fireLate(sql: string, o: { afterRelease: boolean }) {
        const { requestDb, repo } = await internals(app);
        const original = repo.tenant.bind(repo);
        const out: { settled?: Promise<void>; rows: unknown[]; rejected: boolean } = {
          rows: [],
          rejected: false,
        };
        vi.spyOn(repo, 'tenant').mockImplementation(async () => {
          const row = await original();
          const run = () =>
            Promise.resolve()
              .then(() => requestDb.query(sql)) // a synchronous refusal (closed context) is a rejection too
              .then(
                (r) => {
                  out.rows = r.rows;
                },
                () => {
                  out.rejected = true;
                },
              );
          // NOT awaited: the handler returns right away.
          out.settled = o.afterRelease
            ? new Promise<void>((resolve) => setTimeout(() => resolve(run()), 400))
            : requestDb.query('SELECT pg_sleep(0.3)').then(run, () => {
                out.rejected = true;
              });
          return row;
        });
        const res = await get(app, '/tenant', w.A.editor.token);
        vi.restoreAllMocks();
        await out.settled;
        await new Promise((r) => setTimeout(r, 500));
        return { res, out };
      }
      const bRows = (rows: unknown[]) =>
        rows.filter((r) => (r as { t?: string }).t === 'workspaces');

      it('a late WRITE into B, queued between the pre-COMMIT check and COMMIT, is not committed', async () => {
        const slug = slugOf();
        await fireLate(lateB(slug), { afterRelease: false });
        expect(persisted(slug), 'no row of tenant B is committed').toBe('0');
      });

      it('a late READ of B, queued between the pre-COMMIT check and COMMIT, returns no B rows', async () => {
        const { out } = await fireLate(lateRead(), { afterRelease: false });
        expect(bRows(out.rows), 'no row of tenant B is returned').toEqual([]);
      });

      it('a write started before the response and run after the connection is released is refused and not committed', async () => {
        const slug = slugOf();
        const { out } = await fireLate(lateB(slug), { afterRelease: true });
        expect(out.rejected, 'refused').toBe(true);
        expect(persisted(slug), 'no row of tenant B is committed').toBe('0');
      });
    });

    // Sanity check only: it passes on main even with the leak, because every request sets its own tenant afterwards. The
    // leak tests above (one-connection pool, idle connection inspected directly) are the real checks.
    it('sanity: after those attempts, the next requests on the pooled connections are still each their own tenant', async () => {
      for (const t of [w.B, w.A, w.B]) {
        const res = await get(app, '/tenant', t.editor.token);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(t.id);
      }
    });
  },
);
