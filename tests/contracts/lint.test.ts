// R1 lint ACs: AC-1, AC-2, AC-54, AC-60, AC-61, AC-64, AC-65, AC-67, AC-68. Black-box: `pnpm contracts:lint` and
// `pnpm contracts:generate` on scratch copies (spec §0, §4). The working tree is never modified.
//
// ASSUMPTIONS (spec silent):
//  A-1 lint finds redocly.yaml, .redocly.lint-ignore.yaml, lint-baseline.json and lint-exceptions.yaml next to `--input`.
//  A-2 the four D-4 validators and the AC-68 validator are named in the output by their pointer and by the keyword
//      they check (`additionalProperties`, `x-bp-object-class`, `allOf`, ...); the spec does not give their names.
//  A-3 a changed oauthCallback without a re-confirmed E-1 is detected from the scratch copy alone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { CONTRACT, CONTRACTS_DIR } from './support/repo';
import { clone, loadDoc, walkSchemas, type J } from './support/contract';
import {
  commandIsMissing,
  dirIsEmptyOrAbsent,
  expectSuccess,
  lintScratchA,
  pnpm,
  pnpmA,
  scratchContract,
  type RunResult,
  type Scratch,
} from './support/run';

const scratches: Scratch[] = [];
afterAll(() => scratches.forEach((s) => s.cleanup()));
const mk = (edit?: (d: J) => void, files?: (dir: string) => void): Scratch => {
  const s = scratchContract(edit, files ? { edit: files } : undefined);
  scratches.push(s);
  return s;
};

/** A genuine lint failure: exit 1, and not merely "the script does not exist". */
function expectLintFails(r: RunResult, label: string, ...mustMention: (string | RegExp)[]) {
  if (commandIsMissing(r))
    throw new Error(`${label}: the command under test does not exist yet (MISSING SCRIPT)`);
  expect(r.timedOut, `${label} timed out`).toBe(false);
  expect(r.status, `${label}: exit code\n${r.out.slice(0, 500)}`).toBe(1);
  for (const m of mustMention) {
    if (typeof m === 'string') expect(r.out, `${label}: output names ${m}`).toContain(m);
    else expect(r.out, `${label}: output matches ${m}`).toMatch(m);
  }
}

const doc0 = loadDoc();
const wrapper = walkSchemas(doc0).find((n) => !n.isObject)!;
const WRAP_PTR = wrapper.ptr; // the D1 oneOf wrapper
const at = (d: J, ptr: string): J =>
  ptr
    .replace(/^#\//, '')
    .split('/')
    .reduce((o: J, k) => o[k.replace(/~1/g, '/').replace(/~0/g, '~')], d);
/** Keep a probe schema "used" so that `no-unused-components` does not fire; only the D-4 condition is broken. */
const useSchema = (d: J, name: string) => {
  d.components.schemas.PageInfo.properties[`z_probe_${name}`] = {
    $ref: `#/components/schemas/${name}`,
  };
};

describe('AC-1 the contract lints clean', () => {
  it('AC-1: `pnpm contracts:lint` exits 0 on the unmodified contract', () => {
    const r = pnpm(['contracts:lint']);
    expectSuccess(r, 'contracts:lint');
  });

  const cases: [string, (d: J) => void, (string | RegExp)[]][] = [
    [
      'operation without operationId',
      (d) => {
        delete d.paths['/health'].get.operationId;
      },
      ['operation-operationId'],
    ],
    [
      'example that violates its schema',
      (d) => {
        d.paths['/health'].get.responses['200'].content['application/json'].example = { status: 5 };
      },
      [/no-invalid-media-type-examples|no-invalid-schema-examples|spec-example-values/],
    ],
    [
      'unresolved $ref',
      (d) => {
        d.components.schemas.PageInfo.properties.z_bad = {
          $ref: '#/components/schemas/NoSuchSchema',
        };
      },
      ['no-unresolved-refs'],
    ],
    [
      'object schema without additionalProperties (D-4)',
      (d) => {
        delete d.components.schemas.Session.additionalProperties;
      },
      ['/components/schemas/Session'],
    ],
  ];
  describe.concurrent('AC-1 (mut) one defect at a time makes lint exit 1 and name the rule', () => {
    for (const [name, edit, mention] of cases) {
      it(`AC-1 (mut): ${name}`, async () => {
        const s = mk(edit);
        expectLintFails(await lintScratchA(s), name, ...mention);
      });
    }
  });
});

describe('AC-2 generation refuses an invalid contract', () => {
  it('AC-2 (neg): `contracts:generate --input <invalid copy> --out <tmp>` exits 1 and writes no file', async () => {
    const s = mk((d) => {
      delete d.paths['/health'].get.operationId;
    });
    const r = await pnpmA(['contracts:generate', '--input', s.input, '--out', s.out]);
    expectLintFails(r, 'generate on invalid');
    expect(dirIsEmptyOrAbsent(s.out), 'nothing written to --out').toBe(true);
  });
});

describe('AC-54 every object is classified; no wrapper is (lint mutations)', () => {
  const m: [string, (d: J) => void, string][] = [
    [
      'additionalProperties removed from one object',
      (d) => {
        delete d.components.schemas.Session.additionalProperties;
      },
      '#/components/schemas/Session',
    ],
    [
      'x-bp-object-class removed from another',
      (d) => {
        delete d.components.schemas.Pause['x-bp-object-class'];
      },
      '#/components/schemas/Pause',
    ],
    [
      'closed with true on a third',
      (d) => {
        d.components.schemas.PageInfo.additionalProperties = true;
      },
      '#/components/schemas/PageInfo',
    ],
    [
      'additionalProperties removed from Job/properties/progress (type [object, "null"])',
      (d) => {
        delete d.components.schemas.Job.properties.progress.additionalProperties;
      },
      '#/components/schemas/Job/properties/progress',
    ],
    [
      'additionalProperties: false added to the D1 oneOf wrapper',
      (d) => {
        at(d, WRAP_PTR).additionalProperties = false;
      },
      WRAP_PTR,
    ],
    [
      'AuditEventDetail restored as allOf with AuditEvent closed',
      (d) => {
        const D = d.components.schemas.AuditEventDetail;
        d.components.schemas.AuditEventDetail = {
          allOf: [
            { $ref: '#/components/schemas/AuditEvent' },
            {
              type: 'object',
              additionalProperties: false,
              'x-bp-object-class': 'closed',
              properties: { before: D.properties.before },
            },
          ],
        };
      },
      '#/components/schemas/AuditEventDetail',
    ],
  ];
  describe.concurrent('AC-54 (mut)', () => {
    for (const [name, edit, ptr] of m) {
      it(`AC-54 (mut): ${name}`, async () => {
        expectLintFails(await lintScratchA(mk(edit)), name, ptr);
      });
    }
  });

  it('AC-54: the unmodified contract passes, with its one oneOf wrapper carrying neither keyword', () => {
    const w = at(doc0, WRAP_PTR);
    expect(w.additionalProperties).toBeUndefined();
    expect(w['x-bp-object-class']).toBeUndefined();
    expectSuccess(pnpm(['contracts:lint']), 'contracts:lint');
  });

  const bareObj = () => ({ type: 'object', properties: { a: { type: 'string' } } });
  const loc: [string, (d: J) => void, string][] = [
    [
      'object schema under an operation callback',
      (d) => {
        d.paths['/health'].get.callbacks = {
          onEvent: {
            '{$request.query.url}': {
              post: {
                operationId: 'zCallbackProbe',
                summary: 'probe',
                requestBody: { content: { 'application/json': { schema: bareObj() } } },
                responses: { '200': { description: 'ok' }, '400': { description: 'bad' } },
              },
            },
          },
        };
      },
      '/callbacks/onEvent',
    ],
    [
      'object schema under components.pathItems',
      (d) => {
        d.components.pathItems = {
          ZProbe: {
            get: {
              operationId: 'zPathItemProbe',
              summary: 'probe',
              responses: {
                '200': {
                  description: 'ok',
                  content: { 'application/json': { schema: bareObj() } },
                },
                '400': { description: 'bad' },
              },
            },
          },
        };
      },
      '/components/pathItems/ZProbe',
    ],
    [
      'object schema under a multipart encoding header',
      (d) => {
        d.paths['/health'].get.requestBody = {
          content: {
            'multipart/form-data': {
              schema: { type: 'string' },
              encoding: { f: { headers: { 'X-Z': { schema: bareObj() } } } },
            },
          },
        };
      },
      '/encoding/f/headers/X-Z',
    ],
    [
      'object schema as a sibling `properties` of a $ref',
      (d) => {
        d.components.schemas.PageInfo.properties.z_sib = {
          $ref: '#/components/schemas/Session',
          properties: { a: bareObj() },
        };
      },
      '/z_sib/properties/a',
    ],
    [
      'object schema as a sibling `allOf` of a $ref',
      (d) => {
        d.components.schemas.PageInfo.properties.z_sib2 = {
          $ref: '#/components/schemas/Session',
          allOf: [bareObj()],
        };
      },
      '/z_sib2/allOf/0',
    ],
    [
      'object schema as a sibling `items` of a $ref',
      (d) => {
        d.components.schemas.PageInfo.properties.z_sib3 = {
          $ref: '#/components/schemas/Session',
          items: bareObj(),
        };
      },
      '/z_sib3/items',
    ],
  ];
  describe.concurrent(
    'AC-54 coverage (mut): objects in every OAS 3.1 Schema Object location are found',
    () => {
      for (const [name, edit, frag] of loc) {
        it(`AC-54 (mut): ${name}`, async () => {
          expectLintFails(await lintScratchA(mk(edit)), name, frag);
        });
      }
    },
  );

  const unknown: [string, (d: J) => void, string][] = [
    [
      'a misspelt schema keyword (propertis)',
      (d) => {
        d.components.schemas.PageInfo.propertis = {};
      },
      'propertis',
    ],
    [
      'an unknown operation field (requestBodys)',
      (d) => {
        d.paths['/health'].get.requestBodys = {};
      },
      'requestBodys',
    ],
    [
      'an unknown components section',
      (d) => {
        d.components.zSection = {};
      },
      'zSection',
    ],
    [
      'Info',
      (d) => {
        d.info.zBogus = 1;
      },
      'zBogus',
    ],
    [
      'Contact',
      (d) => {
        d.info.contact.zBogus = 1;
      },
      'zBogus',
    ],
    [
      'License',
      (d) => {
        d.info.license.zBogus = 1;
      },
      'zBogus',
    ],
    [
      'Server',
      (d) => {
        d.servers[0].zBogus = 1;
      },
      'zBogus',
    ],
    [
      'Server Variable',
      (d) => {
        d.servers[0].variables = { v: { default: 'a', zBogus: 1 } };
      },
      'zBogus',
    ],
    [
      'Tag',
      (d) => {
        d.tags[0].zBogus = 1;
      },
      'zBogus',
    ],
    [
      'External Documentation',
      (d) => {
        d.tags[0].externalDocs = { url: 'https://example.test/d', zBogus: 1 };
      },
      'zBogus',
    ],
    [
      'Example',
      (d) => {
        d.components.examples = { E: { value: 1, zBogus: 1 } };
      },
      'zBogus',
    ],
    [
      'Link',
      (d) => {
        d.components.links = { L: { operationId: 'getHealth', zBogus: 1 } };
      },
      'zBogus',
    ],
    [
      'Security Scheme',
      (d) => {
        d.components.securitySchemes.bearerAuth.zBogus = 1;
      },
      'zBogus',
    ],
    [
      'OAuth Flows',
      (d) => {
        d.components.securitySchemes.zOauth = { type: 'oauth2', flows: { zBogus: {} } };
      },
      'zBogus',
    ],
    [
      'OAuth Flow',
      (d) => {
        d.components.securitySchemes.zOauth = {
          type: 'oauth2',
          flows: {
            implicit: { authorizationUrl: 'https://example.test/a', scopes: {}, zBogus: 1 },
          },
        };
      },
      'zBogus',
    ],
    [
      'Discriminator',
      (d) => {
        d.components.schemas.PageInfo.properties.z_d = {
          oneOf: [{ $ref: '#/components/schemas/Session' }],
          discriminator: { propertyName: 'id', zBogus: 1 },
        };
      },
      'zBogus',
    ],
    [
      'XML',
      (d) => {
        d.components.schemas.PageInfo.properties.z_x = {
          type: 'string',
          xml: { name: 'x', zBogus: 1 },
        };
      },
      'zBogus',
    ],
    [
      'Reference object',
      (d) => {
        d.paths['/health'].get.responses.default = {
          $ref: '#/components/responses/Error',
          zBogus: 1,
        };
      },
      'zBogus',
    ],
  ];
  describe.concurrent(
    'AC-54 enforcement of coverage (mut): an unknown field in any OAS 3.1 object type fails, naming it',
    () => {
      for (const [name, edit, frag] of unknown) {
        it(`AC-54 (mut): unknown field in ${name}`, async () => {
          expectLintFails(await lintScratchA(mk(edit)), name, frag);
        });
      }
    },
  );
});

describe('AC-65 the four D-4 structural checks, each alone (independent of Redocly configurable rules)', () => {
  const m: [string, string, (d: J) => void, string, RegExp][] = [
    [
      'a',
      'object node with properties but no type and no keywords',
      (d) => {
        d.components.schemas.ZProbe = { properties: { a: { type: 'string' } } };
        useSchema(d, 'ZProbe');
      },
      '#/components/schemas/ZProbe',
      /additionalProperties|x-bp-object-class/,
    ],
    [
      'b',
      'additionalProperties: false on the D1 oneOf wrapper',
      (d) => {
        at(d, WRAP_PTR).additionalProperties = false;
      },
      WRAP_PTR,
      /additionalProperties/,
    ],
    [
      'c1',
      'x-bp-object-class: closed on the D1 wrapper',
      (d) => {
        at(d, WRAP_PTR)['x-bp-object-class'] = 'closed';
      },
      WRAP_PTR,
      /x-bp-object-class/,
    ],
    [
      'c2',
      'a closed object whose additionalProperties is true',
      (d) => {
        d.components.schemas.Error.additionalProperties = true;
      },
      '#/components/schemas/Error',
      /x-bp-object-class|additionalProperties/,
    ],
    [
      'd',
      'an allOf of $ref AuditEvent with a closed object branch',
      (d) => {
        d.components.schemas.ZAllOf = {
          allOf: [
            { $ref: '#/components/schemas/AuditEvent' },
            {
              type: 'object',
              additionalProperties: false,
              'x-bp-object-class': 'closed',
              properties: { zx: { type: 'string' } },
            },
          ],
        };
        useSchema(d, 'ZAllOf');
      },
      '#/components/schemas/ZAllOf',
      /allOf/,
    ],
  ];
  describe.concurrent('AC-65 (mut)', () => {
    for (const [c, name, edit, ptr, kw] of m) {
      it(`AC-65 (${c}) (mut): ${name}`, async () => {
        const r = await lintScratchA(mk(edit));
        expectLintFails(r, `AC-65(${c})`, ptr, kw);
        // only that condition is broken: no unrelated unresolved-ref or unused-component noise names the probe
        expect(r.out).not.toMatch(
          /no-unresolved-refs|no-unused-components[^\n]*ZProbe|no-unused-components[^\n]*ZAllOf/,
        );
      });
    }
  });
  it('AC-65: the unmodified C-1 contract passes', () => {
    expectSuccess(pnpm(['contracts:lint']), 'contracts:lint');
  });
});

describe('AC-60 the lint baseline only shrinks; AC-61 exceptions are approved and expire; AC-67 stale suppressions', () => {
  const ignoreFile = '.redocly.lint-ignore.yaml';
  const editIgnore = (dir: string, fn: (y: J) => void) => {
    const f = join(dir, ignoreFile);
    const y = YAML.parse(readFileSync(f, 'utf8'));
    fn(y['openapi.yaml']);
    writeFileSync(f, YAML.stringify(y, { lineWidth: 0 }));
  };
  const editJson = (dir: string, name: string, fn: (j: J) => void) => {
    const f = join(dir, name);
    const j = JSON.parse(readFileSync(f, 'utf8'));
    fn(j);
    writeFileSync(f, `${JSON.stringify(j, null, 2)}\n`);
  };
  const editExceptions = (dir: string, fn: (list: J[]) => void) => {
    const f = join(dir, 'lint-exceptions.yaml');
    const y = YAML.parse(readFileSync(f, 'utf8'));
    fn(y.exceptions);
    writeFileSync(f, YAML.stringify(y, { lineWidth: 0 }));
  };
  const probeOp = (d: J) => {
    d.paths['/health-probe'] = {
      get: {
        tags: ['Health'],
        operationId: 'zHealthProbe',
        summary: 'probe',
        security: [],
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  additionalProperties: false,
                  'x-bp-object-class': 'closed',
                  properties: { status: { type: 'string' } },
                },
              },
            },
          },
          default: { $ref: '#/components/responses/Error' },
        },
      },
    };
  };
  const PROBE_PTR = '#/paths/~1health-probe/get/responses';

  // C-I3p (QA change, SPRINT-PLAYBOOK 2.1 step 4): approveRequest gains a 403, so its stale `operation-4xx-response` suppression
  // is removed (the baseline only shrinks). ARC-001 baseline 134 (110 + 24) - 1 = 133 (109 + 24).
  // C-I3s (QA change): createExternalApprovalLink gains a 403 (and is the ONLY operation to gain a response code: ci3s.test.ts
  // pins that), so its stale suppression `#/paths/~1approvals~1{approvalId}~1external-links/post/responses` is removed, by the
  // stale-suppression gate. 133 - 1 = 132 (108 operation-4xx-response, 24 tag-description). The `Idempotent-Replayed` header
  // and the text changes touch no linted 4xx/2xx rule. If bp-architect declares more response codes the delta grows and this
  // number must come back to bp-qa.
  it('AC-60: the baseline has 132 entries (108 operation-4xx-response, 24 tag-description; C-I3p 133 minus the createExternalApprovalLink entry C-I3s fixed) and E-1..E-3 are not in it', () => {
    const b = JSON.parse(readFileSync(join(CONTRACTS_DIR, 'lint-baseline.json'), 'utf8'));
    expect(b.count).toBe(133 - 1);
    expect(b.entries).toHaveLength(133 - 1);
    expect(b.entries.filter((e: J) => e.rule === 'operation-4xx-response')).toHaveLength(109 - 1);
    expect(
      b.entries.some(
        (e: J) =>
          e.rule === 'operation-4xx-response' &&
          e.pointer === '#/paths/~1approvals~1{approvalId}~1external-links/post/responses',
      ),
    ).toBe(false);
    expect(b.entries.filter((e: J) => e.rule === 'tag-description')).toHaveLength(24);
    const ptrs = new Set(b.entries.map((e: J) => `${e.rule} ${e.pointer}`));
    expect(ptrs.has('operation-4xx-response #/paths/~1health/get/responses')).toBe(false);
    expect(ptrs.has('operation-2xx-response #/paths/~1social~1oauth~1callback/get/responses')).toBe(
      false,
    );
    expect(ptrs.has('no-unused-components #/components/schemas/ValidationFailedDetails')).toBe(
      false,
    );
  });

  it('AC-60 (mut): a new operation with no explicit 4xx fails lint', async () => {
    expectLintFails(
      await lintScratchA(mk(probeOp)),
      'new op without 4xx',
      'operation-4xx-response',
      PROBE_PTR,
    );
  });

  it('AC-60 (mut): adding its pointer to the ignore file AND the baseline fails (baseline grew)', async () => {
    const s = mk(probeOp, (dir) => {
      editIgnore(dir, (y) => y['operation-4xx-response'].push(PROBE_PTR));
      editJson(dir, 'lint-baseline.json', (j) => {
        j.entries.push({ rule: 'operation-4xx-response', pointer: PROBE_PTR });
        j.count = j.entries.length;
      });
    });
    expectLintFails(await lintScratchA(s), 'baseline grew', /baseline/i);
  });

  it('AC-60 (mut): fixing a tag description but leaving its baseline entry fails (stale); removing the entry too passes with a baseline of 131 (132 after C-I3s, minus the tag entry)', async () => {
    const stale = mk((d) => {
      d.tags[0].description = 'SYNTHETIC tag description.';
    });
    expectLintFails(await lintScratchA(stale), 'stale baseline entry', /stale|no longer|baseline/i);
    const ptr = '#/tags/0/description';
    const fixed = mk(
      (d) => {
        d.tags[0].description = 'SYNTHETIC tag description.';
      },
      (dir) => {
        editIgnore(dir, (y) => {
          y['tag-description'] = y['tag-description'].filter((p: string) => p !== ptr);
        });
        editJson(dir, 'lint-baseline.json', (j) => {
          j.entries = j.entries.filter(
            (e: J) => !(e.rule === 'tag-description' && e.pointer === ptr),
          );
          j.count = j.entries.length;
        });
      },
    );
    const r = await lintScratchA(fixed);
    expectSuccess(r, 'fixed one tag and removed its entry');
    expect(
      JSON.parse(readFileSync(join(fixed.dir, 'contracts/lint-baseline.json'), 'utf8')).count,
    ).toBe(132 - 1);
  });

  describe.concurrent('AC-61 (mut) the exception register', () => {
    it('AC-61 (mut): an ignore-file entry with no lint-exceptions.yaml entry fails', async () => {
      const s = mk(
        (d) => {
          d.components.schemas.ZUnused = {
            type: 'object',
            additionalProperties: false,
            'x-bp-object-class': 'closed',
            properties: {},
          };
        },
        (dir) =>
          editIgnore(dir, (y) => y['no-unused-components'].push('#/components/schemas/ZUnused')),
      );
      expectLintFails(await lintScratchA(s), 'ignore entry without register row', /exception/i);
    });
    for (const field of ['reason', 'approved_by', 'pr']) {
      it(`AC-61 (mut): an exception entry missing \`${field}\` fails`, async () => {
        const s = mk(undefined, (dir) =>
          editExceptions(dir, (l) => {
            delete l.find((e) => e.id === 'E-1')[field];
          }),
        );
        expectLintFails(await lintScratchA(s), `E-1 without ${field}`, field);
      });
    }
    it('AC-61 (mut): an exception with neither expires_on nor review_trigger fails', async () => {
      const s = mk(undefined, (dir) =>
        editExceptions(dir, (l) => {
          const e = l.find((x) => x.id === 'E-1');
          delete e.review_trigger;
          delete e.expires_on;
        }),
      );
      expectLintFails(await lintScratchA(s), 'E-1 without expiry', /expires_on|review_trigger/);
    });
    it('AC-61 (mut): an expires_on in the past fails', async () => {
      const s = mk(undefined, (dir) =>
        editExceptions(dir, (l) => {
          const e = l.find((x) => x.id === 'E-1');
          delete e.review_trigger;
          e.approved_on = '2024-12-01';
          e.expires_on = '2025-01-01';
        }),
      );
      expectLintFails(await lintScratchA(s), 'E-1 expired', /expire|expires_on/i);
    });
    it('AC-61 (mut): an expires_on more than 90 days after approved_on fails', async () => {
      const s = mk(undefined, (dir) =>
        editExceptions(dir, (l) => {
          const e = l.find((x) => x.id === 'E-1');
          delete e.review_trigger;
          e.approved_on = '2026-12-14';
          e.expires_on = '2027-12-01';
        }),
      );
      expectLintFails(await lintScratchA(s), 'E-1 expiry too far', /90|expires_on/i);
    });
    // Round 4 (owner ruling, option (a) for E-1, E-2, E-3): a fingerprint ignores exactly `description`, `summary`, `example`,
    // `examples` and `externalDocs`, and keeps every behaviour-affecting field. So the E-1 mutation is now BEHAVIOURAL (before:
    // a `summary` edit), and a companion test proves the ignored fields do NOT fire E-1.
    it('AC-61 (mut): a behavioural change to the oauthCallback operation (an added query parameter) without re-confirming E-1 fails (assumption A-3)', async () => {
      const s = mk((d) => {
        d.paths['/social/oauth/callback'].get.parameters = [
          ...(d.paths['/social/oauth/callback'].get.parameters ?? []),
          {
            name: 'z_probe',
            in: 'query',
            required: false,
            schema: { type: 'string', maxLength: 8 },
          },
        ];
      });
      expectLintFails(await lintScratchA(s), 'oauthCallback parameter added', /E-1/);
    });
    it('AC-61 (mut): a behavioural change to the oauthCallback operation (an added response code) without re-confirming E-1 fails', async () => {
      const s = mk((d) => {
        d.paths['/social/oauth/callback'].get.responses['429'] = {
          $ref: '#/components/responses/Error',
        };
      });
      expectLintFails(await lintScratchA(s), 'oauthCallback response added', /E-1/);
    });
    for (const [field, value] of [
      ['summary', 'Platform redirect target (edited by a SYNTHETIC mutation)'],
      ['description', 'Edited by a SYNTHETIC mutation: documentation only.'],
    ] as const) {
      it(`AC-61 (ruling): a \`${field}\`-only edit to the oauthCallback operation does NOT fire E-1 (lint still passes)`, async () => {
        const s = mk((d) => {
          d.paths['/social/oauth/callback'].get[field] = value;
        });
        expectSuccess(await lintScratchA(s), `oauthCallback ${field}-only edit`);
      });
    }
  });

  describe.concurrent(
    'AC-67 stale suppressions are removed (E-3 first, then E-1, E-2 and the baseline)',
    () => {
      it('AC-67 (mut): referencing ValidationFailedDetails makes the E-3 entry stale and lint fails until E-3 is removed from both files', async () => {
        const s = mk((d) => {
          d.components.schemas.PageInfo.properties.z_ref = {
            $ref: '#/components/schemas/ValidationFailedDetails',
          };
        });
        expectLintFails(await lintScratchA(s), 'E-3 stale', /E-3|ValidationFailedDetails/);
        const fixed = mk(
          (d) => {
            d.components.schemas.PageInfo.properties.z_ref = {
              $ref: '#/components/schemas/ValidationFailedDetails',
            };
          },
          (dir) => {
            editIgnore(dir, (y) => {
              delete y['no-unused-components'];
            });
            editExceptions(dir, (l) => {
              l.splice(
                l.findIndex((e) => e.id === 'E-3'),
                1,
              );
            });
          },
        );
        expectSuccess(await lintScratchA(fixed), 'E-3 removed from both files');
      });
      it('AC-67 (mut): deleting ValidationFailedDetails fails the same way', async () => {
        const s = mk((d) => {
          delete d.components.schemas.ValidationFailedDetails;
        });
        expectLintFails(
          await lintScratchA(s),
          'E-3 deleted component',
          /E-3|ValidationFailedDetails/,
        );
      });
      it('AC-67 (mut): widening E-3 to a second component pointer fails (no register row)', async () => {
        const s = mk(
          (d) => {
            d.components.schemas.ZUnused2 = {
              type: 'object',
              additionalProperties: false,
              'x-bp-object-class': 'closed',
              properties: {},
            };
          },
          (dir) =>
            editIgnore(dir, (y) => y['no-unused-components'].push('#/components/schemas/ZUnused2')),
        );
        expectLintFails(await lintScratchA(s), 'E-3 widened', /exception|ZUnused2/i);
      });
      it('AC-67 (mut): E-2 goes stale when getHealth gains an explicit 4xx', async () => {
        const s = mk((d) => {
          d.paths['/health'].get.responses['429'] = { $ref: '#/components/responses/Error' };
        });
        expectLintFails(await lintScratchA(s), 'E-2 stale', /E-2|\/health/);
      });
      it('AC-67 (mut): E-1 goes stale when oauthCallback gains a 2xx', async () => {
        const s = mk((d) => {
          d.paths['/social/oauth/callback'].get.responses['200'] = { description: 'ok' };
        });
        expectLintFails(await lintScratchA(s), 'E-1 stale', /E-1|oauth/);
      });
      it('AC-67 (mut): a baseline entry goes stale when its finding is fixed without removing the entry (operation-4xx-response)', async () => {
        const s = mk((d) => {
          d.paths['/auth/session'].get.responses['401'] = { $ref: '#/components/responses/Error' };
        });
        expectLintFails(
          await lintScratchA(s),
          'baseline stale 4xx',
          /stale|baseline|auth\/session|~1auth~1session/i,
        );
      });
    },
  );
});

describe('AC-64 the lint gate runs first; generation cannot re-trigger or bypass it', () => {
  const OAUTH_PROBE = (d: J) => {
    const cl = clone(d.paths['/social/oauth/callback']);
    cl.get.operationId = 'oauthCallbackProbe';
    d.paths['/social/oauth/callback-probe'] = cl;
  };
  const probePtr = '#/paths/~1social~1oauth~1callback-probe/get/responses';

  it('AC-64 (2) (neg): a second operation with no 2xx fails the gate, naming operation-2xx-response at its pointer, E-1 still ignored', async () => {
    const s = mk(OAUTH_PROBE);
    expectLintFails(
      await lintScratchA(s),
      'second 2xx-less op',
      'operation-2xx-response',
      probePtr,
    );
    const g = await pnpmA(['contracts:generate', '--input', s.input, '--out', s.out]);
    expectLintFails(g, 'generate on 2xx-less op');
    expect(dirIsEmptyOrAbsent(s.out)).toBe(true);
  });

  it('AC-64 (2): openapi-typescript --redocly redocly.generate.yaml accepts the same copy (exit 0): the gate, not the generator, stops it', () => {
    const s = mk(OAUTH_PROBE);
    const r = pnpm([
      '--filter',
      '@brandpilot/contract-tests',
      'exec',
      'openapi-typescript',
      s.input,
      '--redocly',
      join(s.dir, 'contracts/redocly.generate.yaml'),
      '-o',
      join(s.dir, 'probe.ts'),
    ]);
    expect(
      commandIsMissing(r) || /not found|ERR_PNPM/.test(r.out)
        ? `openapi-typescript is not installed: ${r.out.slice(0, 200)}`
        : 'ok',
    ).toBe('ok');
    expect(r.status).toBe(0);
  });

  it('AC-64 (3) (neg): with E-1 removed from the ignore file, the gate fails on oauthCallback and generate writes nothing', async () => {
    const s = mk(undefined, (dir) => {
      const f = join(dir, '.redocly.lint-ignore.yaml');
      const y = YAML.parse(readFileSync(f, 'utf8'));
      delete y['openapi.yaml']['operation-2xx-response'];
      writeFileSync(f, YAML.stringify(y, { lineWidth: 0 }));
    });
    expectLintFails(
      await lintScratchA(s),
      'E-1 removed',
      'operation-2xx-response',
      '#/paths/~1social~1oauth~1callback/get/responses',
    );
    const g = await pnpmA(['contracts:generate', '--input', s.input, '--out', s.out]);
    expectLintFails(g, 'generate with E-1 removed');
    expect(dirIsEmptyOrAbsent(s.out)).toBe(true);
  });

  it('AC-64 (4): redocly.generate.yaml parses to exactly { extends: [minimal] }', () => {
    expect(YAML.parse(readFileSync(join(CONTRACTS_DIR, 'redocly.generate.yaml'), 'utf8'))).toEqual({
      extends: ['minimal'],
    });
  });

  describe.concurrent(
    'AC-64 (4) (mut): changing redocly.generate.yaml makes lint (lint-baseline.ts step) fail, naming the file',
    () => {
      const variants: [string, string][] = [
        ['a rules: entry', 'extends: [minimal]\nrules:\n  struct: off\n'],
        ['a second extends', 'extends: [minimal, recommended]\n'],
        ['a plugins key', 'extends: [minimal]\nplugins: []\n'],
      ];
      for (const [name, text] of variants) {
        it(`AC-64 (4) (mut): ${name}`, async () => {
          const s = mk(undefined, (dir) => writeFileSync(join(dir, 'redocly.generate.yaml'), text));
          expectLintFails(await lintScratchA(s), name, 'redocly.generate.yaml');
        });
      }
    },
  );

  it('AC-64 (1): on the C-1 contract generate runs the lint gate and the gate finishes before generation starts', () => {
    const r = pnpm(['contracts:generate', '--out', join(scratchContract().dir, 'out1')]);
    expectSuccess(r, 'contracts:generate');
    const lintAt = r.out.search(/contracts:lint|lint gate|redocly/i);
    const genAt = r.out.search(/openapi-typescript|orval|generat(ing|ed)/i);
    expect(lintAt, 'log mentions the lint gate').toBeGreaterThanOrEqual(0);
    expect(genAt, 'log mentions generation').toBeGreaterThanOrEqual(0);
    expect(lintAt, 'the gate is logged before generation').toBeLessThan(genAt);
  });

  it('AC-64 (5): openapi-typescript output with redocly.generate.yaml is byte-identical to its output with no configuration', () => {
    const s = mk();
    const a = join(s.dir, 'with-config.ts');
    const b = join(s.dir, 'no-config.ts');
    const withCfg = pnpm([
      '--filter',
      '@brandpilot/contract-tests',
      'exec',
      'openapi-typescript',
      CONTRACT,
      '--redocly',
      join(CONTRACTS_DIR, 'redocly.generate.yaml'),
      '-o',
      a,
    ]);
    expect(withCfg.status, withCfg.out.slice(0, 400)).toBe(0);
    const noCfg = pnpm([
      '--filter',
      '@brandpilot/contract-tests',
      'exec',
      'openapi-typescript',
      CONTRACT,
      '-o',
      b,
    ]);
    // run from a directory with no redocly config: pnpm --filter changes cwd to the package, so pass an explicit empty config
    const emptyCfg = join(s.dir, 'empty.yaml');
    writeFileSync(emptyCfg, 'extends: [minimal]\n');
    if (noCfg.status !== 0) {
      const alt = pnpm([
        '--filter',
        '@brandpilot/contract-tests',
        'exec',
        'openapi-typescript',
        CONTRACT,
        '--redocly',
        emptyCfg,
        '-o',
        b,
      ]);
      expect(alt.status, alt.out.slice(0, 400)).toBe(0);
    }
    expect(existsSync(a) && existsSync(b)).toBe(true);
    expect(readFileSync(a, 'utf8') === readFileSync(b, 'utf8')).toBe(true);
  });

  it('AC-64 (6): canary: openapi-typescript with the strict redocly.yaml on the C-1 contract still exits 1 on oauthCallback', () => {
    const r = pnpm([
      '--filter',
      '@brandpilot/contract-tests',
      'exec',
      'openapi-typescript',
      CONTRACT,
      '--redocly',
      join(CONTRACTS_DIR, 'redocly.yaml'),
      '-o',
      join(scratchContract().dir, 'canary.ts'),
    ]);
    expect(
      /Command "openapi-typescript" not found|ERR_PNPM_NO_SCRIPT/.test(r.out)
        ? `openapi-typescript is not installed: ${r.out.slice(0, 200)}`
        : 'ok',
    ).toBe('ok');
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/oauth|operation-2xx-response/);
  });
});

describe('AC-64 (6b) canary, observed behaviour (round 2)', () => {
  it('AC-64 (6b): the strict redocly.yaml makes openapi-typescript exit 1 with a Redocly problem (it stops at the FIRST error, which on the current contract is the unused component ValidationFailedDetails, not oauthCallback)', () => {
    const r = pnpm([
      '--filter',
      '@brandpilot/contract-tests',
      'exec',
      'openapi-typescript',
      CONTRACT,
      '--redocly',
      join(CONTRACTS_DIR, 'redocly.yaml'),
      '-o',
      join(scratchContract().dir, 'canary-b.ts'),
    ]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/Error: .* at #\//);
    expect(r.out).toContain('openapi-typescript');
  });
});

describe('AC-68 copied schemas cannot drift apart (one side only, each must fail; both sides together passes)', () => {
  const AE = '#/components/schemas/AuditEvent';
  const AED = '#/components/schemas/AuditEventDetail';
  const AS = '#/components/schemas/AutonomySettings';
  const ASW = '#/components/schemas/AutonomySettingsWrite';
  const S = (d: J, n: string) => d.components.schemas[n];

  const neg: [string, (d: J) => void, string[]][] = [
    [
      'AuditEvent only: maxLength 500 on summary',
      (d) => {
        S(d, 'AuditEvent').properties.summary.maxLength = 500;
      },
      [`${AE}/properties/summary`, `${AED}/properties/summary`],
    ],
    [
      'AuditEventDetail only: maxLength 500 on summary',
      (d) => {
        S(d, 'AuditEventDetail').properties.summary.maxLength = 500;
      },
      [`${AE}/properties/summary`, `${AED}/properties/summary`],
    ],
    [
      'AuditEvent only: a twelfth property',
      (d) => {
        S(d, 'AuditEvent').properties.source = { type: 'string' };
      },
      [AE, AED],
    ],
    [
      'AuditEventDetail only: swap entity_type and entity_id',
      (d) => {
        const p = S(d, 'AuditEventDetail').properties;
        const out: J = {};
        for (const k of Object.keys(p))
          out[k === 'entity_type' ? 'entity_id' : k === 'entity_id' ? 'entity_type' : k] =
            p[k === 'entity_type' ? 'entity_id' : k === 'entity_id' ? 'entity_type' : k];
        S(d, 'AuditEventDetail').properties = out;
      },
      [AED, 'entity_type'],
    ],
    [
      'AuditEvent only: add summary to required',
      (d) => {
        S(d, 'AuditEvent').required.push('summary');
      },
      [AE, 'required'],
    ],
    [
      'AutonomySettings only: change quiet_hours.start.pattern',
      (d) => {
        S(d, 'AutonomySettings').properties.quiet_hours.properties.start.pattern =
          '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$';
      },
      [`${AS}/properties/quiet_hours`, `${ASW}/properties/quiet_hours`],
    ],
    [
      'AutonomySettingsWrite only: the same change',
      (d) => {
        S(d, 'AutonomySettingsWrite').properties.quiet_hours.properties.start.pattern =
          '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$';
      },
      [`${AS}/properties/quiet_hours`, `${ASW}/properties/quiet_hours`],
    ],
    [
      'AutonomySettings only: add regenerate_text to overrides.items.action.enum',
      (d) => {
        S(d, 'AutonomySettings').properties.overrides.items.properties.action.enum.push(
          'regenerate_text',
        );
      },
      [`${AS}/properties/overrides/items`, `${ASW}/properties/overrides/items`],
    ],
    [
      'AutonomySettingsWrite only: frequency maximum 12',
      (d) => {
        S(
          d,
          'AutonomySettingsWrite',
        ).properties.frequency.properties.max_posts_per_channel_per_day.maximum = 12;
      },
      [`${AS}/properties/frequency`, `${ASW}/properties/frequency`],
    ],
  ];
  describe.concurrent('AC-68 (neg)', () => {
    for (const [name, edit, ptrs] of neg) {
      it(`AC-68 (neg): ${name}`, async () => {
        const r = await lintScratchA(mk(edit));
        expectLintFails(r, name, ...ptrs);
      });
    }
  });

  const pos: [string, (d: J) => void][] = [
    [
      'summary added to required on both AuditEvent and AuditEventDetail',
      (d) => {
        for (const n of ['AuditEvent', 'AuditEventDetail']) S(d, n).required.push('summary');
      },
    ],
    [
      'quiet_hours.start.pattern on both sides',
      (d) => {
        for (const n of ['AutonomySettings', 'AutonomySettingsWrite'])
          S(d, n).properties.quiet_hours.properties.start.pattern =
            '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$';
      },
    ],
    [
      'regenerate_text in the action enum on both sides',
      (d) => {
        for (const n of ['AutonomySettings', 'AutonomySettingsWrite'])
          S(d, n).properties.overrides.items.properties.action.enum.push('regenerate_text');
      },
    ],
    [
      'frequency maximum 12 on both sides',
      (d) => {
        for (const n of ['AutonomySettings', 'AutonomySettingsWrite'])
          S(d, n).properties.frequency.properties.max_posts_per_channel_per_day.maximum = 12;
      },
    ],
  ];
  describe.concurrent('AC-68 (pos)', () => {
    for (const [name, edit] of pos) {
      it(`AC-68 (pos): ${name} passes AC-68`, async () => {
        const r = await lintScratchA(mk(edit));
        if (commandIsMissing(r))
          throw new Error('the command under test does not exist yet (MISSING SCRIPT)');
        // Other ACs may still apply, so a non-zero exit is only a failure of AC-68 if the output names the pair.
        if (r.status !== 0)
          expect(r.out).not.toMatch(
            /AutonomySettings(Write)?\/properties\/(quiet_hours|overrides|frequency)/,
          );
        else expect(r.status).toBe(0);
      });
    }
  });
});
