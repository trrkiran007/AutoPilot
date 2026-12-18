// BE-004 QA part. Written blind from the contract, the migrations and the acceptance criteria; the implementation does not
// exist yet. Layer L1 (API) of critical-risk-tests.md §2.1; S09.1 (gate), S01.7 (NEG), FR-009, NFR-ISO-01, QA-002a part 1.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { bootApp, get, normalised } from '../support/app';
import { GSTIN, SKIPPED, countTests, psqlOk, seedWorld, type World } from '../support/db';
import { ENTRIES } from './registry';

const REPO = join(__dirname, '../../../..');
countTests();

describe.skipIf(SKIPPED)('BE-004 tenancy: cross-tenant ids return 404 (S09.1 L1, FR-009)', () => {
  let app: INestApplication;
  let w: World;
  beforeAll(async () => {
    w = seedWorld();
    app = await bootApp();
  });
  afterAll(async () => {
    await app?.close();
  });

  const NOT_FOUND = { code: 'not_found', category: 'not_found' };
  // An unimplemented route also answers 404 not_found, so every negative test first proves the route is live and resolves the
  // session: otherwise it would be green for the wrong reason.
  const live = async () => {
    const r = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    expect(r.status, 'control: a member reads their own workspace, so the route is live').toBe(200);
  };

  it('QA-002a: every registry entry names a real contract operation and path', () => {
    const doc = parse(
      readFileSync(join(REPO, 'docs/03-build-pack/contracts/openapi.yaml'), 'utf8'),
    );
    for (const e of ENTRIES) {
      const op = Object.values<{ operationId?: string } | undefined>(doc.paths[e.path] ?? {}).find(
        (o) => o?.operationId === e.operationId,
      );
      expect(op, `${e.operationId} at ${e.path}`).toBeTruthy();
    }
  });

  it.each(ENTRIES.filter((e) => e.foreignId))(
    "QA-002a matrix: $operationId with tenant B's id, called as tenant A, is 404 not_found (S09.1 L1)",
    async (e) => {
      await live();
      const id = e.foreignId!(w);
      const res = await get(app, e.path.replace(/\{[^}]+\}/, id), w.A.editor.token);
      expect(res.status).toBe(404);
      expect(res.body.error).toMatchObject(NOT_FOUND);
      expect(JSON.stringify(res.body)).not.toContain(id);
    },
  );

  it("the 404 for another tenant's id is byte-identical to the 404 for an id that does not exist (no existence oracle)", async () => {
    await live();
    const other = await get(app, `/workspaces/${w.B.ws}`, w.A.editor.token);
    const missing = await get(
      app,
      '/workspaces/00000000-0000-4000-8000-00000000dead',
      w.A.editor.token,
    );
    expect(other.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(normalised(other.body)).toBe(normalised(missing.body));
  });

  it("the same holds in the other direction: tenant B asking for tenant A's workspace", async () => {
    await live();
    const res = await get(app, `/workspaces/${w.A.ws}`, w.B.editor.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it("getTenant returns the caller's own tenant and never the other tenant (RLS tenant_self)", async () => {
    const res = await get(app, '/tenant', w.A.editor.token);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(w.A.id);
    expect(res.body.name).toBe(w.A.name);
    expect(JSON.stringify(res.body)).not.toContain(w.B.name);
    const resB = await get(app, '/tenant', w.B.editor.token);
    expect(resB.body.id).toBe(w.B.id);
  });

  it('a client-supplied tenant hint (header or query) cannot change the tenant: the session decides', async () => {
    const res = await get(app, `/tenant?tenant_id=${w.B.id}`, w.A.editor.token, {
      'X-Tenant-Id': w.B.id,
      'X-Workspace-Id': w.B.ws,
    });
    // B3 rejects undeclared query keys with 422 `unrecognized_keys`; a 200 must be tenant A's. Never tenant B's data.
    expect([200, 422]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain(w.B.name);
    expect(JSON.stringify(res.body)).not.toContain(w.B.id);
    const hdr = await get(app, '/tenant', w.A.editor.token, {
      'X-Tenant-Id': w.B.id,
      'X-Workspace-Id': w.B.ws,
    });
    expect(hdr.status).toBe(200); // a header hint is not a query key: ignored
    expect(hdr.body.id).toBe(w.A.id);
    if (res.status === 200) expect(res.body.id).toBe(w.A.id);
  });

  it("listWorkspaces shows only the caller's own workspaces: none of tenant B's ids or names", async () => {
    const res = await get(app, '/workspaces', w.A.editor.token);
    expect(res.status).toBe(200);
    const ids = res.body.data.map((x: { id: string }) => x.id);
    expect(ids).toContain(w.A.ws);
    expect(ids).not.toContain(w.B.ws);
    expect(JSON.stringify(res.body)).not.toContain(w.B.id);
  });

  it('listWorkspaces with a cursor crafted from tenant B data returns nothing of B (200 or 422, never B rows)', async () => {
    const res = await get(app, `/workspaces?cursor=${w.B.ws}&limit=100`, w.A.editor.token);
    expect([200, 422]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain(w.B.ws);
    expect(JSON.stringify(res.body)).not.toContain(w.B.id);
  });

  it('control: a member reads their own workspace (200, the contract Workspace shape)', async () => {
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(w.A.ws);
    expect(Object.keys(res.body).sort()).toEqual(['created_at', 'id', 'name', 'slug', 'timezone']);
  });

  it('control: a distinct approver in the same workspace also reads it (S01.7 needs members to still work)', async () => {
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.approver.token);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(w.A.ws);
  });

  it('S01.7: a workspace of the SAME tenant where the caller has no membership is 404, not 403', async () => {
    await live();
    const res = await get(app, `/workspaces/${w.A.ws2}`, w.A.editor.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('S01.7: a user of the tenant with no membership at all gets 404 on the workspace', async () => {
    await live();
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.outsider.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('S01.7: a user whose membership was revoked gets 404 although their session is still live', async () => {
    await live();
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.revoked.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('listWorkspaces for a user with no live membership does not list the workspace', async () => {
    const res = await get(app, '/workspaces', w.A.outsider.token);
    expect(res.status).toBe(200);
    expect(res.body.data.map((x: { id: string }) => x.id)).not.toContain(w.A.ws);
  });

  // tenant_owner is tenant-wide (schema: tenant_owner <=> workspace_id IS NULL). Interpretation sent to the owner for
  // confirmation in the PR: a LIVE tenant_owner sees every workspace of its own tenant and nothing of another; revoked sees none.
  it('tenant_owner: listWorkspaces shows every workspace of its own tenant and none of tenant B', async () => {
    const res = await get(app, '/workspaces', w.A.owner.token);
    expect(res.status).toBe(200);
    const ids = res.body.data.map((x: { id: string }) => x.id);
    expect(ids).toEqual(expect.arrayContaining([w.A.ws, w.A.ws2]));
    expect(ids).not.toContain(w.B.ws);
  });

  it('tenant_owner: getWorkspace reads a workspace of its tenant without a workspace membership', async () => {
    const res = await get(app, `/workspaces/${w.A.ws2}`, w.A.owner.token);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(w.A.ws2);
  });

  it("tenant_owner: another tenant's workspace is still 404", async () => {
    await live();
    const res = await get(app, `/workspaces/${w.B.ws}`, w.A.owner.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it("tenant_owner (revoked): listWorkspaces shows none of the tenant's workspaces", async () => {
    await live();
    const res = await get(app, '/workspaces', w.A.revokedOwner.token);
    expect(res.status).toBe(200);
    const ids = res.body.data.map((x: { id: string }) => x.id);
    expect(ids).not.toContain(w.A.ws);
    expect(ids).not.toContain(w.A.ws2);
  });

  it('tenant_owner (revoked): getWorkspace is 404', async () => {
    await live();
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.revokedOwner.token);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  // QA-018 for getWorkspace: ETag present, stable while unchanged, changes when the row changes. The row is changed by SQL
  // (updateWorkspace is not built yet), bumping `version` and `updated_at` as a write through the API would (PR #35 nit).
  it('QA-018: getWorkspace 200 carries an ETag', async () => {
    const res = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    expect(res.status).toBe(200);
    expect(res.headers.etag, 'ETag header').toBeTruthy();
  });

  it('QA-018: the ETag is the same on a second read of an unchanged workspace', async () => {
    const a = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    const b = await get(app, `/workspaces/${w.A.ws}`, w.A.approver.token);
    expect(a.status).toBe(200);
    expect(a.headers.etag).toBeTruthy();
    expect(b.headers.etag).toBe(a.headers.etag);
  });

  it('QA-018: the ETag changes when the workspace row changes', async () => {
    const a = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    expect(a.status).toBe(200);
    psqlOk(
      `UPDATE workspaces SET name = 'SYNTHETIC renamed', version = version + 1, updated_at = now() WHERE id = '${w.A.ws}'`,
    );
    const b = await get(app, `/workspaces/${w.A.ws}`, w.A.editor.token);
    expect(b.status).toBe(200);
    expect(a.headers.etag).toBeTruthy();
    expect(b.headers.etag).toBeTruthy();
    expect(b.headers.etag).not.toBe(a.headers.etag);
  });

  // Owner ruling on #38: a live session whose user has NO live membership in the tenant gets 404 not_found from getTenant,
  // the same envelope as every other no-access case, never the tenant's name or GSTIN.
  it('control: a member gets the tenant, including its GSTIN', async () => {
    const res = await get(app, '/tenant', w.A.editor.token);
    expect(res.status).toBe(200);
    expect(res.body.gstin).toBe(GSTIN);
  });

  it.each([
    ['a user with no membership at all', () => w.A.outsider.token],
    ['a user whose only membership is revoked', () => w.A.revoked.token],
    ['a tenant_owner whose membership is revoked', () => w.A.revokedOwner.token],
  ])(
    'no live membership: getTenant is 404 not_found for %s, never the name or GSTIN',
    async (_label, token) => {
      await live();
      const res = await get(app, '/tenant', token());
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('not_found');
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(w.A.name);
      expect(text).not.toContain(GSTIN);
      const other = await get(app, `/workspaces/${w.B.ws}`, token()); // another no-access case, same user
      expect(normalised(res.body)).toBe(normalised(other.body));
    },
  );
});
