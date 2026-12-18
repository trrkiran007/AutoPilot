// C-I3s QA part (contract tests first; risk H). Written blind, before C-I3s exists, from:
//   I3-D18 (docs/DECISIONS.md, owner 2026-12-17) + I3-W0-3 (the author of an AI-generated version is `requested_by`),
//   I3-W0-4 (a missing `requested_by` fails closed with 403) + I3-W0-5 (a fixed, non-configurable `forbidden`; the reason enum
//   is a LATER contract PR, so C-I3s must add no schema) + bp-security's PR #39 finding: today a submitter or author can call
//   `createExternalApprovalLink` for their own request and decide it, unauthenticated, at `/external-approvals/{token}:decide`.
//   (A) the contract closes that on BOTH paths: a 403 on link creation, and a statement on the decide path.
//   (B) idempotency wording: bp-architect's seven rulings (PR #43) as shipped by BE-007 (PR #44, apps/api/src/platform/
//   idempotency/): `Idempotent-Replayed` declared on every 2xx of every key-declaring operation, and the 409
//   `idempotency_conflict` text. NO NEW BEHAVIOUR: the contract describes what the code already does.
// These tests are RED on main until C-I3s lands, and they merge only with C-I3s (SPRINT-PLAYBOOK §2.1).
// DESIGN RULE (the over-bound and skip lessons of PR #37): assert required TERMS and STRUCTURE, never exact sentences; derive the
// operations from the contract (no hard-coded list of 30); nothing here skips, and nothing passes vacuously (every "for each"
// test also asserts that the set it ranges over is not empty).
// Oracle = this suite's own YAML reading. The runtime ("a submitter or author cannot approve their own version through an
// external link") is BE-016-I3's QA part, because the approvals backend does not exist yet (see the PR body).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT, REPO } from './support/repo';
import { deref, loadDoc, operationParams, operations, type J } from './support/contract';
import {
  BASELINE_SHA,
  CONTRACT_REL,
  REPLAYED,
  is2xx,
  locations,
  parseSpec,
} from './support/i3s-baseline';

const doc: J = loadDoc(CONTRACT);
const schemas: J = doc.components.schemas;
const ops = operations(doc);
const byId = (id: string): J => ops.find((o: J) => o.id === id);
const keyOps: J[] = ops.filter((o: J) =>
  operationParams(doc, o).some(
    (p: J) => p.in === 'header' && p.name.toLowerCase() === 'idempotency-key',
  ),
);
const CREATE_LINK = 'createExternalApprovalLink';
const DECIDE = 'decideExternalApproval';

const responseText = (o: J, code: string): string => {
  const r = deref(doc, o.op.responses?.[code] ?? {});
  return String(r.description ?? '');
};
const headerOf = (resp: J, name: string): J | undefined => {
  const r = deref(doc, resp);
  const k = Object.keys(r.headers ?? {}).find((h) => h.toLowerCase() === name);
  return k === undefined ? undefined : deref(doc, r.headers[k]);
};

// Round 2 (missing vs null): sentence-level reading, so a term in one sentence cannot satisfy a condition about another.
const sentences = (t: string): string[] =>
  t
    .replace(/\s+/g, ' ')
    .split(/(?<=\.)\s+(?=[A-Z`])/)
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
// Behavioural matcher: the SUBJECT (submitter / `requested_by`, or the author) is tied directly to BOTH "missing" (or
// `absent`) AND the second state (`null`, or `unknown` for the author), in either word order, subject first or last, within
// one clause (no full stop or semicolon; between a leading pair and its subject, no comma either). The word `creator` may
// not appear in the gap: a text about the link's CREATOR being missing or null must not satisfy a condition about the
// SUBMITTER.
const nullish = (subject: string, second: string): RegExp => {
  const m = '(?:missing|absent)';
  const pair = `(?:${m}\\s*(?:,|or)\\s*${second}|${second}\\s*(?:,|or)\\s*${m})`;
  const gap = (n: number): string => `(?:(?!creator)[^.;]){0,${n}}?`;
  const tight = (n: number): string => `(?:(?!creator)[^.;,]){0,${n}}?`;
  return new RegExp(
    `\\b${pair}\\b${tight(25)}\\b(?:${subject})\\b|\\b(?:${subject})\\b${gap(40)}\\b(?:${pair}|${m}${gap(30)}\\b${second}|${second}${gap(30)}\\b${m})\\b`,
    'i',
  );
};
const MISSING_OR_NULL_SUBMITTER = nullish('submitter|requested_by', 'null');
const MISSING_OR_UNKNOWN_AUTHOR = nullish('author', 'unknown');

/* ---- the matchers themselves: only correct wording may pass (planted texts) ---- */
describe('round 2: the missing/null matchers accept the behaviour in any order and reject look-alikes', () => {
  const ok = [
    'A missing or null submitter (`requested_by` absent from the request, or null) fails closed.',
    'A null or missing request submitter fails closed.',
    'If `requested_by` is absent or null the request is refused.',
    'The request submitter is missing or null, so the link is refused.',
  ];
  const bad = [
    'A link whose creator is missing or null, or whose creator is the submitter, is refused too.',
    'A link whose creator is null or unknown is refused.',
    'A null submitter (`requested_by` is null) or an unknown author fails closed with this same `403 forbidden`.',
  ];
  it.for(ok.map((t) => [t] as const))('submitter matcher accepts: %s', ([t]) => {
    expect(t).toMatch(MISSING_OR_NULL_SUBMITTER);
  });
  it.for(bad.map((t) => [t] as const))('submitter matcher rejects: %s', ([t]) => {
    expect(t).not.toMatch(MISSING_OR_NULL_SUBMITTER);
  });
  it.for(
    [
      'a missing or unknown author fails closed',
      'the author is absent or unknown',
      'an unknown or missing author',
    ].map((t) => [t] as const),
  )('author matcher accepts: %s', ([t]) => {
    expect(t).toMatch(MISSING_OR_UNKNOWN_AUTHOR);
  });
  it('author matcher rejects an unknown-only author', () => {
    expect('or an unknown author fails closed').not.toMatch(MISSING_OR_UNKNOWN_AUTHOR);
  });
});

/* ----------------------------------------- (A) createExternalApprovalLink 403 ----------------------------------------- */
describe('I3-D18 / I3-W0-3 / I3-W0-4: createExternalApprovalLink refuses the submitter and the author with 403 forbidden', () => {
  const o = byId(CREATE_LINK);
  const r403 = (): J => o.op.responses?.['403'];
  // The 403 text, plus the operation text: either place may carry a term (approveRequest puts it in both).
  const text = (): string => `${responseText(o, '403')}\n${o.op.description ?? ''}`;
  const t403 = (): string => responseText(o, '403');

  it('I3-D18: the operation is the one at POST /approvals/{approvalId}/external-links and it still declares Idempotency-Key', () => {
    expect(o, 'createExternalApprovalLink exists').toBeDefined();
    expect(o.method).toBe('post');
    expect(keyOps.map((k) => k.id)).toContain(CREATE_LINK);
  });

  it('I3-D18: createExternalApprovalLink declares a 403 response', () => {
    expect(r403(), 'responses["403"]').toBeDefined();
  });

  it('I3-D18: the 403 uses the shared error envelope (the Error schema, directly or through components/responses)', () => {
    const r = deref(doc, r403() ?? {});
    const schema = r.content?.['application/json']?.schema;
    expect(schema, 'a JSON body schema').toBeDefined();
    const isError =
      schema.$ref === '#/components/schemas/Error' ||
      JSON.stringify(deref(doc, schema)) === JSON.stringify(schemas.Error);
    expect(isError).toBe(true);
  });

  it('I3-D18: the 403 code is the existing `forbidden` (named in the 403 text; the ErrorCode enum has it and gains nothing: I3-W0-5 defers the reason enum)', () => {
    expect(t403()).toMatch(/\bforbidden\b/);
    expect(schemas.ErrorCode.enum).toContain('forbidden');
  });

  it("I3-D18: the 403 text states BOTH conditions: the caller is the request's submitter, and the caller is the author of the version being approved", () => {
    expect(t403()).toMatch(/submitter|submitted/i);
    expect(t403()).toMatch(/\bauthor\b|\bauthored\b/i);
  });

  it('I3-D18: the caller is the authenticated SESSION PRINCIPAL, never a value the client supplies', () => {
    expect(text()).toMatch(/session principal/i);
  });

  it('I3-D18: either condition alone is enough, and the rule binds every role, including tenant_owner and workspace_admin', () => {
    expect(t403()).toMatch(/either|\bor\b/i);
    expect(t403()).toMatch(/\bevery role\b|\ball roles\b|\bany role\b/i);
    expect(t403()).toMatch(/\btenant_owner\b/);
    expect(t403()).toMatch(/\bworkspace_admin\b/);
  });

  it('I3-D18 / I3-W0-5: the rule is fixed and not configurable (same style as approveRequest on main)', () => {
    expect(text()).toMatch(/\bfixed\b/i);
    expect(text()).toMatch(/not (a )?configurable|non-configurable|never configurable/i);
  });

  it('I3-W0-3 / I3-W0-4: the author of an AI-generated version is `requested_by`, and a missing `requested_by` fails closed with the same 403', () => {
    expect(t403()).toMatch(/\brequested_by\b/);
    expect(t403()).toMatch(/fail(s|ed)? closed/i);
  });

  // Round 2 (owner's external reviewer): the 403 text must separate a MISSING (absent) submitter from a NULL one.
  // The wording on 47f3ae6 is null-only, so the "missing" checks are red there and the "null" checks are green.
  it('round 2 / I3-W0-4: the 403 text says a NULL submitter (`requested_by` is null) fails closed (guard; null-only wording passes this)', () => {
    expect(t403()).toMatch(/\bnull\b/i);
  });

  it('round 2 / I3-W0-4: the 403 text says a MISSING (absent) submitter fails closed, as its own statement, not folded into "null"', () => {
    expect(t403()).toMatch(/\b(missing|absent)\b/i);
  });

  it('round 2 / I3-W0-4: the 403 text says "missing or null" about the submitter (`ApprovalRequest.requested_by`)', () => {
    expect(t403()).toMatch(MISSING_OR_NULL_SUBMITTER);
  });

  it('round 2 / I3-W0-4: the 403 text says a missing or unknown AUTHOR fails closed as well', () => {
    expect(t403()).toMatch(MISSING_OR_UNKNOWN_AUTHOR);
  });

  it('round 2 / I3-W0-4: one sentence carries fails closed + 403 + missing + null (the fail-closed rule is behavioural, not a data-shape note)', () => {
    const hit = sentences(t403()).filter((x) => /fail(s|ed)? closed/i.test(x));
    expect(hit.length, 'a sentence that says "fails closed"').toBeGreaterThan(0);
    expect(
      hit.some((x) => /\b403\b/.test(x) && /\b(missing|absent)\b/i.test(x) && /\bnull\b/i.test(x)),
      'a "fails closed" sentence naming 403, missing and null',
    ).toBe(true);
  });

  it('I3-D18: the existing documentation of createExternalApprovalLink is kept (hash-only storage, expiry, single use)', () => {
    expect(o.op.description).toMatch(/hash/i);
    expect(o.op.description).toMatch(/expire/i);
    expect(o.op.description).toMatch(/single use/i);
    expect(o.op.responses?.['201'], 'the 201 is still declared').toBeDefined();
  });
});

/* -------------------------------------- (A) the decide path states the same rule ------------------------------------- */
describe('I3-D18: the decide path states that a link made by the submitter or the author can never produce an approval', () => {
  const o = byId(DECIDE);
  // The operation description plus every response description: the statement may sit in either.
  const text = (): string =>
    [
      o.op.description ?? '',
      ...Object.keys(o.op.responses ?? {}).map((c) => responseText(o, c)),
    ].join('\n');

  it('I3-D18: decideExternalApproval is still the unauthenticated POST /external-approvals/{token}:decide (security: [])', () => {
    expect(o, 'decideExternalApproval exists').toBeDefined();
    expect(o.method).toBe('post');
    expect(o.op.security).toEqual([]);
  });

  it('I3-D18: it names a link created by the submitter and a link created by the author of the version', () => {
    expect(text()).toMatch(/submitter|submitted/i);
    expect(text()).toMatch(/\bauthor\b|\bauthored\b/i);
    expect(text()).toMatch(/\blink\b/i);
    expect(text()).toMatch(/\bcreated\b|\bissued\b/i);
  });

  it('I3-D18: it says such a link can NEVER produce an approval', () => {
    expect(text()).toMatch(/\bnever\b/i);
    expect(text()).toMatch(/\bapprov(al|e|ed)\b/i);
  });

  // Round 2: the decide path must refuse a MISSING or NULL request submitter (not only a null link creator), with the
  // EXISTING 410, request still pending, no approval event. No new response code (covered by the scope tests).
  it('round 2: a null or unknown link CREATOR is refused (guard; already worded on 47f3ae6)', () => {
    expect(text()).toMatch(/\bnull\s+or\s+unknown\b|\bunknown\s+or\s+null\b/i);
  });

  it('round 2: the decide path says a MISSING (absent) request submitter is refused', () => {
    expect(text()).toMatch(/\b(missing|absent)\b/i);
  });

  it('round 2: the decide path says a "missing or null" request submitter (`requested_by`) is refused', () => {
    expect(text()).toMatch(MISSING_OR_NULL_SUBMITTER);
  });

  it('round 2: the refusal is the existing 410 (named), for the submitter case, and no approval is produced', () => {
    const hit = sentences(text()).filter((x) => MISSING_OR_NULL_SUBMITTER.test(x));
    expect(hit.length, 'a sentence about a missing or null submitter').toBeGreaterThan(0);
    expect(
      hit.some((x) => /\brefus(ed|al|es)\b/i.test(x)),
      'that sentence says refused',
    ).toBe(true);
    expect(text()).toMatch(/\b410\b/);
  });

  it('round 2: the request stays pending and no approval event is written', () => {
    expect(text()).toMatch(/\b(stays?|remains?)\s+pending\b/i);
    expect(text()).toMatch(/\bno approval event\b/i);
  });

  it('I3-D18 / I3-W0-5: both conditions are fixed and not configurable', () => {
    expect(text()).toMatch(/\bfixed\b/i);
    expect(text()).toMatch(/not (a )?configurable|non-configurable|never configurable/i);
  });

  it('I3-D18: the statement names the creation-side refusal (403 forbidden), so the two paths read as one rule', () => {
    expect(text()).toMatch(/\b403\b/);
    expect(text()).toMatch(/\bforbidden\b/);
  });
});

/* ------------------------------------------ (B) Idempotent-Replayed header -------------------------------------------- */
describe('BE-007 ruling 7: Idempotent-Replayed is declared on every 2xx response of every operation that declares Idempotency-Key', () => {
  it('there are operations that declare Idempotency-Key (the loop below is not vacuous), each with at least one 2xx response', () => {
    expect(keyOps.length).toBeGreaterThan(0);
    for (const k of keyOps)
      expect(Object.keys(k.op.responses ?? {}).filter(is2xx).length, k.id).toBeGreaterThan(0);
  });

  it.for(keyOps.map((k) => [k.id] as const))(
    'ruling 7: every 2xx response of %s declares Idempotent-Replayed',
    ([id]) => {
      const k = byId(id);
      const codes = Object.keys(k.op.responses).filter(is2xx);
      expect(codes.length).toBeGreaterThan(0);
      const missing = codes.filter((c) => headerOf(k.op.responses[c], REPLAYED) === undefined);
      expect(missing, `${id}: 2xx responses without the header`).toEqual([]);
    },
  );

  it('ruling 7: the header is optional (absent on originals): never `required: true`', () => {
    let seen = 0;
    for (const k of keyOps)
      for (const c of Object.keys(k.op.responses).filter(is2xx)) {
        const h = headerOf(k.op.responses[c], REPLAYED);
        if (!h) continue;
        seen++;
        expect(h.required, `${k.id} ${c}`).not.toBe(true);
      }
    expect(seen, 'at least one declared header to check').toBeGreaterThan(0);
  });

  it('ruling 7: the header value is `true` (a pinned const or enum of "true"/true, or a boolean/string whose description says `true`), the same everywhere', () => {
    const shapes = new Set<string>();
    for (const k of keyOps)
      for (const c of Object.keys(k.op.responses).filter(is2xx)) {
        const h = headerOf(k.op.responses[c], REPLAYED);
        if (!h) continue;
        const s = deref(doc, h.schema ?? {});
        const pinned =
          s.const !== undefined ? [s.const] : Array.isArray(s.enum) ? s.enum : undefined;
        const types = Array.isArray(s.type) ? s.type : [s.type];
        expect(
          types.some((t: string) => t === 'string' || t === 'boolean'),
          `${k.id} ${c}: type`,
        ).toBe(true);
        if (pinned) expect(pinned.map(String), `${k.id} ${c}`).toEqual(['true']);
        else expect(String(h.description ?? ''), `${k.id} ${c}: value stated`).toMatch(/\btrue\b/);
        shapes.add(JSON.stringify([types, pinned?.map(String) ?? null]));
      }
    expect(shapes.size, 'one shape for every declaration (at least one declared)').toBe(1);
  });

  it('ruling 7: every declaration is a $ref to ONE shared components/headers entry (the contract style of Location and CorrelationId), not an inline copy per response', () => {
    // Why this is pinned: spec L-1 (unsupported-constructs.yaml) counts response-header schema LOCATIONS, so thirty inline
    // copies would be thirty new locations where one shared header is one. It is also how Location is declared on main.
    const refs = new Set<string>();
    let declared = 0;
    for (const k of keyOps)
      for (const c of Object.keys(k.op.responses).filter(is2xx)) {
        const r = deref(doc, k.op.responses[c]);
        const name = Object.keys(r.headers ?? {}).find((h) => h.toLowerCase() === REPLAYED);
        if (name === undefined) continue;
        declared++;
        const ref = r.headers[name].$ref;
        expect(typeof ref, `${k.id} ${c}: a $ref`).toBe('string');
        refs.add(String(ref));
      }
    expect(declared, 'at least one declaration').toBeGreaterThan(0);
    expect([...refs], 'one shared header').toHaveLength(1);
    expect([...refs][0]).toMatch(/^#\/components\/headers\//);
  });

  it('ruling 7: the header is declared on NO other response: no response of an operation without Idempotency-Key, no non-2xx response of any operation, and no shared response or header collection', () => {
    const offenders: string[] = [];
    for (const o of ops)
      for (const [code, r] of Object.entries<J>(o.op.responses ?? {})) {
        const isKeyOp = keyOps.includes(o);
        if (isKeyOp && is2xx(code)) continue;
        if (headerOf(r, REPLAYED) !== undefined) offenders.push(`${o.id} ${code}`);
      }
    for (const [n, r] of Object.entries<J>(doc.components.responses ?? {}))
      if (headerOf(r, REPLAYED) !== undefined) offenders.push(`components/responses/${n}`);
    expect(offenders).toEqual([]);
  });

  it('ruling 7: the 2xx shape of a key-declaring operation is otherwise unchanged (same codes, same body schema, Location kept where main declares it)', () => {
    const base = parseSpec(
      execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
        cwd: REPO,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    for (const k of keyOps) {
      const b = base.paths[k.path][k.method].responses;
      for (const c of Object.keys(b).filter(is2xx)) {
        const now = k.op.responses[c];
        expect(now, `${k.id} ${c} still declared`).toBeDefined();
        expect(JSON.stringify(deref(doc, now).content ?? null), `${k.id} ${c} body`).toBe(
          JSON.stringify(deref(base, b[c]).content ?? null),
        );
        for (const h of Object.keys(deref(base, b[c]).headers ?? {}))
          expect(headerOf(now, h.toLowerCase()), `${k.id} ${c} keeps ${h}`).toBeDefined();
      }
    }
  });
});

/* --------------------------------------- (B) the 409 idempotency_conflict text ---------------------------------------- */
describe('BE-007 rulings 2, 3, 4, 5: the 409 idempotency_conflict description states what the code does', () => {
  // Where the text may live: any 409 response of an operation that declares the key, any shared response, and the
  // Idempotency-Key parameter. ONE of them must state ALL the terms (one description, not a union across the contract), and it
  // must name the code `idempotency_conflict` so the reader knows what it is about.
  const surfaces = (): { where: string; text: string }[] => {
    const out: { where: string; text: string }[] = [
      {
        where: 'components/parameters/IdempotencyKey',
        text: String(doc.components.parameters?.IdempotencyKey?.description ?? ''),
      },
    ];
    for (const [n, r] of Object.entries<J>(doc.components.responses ?? {}))
      out.push({
        where: `components/responses/${n}`,
        text: String(deref(doc, r).description ?? ''),
      });
    for (const k of keyOps) {
      const r = k.op.responses?.['409'];
      if (r) out.push({ where: `${k.id} 409`, text: String(deref(doc, r).description ?? '') });
    }
    return out.filter((s) => /idempotency_conflict/.test(s.text));
  };
  const TERMS: [string, RegExp][] = [
    ['fingerprint', /fingerprint|same request/i],
    ['method', /\bmethod\b/i],
    ['concrete path', /\bconcrete\b/i],
    ['path', /\bpath\b/i],
    ['canonical body', /\bcanonical\b/i],
    ['body', /\bbody\b/i],
    [
      'per-user scope',
      /\bper[- ]user\b|\buser\b.{0,40}\bscop|\bscop.{0,40}\buser\b|\beach user\b|\bsame user\b/i,
    ],
    ['retryable false', /retryable[`:\s]*false/i],
    ['retryable true', /retryable[`:\s]*true/i],
    ['mismatch case', /\bdifferent\b|\bmismatch/i],
    ['in-flight case', /in[- ]flight|still running|in progress|still being processed/i],
    ['timeout', /time[sd]? ?out|\bwait/i],
    ['2xx only', /\b2xx\b/i],
    ['stored', /\bstor(ed|es?|ing)\b|\brecorded\b|\bkept\b/i],
    ['only', /\bonly\b/i],
  ];

  it('the contract has a description that names `idempotency_conflict` (the loop below is not vacuous)', () => {
    expect(surfaces().map((s) => s.where)).not.toEqual([]);
  });

  it('one description names idempotency_conflict AND states the fingerprint (method, concrete path, canonical body), the per-user scope, retryable false for a mismatch, retryable true for an in-flight timeout, and that only 2xx responses are stored', () => {
    const report = surfaces().map((s) => ({
      where: s.where,
      missing: TERMS.filter(([, re]) => !re.test(s.text)).map(([n]) => n),
    }));
    expect(report.length, 'a description naming idempotency_conflict').toBeGreaterThan(0);
    expect(
      report.some((r) => r.missing.length === 0),
      `no single description has every term; missing per description: ${JSON.stringify(report)}`,
    ).toBe(true);
  });

  it('`retryable: false` is tied to a mismatch and `retryable: true` to the in-flight timeout (each appears in the text on the matching side)', () => {
    const s = surfaces().find((x) => TERMS.every(([, re]) => re.test(x.text)));
    expect(s, 'the complete description').toBeDefined();
    const t = s!.text.replace(/\s+/g, ' ');
    // The first mention of each value sits nearer its own case than the other's: loose, order independent.
    const near = (a: RegExp, b: RegExp): boolean => {
      const ia = t.search(a);
      const ib = t.search(b);
      return ia >= 0 && ib >= 0 && Math.abs(ia - ib) < 240;
    };
    expect(near(/retryable[`:\s]*false/i, /\bdifferent\b|\bmismatch/i)).toBe(true);
    expect(
      near(
        /retryable[`:\s]*true/i,
        /in[- ]flight|still running|in progress|time[sd]? ?out|\bwait/i,
      ),
    ).toBe(true);
  });

  it('the existing 24-hour validity and the `idempotency_conflict` ErrorCode are kept; ErrorCode gains nothing', () => {
    expect(doc.components.parameters.IdempotencyKey.description).toMatch(/24 hours/);
    expect(schemas.ErrorCode.enum).toContain('idempotency_conflict');
    expect(doc.components.parameters.IdempotencyKey.required).toBe(true);
  });
});

/* ----------------------------------------- nothing else changed (scope) --------------------------------------------- */
// C-I3s's SCOPE check against the FROZEN baseline 209df60. Deliberately not permanent: the next contract PR (C-I3a, C-I3b)
// changes other locations and would turn it red; its QA part must retire it or move BASELINE_SHA forward (a stated bp-qa change).
// What C-I3s MAY change, and nothing else:
//   * any `description` string anywhere (documentation);
//   * the `Idempotent-Replayed` header on the 2xx responses of operations that declare Idempotency-Key;
//   * a 403 response on createExternalApprovalLink;
//   * new entries in components/headers and components/responses (a shared header or response), never in schemas, parameters,
//     securitySchemes, never a removed entry, never a changed non-description part of an existing entry.
// It may NOT add a response code to any other operation (for example a per-operation 409): the lint baseline would then shrink by
// more than the one entry this suite pins, so that change must come back to bp-qa first (see the PR body, question 1).
const RETIRE = `Baseline ${BASELINE_SHA}. bp-qa: rebase or retire this check (C-I3s's scope check) if the change is from a later contract PR.`;
describe('C-I3s changes only what owner rulings I3-D18, I3-W0-3/4/5 and the BE-007 idempotency rulings name', () => {
  let base: Record<string, J>;
  let now: Record<string, J>;
  beforeAll(() => {
    // The baseline is read from git history, not from a stored copy, so it cannot be edited to hide a change.
    const text = execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
      cwd: REPO,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    base = locations(parseSpec(text));
    now = locations(parseSpec(readFileSync(CONTRACT, 'utf8')));
  });
  const canon = (v: J): string =>
    JSON.stringify(v, (_k, x) =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, x[k]]),
          )
        : x,
    );
  const ADDABLE = (k: string): boolean =>
    k.startsWith('components/headers/') || k.startsWith('components/responses/');

  it('the baseline is a real commit that holds the contract (the comparison is not vacuous)', () => {
    expect(Object.keys(base).length).toBeGreaterThan(100);
    expect(Object.keys(now).length).toBeGreaterThan(100);
  });

  it('every operation, path item, parameter, security scheme, schema and tag outside the allowed changes is unchanged once descriptions and the allowed header and 403 are taken out', () => {
    const changed = Object.keys(base).filter((k) => k in now && canon(now[k]) !== canon(base[k]));
    expect(changed, RETIRE).toEqual([]);
  });

  it('nothing was removed', () => {
    expect(
      Object.keys(base).filter((k) => !(k in now)),
      RETIRE,
    ).toEqual([]);
  });

  it('nothing was added except entries of components/headers and components/responses: no new schema, parameter, path or operation (I3-W0-5: no reason-code schema in this PR)', () => {
    const added = Object.keys(now).filter((k) => !(k in base) && !ADDABLE(k));
    expect(
      added,
      `${RETIRE}\nA new schema, parameter, path or operation is outside C-I3s's scope.`,
    ).toEqual([]);
  });

  it('the set of operations that declare Idempotency-Key is the same as on the baseline', () => {
    const baseDoc = parseSpec(
      execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
        cwd: REPO,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    const ids = (d: J): string[] =>
      operations(d)
        .filter((o: J) =>
          operationParams(d, o).some(
            (p: J) => p.in === 'header' && p.name.toLowerCase() === 'idempotency-key',
          ),
        )
        .map((o: J) => o.id)
        .sort();
    expect(ids(doc), RETIRE).toEqual(ids(baseDoc));
    expect(ids(baseDoc).length).toBeGreaterThan(0);
  });

  it('no operation gained a response code except createExternalApprovalLink, and that one gained only `403`', () => {
    const baseDoc = parseSpec(
      execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
        cwd: REPO,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    const gained: string[] = [];
    for (const o of ops) {
      const before = Object.keys(baseDoc.paths[o.path][o.method].responses ?? {});
      for (const c of Object.keys(o.op.responses ?? {}))
        if (!before.includes(c)) gained.push(`${o.id} ${c}`);
    }
    expect(
      gained.filter((g) => g !== `${CREATE_LINK} 403`),
      RETIRE,
    ).toEqual([]);
  });
});
