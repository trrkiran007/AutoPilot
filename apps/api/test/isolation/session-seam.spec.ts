// BE-004 QA part: the seam. The `bp_session` cookie is resolved with the schema's `resolve_session(sha256(token))` into
// the per-request tenant. No sign-in exists yet (BE-002a): sessions are seeded in Postgres. S09.1 L1/L2, NFR-ISO-01.
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp, get } from '../support/app';
import { SKIPPED, addSession, countTests, seedWorld, type World } from '../support/db';

countTests();

describe.skipIf(SKIPPED)(
  'BE-004 session seam: no valid session, no tenant, no data (S09.1 L1/L2)',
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

    const OPS = [
      { op: 'getTenant', path: () => '/tenant' },
      { op: 'listWorkspaces', path: () => '/workspaces' },
      { op: 'getWorkspace', path: () => `/workspaces/${w.A.ws}` },
    ];
    const BAD: [string, () => string | undefined][] = [
      ['no cookie', () => undefined],
      ['an unknown token', () => 'SYN-not-a-session-token'],
      ['an expired session', () => w.A.expired],
      ['a signed-out (revoked) session', () => w.A.signedOut],
    ];

    describe.each(OPS)('$op', ({ path }) => {
      it.each(BAD)('401 unauthenticated with %s', async (_label, token) => {
        const res = await get(app, path(), token());
        expect(res.status).toBe(401);
        expect(res.body.error).toMatchObject({ code: 'unauthenticated', category: 'auth' });
        expect(JSON.stringify(res.body)).not.toContain(w.A.name);
      });
    });

    it('an empty cookie value is 401, not a 500 and not a default tenant', async () => {
      const res = await get(app, '/tenant', '');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
    });

    it('the error never echoes the presented token', async () => {
      const res = await get(app, '/tenant', 'SYN-secret-canary-token-0001');
      expect(res.status).toBe(401);
      expect(JSON.stringify(res.body)).not.toContain('SYN-secret-canary-token-0001');
      expect(JSON.stringify(res.headers)).not.toContain('SYN-secret-canary-token-0001');
    });

    it('getHealth stays public: 200 with no cookie', async () => {
      const res = await get(app, '/health');
      expect(res.status).toBe(200);
    });

    it('a live session of tenant B resolves to tenant B, a live session of tenant A to tenant A (the token picks the tenant)', async () => {
      const a = await get(app, '/tenant', w.A.editor.token);
      const b = await get(app, '/tenant', w.B.editor.token);
      expect([a.body.id, b.body.id]).toEqual([w.A.id, w.B.id]);
    });
    // bp-reviewer / bp-security: cookie edge cases.
    it('the bp_session cookie sent twice (same valid token) is 401, not "first wins"', async () => {
      const t = w.A.editor.token;
      const res = await get(app, '/tenant', undefined, {
        Cookie: `bp_session=${t}; bp_session=${t}`,
      });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
      expect(JSON.stringify([res.body, res.headers])).not.toContain(t);
    });

    it('the bp_session cookie sent twice with two different VALID tokens (tenants A and B) is 401, never either tenant', async () => {
      const res = await get(app, '/tenant', undefined, {
        Cookie: `bp_session=${w.A.editor.token}; bp_session=${w.B.editor.token}`,
      });
      expect(res.status).toBe(401);
      expect(JSON.stringify(res.body)).not.toContain(w.A.name);
      expect(JSON.stringify(res.body)).not.toContain(w.B.name);
    });

    it('a clearly oversized bp_session (4096 characters), even one that is a live session, is 401 with no echo', async () => {
      const long = `SYN-long-${'x'.repeat(4087)}`;
      expect(long).toHaveLength(4096);
      addSession(w.A.id, w.A.editor.userId, long);
      const res = await get(app, '/tenant', long);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
      expect(JSON.stringify(res.body)).not.toContain('xxxxxxxx');
      expect(JSON.stringify(res.headers)).not.toContain('xxxxxxxx');
    });

    it('control: a live session with a long but ordinary token (128 characters) is accepted', async () => {
      const ok = `SYN-ok-${'y'.repeat(121)}`;
      expect(ok).toHaveLength(128);
      addSession(w.A.id, w.A.editor.userId, ok);
      const res = await get(app, '/tenant', ok);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(w.A.id);
    });
  },
);
