// BE-007 QA part (QA-first, risk: medium): the Idempotency-Key contract on one principal. NFR-IDEM-02, Q-I3-1, DoD B4.
// Same key + same body replays; same key + different body is 409 idempotency_conflict; a missing or malformed key is 422.
// Bodies are compared as parsed JSON, not byte for byte: the schema stores the response as jsonb, which reorders keys.
// RULINGS (bp-architect's engineering interpretations of the contract and schema, NOT the owner's; the owner can overrule on review):
// (1) principal = user id; (2) fingerprint = method + concrete path + canonical body, so another path or workspace is 409 idempotency_conflict;
// (3) in-flight duplicate: replay of the winner or 409 idempotency_conflict retryable:true; (4) only 2xx is stored, a 4xx/5xx releases the key;
// (5) 409 category conflict, retryable false for a mismatch; (6) operations that do not declare the key ignore it (spec §2.5.2);
// (7) Idempotent-Replayed: true on replays, absent on originals.
// Written blind from openapi.yaml (line 23; components.parameters.IdempotencyKey; ErrorCode) and NFR-IDEM-02. SYNTHETIC data.
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SKIPPED, countTests, seedWorld, type World } from '../support/db';
import { captureLogs, expectValidEnvelope, validRequest } from '../contract/support/harness';
import {
  bootProbe,
  brandBody,
  brandsPath,
  keyRows,
  newKey,
  pauseBody,
  post,
  sourceBody,
  type J,
  type Probe,
} from './support';
countTests();

describe.skipIf(SKIPPED)('BE-007 Idempotency-Key: one principal (NFR-IDEM-02)', () => {
  let p: Probe;
  let w: World;
  beforeAll(async () => {
    w = seedWorld();
    p = await bootProbe();
  });
  afterAll(async () => {
    await p?.close();
  });
  beforeEach(() => p.reset());

  const A = () => w.A.editor.token;
  const path = () => brandsPath(w.A.ws);

  describe('replay: same key, same body', () => {
    it('R1 createBrand (201): the replay has the identical status, body and Location, says Idempotent-Replayed: true, and the handler ran once', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC replay brand');
      const first = await post(p, path(), { token: A(), key, body });
      expect(first.status, first.text).toBe(201);
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      const second = await post(p, path(), { token: A(), key, body });
      expect(second.status, second.text).toBe(201);
      expect(second.body).toEqual(first.body);
      expect(second.headers['location']).toBe(first.headers['location']);
      expect(second.headers['location']).toBe(`/api/v1/brands/${first.body.id}`);
      expect(second.headers['content-type']).toBe(first.headers['content-type']);
      expect(second.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createBrand).toBe(1);
    });

    it('R2 createKnowledgeSource (202): the replay returns the same job and the same /jobs/{id} Location', async () => {
      const key = newKey();
      const body = sourceBody('replay');
      const sourcePath = `/brands/${w.A.ws}/knowledge-sources`; // any uuid: the stub does not look at it
      const first = await post(p, sourcePath, { token: A(), key, body });
      expect(first.status, first.text).toBe(202);
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(first.headers['location']).toMatch(/^\/api\/v1\/jobs\/job_[0-9A-Za-z]+$/);
      const second = await post(p, sourcePath, { token: A(), key, body });
      expect(second.status, second.text).toBe(202);
      expect(second.body).toEqual(first.body);
      expect(second.headers['location']).toBe(first.headers['location']);
      expect(second.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createKnowledgeSource).toBe(1);
    });

    it('R3 three replays in a row are all identical to the original and run the handler once', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC triple');
      const first = await post(p, path(), { token: A(), key, body });
      for (let i = 0; i < 3; i++) {
        const again = await post(p, path(), { token: A(), key, body });
        expect(again.status).toBe(201);
        expect(again.body).toEqual(first.body);
        expect(again.headers['idempotent-replayed']).toBe('true');
      }
      expect(p.calls.createBrand).toBe(1);
    });

    it('R4 the replay carries its own X-Correlation-Id (echoed from the replaying request), not the original one', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC corr');
      const c1 = '11111111-2222-4333-8444-555555555555';
      const c2 = '66666666-7777-4888-8999-aaaaaaaaaaaa';
      const first = await post(p, path(), {
        token: A(),
        key,
        body,
        headers: { 'X-Correlation-Id': c1 },
      });
      const second = await post(p, path(), {
        token: A(),
        key,
        body,
        headers: { 'X-Correlation-Id': c2 },
      });
      expect(first.headers['x-correlation-id']).toBe(c1);
      expect(second.status).toBe(201);
      expect(second.headers['x-correlation-id']).toBe(c2);
      expect(second.body).toEqual(first.body);
    });

    it('R5 a replay is not a new record: exactly one stored key row per (tenant, key), whatever the number of replays', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC rows');
      for (let i = 0; i < 3; i++) await post(p, path(), { token: A(), key, body });
      const rows = keyRows(w.A.id, key);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.principal).toBe(w.A.editor.userId);
    });

    it('R6 a replay needs a live session: the same key and body with no cookie, an expired session or a signed-out session is 401 and returns nothing of the original', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC auth-gated');
      const first = await post(p, path(), { token: A(), key, body });
      expect(first.status).toBe(201);
      for (const token of [undefined, w.A.expired, w.A.signedOut]) {
        const res = await post(p, path(), { token, key, body });
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('unauthenticated');
        expect(res.headers['idempotent-replayed']).not.toBe('true');
        expect(res.text).not.toContain(first.body.id);
        expect(res.headers['location']).toBeUndefined();
      }
      expect(p.calls.createBrand).toBe(1);
    });
  });

  describe('conflict: same key, different body (409 idempotency_conflict)', () => {
    it('C1 a different body is 409 idempotency_conflict with a valid envelope; the handler does not run again', async () => {
      const key = newKey();
      const first = await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC one') });
      expect(first.status).toBe(201);
      const res = await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC two') });
      expect(res.status, res.text).toBe(409);
      const e = res.body.error;
      expect(e.code).toBe('idempotency_conflict');
      expect(e.category).toBe('conflict');
      expect(e.retryable).toBe(false); // ruling 5: a mismatch is not retryable
      expect(typeof e.message === 'string' && e.message.length > 0).toBe(true);
      expect(e.correlation_id).toBe(res.headers['x-correlation-id']);
      await expectValidEnvelope(res.body, 'C1 409');
      expect(res.headers['idempotent-replayed']).not.toBe('true');
      expect(p.calls.createBrand).toBe(1);
    });

    it('C2 a body that differs only by one extra optional field is still a different body: 409', async () => {
      const key = newKey();
      await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC same name') });
      const res = await post(p, path(), {
        token: A(),
        key,
        body: brandBody('SYNTHETIC same name', { industry: 'SYNTHETIC industry' }),
      });
      expect(res.status, res.text).toBe(409);
      expect(res.body.error.code).toBe('idempotency_conflict');
      expect(p.calls.createBrand).toBe(1);
    });

    it('C3 the 409 does not disturb the original: the original body still replays afterwards, and a different body is still 409 and never runs', async () => {
      const key = newKey();
      const original = brandBody('SYNTHETIC original');
      const first = await post(p, path(), { token: A(), key, body: original });
      expect(
        (await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC other') })).status,
      ).toBe(409);
      const again = await post(p, path(), { token: A(), key, body: original });
      expect(again.status).toBe(201);
      expect(again.body).toEqual(first.body);
      expect(again.headers['idempotent-replayed']).toBe('true');
      const other = await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC other') });
      expect(other.status).toBe(409);
      expect(p.calls.createBrand).toBe(1);
    });

    it('C4 the 409 echoes neither the key, nor either body, nor anything of the original response; it carries no Location', async () => {
      const key = newKey();
      const canaryOne = `CANARY-BODY-ONE-${newKey()}`;
      const canaryTwo = `CANARY-BODY-TWO-${newKey()}`;
      const first = await post(p, path(), { token: A(), key, body: brandBody(canaryOne) });
      expect(first.status).toBe(201);
      const res = await post(p, path(), { token: A(), key, body: brandBody(canaryTwo) });
      expect(res.status).toBe(409);
      const everything = JSON.stringify([res.body, res.headers]);
      for (const secret of [key, canaryOne, canaryTwo, first.body.id, w.A.name, w.A.editor.token])
        expect(everything, `409 must not contain ${secret.slice(0, 24)}`).not.toContain(secret);
      expect(res.headers['location']).toBeUndefined();
    });

    it('C5 the logs of a replay and of a 409 carry neither the key nor any body text', async () => {
      const key = newKey();
      const canaryOne = `CANARY-LOG-ONE-${newKey()}`;
      const canaryTwo = `CANARY-LOG-TWO-${newKey()}`;
      const { raw } = await captureLogs(async () => {
        await post(p, path(), { token: A(), key, body: brandBody(canaryOne) });
        await post(p, path(), { token: A(), key, body: brandBody(canaryOne) });
        await post(p, path(), { token: A(), key, body: brandBody(canaryTwo) });
      });
      for (const secret of [key, canaryOne, canaryTwo])
        expect(raw, `logs must not contain ${secret.slice(0, 24)}`).not.toContain(secret);
    });
  });

  describe('missing or malformed key where the contract requires one (422 validation_failed)', () => {
    const expectKey422 = async (res: request.Response, label: string) => {
      expect(res.status, `${label}: ${res.text.slice(0, 300)}`).toBe(422);
      const e = res.body.error;
      expect(e.code).toBe('validation_failed');
      expect(e.category).toBe('validation');
      expect(e.correlation_id).toBe(res.headers['x-correlation-id']);
      const fe: J[] = e.details?.field_errors ?? [];
      expect(
        fe.some((f) => f.location === 'header' && /idempotency-key/i.test(String(f.path))),
        `${label}: a header field error naming Idempotency-Key in ${JSON.stringify(fe)}`,
      ).toBe(true);
      await expectValidEnvelope(res.body, label);
    };

    it('M1 no Idempotency-Key on createBrand: 422, a header field error at the key, the handler does not run, nothing is stored', async () => {
      const before = p.calls.createBrand;
      const res = await post(p, path(), { token: A(), body: brandBody('SYNTHETIC no key') });
      await expectKey422(res, 'M1');
      expect(p.calls.createBrand).toBe(before);
    });

    it.each([
      ['createPause', (): string => '/pauses', (): object => pauseBody('SYNTHETIC reason')],
      [
        'createKnowledgeSource',
        (): string => `/brands/${w.A.ws}/knowledge-sources`,
        (): object => sourceBody('nokey'),
      ],
    ] as const)(
      'M2 no Idempotency-Key on %s: 422, handler not run',
      async (name, pathOf, bodyOf) => {
        const res = await post(p, pathOf(), { token: A(), body: bodyOf() });
        await expectKey422(res, `M2 ${name}`);
        expect(p.calls[name]).toBe(0);
      },
    );

    it.each([
      ['empty', ''],
      ['7 characters (one below the minimum)', 'Zk9-qX7'],
      ['129 characters (one above the maximum)', 'k'.repeat(129)],
      ['only spaces (empty once the header is trimmed)', '        '],
    ])('M3 a %s key is 422, is not echoed, and the handler does not run', async (_label, key) => {
      const res = await post(p, path(), { token: A(), key, body: brandBody('SYNTHETIC bad key') });
      await expectKey422(res, `M3 ${_label}`);
      if (key.trim() !== '') expect(JSON.stringify([res.body, res.headers])).not.toContain(key);
      expect(p.calls.createBrand).toBe(0);
    });

    it.each([
      ['8 characters (the minimum)', 8],
      ['128 characters (the maximum)', 128],
    ])('M4 a %s key is accepted', async (_label, length) => {
      const key = randomBytes(64).toString('hex').slice(0, length);
      const res = await post(p, path(), {
        token: A(),
        key,
        body: brandBody('SYNTHETIC boundary key'),
      });
      expect(res.status, res.text).toBe(201);
      expect(p.calls.createBrand).toBe(1);
    });

    it('M6 the 422 does not echo the body (a canary in the name) when the key is missing', async () => {
      const canary = `CANARY-422-${newKey()}`;
      const res = await post(p, path(), { token: A(), body: brandBody(canary) });
      expect(res.status).toBe(422);
      expect(JSON.stringify([res.body, res.headers])).not.toContain(canary);
    });
  });

  describe('where the contract does not declare the key', () => {
    // createBrandProfileVersion declares If-Match, not Idempotency-Key. The conventions require a key only on writes that
    // create jobs, posts or money-like records, and the middleware follows the operation's own declaration.
    const sendProfile = (extra: Record<string, string> = {}) => {
      const v = validRequest('createBrandProfileVersion');
      return request(p.url)
        .post(v.url)
        .set('Cookie', `bp_session=${A()}`)
        .set({ ...v.headers, ...extra })
        .send(v.body as object);
    };
    it('N1 an operation that declares no key needs none: no key is a 201, not a 422', async () => {
      const v = validRequest('createBrandProfileVersion');
      delete v.headers['Idempotency-Key'];
      const res = await request(p.url)
        .post(v.url)
        .set('Cookie', `bp_session=${A()}`)
        .set(v.headers)
        .send(v.body as object);
      expect(res.status, res.text).toBe(201);
      expect(p.calls.createBrandProfileVersion).toBe(1);
    });
    it('N2 (ruling 6, spec §2.5.2) a key sent to such an operation is ignored: the same key twice runs the handler twice and never replays', async () => {
      const key = newKey();
      const one = await sendProfile({ 'Idempotency-Key': key });
      const two = await sendProfile({ 'Idempotency-Key': key });
      expect(one.status, one.text).toBe(201);
      expect(two.status, two.text).toBe(201);
      expect(two.headers['idempotent-replayed']).not.toBe('true');
      expect(p.calls.createBrandProfileVersion).toBe(2);
    });
  });

  describe('a failed handler', () => {
    it('F1 a handler fault is a 500 with no key or body in it; nothing is stored, the key is released, and a retry with the same key and body runs again and succeeds (ruling 4)', async () => {
      const key = newKey();
      const body = brandBody(`CANARY-FAULT-${newKey()}`);
      p.failNext = true;
      const failed = await post(p, path(), { token: A(), key, body });
      expect(failed.status).toBe(500);
      expect(JSON.stringify([failed.body, failed.headers])).not.toContain(key);
      expect(JSON.stringify([failed.body, failed.headers])).not.toContain(body.name);
      expect(keyRows(w.A.id, key)).toHaveLength(0);
      const retry = await post(p, path(), { token: A(), key, body });
      expect(retry.status, retry.text).toBe(201);
      expect(retry.headers['idempotent-replayed']).toBeUndefined();
      expect(p.calls.createBrand).toBe(2);
    });

    it('F2 a 4xx raised BY THE HANDLER is not stored either: the key is released and a retry with the same key and body runs and is 201 (ruling 4, PR #43; BE-007 F2)', async () => {
      const key = newKey();
      const body = brandBody(`SYNTHETIC handler-4xx-${newKey()}`);
      p.rejectNext = true; // the stub handler throws a 404; the body is valid, so request validation passes first
      const rejected = await post(p, path(), { token: A(), key, body });
      expect(rejected.status).toBe(404);
      expect(
        p.calls.createBrand,
        'the handler ran: the 4xx did not come from request validation',
      ).toBe(1);
      expect(keyRows(w.A.id, key)).toHaveLength(0);
      const retry = await post(p, path(), { token: A(), key, body });
      expect(retry.status, retry.text).toBe(201);
      expect(retry.headers['idempotent-replayed']).toBeUndefined();
      expect(p.calls.createBrand).toBe(2);
    });

    it('F2b a request the contract refuses (422, before the handler) is not stored either: a validation failure with a key, then a valid request with the same key, runs and is 201 (ruling 4)', async () => {
      const key = newKey();
      const bad = await post(p, path(), { token: A(), key, body: {} });
      expect(bad.status).toBe(422);
      expect(keyRows(w.A.id, key)).toHaveLength(0);
      const good = await post(p, path(), {
        token: A(),
        key,
        body: brandBody('SYNTHETIC after 422'),
      });
      expect(good.status, good.text).toBe(201);
      expect(good.headers['idempotent-replayed']).toBeUndefined();
      expect(p.calls.createBrand).toBe(1);
    });
  });

  describe('a key is not an operation', () => {
    it("O1 the same key on a different operation is never answered with the first operation's response", async () => {
      const key = newKey();
      const brand = await post(p, path(), {
        token: A(),
        key,
        body: brandBody('SYNTHETIC cross-op'),
      });
      expect(brand.status).toBe(201);
      const pause = await post(p, '/pauses', {
        token: A(),
        key,
        body: pauseBody('SYNTHETIC reason'),
      });
      // Ruling 2: the fingerprint holds method and path, so another operation under the same key is a conflict; nothing runs.
      expect(pause.status, pause.text).toBe(409);
      expect(pause.body.error.code).toBe('idempotency_conflict');
      expect(pause.body.error.category).toBe('conflict');
      expect(pause.body.error.retryable).toBe(false);
      expect(pause.text).not.toContain(brand.body.id);
      expect(pause.headers['location']).toBeUndefined();
      expect(p.calls.createPause).toBe(0);
      expect(p.calls.createBrand).toBe(1);
    });

    it("O2 the same key and body against another workspace path is never answered with the first workspace's brand", async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC cross-path');
      const first = await post(p, brandsPath(w.A.ws), { token: A(), key, body });
      const other = await post(p, brandsPath(w.A.ws2!), { token: A(), key, body });
      // Ruling 2: same key and body on another workspace path is a different request: 409, nothing runs.
      expect(other.status, other.text).toBe(409);
      expect(other.body.error.code).toBe('idempotency_conflict');
      expect(other.body.error.retryable).toBe(false);
      expect(other.text).not.toContain(first.body.id);
      expect(other.headers['idempotent-replayed']).toBeUndefined();
      expect(p.calls.createBrand).toBe(1);
    });
  });
});
