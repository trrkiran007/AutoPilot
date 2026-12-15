// Review-trigger fingerprints follow local `$ref`s (owner's hold on PR #15, 2026-12-15: "Transitive $ref dependencies
// included in review fingerprints"; E-2 option (a) ruling of the same day). A review_trigger entry's fingerprint covers
// its review_scope pointers plus every local component they reference, transitively, all normalised by
// withoutAnnotations. Each test mutates a scratch copy of the committed contract; the working tree is never changed.
import { describe, expect, it } from 'vitest';
import { scopeFingerprint } from '../scripts/lint-baseline.ts';
import { node, reconfirm, scratch, type Scratch } from './helpers.ts';

const S = '#/components/schemas';
const ERR = `${S}/Error/properties/error`;
const HEALTH = '#/paths/~1health/get';
const VFD = `${S}/ValidationFailedDetails`;
const TRIGGER = 'exception-review-trigger';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a scratch OpenAPI document, mutated freely
type Doc = Record<string, any>;

/** The ids of the review triggers that fire on the scratch copy, sorted. */
const fired = (s: Scratch): string[] =>
  s
    .lint()
    .findings.filter((f) => f.check === TRIGGER)
    .map((f) => /fired for (E-\d)/.exec(f.message)?.[1] ?? f.message)
    .sort();

/** Messages of the fail-closed findings (a review scope that cannot be fingerprinted). */
const unfingerprintable = (s: Scratch): string[] =>
  s
    .lint()
    .findings.filter((f) => f.check === TRIGGER && f.message.startsWith('cannot fingerprint'))
    .map((f) => f.message);

/** A scratch copy, optionally seeded (and every trigger the seed fires re-confirmed), then changed by `change`. */
function after(change: (d: Doc) => void, seed?: (d: Doc) => void): Scratch {
  const s = scratch();
  if (seed) {
    seed(s.doc);
    s.save();
    reconfirm(s);
    expect(fired(s), 're-confirmed').toEqual([]);
  }
  change(s.doc);
  s.save();
  return s;
}

describe('review fingerprints follow $refs: a behavioural change in a referenced component fires the trigger', () => {
  it('control: the committed contract fires nothing, with the recomputed E-1, E-2 and E-3 fingerprints', () => {
    expect(fired(scratch())).toEqual([]);
  });

  it.each<[string, (d: Doc) => void, string[]]>([
    [
      'Error `required` (getHealth -> responses/Error -> schemas/Error; oauthCallback -> schemas/Error)',
      (d) => {
        node(d, ERR).required = [...(node(d, ERR).required as string[]), 'docs_url'];
      },
      ['E-1', 'E-2'],
    ],
    [
      'a nested property `maxLength` in Error',
      (d) => {
        node(d, `${ERR}/properties/message`).maxLength = 500;
      },
      ['E-1', 'E-2'],
    ],
    [
      'a nested property `type` in Error',
      (d) => {
        node(d, `${ERR}/properties/retry_after_seconds`).type = 'integer';
      },
      ['E-1', 'E-2'],
    ],
    [
      'ErrorCode `enum`, one level deeper (getHealth -> responses/Error -> schemas/Error -> schemas/ErrorCode)',
      (d) => {
        (node(d, `${S}/ErrorCode`).enum as string[]).push('z_synthetic_code');
      },
      ['E-1', 'E-2'],
    ],
    [
      'the responses/Error component (a header schema type)',
      (d) => {
        node(d, '#/components/responses/Error/headers/Retry-After/schema').type = 'string';
      },
      ['E-2'],
    ],
    [
      'the responses/Error component (a header removed)',
      (d) => {
        delete node(d, '#/components/responses/Error/headers')['RateLimit-Reset'];
      },
      ['E-2'],
    ],
    [
      'the headers/CorrelationId component (its schema format)',
      (d) => {
        node(d, '#/components/headers/CorrelationId/schema').format = 'date-time';
      },
      ['E-2'],
    ],
  ])('%s', (_what, change, expected) => {
    expect(fired(after(change))).toEqual(expected);
  });

  it('a referenced parameters component: getHealth seeded with a $ref to parameters/Limit, then Limit changes', () => {
    const s = after(
      (d) => {
        node(d, '#/components/parameters/Limit/schema').maximum = 7;
      },
      (d) => {
        node(d, HEALTH).parameters = [{ $ref: '#/components/parameters/Limit' }];
      },
    );
    expect(fired(s)).toEqual(['E-2']);
  });

  it('a security scheme named by a security requirement in scope: getHealth seeded with bearerAuth, then the scheme changes', () => {
    const seed = (d: Doc): void => {
      node(d, HEALTH).security = [{ bearerAuth: [] }];
    };
    expect(
      fired(
        after((d) => {
          node(d, '#/components/securitySchemes/bearerAuth').scheme = 'basic';
        }, seed),
      ),
    ).toEqual(['E-2']);
    expect(
      fired(
        after((d) => {
          node(d, '#/components/securitySchemes/bearerAuth').description = 'SYNTHETIC annotation';
        }, seed),
      ),
    ).toEqual([]);
  });
});

describe('an annotation-only change in a referenced component fires nothing (option (a), through refs)', () => {
  it.each<[string, (d: Doc) => void]>([
    [
      'Error `description` (a property)',
      (d) => {
        node(d, `${ERR}/properties/message`).description = 'SYNTHETIC annotation';
      },
    ],
    [
      'Error `examples`',
      (d) => {
        node(d, `${S}/Error`).examples = [{ error: { code: 'not_found' } }];
      },
    ],
    [
      'Error `externalDocs`',
      (d) => {
        node(d, `${S}/Error`).externalDocs = { url: 'https://example.test/synthetic' };
      },
    ],
    [
      'ErrorCode `description` (two refs deep)',
      (d) => {
        node(d, `${S}/ErrorCode`).description = 'SYNTHETIC annotation';
      },
    ],
    [
      'responses/Error `description`',
      (d) => {
        node(d, '#/components/responses/Error').description = 'SYNTHETIC annotation';
      },
    ],
    [
      'a `summary` on the Reference Object in responses/Error',
      (d) => {
        node(d, '#/components/responses/Error/content/application~1json/schema').summary =
          'SYNTHETIC annotation';
      },
    ],
    [
      'headers/CorrelationId `description` and `example`',
      (d) => {
        const h = node(d, '#/components/headers/CorrelationId');
        h.description = 'SYNTHETIC annotation';
        h.example = '00000000-0000-4000-8000-000000000000';
      },
    ],
  ])('%s', (_what, change) => {
    expect(fired(after(change))).toEqual([]);
  });
});

describe('E-3 follows its refs too', () => {
  // ValidationFailedDetails' items moved into a new component it references (a refactor that E-3 re-confirms).
  const seedItems = (d: Doc): void => {
    const fe = node(d, `${VFD}/properties/field_errors`);
    node(d, S).ZFieldError = fe.items;
    fe.items = { $ref: `${S}/ZFieldError` };
  };
  it('a behavioural change to a component ValidationFailedDetails references fires E-3', () => {
    const s = after((d) => {
      node(d, `${S}/ZFieldError/properties/code`).maxLength = 32;
    }, seedItems);
    expect(fired(s)).toEqual(['E-3']);
  });
  it('an annotation-only change to that component fires nothing', () => {
    const s = after((d) => {
      node(d, `${S}/ZFieldError/properties/code`).description = 'SYNTHETIC annotation';
    }, seedItems);
    expect(fired(s)).toEqual([]);
  });

  // Error.error.details given a property by $ref: in scope of E-3 directly, and of E-1 and E-2 through Error.
  const seedDetails = (d: Doc): void => {
    node(d, S).ZDetail = { type: 'string', maxLength: 8 };
    node(d, `${ERR}/properties/details`).properties = { z_probe: { $ref: `${S}/ZDetail` } };
  };
  it('a behavioural change to a component Error.error.details references fires E-3 (and E-1, E-2)', () => {
    const s = after((d) => {
      node(d, `${S}/ZDetail`).maxLength = 9;
    }, seedDetails);
    expect(fired(s)).toEqual(['E-1', 'E-2', 'E-3']);
  });
  it('an annotation-only change to the component details references fires nothing', () => {
    const s = after((d) => {
      node(d, `${S}/ZDetail`).description = 'SYNTHETIC annotation';
    }, seedDetails);
    expect(fired(s)).toEqual([]);
  });
});

describe('closure edges', () => {
  it('a ref cycle terminates, and a change inside the cycle still fires', () => {
    const seed = (d: Doc): void => {
      node(d, S).ZNodeA = {
        type: 'object',
        additionalProperties: false,
        'x-bp-object-class': 'closed',
        properties: { b: { $ref: `${S}/ZNodeB` } },
      };
      node(d, S).ZNodeB = {
        type: 'object',
        additionalProperties: false,
        'x-bp-object-class': 'closed',
        properties: { a: { $ref: `${S}/ZNodeA` }, self: { $ref: `${S}/ZNodeB` } },
      };
      node(d, `${VFD}/properties`).z_probe = { $ref: `${S}/ZNodeA` };
    };
    const s = after((d) => {
      node(d, `${S}/ZNodeB`).required = ['a'];
    }, seed);
    expect(fired(s)).toEqual(['E-3']);
  });

  it('a change to a component no scope reaches fires nothing', () => {
    const s = after((d) => {
      node(d, `${S}/PageInfo`).required = [];
      node(d, '#/components/headers/ETag/schema').maxLength = 3;
      node(d, '#/components/parameters/Limit/schema').maximum = 7;
    });
    expect(fired(s)).toEqual([]);
  });

  it('a dangling local $ref in a referenced component fails closed, naming the ref', () => {
    const s = after((d) => {
      node(d, '#/components/responses/Error/content/application~1json/schema').$ref =
        `${S}/ZMissing`;
    });
    const msgs = unfingerprintable(s);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/^cannot fingerprint the review_scope of E-2/);
    expect(msgs[0]).toContain('"#/components/schemas/ZMissing" does not resolve');
    expect(s.lint().ok).toBe(false);
  });

  it('an external $ref fails closed in the fingerprint, and unsupported-static rejects it too', () => {
    const at = `${ERR}/properties/code`;
    const s = after((d) => {
      node(d, at).$ref = 'https://example.test/schemas.json#/ErrorCode';
    });
    const msgs = unfingerprintable(s);
    expect(msgs.map((m) => /review_scope of (E-\d)/.exec(m)?.[1]).sort()).toEqual(['E-1', 'E-2']);
    for (const m of msgs) expect(m).toContain('is not a local reference');
    expect(s.lint().findings.map((f) => `${f.check} ${f.where}`)).toContain(
      `unsupported-static ${at}/$ref`,
    );
  });

  it('a $ref inside a data value (x-*, default) is data: not followed, but kept in the fingerprint', () => {
    const status = `${HEALTH}/responses/200/content/application~1json/schema/properties/status`;
    // PageInfo is reachable from no review scope; Redocly's gate resolves these refs, so they point at real targets.
    const seed = (d: Doc): void => {
      node(d, status)['x-bp-probe'] = { $ref: `${S}/PageInfo` };
      node(d, status).default = { $ref: `${S}/PageInfo` };
    };
    // Not followed: a behavioural change to the data-ref target fires nothing.
    expect(
      fired(
        after((d) => {
          node(d, `${S}/PageInfo`).required = [];
        }, seed),
      ),
    ).toEqual([]);
    // Kept as data: changing either ref string fires E-2.
    for (const k of ['x-bp-probe', 'default'])
      expect(
        fired(
          after((d) => {
            node(d, status)[k] = { $ref: `${S}/Job` };
          }, seed),
        ),
        k,
      ).toEqual(['E-2']);
  });

  it('scopeFingerprint does not follow a dangling $ref inside a data value', () => {
    const d = scratch().doc;
    const status = node(
      d,
      `${HEALTH}/responses/200/content/application~1json/schema/properties/status`,
    );
    status['x-bp-probe'] = { $ref: `${S}/ZMissing` };
    status.default = { $ref: 'https://example.test/x.json' };
    expect(scopeFingerprint(d, [HEALTH])).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('implicit inputs of an operation scope: path-item parameters and servers, root servers, inherited root security', () => {
  const PATH = '#/paths/~1health';
  const pathParam = (d: Doc): void => {
    node(d, PATH).parameters = [
      { name: 'z_probe', in: 'query', required: false, schema: { type: 'string', maxLength: 8 } },
    ];
  };

  it('a path-level parameter added to /health fires E-2', () => {
    expect(fired(after(pathParam))).toEqual(['E-2']);
  });

  it('a path-level parameter changed on /health fires E-2; its description alone fires nothing', () => {
    expect(
      fired(
        after((d) => {
          node(d, `${PATH}/parameters/0/schema`).maxLength = 9;
        }, pathParam),
      ),
    ).toEqual(['E-2']);
    expect(
      fired(
        after((d) => {
          node(d, `${PATH}/parameters/0`).description = 'SYNTHETIC annotation';
        }, pathParam),
      ),
    ).toEqual([]);
  });

  it('a path-level parameter by $ref is followed: changing parameters/Limit fires E-2', () => {
    const s = after(
      (d) => {
        node(d, '#/components/parameters/Limit/schema').maximum = 7;
      },
      (d) => {
        node(d, PATH).parameters = [{ $ref: '#/components/parameters/Limit' }];
      },
    );
    expect(fired(s)).toEqual(['E-2']);
  });

  it('path-level servers on /health fire E-2 when added or changed; a server description fires nothing', () => {
    const seed = (d: Doc): void => {
      node(d, PATH).servers = [{ url: '/api/v1' }];
    };
    expect(fired(after(seed))).toEqual(['E-2']);
    expect(
      fired(
        after((d) => {
          node(d, `${PATH}/servers/0`).url = '/api/v2';
        }, seed),
      ),
    ).toEqual(['E-2']);
    expect(
      fired(
        after((d) => {
          node(d, `${PATH}/servers/0`).description = 'SYNTHETIC annotation';
        }, seed),
      ),
    ).toEqual([]);
  });

  it('root servers fire E-1 and E-2 (operation scopes) but not E-3 (a component scope); a description fires nothing', () => {
    expect(
      fired(
        after((d) => {
          d.servers[0].url = '/api/v2';
        }),
      ),
    ).toEqual(['E-1', 'E-2']);
    expect(
      fired(
        after((d) => {
          d.servers[0].description = 'SYNTHETIC annotation';
        }),
      ),
    ).toEqual([]);
  });

  it('root security does not fire for operations with their own security (E-1 and E-2 declare security: [])', () => {
    expect(
      fired(
        after((d) => {
          d.security = [{ bearerAuth: [] }];
          node(d, '#/components/securitySchemes/cookieSession').name = 'z_session';
        }),
      ),
    ).toEqual([]);
  });

  describe('getHealth seeded without security, so it inherits root security', () => {
    const inherit = (d: Doc): void => {
      delete node(d, HEALTH).security;
    };
    it('changing root security fires E-2 only', () => {
      expect(
        fired(
          after((d) => {
            d.security = [{ bearerAuth: [] }];
          }, inherit),
        ),
      ).toEqual(['E-2']);
    });
    it('changing a security scheme root security names fires E-2 only', () => {
      expect(
        fired(
          after((d) => {
            node(d, '#/components/securitySchemes/cookieSession').name = 'z_session';
          }, inherit),
        ),
      ).toEqual(['E-2']);
    });
    it('an annotation-only change to that scheme fires nothing', () => {
      expect(
        fired(
          after((d) => {
            node(d, '#/components/securitySchemes/cookieSession').description =
              'SYNTHETIC annotation';
          }, inherit),
        ),
      ).toEqual([]);
    });
  });
});

describe('scopeFingerprint, directly', () => {
  const doc = (): Doc => ({
    paths: { '/p': { get: { responses: { '200': { $ref: '#/components/responses/R' } } } } },
    components: {
      responses: {
        R: {
          description: 'r',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/A' } } },
        },
      },
      schemas: {
        A: { type: 'object', properties: { b: { $ref: '#/components/schemas/B' } } },
        B: {
          type: 'object',
          properties: { a: { $ref: '#/components/schemas/A' } },
          maxProperties: 1,
        },
        Unreached: { type: 'string' },
      },
    },
  });
  const scope = ['#/paths/~1p/get'];

  it('terminates on a cycle and covers every component in it', () => {
    const before = scopeFingerprint(doc(), scope);
    expect(before).toMatch(/^[0-9a-f]{64}$/);
    const d = doc();
    d.components.schemas.B.maxProperties = 2;
    expect(scopeFingerprint(d, scope)).not.toBe(before);
  });

  it('ignores annotations and unreachable components', () => {
    const before = scopeFingerprint(doc(), scope);
    const d = doc();
    d.components.responses.R.description = 'changed';
    d.components.schemas.B.description = 'added';
    d.components.schemas.Unreached.maxLength = 1;
    expect(scopeFingerprint(d, scope)).toBe(before);
  });

  it('a whole path item scope has the same implicit inputs: root servers, and root security if an operation inherits it', () => {
    const base = (): Doc => {
      const d = doc();
      d.servers = [{ url: '/a' }];
      d.security = [{ s: [] }];
      d.components.securitySchemes = { s: { type: 'http', scheme: 'bearer' } };
      return d;
    };
    const item = ['#/paths/~1p'];
    const before = scopeFingerprint(base(), item);
    const servers = base();
    servers.servers = [{ url: '/b' }];
    expect(scopeFingerprint(servers, item)).not.toBe(before);
    // The operation has no security of its own, so it inherits root security.
    const security = base();
    security.security = [];
    expect(scopeFingerprint(security, item)).not.toBe(before);
    // ...and the schemes it names.
    const scheme = base();
    scheme.components.securitySchemes.s.scheme = 'basic';
    expect(scopeFingerprint(scheme, item)).not.toBe(before);
    // With its own security, root security is not an input.
    const own = base();
    own.paths['/p'].get.security = [];
    const ownBefore = scopeFingerprint(own, item);
    own.security = [];
    expect(scopeFingerprint(own, item)).toBe(ownBefore);
  });

  it('throws on a dangling or external ref', () => {
    const d = doc();
    d.components.schemas.B.properties.a.$ref = '#/components/schemas/Nope';
    expect(() => scopeFingerprint(d, scope)).toThrow(
      /"#\/components\/schemas\/Nope" does not resolve/,
    );
    d.components.schemas.B.properties.a.$ref = 'other.yaml#/A';
    expect(() => scopeFingerprint(d, scope)).toThrow(/is not a local reference/);
  });
});
