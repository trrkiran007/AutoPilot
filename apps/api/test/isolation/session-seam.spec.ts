// BE-004 QA part: the seam. The `bp_session` cookie is resolved with the schema's `resolve_session(sha256(token))` into
// the per-request tenant. No sign-in exists yet (BE-002a): sessions are seeded in Postgres. S09.1 L1/L2, NFR-ISO-01.
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp, get } from '../support/app';
import { SKIPPED, countTests, seedWorld, type World } from '../support/db';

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
  },
);
