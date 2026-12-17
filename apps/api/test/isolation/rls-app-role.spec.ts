// BE-004 QA part, layer L3 (database) for the tables BE-004 touches. Runs as the application login `bp_test_app`
// (member of brandpilot_app) directly against the migrations: G1 "RLS forced on all tenant tables; cross-tenant read and
// write return zero rows or denial" (S09.1 L2-L3). GREEN BY DESIGN on main: a regression guard for the schema, independent
// of any API code. SYNTHETIC data only.
import { beforeAll, describe, expect, it } from 'vitest';
import { SKIPPED, countTests, psql, psqlOk, seedWorld, type World } from '../support/db';
import { TABLES } from './registry';

countTests();

const asApp = (tenant: string | null, body: string) =>
  psql(
    `BEGIN;\n${tenant ? `SET LOCAL app.tenant_id = '${tenant}';\n` : ''}${body}\nCOMMIT;`,
    'bp_test_app',
  );

describe.skipIf(SKIPPED)('BE-004 L3: the app role is confined by forced RLS (G1, S09.1 L3)', () => {
  let w: World;
  beforeAll(() => {
    w = seedWorld();
  });

  it.each(TABLES)('fails closed: with no tenant context, %s shows 0 rows', (t) => {
    const r = asApp(null, `SELECT count(*) FROM ${t};`);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('0');
  });

  it.each(TABLES)('with tenant A set, %s shows only tenant A rows (and at least one)', (t) => {
    const r = asApp(
      w.A.id,
      `SELECT count(*) FILTER (WHERE tenant_id = '${w.A.id}'), count(*) FILTER (WHERE tenant_id <> '${w.A.id}') FROM ${t};`,
    );
    expect(r.status).toBe(0);
    const [mine, others] = r.stdout.trim().split('|').map(Number);
    expect(mine).toBeGreaterThan(0);
    expect(others).toBe(0);
  });

  it("tenant B's workspace id is invisible under tenant A's context", () => {
    const r = asApp(w.A.id, `SELECT count(*) FROM workspaces WHERE id = '${w.B.ws}';`);
    expect(r.stdout.trim()).toBe('0');
  });

  it("WITH CHECK: inserting a workspace for tenant B under tenant A's context is refused", () => {
    const r = asApp(
      w.A.id,
      `INSERT INTO workspaces (tenant_id, name, slug) VALUES ('${w.B.id}', 'SYNTHETIC intruder', 'syn-intruder-${w.B.id.slice(0, 8)}');`,
    );
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/row-level security/i);
  });

  it("an UPDATE of tenant B's workspace under tenant A's context changes nothing", () => {
    const r = asApp(
      w.A.id,
      `UPDATE workspaces SET name = 'SYNTHETIC hijacked' WHERE id = '${w.B.ws}';`,
    );
    expect(r.status).toBe(0);
    expect(psqlOk(`SELECT name FROM workspaces WHERE id = '${w.B.ws}'`)).not.toBe(
      'SYNTHETIC hijacked',
    );
  });

  it("a DELETE of tenant B's workspace under tenant A's context removes nothing", () => {
    asApp(w.A.id, `DELETE FROM workspaces WHERE id = '${w.B.ws}';`);
    expect(psqlOk(`SELECT count(*) FROM workspaces WHERE id = '${w.B.ws}'`)).toBe('1');
  });

  it('the app login is neither superuser nor BYPASSRLS, and neither is the app role it inherits', () => {
    const out = psqlOk(
      "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('bp_test_app', 'brandpilot_app') ORDER BY rolname",
    );
    expect(out.split('\n')).toEqual(['bp_test_app|f|f', 'brandpilot_app|f|f']);
  });

  it('the app role owns none of the tenant tables and every one has FORCE ROW LEVEL SECURITY', () => {
    const out = psqlOk(
      `SELECT c.relname, pg_get_userbyid(c.relowner), c.relrowsecurity, c.relforcerowsecurity FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname IN (${TABLES.map((t) => `'${t}'`).join(',')}) ORDER BY 1`,
    );
    const rows = out.split('\n').map((l) => l.split('|'));
    expect(rows).toHaveLength(TABLES.length);
    for (const [, owner, rls, force] of rows) {
      expect(owner).not.toMatch(/^(bp_test_app|brandpilot_app)$/);
      expect([rls, force]).toEqual(['t', 't']);
    }
  });
});
