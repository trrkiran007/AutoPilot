// Negative tests for every contracts:lint validator (AC-54, AC-60, AC-61, AC-64, AC-65, AC-67, AC-69 part 1).
// Each seeds one violation in a scratch copy and asserts that lint fails naming the validator and the pointer.
// These are the implementer's own tests; bp-qa's independent tests (QA-1) live in tests/contracts/.
import { describe, expect, it } from 'vitest';
import { esc } from '../scripts/lib/common.ts';
import { ROUND5, checks, node, reconfirm, scratch } from './helpers.ts';

const S = '#/components/schemas';
const D1 = `${S}/PostMetricsRow/properties/metrics/additionalProperties`;
const CALLBACK = '/social/oauth/callback';
const E1 = `#/paths/${esc(CALLBACK)}/get/responses`;

describe('contracts:lint on the committed contract', () => {
  it('passes with every validator run, on the committed register (L-1, L-2 approved by the owner, 2026-12-15)', () => {
    const r = scratch().lint();
    expect(r.findings).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('the committed L-1 and L-2 entries record the owner approval, and L-2 names exactly two bodies', () => {
    const reg = scratch().readYaml('unsupported-constructs.yaml');
    const locs = reg.not_validated_locations as Array<Record<string, unknown>>;
    expect(locs.map((l) => [l.id, l.class, l.approved_on, l.approved_by])).toEqual([
      ['L-1', 'response-header', '2026-12-15', 'product owner'],
      ['L-2', 'response-2xx-non-json', '2026-12-15', 'product owner'],
    ]);
    expect(locs[0]?.scope).toBeUndefined();
    expect(locs[1]?.scope).toEqual([
      { operation: 'GET /events', status: '200', media_type: 'text/event-stream' },
      { operation: 'GET /webhooks/{provider}', status: '200', media_type: 'text/plain' },
    ]);
  });
});

describe('AC-65: the four D-4 structural validators, one mutation each', () => {
  it('(a) an object node with properties but no type', () => {
    const s = scratch();
    node(s.doc, S).ZProbe = { properties: { a: { type: 'string' } } };
    s.save();
    expect(checks(s.lint())).toContain(`d4-a-properties-without-type ${S}/ZProbe`);
  });

  it('(b) additionalProperties on the D1 oneOf wrapper', () => {
    const s = scratch();
    node(s.doc, D1).additionalProperties = false;
    s.save();
    const r = s.lint();
    expect(checks(r)).toContain(`d4-b-wrapper-additional-properties ${D1}`);
    expect(r.ok).toBe(false);
  });

  it('(c1) x-bp-object-class on the D1 wrapper', () => {
    const s = scratch();
    node(s.doc, D1)['x-bp-object-class'] = 'closed';
    s.save();
    expect(checks(s.lint())).toContain(`d4-c-wrapper-class-and-agreement ${D1}`);
  });

  it('(c2) a closed object with additionalProperties true', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).additionalProperties = true;
    s.save();
    expect(checks(s.lint())).toContain(`d4-c-wrapper-class-and-agreement ${S}/PageInfo`);
  });

  it('(d) an allOf of $ref AuditEvent with a closed object branch', () => {
    const s = scratch();
    node(s.doc, S).ZAllOf = {
      allOf: [
        { $ref: `${S}/AuditEvent` },
        {
          type: 'object',
          additionalProperties: false,
          'x-bp-object-class': 'closed',
          properties: { x: { type: 'string' } },
        },
      ],
    };
    node(s.doc, `${S}/PageInfo`).properties = {
      ...(node(s.doc, `${S}/PageInfo`).properties as object),
      zref: { $ref: `${S}/ZAllOf` },
    };
    s.save();
    expect(checks(s.lint())).toContain(`d4-d-allof-closed-branch ${S}/ZAllOf`);
  });

  it('(d) AuditEventDetail restored as allOf [AuditEvent, {...}]', () => {
    const s = scratch();
    const aed = node(s.doc, `${S}/AuditEventDetail`);
    const props = aed.properties as Record<string, unknown>;
    const extra = Object.fromEntries(
      ['before', 'after', 'policy_decision', 'approval_request_id'].map((k) => [k, props[k]]),
    );
    node(s.doc, S).AuditEventDetail = {
      allOf: [
        { $ref: `${S}/AuditEvent` },
        {
          type: 'object',
          additionalProperties: false,
          'x-bp-object-class': 'closed',
          properties: extra,
        },
      ],
    };
    s.save();
    expect(checks(s.lint())).toContain(`d4-d-allof-closed-branch ${S}/AuditEventDetail`);
  });
});

describe('AC-54: every object node is classified, coverage is enforced', () => {
  it('fails when additionalProperties is removed from Job.progress (a type array node)', () => {
    const s = scratch();
    delete node(s.doc, `${S}/Job/properties/progress`).additionalProperties;
    s.save();
    expect(checks(s.lint())).toContain(`d4-object-keywords ${S}/Job/properties/progress`);
  });

  it('fails when x-bp-object-class is removed', () => {
    const s = scratch();
    delete node(s.doc, `${S}/PageInfo`)['x-bp-object-class'];
    s.save();
    expect(checks(s.lint())).toContain(`d4-object-keywords ${S}/PageInfo`);
  });

  it('finds an unclassified object under a callback and under a $ref sibling', () => {
    const s = scratch();
    const op = node(s.doc, `#/paths/${esc(CALLBACK)}/get`);
    op.callbacks = {
      onDone: {
        '{$request.query.url}': {
          post: {
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { a: { type: 'string' } } },
                },
              },
            },
            responses: { '200': { description: 'ok' } },
          },
        },
      },
    };
    node(s.doc, `${S}/Job/properties`).zsib = { $ref: `${S}/PageInfo`, items: { type: 'object' } };
    s.save();
    const c = checks(s.lint());
    expect(c).toContain(
      `d4-object-keywords #/paths/${esc(CALLBACK)}/get/callbacks/onDone/${esc('{$request.query.url}')}/post/requestBody/content/application~1json/schema`,
    );
    expect(c).toContain(`d4-object-keywords ${S}/Job/properties/zsib/items`);
  });

  it('names a misspelt keyword and an unknown operation field as untraversed', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).propertis = {};
    node(s.doc, `#/paths/${esc('/health')}/get`).requestBodys = {};
    s.save();
    const c = checks(s.lint());
    expect(c).toContain(`d4-walker-coverage ${S}/PageInfo/propertis`);
    expect(c).toContain(`d4-walker-coverage #/paths/~1health/get/requestBodys`);
  });
});

describe('AC-67: stale suppressions', () => {
  it('fails on E-3 when ValidationFailedDetails becomes referenced', () => {
    const s = scratch();
    node(s.doc, `${S}/Error/properties/error/properties`).zdetails = {
      $ref: `${S}/ValidationFailedDetails`,
    };
    s.save();
    expect(checks(s.lint())).toContain(`stale-suppression ${S}/ValidationFailedDetails`);
  });

  it('fails on E-3 when ValidationFailedDetails is deleted', () => {
    const s = scratch();
    delete node(s.doc, S).ValidationFailedDetails;
    s.save();
    expect(checks(s.lint())).toContain(`stale-suppression ${S}/ValidationFailedDetails`);
  });

  it('passes once the stale E-3 is removed from both files (and the review scope is re-confirmed)', () => {
    const s = scratch();
    node(s.doc, `${S}/Error/properties/error/properties`).zdetails = {
      $ref: `${S}/ValidationFailedDetails`,
    };
    s.save();
    const ig = s.readYaml('.redocly.lint-ignore.yaml');
    delete (ig['openapi.yaml'] as Record<string, unknown>)['no-unused-components'];
    s.writeYaml('.redocly.lint-ignore.yaml', ig);
    const ex = s.readYaml('lint-exceptions.yaml');
    ex.exceptions = (ex.exceptions as Array<{ id: string }>).filter((e) => e.id !== 'E-3');
    s.writeYaml('lint-exceptions.yaml', ex);
    // Error is referenced by oauthCallback and getHealth, so the new property is a behavioural change to both review
    // closures (owner's hold on PR #15, 2026-12-15): E-1 and E-2 fire, and nothing else does, until re-confirmed.
    expect(reconfirm(s)).toEqual(['E-1', 'E-2']);
    expect(s.lint().findings).toEqual([]);
  });

  it('fails when E-3 is widened to a second component pointer', () => {
    const s = scratch();
    const ig = s.readYaml('.redocly.lint-ignore.yaml');
    ((ig['openapi.yaml'] as Record<string, string[]>)['no-unused-components'] ?? []).push(
      `${S}/PageInfo`,
    );
    s.writeYaml('.redocly.lint-ignore.yaml', ig);
    const c = checks(s.lint());
    expect(c).toContain(`suppression-registered ${S}/PageInfo`);
    expect(c).toContain(`stale-suppression ${S}/PageInfo`);
  });

  it('applies to baseline entries too', () => {
    const s = scratch();
    node(s.doc, '#/tags/0').description = 'SYNTHETIC tag description.';
    s.save();
    expect(checks(s.lint())).toContain('stale-suppression #/tags/0/description');
  });
});

describe('AC-60: the baseline only shrinks', () => {
  const addOp = (s: ReturnType<typeof scratch>): string => {
    node(s.doc, '#/paths')['/zprobe'] = {
      get: {
        operationId: 'zProbe',
        summary: 'SYNTHETIC probe',
        tags: ['Auth'],
        responses: { '200': { description: 'ok' } },
      },
    };
    s.save();
    return `#/paths/${esc('/zprobe')}/get/responses`;
  };

  it('a new operation without a 4xx fails the gate', () => {
    const s = scratch();
    const ptr = addOp(s);
    expect(checks(s.lint())).toContain(`redocly-gate:operation-4xx-response ${ptr}`);
  });

  it('adding it to the ignore file and the baseline fails as baseline growth', () => {
    const s = scratch();
    const ptr = addOp(s);
    const ig = s.readYaml('.redocly.lint-ignore.yaml');
    ((ig['openapi.yaml'] as Record<string, string[]>)['operation-4xx-response'] ?? []).push(ptr);
    s.writeYaml('.redocly.lint-ignore.yaml', ig);
    const bl = s.readJson('lint-baseline.json');
    (bl.entries as unknown[]).push({ rule: 'operation-4xx-response', pointer: ptr });
    bl.count = (bl.entries as unknown[]).length;
    s.writeJson('lint-baseline.json', bl);
    const r = s.lint();
    expect(checks(r)).toEqual([`baseline-shrink-only ${ptr}`]);
  });

  it('fixing a tag description and removing its entry passes, with 133 entries', () => {
    const s = scratch();
    node(s.doc, '#/tags/0').description = 'SYNTHETIC tag description.';
    s.save();
    const ptr = '#/tags/0/description';
    const ig = s.readYaml('.redocly.lint-ignore.yaml');
    const rules = ig['openapi.yaml'] as Record<string, string[]>;
    rules['tag-description'] = (rules['tag-description'] ?? []).filter((p) => p !== ptr);
    s.writeYaml('.redocly.lint-ignore.yaml', ig);
    const bl = s.readJson('lint-baseline.json');
    bl.entries = (bl.entries as Array<{ pointer: string }>).filter((e) => e.pointer !== ptr);
    bl.count = (bl.entries as unknown[]).length;
    s.writeJson('lint-baseline.json', bl);
    expect(bl.count).toBe(133);
    expect(s.lint().findings).toEqual([]);
  });

  it('a wrong count fails', () => {
    const s = scratch();
    const bl = s.readJson('lint-baseline.json');
    bl.count = 135;
    s.writeJson('lint-baseline.json', bl);
    expect(checks(s.lint()).some((c) => c.startsWith('baseline-integrity '))).toBe(true);
  });
});

describe('AC-61: exceptions are approved and expire', () => {
  const editE1 = (
    s: ReturnType<typeof scratch>,
    fn: (e: Record<string, unknown>) => void,
  ): void => {
    const ex = s.readYaml('lint-exceptions.yaml');
    const e = (ex.exceptions as Array<Record<string, unknown>>).find((x) => x.id === 'E-1');
    if (!e) throw new Error('no E-1');
    fn(e);
    s.writeYaml('lint-exceptions.yaml', ex);
  };

  it('an ignore-file entry with no register row fails', () => {
    const s = scratch();
    const ex = s.readYaml('lint-exceptions.yaml');
    ex.exceptions = (ex.exceptions as Array<{ id: string }>).filter((e) => e.id !== 'E-2');
    s.writeYaml('lint-exceptions.yaml', ex);
    expect(checks(s.lint())).toContain('suppression-registered #/paths/~1health/get/responses');
  });

  for (const field of ['reason', 'approved_by', 'pr'])
    it(`an exception missing ${field} fails`, () => {
      const s = scratch();
      editE1(s, (e) => delete e[field]);
      expect(
        s
          .lint()
          .findings.some((f) => f.check === 'exception-entry' && f.message === `missing ${field}`),
      ).toBe(true);
    });

  it('an exception with neither expires_on nor review_trigger fails', () => {
    const s = scratch();
    editE1(s, (e) => {
      delete e.review_trigger;
      delete e.review_scope;
      delete e.reviewed_sha256;
    });
    expect(s.lint().findings.some((f) => f.message === 'needs expires_on or review_trigger')).toBe(
      true,
    );
  });

  it('an expires_on in the past fails; today counts as expired', () => {
    for (const exp of ['2026-12-01', '2026-12-15']) {
      const s = scratch();
      editE1(s, (e) => {
        delete e.review_trigger;
        delete e.review_scope;
        delete e.reviewed_sha256;
        e.approved_on = '2026-11-20';
        e.expires_on = exp;
      });
      expect(
        s
          .lint()
          .findings.some((f) => f.check === 'exception-entry' && f.message.startsWith('expired')),
      ).toBe(true);
    }
  });

  it('an expires_on more than 90 days after approved_on fails; 90 days passes', () => {
    const run = (exp: string): boolean => {
      const s = scratch();
      editE1(s, (e) => {
        delete e.review_trigger;
        delete e.review_scope;
        delete e.reviewed_sha256;
        e.approved_on = '2026-12-14';
        e.expires_on = exp;
      });
      return s.lint().ok;
    };
    expect(run('2027-03-15')).toBe(false); // 91 days
    expect(run('2027-03-14')).toBe(true); // 90 days
  });

  it('changing oauthCallback without re-confirming E-1 fails; re-confirming passes', () => {
    const s = scratch();
    // A behavioural change (option (a), 2026-12-15: a summary edit no longer fires the trigger).
    node(s.doc, `#/paths/${esc(CALLBACK)}/get`).operationId = 'zOauthCallbackRenamed';
    s.save();
    const r = s.lint();
    expect(checks(r)).toEqual([
      expect.stringMatching(/^exception-review-trigger .*#\/exceptions\/0$/),
    ]);
    const fp = /reviewed_sha256 to ([0-9a-f]{64})/.exec(r.findings[0]?.message ?? '')?.[1];
    editE1(s, (e) => {
      e.reviewed_sha256 = fp;
    });
    expect(s.lint().findings).toEqual([]);
  });
});

describe('AC-64: the gate runs first and cannot be bypassed', () => {
  it('(2) a second 2xx-less operation fails the gate while E-1 stays ignored', () => {
    const s = scratch();
    const paths = node(s.doc, '#/paths');
    const clone = structuredClone(paths[CALLBACK]) as Record<string, Record<string, unknown>>;
    if (clone.get) clone.get.operationId = 'oauthCallbackProbe';
    paths['/social/oauth/callback-probe'] = clone;
    s.save();
    const c = checks(s.lint());
    expect(c).toContain(
      `redocly-gate:operation-2xx-response #/paths/${esc('/social/oauth/callback-probe')}/get/responses`,
    );
    expect(c).not.toContain(`redocly-gate:operation-2xx-response ${E1}`);
  });

  it('(3) with E-1 removed from the ignore file the gate fails on oauthCallback', () => {
    const s = scratch();
    const ig = s.readYaml('.redocly.lint-ignore.yaml');
    delete (ig['openapi.yaml'] as Record<string, unknown>)['operation-2xx-response'];
    s.writeYaml('.redocly.lint-ignore.yaml', ig);
    expect(checks(s.lint())).toContain(`redocly-gate:operation-2xx-response ${E1}`);
  });

  it('(4) redocly.generate.yaml must be exactly { extends: [minimal] }', () => {
    for (const bad of [
      { extends: ['minimal'], rules: { 'operation-2xx-response': 'off' } },
      { extends: ['minimal', 'recommended'] },
      { extends: ['minimal'], plugins: ['./x.js'] },
    ]) {
      const s = scratch();
      s.writeYaml('redocly.generate.yaml', bad);
      expect(s.lint().findings.map((f) => f.check)).toContain('generate-config');
    }
  });
});

describe('AC-69 part 1: unsupported-static', () => {
  it('fails on a keyword the pipeline is not proven to validate', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo/properties`).zlist = {
      type: 'array',
      items: { type: 'string' },
      uniqueItems: true,
    };
    s.save();
    expect(checks(s.lint())).toContain(
      `unsupported-static ${S}/PageInfo/properties/zlist/uniqueItems`,
    );
  });

  it('fails on an unlisted format', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo/properties`).zip = { type: 'string', format: 'ipv4', maxLength: 15 };
    s.save();
    expect(checks(s.lint())).toContain(`unsupported-static ${S}/PageInfo/properties/zip/format`);
  });

  it('fails on a schema in a location the pipeline does not validate (non-JSON request body)', () => {
    const s = scratch();
    const op = node(s.doc, `#/paths/${esc('/health')}/get`);
    node(s.doc, `#/paths/${esc('/health')}`).post = {
      ...structuredClone(op),
      operationId: 'zPostHealth',
      requestBody: { content: { 'text/plain': { schema: { type: 'string', maxLength: 10 } } } },
    };
    s.save();
    expect(checks(s.lint())).toContain(
      'unsupported-static #/paths/~1health/post/requestBody/content/text~1plain/schema',
    );
  });

  it('passes once a reviewed register entry covers the new keyword', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo/properties`).zlist = {
      type: 'array',
      items: { type: 'string' },
      uniqueItems: true,
      maxItems: 3,
    };
    s.save();
    const reg = s.readYaml('unsupported-constructs.yaml');
    ((reg.supported as Record<string, string[]>).schema_keywords ?? []).push('uniqueItems');
    s.writeYaml('unsupported-constructs.yaml', reg);
    expect(checks(s.lint()).filter((c) => c.startsWith('unsupported-'))).toEqual([]);
  });

  it('a pending refinement covers nothing and fails', () => {
    const s = scratch();
    const reg = s.readYaml('unsupported-constructs.yaml');
    (reg.refinements as Array<Record<string, unknown>>)[0]!.approved_on = 'pending';
    s.writeYaml('unsupported-constructs.yaml', reg);
    expect(checks(s.lint())).toContain('unsupported-static refinements/R-1');
  });

  it('fails on a register entry without a reason, and on a stale location entry', () => {
    const s = scratch();
    const reg = s.readYaml('unsupported-constructs.yaml');
    const locs = reg.not_validated_locations as Array<Record<string, unknown>>;
    delete locs[0]?.reason;
    s.writeYaml('unsupported-constructs.yaml', reg);
    expect(s.lint().findings.map((f) => f.check)).toContain('unsupported-register');

    const t = scratch();
    const reg2 = t.readYaml('unsupported-constructs.yaml');
    (reg2.not_validated_locations as unknown[]).push({
      id: 'L-9',
      class: 'request-body-non-json',
      reason: 'SYNTHETIC',
      approved_by: 'SYNTHETIC',
      approved_on: '2026-12-15',
      decision: 'SYNTHETIC',
    });
    t.writeYaml('unsupported-constructs.yaml', reg2);
    expect(checks(t.lint())).toContain(
      'unsupported-static not_validated_locations/request-body-non-json',
    );
  });
});

describe('F1 (owner-authorised, 2026-12-15): operationId rules of Appendix C', () => {
  const opid = (mut: (op: Record<string, unknown>) => void, stripRules = false) => {
    const s = scratch();
    mut(node(s.doc, `#/paths/${esc('/health')}/get`));
    s.save();
    if (stripRules) {
      const cfg = s.readYaml('redocly.yaml');
      for (const r of [
        'operation-operationId',
        'operation-operationId-unique',
        'operation-operationId-url-safe',
      ])
        delete (cfg.rules as Record<string, unknown>)[r];
      s.writeYaml('redocly.yaml', cfg);
    }
    return s.lint();
  };

  it('an operation without an operationId fails as an error', () => {
    const r = opid((op) => delete op.operationId);
    expect(checks(r)).toContain(
      'redocly-gate:operation-operationId #/paths/~1health/get/operationId',
    );
    expect(r.findings.map((f) => f.check)).not.toContain('redocly-config-severity');
  });

  it('a duplicate operationId fails', () => {
    const r = opid((op) => (op.operationId = 'getJob'));
    expect(r.findings.map((f) => f.check)).toContain('redocly-gate:operation-operationId-unique');
  });

  it('a URL-unsafe operationId fails', () => {
    const r = opid((op) => (op.operationId = 'get health?'));
    expect(checks(r)).toContain(
      'redocly-gate:operation-operationId-url-safe #/paths/~1health/get/operationId',
    );
  });

  it('a rule running below error (config and gate disagree) fails, naming the rule', () => {
    const r = opid((op) => delete op.operationId, true);
    expect(checks(r)).toContain('redocly-config-severity redocly.yaml rules.operation-operationId');
  });
});

const NON_JSON_GATE = (r: ReturnType<ReturnType<typeof scratch>['lint']>): string[] =>
  r.findings.filter((f) => f.check.startsWith('unsupported-')).map((f) => `${f.check} ${f.where}`);

describe('L-1 / L-2 scope (owner ruling, 2026-12-15): the gate enforces the scope, not just the class', () => {
  const HEALTH = `#/paths/${esc('/health')}`;

  it('a third non-JSON 2xx body fails, naming that the approved entry does not list it', () => {
    const s = scratch();
    const ok = node(s.doc, `${HEALTH}/get/responses/200`);
    (ok.content as Record<string, unknown>)['text/csv'] = {
      schema: { type: 'string', maxLength: 10 },
    };
    s.save();
    const r = s.lint();
    expect(NON_JSON_GATE(r)).toEqual([
      'unsupported-static #/paths/~1health/get/responses/200/content/text~1csv/schema',
    ]);
    expect(r.findings.find((f) => f.check === 'unsupported-static')?.message).toContain(
      'this is not one of them',
    );
  });

  it('a second media type, or another 2xx status, on an approved operation fails too', () => {
    const s = scratch();
    const events = node(s.doc, `#/paths/${esc('/events')}/get/responses`);
    ((events['200'] as Record<string, unknown>).content as Record<string, unknown>)['text/plain'] =
      { schema: { type: 'string', maxLength: 10 } };
    events['206'] = {
      description: 'SYNTHETIC',
      content: { 'text/event-stream': { schema: { type: 'string', maxLength: 10 } } },
    };
    s.save();
    expect(NON_JSON_GATE(s.lint())).toEqual([
      'unsupported-static #/paths/~1events/get/responses/200/content/text~1plain/schema',
      'unsupported-static #/paths/~1events/get/responses/206/content/text~1event-stream/schema',
    ]);
  });

  it('a non-JSON request body fails, also on an L-2 operation', () => {
    const s = scratch();
    const wh = node(s.doc, `#/paths/${esc('/webhooks/{provider}')}`);
    wh.post = {
      ...structuredClone(wh.get as Record<string, unknown>),
      operationId: 'zPostWebhookPlain',
      requestBody: { content: { 'text/plain': { schema: { type: 'string', maxLength: 10 } } } },
    };
    s.save();
    expect(NON_JSON_GATE(s.lint())).toContain(
      'unsupported-static #/paths/~1webhooks~1{provider}/post/requestBody/content/text~1plain/schema',
    );
  });

  it('other unsupported classes keep failing: a non-2xx non-JSON body and a cookie parameter', () => {
    const s = scratch();
    const get = node(s.doc, `${HEALTH}/get`);
    (get.responses as Record<string, unknown>)['503'] = {
      description: 'SYNTHETIC',
      content: { 'text/plain': { schema: { type: 'string', maxLength: 10 } } },
    };
    get.parameters = [{ name: 'z', in: 'cookie', schema: { type: 'string', maxLength: 10 } }];
    s.save();
    expect(NON_JSON_GATE(s.lint())).toEqual([
      'unsupported-static #/paths/~1health/get/parameters/0/schema',
      'unsupported-static #/paths/~1health/get/responses/503/content/text~1plain/schema',
    ]);
  });

  it('L-1 does not cover request-header parameters: an unsupported keyword or format there still fails', () => {
    const s = scratch();
    node(s.doc, `${HEALTH}/get`).parameters = [
      { name: 'X-Z', in: 'header', schema: { type: 'string', format: 'ipv4', maxLength: 15 } },
      {
        name: 'X-Y',
        in: 'header',
        schema: { type: 'array', items: { type: 'string' }, uniqueItems: true },
      },
    ];
    s.save();
    expect(NON_JSON_GATE(s.lint())).toEqual([
      'unsupported-static #/paths/~1health/get/parameters/0/schema/format',
      'unsupported-static #/paths/~1health/get/parameters/1/schema/uniqueItems',
    ]);
  });

  it('a response-2xx-non-json entry without a scope, or with a malformed one, is rejected', () => {
    for (const scope of [
      undefined,
      [],
      [{ operation: 'events', status: '200', media_type: 'x' }],
    ]) {
      const s = scratch();
      const reg = s.readYaml('unsupported-constructs.yaml');
      const l2 = (reg.not_validated_locations as Array<Record<string, unknown>>)[1]!;
      if (scope === undefined) delete l2.scope;
      else l2.scope = scope;
      s.writeYaml('unsupported-constructs.yaml', reg);
      const got = checks(s.lint());
      const want =
        scope === undefined
          ? 'unsupported-constructs.yaml#/not_validated_locations/1'
          : 'unsupported-constructs.yaml#/not_validated_locations/1/scope';
      expect(
        got.some((c) => c.startsWith('unsupported-register ') && c.endsWith(want)),
        `${JSON.stringify(scope)}: ${got.join(', ')}`,
      ).toBe(true);
    }
  });

  it('a scope item that matches no schema is stale and fails', () => {
    const s = scratch();
    const reg = s.readYaml('unsupported-constructs.yaml');
    ((reg.not_validated_locations as Array<Record<string, unknown>>)[1]!.scope as unknown[]).push({
      operation: 'GET /health',
      status: '200',
      media_type: 'text/plain',
    });
    s.writeYaml('unsupported-constructs.yaml', reg);
    expect(checks(s.lint())).toEqual(['unsupported-static not_validated_locations/L-2/scope']);
  });

  it('without the approval date L-1 and L-2 cover nothing: 11 response headers and 2 bodies fail', () => {
    const s = scratch();
    const reg = s.readYaml('unsupported-constructs.yaml');
    for (const l of reg.not_validated_locations as Array<Record<string, unknown>>)
      l.approved_on = 'pending';
    s.writeYaml('unsupported-constructs.yaml', reg);
    const msgs = s.lint().findings.map((f) => f.message);
    expect(msgs.filter((m) => m.includes('(response-header)') && m.includes('L-1'))).toHaveLength(
      11,
    );
    expect(
      msgs.filter((m) => m.includes('(response-2xx-non-json)') && m.includes('L-2')),
    ).toHaveLength(2);
    expect(msgs).toHaveLength(13);
  });
});

describe('E-2 vs AC-6, option (a) (owner, 2026-12-15): review-trigger fingerprints ignore annotations only', () => {
  const HEALTH = `#/paths/${esc('/health')}/get`;
  const VFD = `${S}/ValidationFailedDetails`;
  const OK_SCHEMA = '#/responses/200/content/application~1json/schema';
  const triggers = (r: ReturnType<ReturnType<typeof scratch>['lint']>): string[] =>
    r.findings
      .filter((f) => f.check === 'exception-review-trigger')
      .map((f) => /review trigger fired for (E-\d)/.exec(f.message)?.[1] ?? f.message);

  it('description, summary, example, examples and externalDocs edits do not fire E-1, E-2 or E-3', () => {
    const s = scratch();
    const h = node(s.doc, HEALTH);
    h.description = `${String(h.description)}\nSYNTHETIC extra sentence.`;
    h.summary = 'SYNTHETIC summary';
    h.externalDocs = { url: 'https://example.invalid/docs' };
    const media = node(s.doc, `${HEALTH}/responses/200/content/application~1json`);
    delete media.example; // removing an example is documentation too
    media.examples = { a: { value: { status: 'ok' } } };
    node(
      s.doc,
      `${HEALTH}/responses/200/content/application~1json/schema/properties/status`,
    ).description = 'SYNTHETIC';
    node(s.doc, `#/paths/${esc(CALLBACK)}/get`).description = 'SYNTHETIC';
    node(s.doc, VFD).description = 'SYNTHETIC';
    node(s.doc, VFD).example = { field_errors: [] };
    s.save();
    expect(s.lint().findings).toEqual([]);
  });

  it.each([
    [
      'request: a new query parameter',
      (h: Record<string, unknown>) => {
        h.parameters = [{ name: 'z', in: 'query', schema: { type: 'string', maxLength: 5 } }];
      },
    ],
    [
      'request: a request body',
      (h: Record<string, unknown>) => {
        h.requestBody = {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                'x-bp-object-class': 'closed',
                properties: {},
              },
            },
          },
        };
      },
    ],
    [
      'response: a removed status code',
      (h: Record<string, unknown>) => {
        delete (h.responses as Record<string, unknown>).default;
      },
    ],
    [
      'response: a schema change',
      (h: Record<string, unknown>) => {
        node(h, `${OK_SCHEMA}/properties`).status = { type: 'string', const: 'degraded' };
      },
    ],
    [
      'security: authentication required',
      (h: Record<string, unknown>) => {
        h.security = [{ bearerAuth: [] }];
      },
    ],
    [
      'operational: operationId',
      (h: Record<string, unknown>) => {
        h.operationId = 'zGetHealth';
      },
    ],
    [
      'validation: a maxLength on the response property',
      (h: Record<string, unknown>) => {
        node(h, `${OK_SCHEMA}/properties/status`).maxLength = 2;
      },
    ],
    [
      'a property named `description` (a name, not an annotation)',
      (h: Record<string, unknown>) => {
        node(h, `${OK_SCHEMA}/properties`).description = { type: 'string' };
      },
    ],
  ])('E-2 fires on a behavioural change to getHealth (%s)', (_name, mutate) => {
    const s = scratch();
    mutate(node(s.doc, HEALTH));
    s.save();
    expect(triggers(s.lint())).toContain('E-2');
  });

  it('E-1 still fires on a behavioural change to oauthCallback: a new response code', () => {
    const s = scratch();
    (node(s.doc, `#/paths/${esc(CALLBACK)}/get`).responses as Record<string, unknown>)['418'] = {
      $ref: '#/components/responses/Error',
    };
    s.save();
    expect(triggers(s.lint())).toContain('E-1');
  });

  it('E-3 still fires on a behavioural change to ValidationFailedDetails: a required field and a constraint', () => {
    for (const mutate of [
      (v: Record<string, unknown>) => (v.required = []),
      (v: Record<string, unknown>) => (v.additionalProperties = true),
      (v: Record<string, unknown>) =>
        ((v.properties as Record<string, unknown>).description = { type: 'string' }),
    ]) {
      const s = scratch();
      mutate(node(s.doc, VFD));
      s.save();
      expect(triggers(s.lint())).toContain('E-3');
    }
  });
});

describe('round 4 B-1: a location is classified whatever its schema is ($ref, inline or absent)', () => {
  const OTP = `#/paths/${esc('/auth/otp/start')}/post`;
  const HEALTH = `#/paths/${esc('/health')}/get`;
  const REF = { $ref: '#/components/schemas/Error' };
  const gate = (r: ReturnType<ReturnType<typeof scratch>['lint']>): string[] =>
    r.findings.filter((f) => f.check.startsWith('unsupported-')).map((f) => f.where);

  it.each([
    ['a $ref schema', { schema: REF }, '/schema'],
    ['no schema', {}, ''],
  ])('a non-JSON request body with %s fails (request-body-non-json)', (_n, media, suffix) => {
    const s = scratch();
    const content = node(s.doc, `${OTP}/requestBody/content`);
    content['text/plain'] = media;
    s.save();
    const r = s.lint();
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual([`${OTP}/requestBody/content/text~1plain${suffix}`]);
    expect(r.findings.find((f) => f.check === 'unsupported-static')?.message).toContain(
      '(request-body-non-json)',
    );
  });

  it.each([
    ['a $ref schema', { schema: REF }, '/schema'],
    ['no schema', {}, ''],
  ])(
    'a third non-JSON 2xx body with %s fails (response-2xx-non-json, outside L-2)',
    (_n, media, suffix) => {
      const s = scratch();
      const content = node(s.doc, `${HEALTH}/responses/200/content`);
      content['text/csv'] = media;
      s.save();
      expect(gate(s.lint())).toEqual([`${HEALTH}/responses/200/content/text~1csv${suffix}`]);
    },
  );

  it('an L-2 body whose schema is replaced by a $ref stays covered; with the schema removed it fails', () => {
    const s = scratch();
    node(s.doc, `#/paths/${esc('/events')}/get/responses/200/content/text~1event-stream`).schema = {
      $ref: '#/components/schemas/Error',
    };
    s.save();
    expect(gate(s.lint())).toEqual([]);
    delete node(s.doc, `#/paths/${esc('/events')}/get/responses/200/content/text~1event-stream`)
      .schema;
    s.save();
    expect(gate(s.lint())).toEqual([
      '#/paths/~1events/get/responses/200/content/text~1event-stream',
      'not_validated_locations/L-2/scope',
    ]);
  });

  it.each([
    ['a $ref schema', { name: 'z', in: 'cookie', schema: REF }, '/schema'],
    ['no schema', { name: 'z', in: 'cookie', content: { 'text/plain': {} } }, ''],
  ])('a cookie parameter with %s fails (parameter-in-cookie)', (_n, p, suffix) => {
    const s = scratch();
    node(s.doc, HEALTH).parameters = [p];
    s.save();
    expect(gate(s.lint())).toEqual([`${HEALTH}/parameters/0${suffix}`]);
  });

  it('a cookie parameter defined in components and used by $ref fails at its definition', () => {
    const s = scratch();
    node(s.doc, '#/components/parameters').ZCookie = {
      name: 'z',
      in: 'cookie',
      schema: REF,
    };
    node(s.doc, HEALTH).parameters = [{ $ref: '#/components/parameters/ZCookie' }];
    s.save();
    expect(gate(s.lint())).toEqual(['#/components/parameters/ZCookie/schema']);
  });

  it('a query parameter with content and no schema fails (parameter-without-schema)', () => {
    const s = scratch();
    node(s.doc, HEALTH).parameters = [
      { name: 'z', in: 'query', content: { 'application/json': { schema: REF } } },
    ];
    s.save();
    expect(gate(s.lint())).toContain(`${HEALTH}/parameters/0`);
  });

  it('a JSON body or 2xx response without a schema fails', () => {
    const s = scratch();
    node(s.doc, `${OTP}/requestBody/content`)['application/json'] = {};
    node(s.doc, `${HEALTH}/responses/200/content`)['application/json'] = {};
    s.save();
    expect(gate(s.lint()).sort()).toEqual(
      [
        `${HEALTH}/responses/200/content/application~1json`,
        `${OTP}/requestBody/content/application~1json`,
      ].sort(),
    );
  });
});

describe('round 4 S-1: the response-header class is anchored to real header locations', () => {
  it('a body property path headers/…/content is a body schema, so an unsupported format there fails', () => {
    const s = scratch();
    node(
      s.doc,
      `#/paths/${esc('/health')}/get/responses/200/content/application~1json/schema/properties`,
    ).headers = {
      type: 'object',
      additionalProperties: false,
      'x-bp-object-class': 'closed',
      properties: { content: { type: 'string', format: 'ipv4', maxLength: 15 } },
    };
    s.save();
    expect(checks(s.lint())).toContain(
      'unsupported-static #/paths/~1health/get/responses/200/content/application~1json/schema/properties/headers/properties/content/format',
    );
  });
});

describe('round 4 S-2: data values stay in the review-trigger fingerprint', () => {
  const STATUS = `#/paths/${esc('/health')}/get/responses/200/content/application~1json/schema/properties/status`;
  /** Seeds `seed` into getHealth, re-confirms E-2 for it, then applies `change` and returns the triggers fired. */
  const fired = (
    seed: (st: Record<string, unknown>) => void,
    change: (st: Record<string, unknown>) => void,
  ): string[] => {
    const s = scratch();
    seed(node(s.doc, STATUS));
    s.save();
    const first = s.lint().findings.find((f) => f.check === 'exception-review-trigger');
    const fp = /reviewed_sha256 to ([0-9a-f]{64})/.exec(first?.message ?? '')?.[1];
    expect(fp, 'seeding changes getHealth, so E-2 asks for re-confirmation').toBeTruthy();
    const ex = s.readYaml('lint-exceptions.yaml');
    (ex.exceptions as Array<Record<string, unknown>>).find((x) => x.id === 'E-2')!.reviewed_sha256 =
      fp;
    s.writeYaml('lint-exceptions.yaml', ex);
    expect(
      s.lint().findings.filter((f) => f.check === 'exception-review-trigger'),
      're-confirmed',
    ).toEqual([]);
    change(node(s.doc, STATUS));
    s.save();
    return s
      .lint()
      .findings.filter((f) => f.check === 'exception-review-trigger')
      .map((f) => /fired for (E-\d)/.exec(f.message)?.[1] ?? '');
  };

  it.each([
    [
      'default',
      (st: Record<string, unknown>) => {
        st.default = { description: 'a', summary: 'a' };
        st.type = ['string', 'object'];
      },
      (st: Record<string, unknown>) => {
        (st.default as Record<string, unknown>).description = 'b';
      },
    ],
    [
      'const',
      (st: Record<string, unknown>) => {
        st.const = { description: 'a' };
      },
      (st: Record<string, unknown>) => {
        st.const = { description: 'b' };
      },
    ],
    [
      'enum',
      (st: Record<string, unknown>) => {
        st.enum = [{ summary: 'a' }];
      },
      (st: Record<string, unknown>) => {
        st.enum = [{ summary: 'b' }];
      },
    ],
    [
      'an x- extension',
      (st: Record<string, unknown>) => {
        st['x-bp-probe'] = { description: 'a', examples: [1] };
      },
      (st: Record<string, unknown>) => {
        st['x-bp-probe'] = { description: 'a', examples: [2] };
      },
    ],
  ])(
    'a description, summary or examples key inside %s is data: changing it fires E-2',
    (_k, seed, change) => {
      expect(fired(seed, change)).toEqual(['E-2']);
    },
  );

  it('a schema description beside those data values is still an annotation: changing it fires nothing', () => {
    expect(
      fired(
        (st) => {
          st.const = { description: 'a' };
        },
        (st) => {
          st.description = 'SYNTHETIC annotation';
        },
      ),
    ).toEqual([]);
  });
});

describe('round 4 S-3: redocly.yaml is checked against Appendix C statically, on a clean contract too', () => {
  const withRule = (rule: string, sev: unknown, mut?: (op: Record<string, unknown>) => void) => {
    const s = scratch();
    const cfg = s.readYaml('redocly.yaml');
    (cfg.rules as Record<string, unknown>)[rule] = sev;
    s.writeYaml('redocly.yaml', cfg);
    if (mut) {
      mut(node(s.doc, `#/paths/${esc('/health')}/get`));
      s.save();
    }
    return s.lint();
  };

  it.each(['off', 'warn'])('operation-operationId set to %s on the clean contract fails', (sev) => {
    const r = withRule('operation-operationId', sev);
    expect(r.ok).toBe(false);
    expect(r.findings).toEqual([
      expect.objectContaining({
        check: 'redocly-config-severity',
        where: 'redocly.yaml rules.operation-operationId',
        message: `is ${sev}; Appendix C requires error`,
      }),
    ]);
  });

  it('operation-operationId off with an operation missing its operationId fails (the reviewer repro)', () => {
    const r = withRule('operation-operationId', 'off', (op) => delete op.operationId);
    expect(r.ok).toBe(false);
    expect(checks(r)).toContain('redocly-config-severity redocly.yaml rules.operation-operationId');
  });

  it('a repo rule set to warn, a rule Appendix C keeps off turned on, a missing rule and an unlisted rule all fail', () => {
    const s = scratch();
    const cfg = s.readYaml('redocly.yaml');
    const rules = cfg.rules as Record<string, Record<string, unknown> | string>;
    (rules['rule/pattern-has-max-length'] as Record<string, unknown>).severity = 'warn';
    rules['tags-alphabetical'] = 'error';
    delete rules['tag-description'];
    rules['info-x-logo'] = 'error';
    s.writeYaml('redocly.yaml', cfg);
    const sev = s.lint().findings.filter((f) => f.check === 'redocly-config-severity');
    expect(sev.map((f) => `${f.where}: ${f.message}`)).toEqual(
      expect.arrayContaining([
        'redocly.yaml rules.rule/pattern-has-max-length: is warn; Appendix C requires error',
        'redocly.yaml rules.tags-alphabetical: is error; Appendix C requires off',
        'redocly.yaml rules.tag-description: is missing; Appendix C requires error',
        expect.stringMatching(/^redocly\.yaml rules\.info-x-logo: is not listed in Appendix C/),
      ]),
    );
  });

  it('Appendix C has 67 rows (64 Redocly rules and 3 repo rules), and the committed redocly.yaml matches all', async () => {
    const { appendixC, appendixCChecks, SPEC_PATH } = await import('../scripts/lib/appendix-c.ts');
    const { readFileSync } = await import('node:fs');
    expect(appendixC(readFileSync(SPEC_PATH, 'utf8')).size).toBe(67);
    expect(appendixCChecks(scratch().dir + '/redocly.yaml')).toEqual([]);
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a scratch OpenAPI document, mutated freely
type Doc = Record<string, any>;

describe('round 5: the L-1/L-2 ruling fails closed everywhere', () => {
  const run = (k: string) => {
    const s = scratch();
    ROUND5[k]!(s.doc as Doc);
    s.save();
    return s.lint();
  };
  const gate = (r: ReturnType<ReturnType<typeof scratch>['lint']>): string[] =>
    r.findings.filter((f) => f.check === 'unsupported-static').map((f) => f.where);

  it('item 1: an operation callback is rejected, and its $ref text/plain body fails as a location', () => {
    const r = run('callback');
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual(
      expect.arrayContaining([
        '#/paths/~1health/get/callbacks',
        '#/paths/~1health/get/callbacks/zcb/{$request.query.url}/post/requestBody/content/text~1plain/schema',
      ]),
    );
  });

  it('item 1: top-level webhooks are rejected', () => {
    const r = run('webhook');
    expect(r.ok).toBe(false);
    expect(gate(r)).toContain('#/webhooks');
  });

  it('item 1: components/pathItems and a path item by $ref are rejected', () => {
    const r = run('pathItem');
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual(
      expect.arrayContaining(['#/components/pathItems', '#/paths/~1zpi/$ref']),
    );
  });

  it('item 1 / NIT 1: a request body by $ref outside #/components/requestBodies is rejected', () => {
    const r = run('extensionBody');
    expect(r.ok).toBe(false);
    expect(gate(r)).toContain('#/paths/~1auth~1otp~1start/post/requestBody/$ref');
    expect(r.findings.find((f) => f.where.endsWith('requestBody/$ref'))?.message).toContain(
      '#/components/requestBodies/<name>',
    );
  });

  it('item 2: a request-header parameter cannot take its schema from #/components/headers (L-1 does not cover it)', () => {
    const r = run('headerBorrow');
    expect(r.ok).toBe(false);
    expect(gate(r)).toContain('#/paths/~1health/get/parameters/0/schema/$ref');
    expect(r.findings.find((f) => f.where.endsWith('parameters/0/schema/$ref'))?.message).toContain(
      '#/components/schemas/<name>',
    );
  });

  it('item 2 control: the same header parameter with its schema from #/components/schemas is checked there and passes', () => {
    const s = scratch();
    (s.doc as Doc).paths['/health'].get.parameters = [
      { name: 'X-H', in: 'header', schema: { $ref: '#/components/schemas/Role' } },
    ];
    s.save();
    expect(gate(s.lint())).toEqual([]);
  });

  it('a $ref to a deeper pointer inside components/schemas is rejected too', () => {
    const s = scratch();
    (s.doc as Doc).paths['/health'].get.parameters = [
      {
        name: 'z',
        in: 'query',
        schema: { $ref: '#/components/schemas/PageInfo/properties/next_cursor' },
      },
    ];
    s.save();
    expect(gate(s.lint())).toContain('#/paths/~1health/get/parameters/0/schema/$ref');
  });
});

describe('round 5 NIT 2: the Appendix C check fails closed', () => {
  const setup = async (specEdit: (t: string) => string, dropRule?: string) => {
    const { readFileSync, writeFileSync } = await import('node:fs');
    const { appendixCChecks, SPEC_PATH } = await import('../scripts/lib/appendix-c.ts');
    const s = scratch();
    const spec = `${s.dir}/SPEC.md`;
    writeFileSync(spec, specEdit(readFileSync(SPEC_PATH, 'utf8')));
    if (dropRule) {
      const cfg = s.readYaml('redocly.yaml');
      delete (cfg.rules as Record<string, unknown>)[dropRule];
      s.writeYaml('redocly.yaml', cfg);
    }
    return appendixCChecks(`${s.dir}/redocly.yaml`, spec);
  };
  const ROW = '| `tag-description` | warn | **error** |';

  it('an unreadable row whose rule is also deleted from redocly.yaml fails (the reviewer case)', async () => {
    const f = await setup(
      (t) => t.replace(ROW, '| tag-description | warn | error |'),
      'tag-description',
    );
    expect(f.map((x) => x.message)).toEqual([
      expect.stringMatching(/^the table has 67 rows but 66 could be read/),
    ]);
  });

  it('a duplicated row fails too (66 distinct rules in 67 rows)', async () => {
    const f = await setup((t) => t.replace(ROW, '| `tags-alphabetical` | off | **off** |'));
    expect(f.map((x) => x.message)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^the table has 67 rows but 66 could be read/),
      ]),
    );
  });

  it('every Appendix C rule must appear in redocly.yaml: a deleted rule fails as missing', async () => {
    const f = await setup((t) => t, 'tag-description');
    expect(f.map((x) => `${x.where}: ${x.message}`)).toEqual([
      'redocly.yaml rules.tag-description: is missing; Appendix C requires error',
    ]);
  });

  it('the committed spec and redocly.yaml pass', async () => {
    expect(await setup((t) => t)).toEqual([]);
  });
});

describe('final review area 1: a name-map entry is scanned whatever its name (x-*, default, enum, const, example)', () => {
  const EVIL = { type: 'string', not: { const: 'a' } };
  const gate = (r: ReturnType<ReturnType<typeof scratch>['lint']>): string[] =>
    r.findings.filter((f) => f.check === 'unsupported-static').map((f) => f.where);
  const run = (edit: (d: Doc) => void) => {
    const s = scratch();
    edit(s.doc as Doc);
    s.save();
    return s.lint();
  };
  const ERR = `${S}/Error`;

  it('a21: a property named x-zz whose $ref points into an x- value of Error is a misplaced $ref', () => {
    const r = run((d) => {
      d.components.schemas.Error['x-evil'] = { type: 'string', maxLength: 3 };
      d.components.schemas.Error.properties['x-zz'] = { $ref: `${ERR}/x-evil` };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual([`${ERR}/properties/x-zz/$ref`]);
    expect(r.findings.find((f) => f.where.endsWith('x-zz/$ref'))?.message).toContain(
      '#/components/schemas/<name>',
    );
  });

  it('a15: the same with an unsupported keyword inside the x- value', () => {
    const r = run((d) => {
      d.components.schemas.Error['x-evil'] = EVIL;
      d.components.schemas.Error.properties['x-zz'] = { $ref: `${ERR}/x-evil` };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual([`${ERR}/properties/x-zz/$ref`]);
  });

  it('a19c: responses.default by $ref into an x- value of a schema is a misplaced response $ref', () => {
    const r = run((d) => {
      d.components.schemas.Error['x-r'] = {
        description: 'SYNTHETIC',
        content: { 'text/csv': { schema: EVIL } },
      };
      d.paths['/events'].get.responses.default = { $ref: `${ERR}/x-r` };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual(['#/paths/~1events/get/responses/default/$ref']);
    expect(r.findings.find((f) => f.where.endsWith('default/$ref'))?.message).toContain(
      '#/components/responses/<name>',
    );
  });

  it.each(['default', 'enum', 'const', 'example', 'examples'])(
    'a property named %s holding a misplaced $ref fails',
    (name) => {
      const r = run((d) => {
        d['x-defs'] = { Evil: EVIL };
        d.components.schemas.Error.properties[name] = { $ref: '#/x-defs/Evil' };
      });
      expect(r.ok).toBe(false);
      expect(gate(r)).toContain(`${ERR}/properties/${name}/$ref`);
    },
  );

  it.each(['default', 'enum', 'const', 'example', 'x-zz'])(
    'a property named %s holding an unsupported keyword fails',
    (name) => {
      const r = run((d) => {
        d.components.schemas.Error.properties[name] = EVIL;
      });
      expect(r.ok).toBe(false);
      expect(gate(r)).toEqual([`${ERR}/properties/${name}/not`]);
    },
  );

  it('a20: a component schema named default holding a misplaced $ref fails', () => {
    const r = run((d) => {
      d.components.schemas.Error['x-evil'] = { type: 'string', maxLength: 3 };
      d.components.schemas.default = { $ref: `${ERR}/x-evil` };
      d.components.schemas.Error.properties.zz = { $ref: `${S}/default` };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual([`${S}/default/$ref`]);
  });

  it('a component named x-foo is rejected: orval 8.53.0 reads it as an extension and does not export it', () => {
    const r = run((d) => {
      d.components.schemas['x-foo'] = { type: 'string', maxLength: 3 };
      d.components.schemas.Error.properties.zz = { $ref: `${S}/x-foo` };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual([`${S}/x-foo`]);
    expect(r.findings.find((f) => f.where === `${S}/x-foo`)?.message).toContain('extension');
  });

  it('an x- key under paths or under an operation responses is rejected: the generators emit it as an entry', () => {
    const r = run((d) => {
      d.paths['x-zz'] = {
        get: {
          operationId: 'zz',
          summary: 'SYNTHETIC',
          responses: {
            '200': {
              description: 'SYNTHETIC',
              content: { 'application/json': { schema: { type: 'string', maxLength: 3 } } },
            },
          },
        },
      };
      d.paths['/events'].get.responses['x-zz'] = { $ref: '#/components/responses/Error' };
    });
    expect(r.ok).toBe(false);
    expect(gate(r)).toEqual(
      expect.arrayContaining(['#/paths/x-zz', '#/paths/~1events/get/responses/x-zz']),
    );
  });

  it('controls: genuine x- extensions and data values holding a $ref are still not scanned (a22)', () => {
    const s = scratch();
    const d = s.doc as Doc;
    d['x-defs'] = { Evil: EVIL };
    d.paths['/events'].get['x-zz'] = { $ref: '#/x-defs/Evil' };
    d.components.schemas.Error['x-zz'] = { $ref: '#/x-defs/Evil' };
    d.components.schemas.Error.properties.zz = {
      default: { $ref: '#/x-defs/Evil' },
      examples: [{ $ref: '#/x-defs/Evil' }],
    };
    s.save();
    expect(gate(s.lint())).toEqual([]);
    // The new Error property is a behavioural change to E-1's and E-2's review closures (Error is referenced by
    // both operations); the data-value refs are not followed. Those two triggers are the only findings.
    expect(reconfirm(s)).toEqual(['E-1', 'E-2']);
    const r = s.lint();
    expect(r.findings).toEqual([]);
    expect(r.ok).toBe(true);
  });
});
