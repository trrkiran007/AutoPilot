// BE-007 QA part: scoping (tenant, user), concurrency (exactly one side effect) and expiry (24 hours) of Idempotency-Key.
// NFR-IDEM-02, NFR-ISO-01 (the key space is tenant-scoped: another tenant's key must neither collide nor leak), Q-I3-1.
// RULINGS (bp-architect's engineering interpretations of the contract and schema, NOT the owner's; the owner can overrule on review):
// (1) principal = user id; (2) fingerprint = method + concrete path + canonical body, so another path or workspace is 409 idempotency_conflict;
// (3) in-flight duplicate: replay of the winner or 409 idempotency_conflict retryable:true; (4) only 2xx is stored, a 4xx/5xx releases the key;
// (5) 409 category conflict, retryable false for a mismatch; (6) operations that do not declare the key ignore it (spec §2.5.2);
// (7) Idempotent-Replayed: true on replays, absent on originals.
// Scoping and expiry come from the contract text ("valid for 24 hours") and the schema's `idempotency_keys`
// (UNIQUE (tenant_id, principal_id, key); expires_at default now() + 24 h). SYNTHETIC data.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SKIPPED, addSession, countTests, seedWorld, type World } from '../support/db';
import { expectValidEnvelope } from '../contract/support/harness';
import {
  bootProbe,
  brandBody,
  brandsPath,
  keyRows,
  newKey,
  post,
  setExpiry,
  type J,
  type Probe,
} from './support';

countTests();

describe.skipIf(SKIPPED)('BE-007 Idempotency-Key: scope, concurrency, expiry', () => {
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

  const aPath = () => brandsPath(w.A.ws);
  const bPath = () => brandsPath(w.B.ws);

  describe('per tenant (S09.1: no collision, no leak)', () => {
    it('T1 the same key and the same body in two tenants runs twice: two different brands, neither a replay', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC shared key shared body');
      const a = await post(p, aPath(), { token: w.A.editor.token, key, body });
      const b = await post(p, bPath(), { token: w.B.editor.token, key, body });
      expect(a.status, a.text).toBe(201);
      expect(b.status, b.text).toBe(201);
      expect(b.body.id).not.toBe(a.body.id);
      expect(b.body.workspace_id).toBe(w.B.ws);
      expect(b.headers['idempotent-replayed']).not.toBe('true');
      expect(b.text).not.toContain(a.body.id);
      expect(p.calls.createBrand).toBe(2);
    });

    it('T2 tenant B using a key tenant A already used, with a DIFFERENT body, gets 201, never 409 (a 409 would reveal that the key exists elsewhere)', async () => {
      const key = newKey();
      const a = await post(p, aPath(), {
        token: w.A.editor.token,
        key,
        body: brandBody('SYNTHETIC A body'),
      });
      expect(a.status).toBe(201);
      const b = await post(p, bPath(), {
        token: w.B.editor.token,
        key,
        body: brandBody('SYNTHETIC B body'),
      });
      expect(b.status, b.text).toBe(201);
      expect(b.body.name).toBe('SYNTHETIC B body');
      expect(b.text).not.toContain(a.body.id);
    });

    it('T3 each tenant then replays its own record, and a conflict in one tenant is not caused by the other tenant', async () => {
      const key = newKey();
      const aBody = brandBody('SYNTHETIC A one');
      const bBody = brandBody('SYNTHETIC B one');
      const a1 = await post(p, aPath(), { token: w.A.editor.token, key, body: aBody });
      const b1 = await post(p, bPath(), { token: w.B.editor.token, key, body: bBody });
      const a2 = await post(p, aPath(), { token: w.A.editor.token, key, body: aBody });
      const b2 = await post(p, bPath(), { token: w.B.editor.token, key, body: bBody });
      expect(a2.status).toBe(201);
      expect(b2.status).toBe(201);
      expect(a2.body).toEqual(a1.body);
      expect(b2.body).toEqual(b1.body);
      expect(a2.headers['idempotent-replayed']).toBe('true');
      expect(b2.headers['idempotent-replayed']).toBe('true');
      // B's body is "different" from A's record only if the records were shared: they are not, so this is B's own replay above.
      // A sending B's body under the key is a real conflict against A's own record.
      const crossed = await post(p, aPath(), { token: w.A.editor.token, key, body: bBody });
      expect(crossed.status).toBe(409);
      expect(crossed.body.error.code).toBe('idempotency_conflict');
      expect(crossed.text).not.toContain(b1.body.id);
      expect(p.calls.createBrand).toBe(2);
    });

    it('T4 the stored records are one row per tenant for the shared key, each with its own tenant and user, none crossing', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC rows per tenant');
      await post(p, aPath(), { token: w.A.editor.token, key, body });
      await post(p, bPath(), { token: w.B.editor.token, key, body });
      expect(keyRows(w.A.id, key).map((r) => r.principal)).toEqual([w.A.editor.userId]);
      expect(keyRows(w.B.id, key).map((r) => r.principal)).toEqual([w.B.editor.userId]);
    });

    it('T5 concurrent identical requests in two tenants with the same key both run (the key space is not global)', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC concurrent tenants');
      p.delayMs = 150;
      const [a, b] = await Promise.all([
        post(p, aPath(), { token: w.A.editor.token, key, body }),
        post(p, bPath(), { token: w.B.editor.token, key, body }),
      ]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(a.body.id).not.toBe(b.body.id);
      expect(p.calls.createBrand).toBe(2);
    });
  });

  describe('per user (idempotency_keys_uq is (tenant_id, principal_id, key))', () => {
    it("U1 two users of one tenant with the same key each get their own execution: no replay of the other's response, no 409 for a different body", async () => {
      const key = newKey();
      const editor = await post(p, aPath(), {
        token: w.A.editor.token,
        key,
        body: brandBody('SYNTHETIC editor body'),
      });
      const approver = await post(p, aPath(), {
        token: w.A.approver.token,
        key,
        body: brandBody('SYNTHETIC approver body'),
      });
      expect(editor.status, editor.text).toBe(201);
      expect(approver.status, approver.text).toBe(201);
      expect(approver.body.id).not.toBe(editor.body.id);
      expect(approver.headers['idempotent-replayed']).not.toBe('true');
      expect(p.calls.createBrand).toBe(2);
      expect(
        keyRows(w.A.id, key)
          .map((r) => r.principal)
          .sort(),
      ).toEqual([w.A.editor.userId, w.A.approver.userId].sort());
    });

    it('U2 (ruling 1: principal = user id) the key belongs to the user, not to the session: a second session of the same user replays', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC two sessions');
      const second = `SYN-A-editor-second-${newKey()}`;
      addSession(w.A.id, w.A.editor.userId, second);
      const first = await post(p, aPath(), { token: w.A.editor.token, key, body });
      const again = await post(p, aPath(), { token: second, key, body });
      expect(again.status, again.text).toBe(201);
      expect(again.body).toEqual(first.body);
      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createBrand).toBe(1);
    });
  });

  describe('concurrency: exactly one side effect', () => {
    const N = 6;

    it('X1 six concurrent identical requests run the handler once; every answer is the one 201 or a documented 409, never a second brand, never a 5xx', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC concurrent identical');
      p.delayMs = 300; // inside the handler: every duplicate arrives while the first is still executing
      const res = await Promise.all(
        Array.from({ length: N }, () => post(p, aPath(), { token: w.A.editor.token, key, body })),
      );
      expect(p.calls.createBrand).toBe(1);
      const ok = res.filter((r) => r.status === 201);
      expect(ok.length).toBeGreaterThanOrEqual(1);
      // Ruling 3 and 7: exactly one original (no replay header); every other 201 is a replay of it.
      expect(ok.filter((r) => r.headers['idempotent-replayed'] === undefined)).toHaveLength(1);
      const original = ok.find((r) => r.headers['idempotent-replayed'] === undefined)!;
      for (const r of ok) {
        expect(r.body).toEqual(original.body);
        expect(r.headers['location']).toBe(original.headers['location']);
        if (r !== original) expect(r.headers['idempotent-replayed']).toBe('true');
      }
      for (const r of res.filter((r) => r.status !== 201)) {
        // Ruling 3: a lock-timeout loser is 409 idempotency_conflict, retryable true.
        expect(r.status, r.text).toBe(409);
        expect(r.body.error.code).toBe('idempotency_conflict');
        expect(r.body.error.category).toBe('conflict');
        expect(r.body.error.retryable).toBe(true);
        await expectValidEnvelope(r.body, 'X1 in-flight duplicate');
        expect(r.text).not.toContain(key);
        expect(r.text).not.toContain(original.body.id);
      }
      expect(keyRows(w.A.id, key)).toHaveLength(1);
      // Settled: the record is complete and replays.
      const after = await post(p, aPath(), { token: w.A.editor.token, key, body });
      expect(after.status).toBe(201);
      expect(after.body).toEqual(original.body);
      expect(after.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createBrand).toBe(1);
    });

    it('X2 six concurrent requests with one key and two different bodies run the handler once; the loser body never gets a 201', async () => {
      const key = newKey();
      const one = brandBody('SYNTHETIC concurrent body one');
      const two = brandBody('SYNTHETIC concurrent body two');
      p.delayMs = 300;
      const sent = Array.from({ length: N }, (_, i) => (i % 2 === 0 ? one : two));
      const res = await Promise.all(
        sent.map((body) => post(p, aPath(), { token: w.A.editor.token, key, body })),
      );
      expect(p.calls.createBrand).toBe(1);
      const created = res.filter((r) => r.status === 201);
      expect(created.length).toBeGreaterThanOrEqual(1);
      const winnerName: string = created[0]!.body.name;
      for (const r of created) expect(r.body.name).toBe(winnerName);
      for (let i = 0; i < res.length; i++) {
        const r: J = res[i];
        if (sent[i]!.name !== winnerName) {
          expect(r.status, `the body that lost must not succeed: ${r.text}`).toBe(409);
          expect(r.body.error.code).toBe('idempotency_conflict');
        }
      }
    });

    it('X3 distinct keys do not wait for each other or collide: six concurrent requests with six keys run six times', async () => {
      p.delayMs = 100;
      const res = await Promise.all(
        Array.from({ length: N }, (_, i) =>
          post(p, aPath(), {
            token: w.A.editor.token,
            key: newKey(),
            body: brandBody(`SYNTHETIC distinct ${i}`),
          }),
        ),
      );
      expect(res.map((r) => r.status)).toEqual(Array(N).fill(201));
      expect(new Set(res.map((r) => r.body.id)).size).toBe(N);
      expect(p.calls.createBrand).toBe(N);
    });
  });

  describe('retention: a key is valid for 24 hours (components.parameters.IdempotencyKey)', () => {
    it('E1 the stored record expires about 24 hours after the request (between 23 and 25 hours)', async () => {
      const key = newKey();
      await post(p, aPath(), { token: w.A.editor.token, key, body: brandBody('SYNTHETIC ttl') });
      const rows = keyRows(w.A.id, key);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.ttlSeconds).toBeGreaterThan(23 * 3600);
      expect(rows[0]!.ttlSeconds).toBeLessThanOrEqual(25 * 3600);
    });

    it('E2 within the window the key still replays', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC still valid');
      const first = await post(p, aPath(), { token: w.A.editor.token, key, body });
      setExpiry(w.A.id, key, '1 minute');
      const again = await post(p, aPath(), { token: w.A.editor.token, key, body });
      expect(again.status).toBe(201);
      expect(again.body).toEqual(first.body);
      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createBrand).toBe(1);
    });

    it('E3 after expiry the same key and the same body is a new request: it runs again and is not a replay', async () => {
      const key = newKey();
      const body = brandBody('SYNTHETIC expired same body');
      const first = await post(p, aPath(), { token: w.A.editor.token, key, body });
      setExpiry(w.A.id, key, '-1 minute');
      const again = await post(p, aPath(), { token: w.A.editor.token, key, body });
      expect(again.status, again.text).toBe(201);
      expect(again.body.id).not.toBe(first.body.id);
      expect(again.headers['idempotent-replayed']).not.toBe('true');
      expect(p.calls.createBrand).toBe(2);
    });

    it('E4 after expiry the same key with a different body is a new request (201), not a 409; the new record then replays', async () => {
      const key = newKey();
      await post(p, aPath(), {
        token: w.A.editor.token,
        key,
        body: brandBody('SYNTHETIC before expiry'),
      });
      setExpiry(w.A.id, key, '-1 minute');
      const body = brandBody('SYNTHETIC after expiry');
      const fresh = await post(p, aPath(), { token: w.A.editor.token, key, body });
      expect(fresh.status, fresh.text).toBe(201);
      const replay = await post(p, aPath(), { token: w.A.editor.token, key, body });
      expect(replay.status).toBe(201);
      expect(replay.body).toEqual(fresh.body);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(p.calls.createBrand).toBe(2);
      expect(keyRows(w.A.id, key)).toHaveLength(1);
    });
  });
});
