// QA-I3o item 1. BE-004's L2 layer (critical-risk-tests §2.1 L2): "Repositories require tenant context; calls without it
// raise". (Item 2, the mid-transaction tenant change, was split out to BE-004b: PR #48, test/isolation/tenant-switch.spec.ts.)
// Behaviour only: the tests use the same seam a repository uses (`RequestDb`) and watch what the database returns.
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootApp, get, internals } from '../support/app';
import { SKIPPED, countTests, psqlOk, seedWorld, type World } from '../support/db';

countTests();

describe.skipIf(SKIPPED)('QA-I3o L2: a repository with no tenant context raises', () => {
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

  describe('item 1 (L2): a repository called with no request transaction raises, and returns no data', () => {
    it('control: the same repository, inside a request, returns data', async () => {
      const res = await get(app, '/tenant', w.A.editor.token);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(w.A.id);
    });

    it.each([
      ['tenant()', (r: Awaited<ReturnType<typeof internals>>['repo']) => r.tenant()],
      ['workspace(id)', (r: Awaited<ReturnType<typeof internals>>['repo']) => r.workspace(w.A.ws)],
      ['workspaces(10)', (r: Awaited<ReturnType<typeof internals>>['repo']) => r.workspaces(10)],
    ])(
      'L2: TenancyRepository.%s outside any request raises "No request transaction"',
      async (_n, call) => {
        const { repo } = await internals(app);
        // A synchronous throw and an asynchronous rejection are both "raises".
        await expect(Promise.resolve().then(() => call(repo))).rejects.toThrow(
          /No request transaction/,
        );
      },
    );

    it('L2: the request context itself hands out nothing outside a request: query, tenantId and userId all raise', async () => {
      const { requestDb } = await internals(app);
      await expect(Promise.resolve().then(() => requestDb.query('SELECT 1'))).rejects.toThrow(
        /No request transaction/,
      );
      const rdb = requestDb as unknown as { tenantId: string; userId: string };
      expect(() => rdb.tenantId).toThrow(/No request transaction/);
      expect(() => rdb.userId).toThrow(/No request transaction/);
    });

    it('L2: a repository call after the response has completed also raises (the context is closed, not merely absent)', async () => {
      const { repo } = await internals(app);
      const original = repo.tenant.bind(repo);
      let late: Promise<unknown> | undefined;
      vi.spyOn(repo, 'tenant').mockImplementation(async () => {
        const row = await original();
        // Work that outlives the request: started inside the handler, run after the response is sent.
        late = new Promise((resolve) =>
          setTimeout(
            () =>
              resolve(
                Promise.resolve()
                  .then(() => original())
                  .then(
                    () => 'RETURNED',
                    (e: unknown) => String(e),
                  ),
              ),
            100,
          ),
        );
        return row;
      });
      const res = await get(app, '/tenant', w.A.editor.token);
      vi.restoreAllMocks();
      expect(res.status).toBe(200);
      expect(await late).toMatch(/The request transaction has ended/);
    });
  });
});
