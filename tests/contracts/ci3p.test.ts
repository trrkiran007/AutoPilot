// C-I3p QA part (bundle Q-I3-3, contract-test portion). Written blind, before C-I3p exists, from:
//   I3-D12a (docs/DECISIONS.md, owner 2026-12-17): the M1 brand profile `content` is CLOSED and has EXACTLY seven fields:
//     name, story, audience, products, tone, languages, prohibited_topics. Each gets an explicit type, a length/size bound
//     and required/optional semantics. The architect proposes the values, the owner rules on them in C-I3p's PR, so this
//     file hard-codes NO limit: it asserts that a type and a bound EXIST and then derives every probe from the contract.
//   I3-D18 (same file): approveRequest refuses with `403 forbidden` when the approver is the submitter or the author of the
//     approved version. Acceptance: S05.6 (fixed-rule form), S05.2 (approval bound to one version), Q-I3-3.
//   I-3 proposal §7.1: M3 may only add OPTIONAL properties later (so `required` must be stated now).
// These tests are RED on main until C-I3p lands, and they merge only with C-I3p (SPRINT-PLAYBOOK §2.1).
// Oracle = this suite's own YAML reading and Ajv; subject = the committed generated zod (packages/contracts).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT, REPO } from './support/repo';
import { deref, loadDoc, type J } from './support/contract';
import { loadGeneratedZod, type ZodLike } from './support/zodload';
import { BASELINE_SHA, CONTRACT_REL, fingerprints, parseSpec } from './support/i3-baseline';

const SEVEN = [
  'name',
  'story',
  'audience',
  'products',
  'tone',
  'languages',
  'prohibited_topics',
] as const;
const APPROVE = '/approvals/{approvalId}:approve';

const doc: J = loadDoc(CONTRACT);
const schemas: J = doc.components.schemas;

// The two places the contract defines `content` (openapi.yaml:3674 and :3691 on main).
const LOCATIONS = [
  { id: 'BrandProfileVersion.content', owner: 'BrandProfileVersion' },
  { id: 'BrandProfileVersionCreate.content', owner: 'BrandProfileVersionCreate' },
] as const;
const contentOf = (owner: string): J => deref(doc, schemas[owner].properties.content);
const provenanceOf = (owner: string): J => deref(doc, schemas[owner].properties.field_provenance);

const typesOf = (n: J): string[] => (Array.isArray(n.type) ? n.type : n.type ? [n.type] : []);
const nonNull = (n: J): string[] => typesOf(n).filter((t) => t !== 'null');

/** A property is "bounded" when its size cannot be unlimited: string maxLength (or enum), array maxItems with bounded items,
 * object closed with every property typed and bounded, number minimum and maximum, boolean/enum/const inherently. */
function whyUnbounded(raw: J, where: string, depth = 0): string[] {
  const n = deref(doc, raw);
  const t = nonNull(n);
  if (t.length === 0) return [`${where}: no explicit type`];
  if (n.enum || n.const !== undefined) return [];
  const out: string[] = [];
  for (const ty of t) {
    if (ty === 'string' && typeof n.maxLength !== 'number')
      out.push(`${where}: string without maxLength`);
    else if (ty === 'array') {
      if (typeof n.maxItems !== 'number') out.push(`${where}: array without maxItems`);
      if (!n.items) out.push(`${where}: array without items`);
      else if (depth < 4) out.push(...whyUnbounded(n.items, `${where}[]`, depth + 1));
    } else if (ty === 'object') {
      if (n.additionalProperties !== false) out.push(`${where}: nested object not closed`);
      if (!n.properties) out.push(`${where}: nested object without properties`);
      for (const [k, v] of Object.entries<J>(n.properties ?? {}))
        out.push(...whyUnbounded(v, `${where}.${k}`, depth + 1));
    } else if (ty === 'integer' || ty === 'number') {
      if (typeof n.minimum !== 'number' || typeof n.maximum !== 'number')
        out.push(`${where}: number without minimum and maximum`);
    }
  }
  return out;
}

/** Raised when a valid value cannot be derived from the contract alone (for example a `pattern` with no `example`,
 * `default` or `enum`). It FAILS the behaviour test that needed the value, naming the field: a frozen suite must never
 * skip its way to green. The architect lifts it by adding an `example` to that field (supported; the lint gate's
 * no-invalid-schema-examples checks it against the schema). */
class Underivable extends Error {}
const needExample = (where: string, why: string): never => {
  throw new Underivable(
    `${where}: ${why}. bp-qa cannot build a valid value; C-I3p must add an \`example\` to ${where} (one that can be repeated or extended while staying valid).`,
  );
};
const FORMATS: Record<string, string> = {
  uuid: '00000000-0000-4000-8000-000000000001',
  'date-time': '2026-01-01T00:00:00Z',
  date: '2026-01-01',
  time: '00:00:00Z',
  email: 'synthetic@example.test',
  uri: 'https://example.test/x',
  hostname: 'example.test',
  ipv4: '192.0.2.1',
  ipv6: '2001:db8::1',
};
/** A minimal valid value derived ONLY from the contract's own constraints (no limit is assumed). `i` makes the value
 * distinct, so `uniqueItems` arrays of more than one element are valid. */
function valid(raw: J, i = 0): J {
  const n = deref(doc, raw);
  // A field the contract does not declare (the state on main) gets a placeholder, so a missing declaration fails the
  // declaration tests above and not this helper.
  if (!n || Object.keys(n).length === 0) return 'x';
  if (n.const !== undefined) return n.const;
  if (n.default !== undefined) return n.default;
  if (n.enum) return n.enum[i % n.enum.length];
  const ex = Array.isArray(n.examples) ? n.examples[0] : n.example;
  if (ex !== undefined) return ex;
  const t = nonNull(n)[0];
  if (t === 'string') {
    if (n.format && FORMATS[n.format] && i === 0) return FORMATS[n.format];
    if (n.format && !FORMATS[n.format])
      throw new Underivable(`format ${n.format} has no derivable value`);
    if (n.pattern) throw new Underivable(`pattern ${n.pattern} has no example, default or enum`);
    const len = Math.max(n.minLength ?? 1, 1);
    return String.fromCharCode(97 + (i % 26)) + 'x'.repeat(len - 1); // SYNTHETIC
  }
  if (t === 'array') {
    const k = Math.max(n.minItems ?? 1, 1);
    return Array.from({ length: k }, (_, j) => valid(n.items, j));
  }
  if (t === 'object') {
    const o: J = {};
    for (const r of n.required ?? []) o[r] = valid(n.properties[r]);
    return o;
  }
  if (t === 'integer' || t === 'number') return (n.minimum ?? 0) + i;
  if (t === 'boolean') return true;
  throw new Underivable(`cannot derive a valid value for ${JSON.stringify(n)}`);
}
/** Runs a behaviour test body. An Underivable value is a FAILURE (never a skip). */
const derive = (_ctx: unknown, fn: () => void): void => fn();
/** Derives a value for one named field, so a failure names the field. */
const forField = (where: string, raw: J): J => {
  try {
    return valid(raw);
  } catch (e) {
    if (e instanceof Underivable) return needExample(where, e.message);
    throw e;
  }
};
/** A value made of every one of the seven fields at its minimal valid value (optional ones included). */
const fullContent = (owner: string): J => {
  const c = contentOf(owner);
  return Object.fromEntries(
    SEVEN.map((k) => [k, forField(`content.${k}`, c.properties?.[k] ?? {})]),
  );
};
const requiredOnly = (owner: string): J => {
  const c = contentOf(owner);
  return Object.fromEntries(
    (c.required ?? []).map((k: string) => [k, forField(`content.${k}`, c.properties[k])]),
  );
};
/** A value that breaks the stated bound of one field (derived from the contract), or undefined if it has no breakable bound. */
function overBound(raw: J, where = 'field'): J | undefined {
  const n = deref(doc, raw);
  const t = nonNull(n)[0];
  if (t === 'string' && typeof n.maxLength === 'number' && !n.enum) {
    if (!n.pattern) return 'x'.repeat(n.maxLength + 1);
    // A patterned string: extend the field's own example so the pattern cannot be what rejects it.
    let ex: string;
    try {
      ex = valid(n);
    } catch (e) {
      if (e instanceof Underivable) return needExample(where, e.message);
      throw e;
    }
    const re = new RegExp(n.pattern, 'u');
    const over = ex.repeat(Math.ceil((n.maxLength + 1) / Math.max(ex.length, 1)));
    if (over.length <= n.maxLength || !re.test(over))
      return needExample(
        where,
        `its example cannot be repeated past maxLength ${n.maxLength} and still match the pattern`,
      );
    return over;
  }
  if (t === 'array' && typeof n.maxItems === 'number')
    try {
      return Array.from({ length: n.maxItems + 1 }, (_, j) => valid(n.items, j));
    } catch (e) {
      if (e instanceof Underivable) return needExample(`${where}[]`, e.message);
      throw e;
    }
  if (t === 'array' && n.items) {
    const inner = overBound(n.items, `${where}[]`);
    if (inner !== undefined) return [inner];
  }
  return undefined;
}
const wrongType = (raw: J): J => {
  const t = nonNull(deref(doc, raw))[0];
  return t === 'string'
    ? 12345
    : t === 'boolean'
      ? 'x'
      : t === 'integer' || t === 'number'
        ? 'x'
        : { z: 1 };
};

const wrapCreate = (content: J, prov: J) => ({ content, field_provenance: prov });
const wrapVersion = (content: J, prov: J) => ({
  brand_id: '00000000-0000-4000-8000-000000000001',
  version: 1,
  content,
  field_provenance: prov,
  content_hash: 'x'.repeat(64),
  created_at: '2026-01-01T00:00:00Z',
});
const WRAP: Record<string, (c: J, p: J) => J> = {
  BrandProfileVersion: wrapVersion,
  BrandProfileVersionCreate: wrapCreate,
};
/** The provenance a request must carry: whatever the closed `field_provenance` REQUIRES (nothing if it requires nothing).
 * The tests never decide whether a provenance key is required; the contract does. */
const provBase = (owner: string): J => forField('field_provenance', provenanceOf(owner));
const prov = (owner: string, key: string): J => ({
  ...provBase(owner),
  [key]: { source: 'user_typed', edited_by_human: true },
});

let Z: Record<string, ZodLike>;
let ajv: Ajv2020;
beforeAll(async () => {
  Z = await loadGeneratedZod();
  ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  ajv.addSchema({ ...doc, $id: 'urn:bp:spec' });
});
const oracle = (owner: string, v: J): boolean =>
  ajv.getSchema(`urn:bp:spec#/components/schemas/${owner}`)!(v) as boolean;
const subject = (owner: string, v: J): boolean => Z[owner]!.safeParse(v).success;
const both: [string, (o: string, v: J) => boolean][] = [
  ['Ajv oracle (contract)', oracle],
  ['generated zod (subject)', subject],
];

/* -------------------------------------------------------------------------------------------------------------- */
describe.each(LOCATIONS)(
  'I3-D12a: $id is a closed, typed, bounded seven-field schema',
  ({ owner }) => {
    it('I3-D12a: content is an object schema, closed against unrecognised fields (additionalProperties false, x-bp-object-class closed)', () => {
      const c = contentOf(owner);
      expect(typesOf(c)).toEqual(['object']);
      expect(c.additionalProperties).toBe(false);
      expect(c['x-bp-object-class']).toBe('closed');
    });

    it('I3-D12a: content is a plain object schema, not a composition that could reopen it (no allOf/anyOf/oneOf/patternProperties/unevaluatedProperties/propertyNames)', () => {
      const c = contentOf(owner);
      for (const k of [
        'allOf',
        'anyOf',
        'oneOf',
        'patternProperties',
        'unevaluatedProperties',
        'propertyNames',
      ])
        expect(c[k], k).toBeUndefined();
    });

    it('I3-D12a: content declares exactly the seven fields name, story, audience, products, tone, languages, prohibited_topics (no more, no fewer)', () => {
      const c = contentOf(owner);
      expect(Object.keys(c.properties ?? {}).sort()).toEqual([...SEVEN].sort());
    });

    it.each(SEVEN)('I3-D12a: field %s has an explicit type and a length/size bound', (field) => {
      const c = contentOf(owner);
      expect(c.properties?.[field], `${field} is declared`).toBeDefined();
      expect(whyUnbounded(c.properties[field], field)).toEqual([]);
    });

    it('I3-D12a: required/optional is stated: `required` is an array naming only the seven fields, without duplicates', () => {
      const c = contentOf(owner);
      expect(
        Array.isArray(c.required),
        '`required` is stated (an array, possibly of the fields the owner rules required)',
      ).toBe(true);
      expect(new Set(c.required).size).toBe(c.required.length);
      for (const r of c.required) expect(SEVEN as readonly string[]).toContain(r);
    });

    it('I3-D12a: content is closed at every nested level too (any nested object has additionalProperties false)', () => {
      const c = contentOf(owner);
      const bad: string[] = [];
      const walk = (raw: J, where: string) => {
        const n = deref(doc, raw);
        if (nonNull(n).includes('object') && n.additionalProperties !== false) bad.push(where);
        for (const [k, v] of Object.entries<J>(n.properties ?? {})) walk(v, `${where}.${k}`);
        if (n.items) walk(n.items, `${where}[]`);
      };
      for (const [k, v] of Object.entries<J>(c.properties ?? {})) walk(v, k);
      expect(bad).toEqual([]);
    });
  },
);

describe.each(LOCATIONS)(
  'I3-D12a: $id field_provenance keys are limited to the seven fields',
  ({ owner }) => {
    it('I3-D12a: field_provenance is a closed object whose declared keys are a non-empty subset of the seven (the pipeline lint gate refuses propertyNames, so the only expressible form is closed `properties`)', () => {
      const p = provenanceOf(owner);
      expect(p.additionalProperties).toBe(false);
      expect(p['x-bp-object-class']).toBe('closed');
      const keys = Object.keys(p.properties ?? {});
      expect(keys.length).toBeGreaterThan(0);
      for (const k of keys) expect(SEVEN as readonly string[]).toContain(k);
    });

    it('I3-D12a: each provenance value is still the FieldProvenance schema (the provenance shape is not changed by C-I3p)', () => {
      const p = provenanceOf(owner);
      const values = Object.values<J>(p.properties ?? {});
      expect(values.length).toBeGreaterThan(0);
      for (const v of values) expect(deref(doc, v)).toEqual(schemas.FieldProvenance);
    });
  },
);

/* ---------------- behaviour: the same facts, proven on values by the oracle and by the generated zod ---------------- */
describe.each(both)('I3-D12a behaviour on %s', (_name, check) => {
  describe.each(LOCATIONS)('$id', ({ owner }) => {
    const wrap = (c: J, p: J = provBase(owner)) => WRAP[owner]!(c, p);
    it('accepts a valid object with all seven fields (values derived from the contract)', (_t) =>
      derive(_t, () => {
        expect(check(owner, wrap(fullContent(owner)))).toBe(true);
      }));
    it('accepts an object with only the required fields', (_t) =>
      derive(_t, () => {
        expect(check(owner, wrap(requiredOnly(owner)))).toBe(true);
      }));
    it('rejects an unrecognised eighth field (SYNTHETIC name)', (_t) =>
      derive(_t, () => {
        expect(check(owner, wrap({ ...fullContent(owner), synthetic_extra_field: 'x' }))).toBe(
          false,
        );
      }));
    it.for(['Name', 'prohibitedTopics', 'brand_voice', 'industry', 'geography', '__proto__x'])(
      'rejects the near-miss field name %s (only the seven exact names are recognised)',
      (extra, _t) =>
        derive(_t, () => {
          expect(check(owner, wrap({ ...fullContent(owner), [extra]: 'x' }))).toBe(false);
        }),
    );
    it.for(SEVEN)('rejects a wrong-typed value for %s', (f, _t) =>
      derive(_t, () => {
        const c = contentOf(owner);
        expect(
          check(owner, wrap({ ...fullContent(owner), [f]: wrongType(c.properties?.[f] ?? {}) })),
        ).toBe(false);
      }),
    );
    it.for(SEVEN)('rejects %s past its stated bound (probe derived from the contract)', (f, _t) =>
      derive(_t, () => {
        const c = contentOf(owner);
        const over = overBound(c.properties?.[f] ?? {}, `content.${f}`);
        expect(over, `${f} has a breakable bound`).toBeDefined();
        expect(check(owner, wrap({ ...fullContent(owner), [f]: over }))).toBe(false);
      }),
    );
    it.for(SEVEN)(
      'rejects a required-field omission for %s only if the contract requires it',
      (f, _t) =>
        derive(_t, () => {
          const c = contentOf(owner);
          const rest = { ...fullContent(owner) };
          delete rest[f];
          expect(check(owner, wrap(rest))).toBe(!(c.required ?? []).includes(f));
        }),
    );
    it('accepts provenance keyed by each of the seven fields and rejects a provenance key outside them', (_t) =>
      derive(_t, () => {
        const p = provenanceOf(owner);
        const allowed = Object.keys(p.properties ?? {});
        expect(allowed.length).toBeGreaterThan(0);
        for (const k of allowed)
          expect(check(owner, wrap(fullContent(owner), prov(owner, k)))).toBe(true);
        expect(check(owner, wrap(fullContent(owner), prov(owner, 'synthetic_extra_field')))).toBe(
          false,
        );
        expect(check(owner, wrap(fullContent(owner), prov(owner, 'industry')))).toBe(false);
      }));
  });
});

/* ------------------------------------------------ I3-D18: approveRequest ---------------------------------------- */
describe('I3-D18 / S05.6: approveRequest documents the self-approval refusal', () => {
  const op = doc.paths[APPROVE].post;
  const r403 = (): J => op.responses?.['403'];

  it('I3-D18: approveRequest has a 403 response', () => {
    expect(op.operationId).toBe('approveRequest');
    expect(r403(), 'responses["403"]').toBeDefined();
  });

  it('I3-D18: the 403 uses the shared error envelope (the Error schema, directly or through components/responses/Error)', () => {
    const r = deref(doc, r403() ?? {});
    const schema = r.content?.['application/json']?.schema;
    expect(schema, 'a JSON body schema').toBeDefined();
    const isError =
      schema.$ref === '#/components/schemas/Error' ||
      JSON.stringify(deref(doc, schema)) === JSON.stringify(schemas.Error);
    expect(isError).toBe(true);
  });

  it('I3-D18: the 403 code is the existing `forbidden` (named in the 403 description; ErrorCode enum has it and gains nothing)', () => {
    const text = `${deref(doc, r403() ?? {}).description ?? ''} ${op.description ?? ''}`;
    expect(text).toMatch(/\bforbidden\b/);
    expect(schemas.ErrorCode.enum).toContain('forbidden');
  });

  it('I3-D18: the description states BOTH conditions: the approver is the submitter, and the approver is the author of the approved version', () => {
    const text = `${deref(doc, r403() ?? {}).description ?? ''}\n${op.description ?? ''}`;
    expect(text).toMatch(/submitter|submitted/i);
    expect(text).toMatch(/\bauthor\b|\bauthored\b/i);
    expect(text).toMatch(/approver|approving|approves?/i);
  });

  it('I3-D18: the existing documentation of approveRequest is kept (409 version_changed text and finality)', () => {
    expect(op.description).toMatch(/version_changed/);
    expect(op.description).toMatch(/final/);
  });
});

/* ------------------------------------- no other part of the contract changed ----------------------------------- */
// This check is C-I3p's SCOPE check against a FROZEN baseline. It is deliberately not permanent: once C-I3p merges, the next
// contract PR (C-I3a, S-I3n, C-I3b) changes other locations and would turn it red. That PR's QA part must retire it or
// move BASELINE_SHA forward (a stated bp-qa change per SPRINT-PLAYBOOK 2.1 step 4).
const RETIRE = `Baseline ${BASELINE_SHA}. bp-qa: rebase or retire this check (C-I3p's scope check) if the change is from a later contract PR.`;
describe('C-I3p changes only the locations the owner ruled on', () => {
  let base: Record<string, string>;
  let now: Record<string, string>;
  beforeAll(() => {
    // The baseline is read from git history, not from a stored copy, so it cannot be edited to hide a change.
    const text = execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
      cwd: REPO,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    base = fingerprints(parseSpec(text));
    now = fingerprints(parseSpec(readFileSync(CONTRACT, 'utf8')));
  });
  const ALLOWED = new Set([
    'components/schemas/BrandProfileVersion',
    'components/schemas/BrandProfileVersionCreate',
    'paths//approvals/{approvalId}:approve/post',
  ]);

  it('every operation, path item, parameter, header, response, request body and other component outside the allowed set is byte-for-byte unchanged (canonical fingerprint)', () => {
    const changed = Object.keys(base).filter(
      (k) => !ALLOWED.has(k) && !k.startsWith('approveRequest/') && now[k] !== base[k],
    );
    expect(changed, RETIRE).toEqual([]);
  });

  it('nothing outside the allowed set was removed (additions of new schemas, for example a named content schema, are allowed)', () => {
    const removed = Object.keys(base).filter((k) => !(k in now));
    expect(removed, RETIRE).toEqual([]);
    const addedOutsideSchemas = Object.keys(now).filter(
      (k) =>
        !(k in base) &&
        !k.startsWith('components/schemas/') &&
        !k.startsWith('components/responses/') &&
        !k.startsWith('approveRequest/'),
    );
    expect(
      addedOutsideSchemas,
      `${RETIRE}\nA new operation, path, parameter or header is outside C-I3p's scope (new schemas and responses are allowed).`,
    ).toEqual([]);
  });

  it('approveRequest changed only in its description and a new 403 response (its parameters, request body and other responses are unchanged)', () => {
    expect(now['approveRequest/without-description-and-responses'], RETIRE).toBe(
      base['approveRequest/without-description-and-responses'],
    );
    expect(now['approveRequest/responses-without-403']).toBe(
      base['approveRequest/responses-without-403'],
    );
  });

  it('the two profile schemas still have the same top-level shape (brand_id, version, content_hash, created_at, created_by_*; and content, field_provenance for Create) beyond content and field_provenance', () => {
    const strip = (s: J) => {
      const { properties, ...rest } = s;
      const others = { ...properties };
      delete others.content;
      delete others.field_provenance;
      return { ...rest, properties: others };
    };
    const baseDoc = parseSpec(
      execFileSync('git', ['show', `${BASELINE_SHA}:${CONTRACT_REL}`], {
        cwd: REPO,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    for (const n of ['BrandProfileVersion', 'BrandProfileVersionCreate']) {
      const a = strip(schemas[n]);
      const b = strip(baseDoc.components.schemas[n]);
      // `required` and the closed-object keys must be identical; a description edit on the schema itself is allowed
      delete a.description;
      delete b.description;
      expect(a, RETIRE).toEqual(b);
    }
  });
});
