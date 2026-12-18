// QA-I3o item 3: WITH CHECK, UPDATE and DELETE coverage of forced RLS on tenant tables beyond `workspaces`
// (rls-app-role.spec.ts covers workspaces). Layer L3. G1 / ADR-0003 §4 rule 2 ("USING ... and the same on WITH CHECK") and rule 5
// ("INSERT is rejected" with no context). Runs as the app login `bp_test_app`. GREEN BY DESIGN on main. SYNTHETIC data only.
//
// WHY THESE FOUR (chosen from the 46 tenant tables of schema.sql §13):
//   memberships      who may do what: a forged or foreign-tenant membership is privilege escalation; a foreign DELETE or UPDATE
//                    is a role takeover or lock-out. BE-004's authorisation reads it.
//   auth_sessions    a session row for a foreign tenant is account takeover; a foreign UPDATE or DELETE signs people out or revives
//                    a revoked session. BE-004's tenant context is derived from it.
//   brands           the first workspace-scoped business table (composite FK to workspaces); the shape the other 30-odd content
//                    tables share, so its RLS stands in for them. BE-007's stub operations create it.
//   idempotency_keys BE-007's replay store: a foreign UPDATE/DELETE clears or poisons another tenant's replay record, and a
//                    foreign read replays its response body.
// Not chosen, and why: publish_* / jobs / audit_events / approval_* have column-level grants, triggers and guard functions that
// the db/tests suite (B15) already exercises with their own roles; users has no tenant_id by design.
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  SKIPPED,
  TOKEN_HASH_SQL,
  countTests,
  psql,
  psqlOk,
  seedWorld,
  type TenantWorld,
  type World,
} from '../support/db';

countTests();

const asApp = (tenant: string | null, body: string) =>
  psql(
    `BEGIN;\n${tenant ? `SET LOCAL app.tenant_id = '${tenant}';\n` : ''}${body}\nCOMMIT;`,
    'bp_test_app',
  );

interface TableCase {
  table: string;
  /** INSERT of one row with id `id` for tenant `t`. Runs as the app role (attempt) or the superuser (seed). */
  insert: (t: TenantWorld, id: string) => string;
  /** A harmless change to one column, to prove an UPDATE reached (or did not reach) a row. */
  set: string;
  /** SQL predicate selecting the row after `set` has been applied. */
  changed: string;
}

const CASES: TableCase[] = [
  {
    table: 'memberships',
    // revoked, so the active-membership unique indexes never collide between rows
    insert: (t, id) =>
      `INSERT INTO memberships (id, tenant_id, user_id, workspace_id, role, revoked_at) VALUES ('${id}', '${t.id}', '${t.outsider.userId}', '${t.ws}', 'viewer', now())`,
    set: "created_by = '00000000-0000-4000-8000-00000000c0de'",
    changed: "created_by = '00000000-0000-4000-8000-00000000c0de'",
  },
  {
    table: 'auth_sessions',
    insert: (t, id) =>
      `INSERT INTO auth_sessions (id, tenant_id, user_id, token_hash, csrf_hash, expires_at) VALUES ('${id}', '${t.id}', '${t.editor.userId}', ${TOKEN_HASH_SQL(`SYN-rls-${id}`)}, sha256('\\x00'::bytea), now() + interval '1 hour')`,
    set: "user_agent_summary = 'SYNTHETIC changed'",
    changed: "user_agent_summary = 'SYNTHETIC changed'",
  },
  {
    table: 'brands',
    insert: (t, id) =>
      `INSERT INTO brands (id, tenant_id, workspace_id, name) VALUES ('${id}', '${t.id}', '${t.ws}', 'SYNTHETIC rls brand')`,
    set: "name = 'SYNTHETIC changed'",
    changed: "name = 'SYNTHETIC changed'",
  },
  {
    table: 'idempotency_keys',
    insert: (t, id) =>
      `INSERT INTO idempotency_keys (id, tenant_id, principal_id, key, method, route, request_hash) VALUES ('${id}', '${t.id}', '${t.editor.userId}', 'syn-rls-${id}', 'POST', '/x', '\\x00')`,
    set: "resource_ref = 'SYNTHETIC changed'",
    changed: "resource_ref = 'SYNTHETIC changed'",
  },
];

describe.skipIf(SKIPPED)(
  'QA-I3o L3: WITH CHECK, UPDATE and DELETE are confined by forced RLS on memberships, auth_sessions, brands, idempotency_keys',
  () => {
    let w: World;
    beforeAll(() => {
      w = seedWorld();
    });
    /** Superuser seeds a row for `t` (the truth), returns its id. */
    const seed = (c: TableCase, t: TenantWorld): string => {
      const id = randomUUID();
      psqlOk(`${c.insert(t, id)};`);
      return id;
    };
    const exists = (c: TableCase, id: string) =>
      psqlOk(`SELECT count(*) FROM ${c.table} WHERE id = '${id}'`);
    const touched = (c: TableCase, id: string) =>
      psqlOk(`SELECT count(*) FROM ${c.table} WHERE id = '${id}' AND ${c.changed}`);
    const affected = (verb: string, c: TableCase, id: string, tenant: string) =>
      asApp(
        tenant,
        `WITH x AS (${verb === 'UPDATE' ? `UPDATE ${c.table} SET ${c.set}` : `DELETE FROM ${c.table}`} WHERE id = '${id}' RETURNING 1) SELECT count(*) FROM x;`,
      ).stdout.trim();

    it('every tenant table has a policy whose WITH CHECK is present (an INSERT or UPDATE cannot write a foreign tenant_id)', () => {
      const bad = psqlOk(
        `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
          WHERE n.nspname = 'public' AND c.relkind = 'r'
            AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname
                              AND p.with_check IS NOT NULL AND p.qual IS NOT NULL)
          ORDER BY 1`,
      );
      expect(bad, 'tenant tables with no policy carrying both USING and WITH CHECK').toBe('');
    });

    describe.each(CASES)('$table', (c) => {
      it('WITH CHECK (INSERT): a row for tenant B written under tenant A is refused by row-level security, and nothing is stored', () => {
        const id = randomUUID();
        const r = asApp(w.A.id, `${c.insert(w.B, id)};`);
        expect(r.status).not.toBe(0);
        expect(r.stderr).toMatch(/row-level security/i);
        expect(exists(c, id)).toBe('0');
      });

      it('WITH CHECK (INSERT): with no tenant context at all the same INSERT is refused (fail closed)', () => {
        const id = randomUUID();
        const r = asApp(null, `${c.insert(w.A, id)};`);
        expect(r.status).not.toBe(0);
        expect(r.stderr).toMatch(/row-level security/i);
        expect(exists(c, id)).toBe('0');
      });

      it("WITH CHECK (UPDATE): moving tenant A's own row to tenant B (SET tenant_id) is refused, and the row stays with A", () => {
        const id = seed(c, w.A);
        const r = asApp(
          w.A.id,
          `UPDATE ${c.table} SET tenant_id = '${w.B.id}' WHERE id = '${id}';`,
        );
        expect(r.status).not.toBe(0);
        expect(r.stderr).toMatch(/row-level security/i);
        expect(psqlOk(`SELECT tenant_id FROM ${c.table} WHERE id = '${id}'`)).toBe(w.A.id);
      });

      it("UPDATE: tenant A cannot change tenant B's row (0 rows affected, row unchanged); control: it can change its own", () => {
        const foreign = seed(c, w.B);
        const own = seed(c, w.A);
        expect(affected('UPDATE', c, foreign, w.A.id)).toBe('0');
        expect(touched(c, foreign)).toBe('0');
        expect(affected('UPDATE', c, own, w.A.id), 'control: own row is updatable').toBe('1');
        expect(touched(c, own)).toBe('1');
      });

      it("DELETE: tenant A cannot delete tenant B's row (0 rows affected, row remains); control: it can delete its own", () => {
        const foreign = seed(c, w.B);
        const own = seed(c, w.A);
        expect(affected('DELETE', c, foreign, w.A.id)).toBe('0');
        expect(exists(c, foreign)).toBe('1');
        expect(affected('DELETE', c, own, w.A.id), 'control: own row is deletable').toBe('1');
        expect(exists(c, own)).toBe('0');
      });
    });
  },
);
