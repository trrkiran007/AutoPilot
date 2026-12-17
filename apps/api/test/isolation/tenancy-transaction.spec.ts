// BE-004 QA part: "each API request runs in a transaction with app.tenant_id set" (CLAUDE.md §4.7, ADR-0003 §4).
// L2/L3. Assertions are SEMANTIC (data crossing, connection state, role state) wherever possible. The ONE statement-log
// check (T5d) is unavoidable: a session-scoped `SET app.tenant_id` cannot be told apart from a transaction-local one from
// outside the process, and ADR-0003 forbids the session-scoped form (unsafe behind a transaction pooler).
import type { INestApplication } from '@nestjs/common';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp, get } from '../support/app';
import { SKIPPED, countTests, db, psqlOk, seedWorld, type World } from '../support/db';

countTests();

const appBackends = () =>
  Number(
    psqlOk(
      "SELECT count(*) FROM pg_stat_activity WHERE usename = 'bp_test_app' AND datname = 'bp_api' AND pid <> pg_backend_pid()",
    ),
  );
const logLines = () => {
  const r = spawnSync('docker', ['logs', db.container], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  return `${r.stdout}${r.stderr}`.split('\n');
};

describe.skipIf(SKIPPED)(
  'BE-004 tenant context is per transaction and never leaks (L2/L3, NFR-ISO-01)',
  () => {
    let app: INestApplication;
    let w: World;
    beforeAll(async () => {
      w = seedWorld();
      app = await bootApp();
    });
    afterAll(async () => {
      await app?.close();
    });

    it('T5a: 60 concurrent, interleaved requests of tenants A and B (some 404) each see only their own tenant', async () => {
      const jobs: Promise<void>[] = [];
      for (let i = 0; i < 60; i++) {
        const aSide = i % 2 === 0;
        const mine = aSide ? w.A : w.B;
        const theirs = aSide ? w.B : w.A;
        const kind = i % 3;
        jobs.push(
          (async () => {
            if (kind === 0) {
              const r = await get(app, '/tenant', mine.editor.token);
              expect(r.status).toBe(200);
              expect(r.body.id).toBe(mine.id);
            } else if (kind === 1) {
              const r = await get(app, `/workspaces/${theirs.ws}`, mine.editor.token);
              expect(r.status).toBe(404);
            } else {
              const r = await get(app, '/workspaces', mine.editor.token);
              expect(r.status).toBe(200);
              const text = JSON.stringify(r.body);
              expect(text).toContain(mine.ws);
              expect(text).not.toContain(theirs.ws);
            }
          })(),
        );
      }
      await Promise.all(jobs);
    });

    it('T5b: sequential A, B, A, B on one app (so a reused pooled connection) never serves the previous tenant, even after a 404', async () => {
      expect((await get(app, '/tenant', w.A.editor.token)).status).toBe(200); // control: the route is live
      for (let i = 0; i < 20; i++) {
        const mine = i % 2 === 0 ? w.A : w.B;
        const theirs = i % 2 === 0 ? w.B : w.A;
        expect((await get(app, `/workspaces/${theirs.ws}`, mine.editor.token)).status).toBe(404);
        const r = await get(app, '/tenant', mine.editor.token);
        expect(r.body.id).toBe(mine.id);
      }
    });

    it('T5c: when requests have finished, no application connection is left idle in a transaction (every request commits or rolls back)', async () => {
      expect((await get(app, '/tenant', w.A.editor.token)).status).toBe(200); // control: the route is live
      await get(app, `/workspaces/${w.B.ws}`, w.A.editor.token); // the error path too
      await get(app, '/tenant', 'SYN-unknown'); // and the 401 path
      const open = Number(
        psqlOk(
          "SELECT count(*) FROM pg_stat_activity WHERE usename = 'bp_test_app' AND state LIKE 'idle in transaction%'",
        ),
      );
      expect(open).toBe(0);
    });

    it('T5d: the tenant is set transaction-locally (SET LOCAL or set_config(..., true)) inside a transaction, never session-scoped', async () => {
      expect((await get(app, '/tenant', w.A.editor.token)).status).toBe(200); // control: the route is live
      const before = logLines().length;
      await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
      await get(app, '/tenant', w.B.editor.token);
      // Keep the app role's log lines plus their continuation lines (a statement may span several lines).
      let keep = false;
      const text = logLines()
        .slice(before)
        .filter((l) => {
          if (/^\d+ \S+ /.test(l)) keep = /^\d+ bp_test_app /.test(l);
          return keep;
        })
        .join('\n');
      expect(text).toMatch(/\b(BEGIN|START\s+TRANSACTION)\b/i);
      expect(text).toMatch(/\b(COMMIT|ROLLBACK|END)\b/i);
      expect(text).toMatch(
        /SET\s+LOCAL\s+app\.tenant_id|set_config\(\s*'app\.tenant_id'\s*,[^)]*,\s*(true|'t'|'true')\s*\)/i,
      );
      expect(text).not.toMatch(
        /set_config\(\s*'app\.tenant_id'\s*,[^)]*,\s*(false|'f'|'false')\s*\)/i,
      );
      expect(/\bSET\s+(?!LOCAL\b)(SESSION\s+)?app\.tenant_id/i.test(text)).toBe(false);
    });

    it('T5e: after those requests, a brand-new session as the app role with no context sees 0 rows of every tenant table', () => {
      for (const t of ['tenants', 'workspaces', 'memberships', 'auth_sessions']) {
        expect(psqlOk(`SELECT count(*) FROM ${t}`, 'bp_test_app'), t).toBe('0');
      }
    });

    it('T5f: closing the app releases its pool (a second app adds no connection that outlives app.close())', async () => {
      const before = appBackends();
      const second = await bootApp();
      expect((await get(second, '/tenant', w.A.editor.token)).status).toBe(200); // control: it really used a connection
      await second.close();
      let n = appBackends();
      for (let i = 0; i < 20 && n > before; i++) {
        await new Promise((r) => setTimeout(r, 250));
        n = appBackends();
      }
      expect(n).toBeLessThanOrEqual(before);
    });
  },
);
