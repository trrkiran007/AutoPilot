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
import { SKIPPED, countTests, psqlOk, seedWorld, type World } from '../support/db';

countTests();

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
    async function attempt(sql: string, o: { swallow: boolean }) {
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
          await ins(after, w.B.id); // a write into B after the attempt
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
      '%s: when the handler does not catch the refusal, the request fails (not 2xx) and nothing it wrote is committed',
      async (_n, sql) => {
        const { res, before, after } = await attempt(sql(w.B.id), { swallow: false });
        expect(res.status, 'a refused attempt must not end as a success').toBeGreaterThanOrEqual(
          400,
        );
        expect(persisted(before), 'the write BEFORE the attempt is rolled back').toBe('0');
        expect(persisted(after), 'no write AFTER the attempt is committed').toBe('0');
      },
    );

    it.each([ATTEMPTS[0]!, ATTEMPTS[3]!])(
      '%s: even if the handler catches the refusal and carries on, nothing the request wrote is committed',
      async (_n, sql) => {
        const { before, after } = await attempt(sql(w.B.id), { swallow: true });
        expect(persisted(before), 'the write BEFORE the attempt is rolled back').toBe('0');
        expect(persisted(after), 'no write AFTER the attempt is committed').toBe('0');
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
                  `WITH s AS (${sql.replace(/^SELECT /, 'SELECT ')}) SELECT t, id FROM s, (${B_ROWS(w.B.id)}) b(t, id) WHERE true`,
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
            expect(
              (await q('SELECT pg_backend_pid()::text AS p'))!.p,
              'control: the same connection was reused',
            ).toBe(pid1);
            expect(pool.totalCount, 'control: a one-connection pool').toBe(1);
            const t = (await q("SELECT current_setting('app.tenant_id', true) AS v"))!.v;

            expect(t ?? '', 'no tenant context on the idle connection').toBe('');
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
          expect(seen.p, 'control: request 2 reused the connection').toBe(pid1);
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

    it('control: after those attempts, the next requests on the pooled connections are still each their own tenant', async () => {
      for (const t of [w.B, w.A, w.B]) {
        const res = await get(app, '/tenant', t.editor.token);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(t.id);
      }
    });
  },
);
