// BE-004 QA part, additions from the PR #38 reviews (bp-security required item, bp-reviewer gaps). SYNTHETIC data only.
// Behaviour, not mechanism: the tests use the request's own database seam (`RequestDb`) the way a repository or a stray
// timer would, and watch what the database sees.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootApp, get, internals } from '../support/app';
import { SKIPPED, countTests, db, psqlOk, seedWorld, type World } from '../support/db';

countTests();

const dockerLog = () => {
  const r = spawnSync('docker', ['logs', db.container], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  return `${r.stdout}${r.stderr}`;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(SKIPPED)(
  'BE-004 request lifecycle (bp-security: no use after release; interceptor order)',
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

    it("REQUIRED: a query issued through the request context AFTER the response completed is refused, never runs, and never reaches another tenant's transaction", async () => {
      const { requestDb, repo } = await internals(app);
      const marker = `LEAK_${randomBytes(6).toString('hex')}`;
      const original = repo.tenant.bind(repo);
      let outcome: { ok: true; rows: unknown } | { ok: false; error: string } | undefined;
      let scheduled = false;
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        const row = await original();
        if (!scheduled) {
          scheduled = true;
          // Work that outlives the request: a timer started inside the handler, keeping the request's async context.
          setTimeout(() => {
            // Handles both a synchronous throw and an asynchronous rejection: either is "refused".
            Promise.resolve()
              .then(() =>
                requestDb.query(
                  `SELECT current_setting('app.tenant_id', true) AS tenant, '${marker}' AS marker`,
                ),
              )
              .then((r) => (outcome = { ok: true, rows: r.rows }))
              .catch((e: unknown) => (outcome = { ok: false, error: String(e) }));
          }, 150);
        }
        return row;
      });

      const res = await get(app, '/tenant', w.A.editor.token);
      expect(res.status, 'control: the route is live').toBe(200);
      // Meanwhile other tenants' requests reuse the pool, so a leaked query would land in one of THEIR transactions.
      const others = Array.from({ length: 12 }, (_, i) =>
        get(app, '/workspaces', (i % 2 ? w.B.editor : w.A.editor).token),
      );
      await Promise.all(others);
      await sleep(500);
      await Promise.all(others.map((p) => p));

      expect(outcome, 'the late query must have been attempted').toBeDefined();
      expect(
        outcome,
        `the late query must be refused (it threw), but it returned ${JSON.stringify(outcome)}`,
      ).toMatchObject({ ok: false });
      expect(dockerLog(), 'the late query must never reach the database').not.toContain(marker);
    });

    it('a missing session is 401 before contract validation: an invalid query on a protected route is not a 422', async () => {
      const res = await get(app, '/workspaces?limit=not-a-number');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
    });

    it('a missing session is 401 before contract validation: a malformed path id is not a 422', async () => {
      const res = await get(app, '/workspaces/not-a-uuid');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
    });

    it('control: with a live session the same invalid query IS a 422 validation_failed', async () => {
      const res = await get(app, '/workspaces?limit=not-a-number', w.A.editor.token);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('validation_failed');
    });

    it('response validation runs INSIDE the transaction: a handler that wrote and then returned an invalid body leaves nothing behind', async () => {
      const { requestDb, repo } = await internals(app);
      const original = repo.tenant.bind(repo);
      const slug = `syn-rollback-${randomBytes(4).toString('hex')}`;
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        const row = (await original()) as Record<string, unknown>;
        await requestDb.query(
          'INSERT INTO workspaces (tenant_id, name, slug) VALUES ($1, $2, $3)',
          [w.A.id, 'SYNTHETIC rollback probe', slug],
        );
        return { ...row, status: 'not-a-contract-status' }; // violates the Tenant schema
      });
      const res = await get(app, '/tenant', w.A.editor.token);
      vi.restoreAllMocks();
      expect(res.status, 'a response that breaks the contract is the generic 500').toBe(500);
      expect(JSON.stringify(res.body)).not.toContain('not-a-contract-status');
      expect(
        psqlOk(`SELECT count(*) FROM workspaces WHERE slug = '${slug}'`),
        'the handler write must be rolled back',
      ).toBe('0');
      expect(
        Number(
          psqlOk(
            "SELECT count(*) FROM pg_stat_activity WHERE usename = 'bp_test_app' AND state LIKE 'idle in transaction%'",
          ),
        ),
      ).toBe(0);
    });
  },
);
