// AC-30 (differential conformance, spec §2.7.2) and AC-53 (unknown fields follow the D-4 classification, object by
// object). The oracle is QA's own YAML parse plus Ajv 2020-12 (tightened for V9-V12 per the owner). The subject is
// the generated zod.gen.ts. No generated operation file is imported.
import { describe, expect, it, beforeAll } from 'vitest';
import { CONTRACT, PKG } from './support/repo';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { oracleFor } from './support/oracle.cjs';
import { objectClassOf, objectNodes, walkSchemas, getPtr, type J } from './support/contract';
import { roots, synth, type Root, type Visit } from './support/synth';
import {
  OWNER_EXCEPTIONS, buildCases, evaluateExceptions, getAt, problemCount, runCases, setAt, type ExceptionEntry, type CaseResult,
} from './support/differential';
import { loadGeneratedZod, pickZod, type ZodLike } from './support/zodload';

const oracle = oracleFor(CONTRACT);
const doc = oracle.doc;
const R = roots(doc);
const ajvFor = (() => {
  const cache = new Map<string, (v: unknown) => boolean>();
  return (r: Root) => {
    if (!cache.has(r.id)) {
      const v = r.synthSchema ? oracle.compileLocal(r.synthSchema) : oracle.validatorAt(r.ptr);
      cache.set(r.id, (x) => v(x) === true);
    }
    return cache.get(r.id)!;
  };
})();

describe('AC-30 the corpus and the exception rules (no pipeline needed)', () => {
  const { cases, defects } = buildCases(doc, R);

  it('AC-30: the corpus builds for every root with no corpus defect', () => {
    expect(defects).toEqual([]);
    // eslint-disable-next-line no-console
    console.log(`QA corpus: ${cases.length} cases over ${R.length} roots`);
    expect(cases.length).toBeGreaterThan(10_000);
  });

  it('AC-30: the oracle itself accepts every valid case and rejects at least one case of each mutation kind', () => {
    const valid = cases.filter((c) => c.kind === 'valid');
    for (const c of valid) expect(ajvFor(c.root)(c.inst), c.root.id).toBe(true);
    const kinds = new Set(cases.filter((c) => !ajvFor(c.root)(c.inst)).map((c) => c.kind));
    for (const k of ['drop-required', 'unknown-key', 'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'maxItems', 'format', 'null', 'wrong-type', 'non-integer', 'minProperties'] as const) expect(kinds.has(k), k).toBe(true);
  });

  it('AC-30 (mut): the exception evaluator, fed the owner-approved list and a fabricated difference set', () => {
    const fake = (zod: boolean, ajv: boolean, kind: string, format: string, value: string, id = 'r'): CaseResult =>
      ({ zod, ajv, c: { root: { id } as Root, kind: kind as 'format-value', at: 'a', path: [], inst: value, format, value, vname: 'x' } });
    const diffs = [
      fake(false, true, 'format-value', 'date-time', '2016-12-31T23:59:60Z'),
      fake(false, true, 'format-value', 'date-time', '2026-12-14t10:00:00z'),
      fake(false, true, 'format-value', 'uuid', '6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f'),
      fake(false, true, 'format-value', 'uuid', '6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f'),
      fake(false, true, 'format-value', 'uuid', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF'),
    ];
    expect(problemCount(evaluateExceptions(diffs, OWNER_EXCEPTIONS))).toBe(0);
    // remove one entry that is in use: fails
    const removed = OWNER_EXCEPTIONS.filter((e) => e.id !== 'X-V1');
    expect(evaluateExceptions(diffs, removed).unexplained.length).toBeGreaterThan(0);
    // empty reason: fails
    const noReason = OWNER_EXCEPTIONS.map((e) => (e.id === 'X-V2' ? { ...e, reason: ' ' } : e));
    expect(evaluateExceptions(diffs, noReason).entryWithoutReason).toEqual(['X-V2']);
    // an entry that matches no difference: fails
    const stale: ExceptionEntry[] = [...OWNER_EXCEPTIONS, { id: 'X-STALE', format: 'uuid', klass: 'nothing', reason: 'x', pr: 1 }];
    expect(evaluateExceptions(diffs, stale).unusedEntries).toEqual(['X-STALE']);
    // a difference in the other direction (zod accepts, Ajv rejects) is never excused
    expect(evaluateExceptions([fake(true, false, 'format-value', 'date-time', '2016-12-31T23:59:60Z')], OWNER_EXCEPTIONS).unexplained).toHaveLength(1);
    // a difference outside the owner's classes is not excused
    expect(evaluateExceptions([fake(false, true, 'format', 'date-time', 'not-a-date-time')], OWNER_EXCEPTIONS).unexplained).toHaveLength(1);
  });
});

describe('AC-30 differential conformance: generated zod versus Ajv on the contract (fails until B1)', () => {
  let Z: Record<string, ZodLike>;
  beforeAll(async () => { Z = await loadGeneratedZod(); });

  it('AC-30: every root has a generated zod schema (also AC-12, AC-52)', () => {
    const miss = R.filter((r) => !pickZod(Z, r.zodNames)).map((r) => `${r.id} -> ${r.zodNames.join('|')}`);
    expect(miss).toEqual([]);
  });

  it('AC-30: zod and Ajv give the same accept or reject on the whole corpus, except the owner-accepted classes', () => {
    const { cases } = buildCases(doc, R);
    const { results, missing } = runCases(cases, (r) => pickZod(Z, r.zodNames), ajvFor);
    expect(missing).toEqual([]);
    const p = evaluateExceptions(results, OWNER_EXCEPTIONS);
    const diffCount = results.filter((x) => x.zod !== x.ajv).length;
    // eslint-disable-next-line no-console
    console.log(`AC-30 differential: corpus size ${results.length}, differences ${diffCount}, exceptions in use ${JSON.stringify(p.used)} (${OWNER_EXCEPTIONS.length} entries)`);
    expect(p.unexplained.slice(0, 20)).toEqual([]);
    expect(p.entryWithoutReason).toEqual([]);
    expect(p.unusedEntries).toEqual([]);
  });

  it('AC-30: V6-V8 (email) and V9-V12 (date-time, uuid) are rejected by BOTH validators at every site; V1-V5 are the only differences', () => {
    const { cases } = buildCases(doc, R);
    const fv = cases.filter((c) => c.kind === 'format-value');
    const { results } = runCases(fv, (r) => pickZod(Z, r.zodNames), ajvFor);
    const byV: Record<string, { n: number; zodAcc: number; ajvAcc: number }> = {};
    for (const x of results) {
      const k = x.c.vname!;
      const e = (byV[k] ??= { n: 0, zodAcc: 0, ajvAcc: 0 });
      e.n++;
      if (x.zod) e.zodAcc++;
      if (x.ajv) e.ajvAcc++;
    }
    for (const k of ['V6', 'V7', 'V8', 'V9', 'V10', 'V11', 'V12']) {
      expect(byV[k]?.n, `${k} placed somewhere`).toBeGreaterThan(0);
      expect(byV[k]!.zodAcc, `${k} zod accepts`).toBe(0);
      expect(byV[k]!.ajvAcc, `${k} tightened Ajv accepts`).toBe(0);
    }
    for (const k of ['V1', 'V2', 'V3', 'V4', 'V5', 'MAXUC']) {
      expect(byV[k]!.zodAcc, `${k} zod rejects`).toBe(0);
      expect(byV[k]!.ajvAcc, `${k} Ajv accepts (accepted exception)`).toBe(byV[k]!.n);
    }
  });

  it('AC-30: the committed conformance-exceptions.yaml (spec §2.4, §2.7.3) parses and every entry has a reason', () => {
    // ASSUMPTION A-5: spec §2.7.3 says each entry carries "schema pointer, instance class, reason and the PR"; the
    // key names are not defined, so this test only requires a reason-like text per entry.
    const f = join(PKG, 'conformance-exceptions.yaml');
    expect(existsSync(f), 'packages/contracts/conformance-exceptions.yaml exists').toBe(true);
    const y = YAML.parse(readFileSync(f, 'utf8')) ?? {};
    const list: J[] = Array.isArray(y) ? y : (y.exceptions ?? y.entries ?? []);
    expect(Array.isArray(list)).toBe(true);
    for (const e of list) expect(String(e.reason ?? '').trim().length, JSON.stringify(e).slice(0, 80)).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------------------------------------------------- */
/* AC-53                                                                                                          */
/* ------------------------------------------------------------------------------------------------------------- */

interface Placement { root: Root; path: (string | number)[]; valid: J }

function placements(): { found: Map<string, Placement>; nodes: ReturnType<typeof objectNodes> } {
  const nodes = objectNodes(doc);
  const found = new Map<string, Placement>();
  const wrappers = new Map<string, Placement>();
  const order = [...R].sort((a, b) => (a.part === 'schema' ? -1 : 0) - (b.part === 'schema' ? -1 : 0));
  for (const r of order) {
    const visits: Visit[] = [];
    let valid: J;
    try { valid = synth(doc, r.baseSchema, r.ptr, [], visits); } catch { continue; }
    for (const v of visits) {
      if (Array.isArray(v.schema.oneOf) && !wrappers.has(v.ptr)) wrappers.set(v.ptr, { root: r, path: v.path, valid });
      // a visit's ptr is the schema node pointer after following $ref; inline nodes carry their own pointer
      if (!found.has(v.ptr) && nodes.some((n) => n.ptr === v.ptr)) found.set(v.ptr, { root: r, path: v.path, valid });
    }
  }
  // Branches of a oneOf wrapper that the default instance does not pick (D1's closed object branch): place them
  // by substituting that branch's own valid value at the wrapper's location.
  for (const n of nodes) {
    const m = /^(.*)\/oneOf\/(\d+)$/.exec(n.ptr);
    if (found.has(n.ptr) || !m) continue;
    const w = wrappers.get(m[1]!);
    if (w) found.set(n.ptr, { root: w.root, path: w.path, valid: setAt(w.valid, w.path, synth(doc, n.node, n.ptr)) });
  }
  return { found, nodes };
}

describe('AC-53 unknown fields follow the D-4 classification, object by object', () => {
  const { found, nodes } = placements();

  it('AC-53: every one of the 179 retained objects sits in a valid instance of a schema that contains it', () => {
    const unreached = nodes.filter((n) => !found.has(n.ptr)).map((n) => n.ptr);
    // eslint-disable-next-line no-console
    console.log(`AC-53 retained objects found by QA walker: ${nodes.length}; placed in instances: ${found.size}`);
    expect(nodes.length).toBe(179);
    expect(unreached).toEqual([]);
  });

  describe('against the generated zod and Ajv (fails until B1)', () => {
    let Z: Record<string, ZodLike>;
    beforeAll(async () => { Z = await loadGeneratedZod(); });

    it('AC-53: closed objects reject an unknown key in both; extensible/provider accept it in both and zod keeps it', () => {
      const counts = { closed: 0, extensible: 0, provider: 0 };
      const failures: string[] = [];
      for (const n of nodes) {
        const pl = found.get(n.ptr);
        if (!pl) continue;
        const zs = pickZod(Z, pl.root.zodNames);
        if (!zs) { failures.push(`${n.ptr}: no zod export ${pl.root.zodNames.join('|')}`); continue; }
        // a typed map's values are typed, so its "unknown key" carries a valid value of the map's value schema
        const unknownValue = n.kind === 'map' ? synth(doc, n.node.additionalProperties, `${n.ptr}/additionalProperties`) : 'SYNTHETIC';
        const inst = setAt(pl.valid, [...pl.path, 'synth_unknown_key'], unknownValue);
        const a = ajvFor(pl.root)(inst);
        const zr = zs.safeParse(inst);
        const cls = objectClassOf(n.node) as keyof typeof counts;
        counts[cls]++;
        if (cls === 'closed') {
          if (a || zr.success) failures.push(`${n.ptr}: closed but ajv=${a} zod=${zr.success}`);
        } else {
          if (!a || !zr.success) failures.push(`${n.ptr}: ${cls} but ajv=${a} zod=${zr.success}`);
          else if (getAt(zr.data, [...pl.path, 'synth_unknown_key']) === undefined) failures.push(`${n.ptr}: ${cls} key stripped from zod output`);
        }
      }
      // eslint-disable-next-line no-console
      console.log(`AC-53 checked retained objects: ${counts.closed + counts.extensible + counts.provider} (${JSON.stringify(counts)}); inventory says 179`);
      expect(failures).toEqual([]);
      expect(counts).toEqual({ closed: 155, extensible: 21, provider: 3 });
    });

    it('AC-53: typed maps accept a new key with a valid value (and keep it), reject a wrong-typed value', () => {
      const maps = nodes.filter((n) => n.kind === 'map');
      expect(maps).toHaveLength(7);
      const failures: string[] = [];
      for (const n of maps) {
        const pl = found.get(n.ptr);
        if (!pl) { failures.push(`${n.ptr}: not placed`); continue; }
        const zs = pickZod(Z, pl.root.zodNames)!;
        const valueSchema = n.node.additionalProperties;
        const good = synth(doc, valueSchema, `${n.ptr}/additionalProperties`);
        const instGood = setAt(pl.valid, [...pl.path, 'synth-new-key'], good);
        const zg = zs.safeParse(instGood);
        if (!ajvFor(pl.root)(instGood) || !zg.success) failures.push(`${n.ptr}: valid new key rejected (ajv=${ajvFor(pl.root)(instGood)}, zod=${zg.success})`);
        else if (getAt(zg.data, [...pl.path, 'synth-new-key']) === undefined) failures.push(`${n.ptr}: valid new key stripped`);
        const bad = valueSchema.$ref ? 12345 : { '#wrong': true };
        const instBad = setAt(pl.valid, [...pl.path, 'synth-new-key'], n.ptr.includes('metrics') ? 'five' : bad);
        if (ajvFor(pl.root)(instBad) || zs.safeParse(instBad).success) failures.push(`${n.ptr}: wrong-typed value accepted`);
      }
      expect(failures).toEqual([]);
    });

    it('AC-53: the four named typed maps are the ones the spec lists', () => {
      const names = nodes.filter((n) => n.kind === 'map').map((n) => n.ptr);
      for (const frag of ['AssetUploadGrant/properties/upload/properties/headers', 'ConnectedAccount/properties/capability_summary', 'BrandProfileVersion/properties/field_provenance', 'PostMetricsRow/properties/metrics'])
        expect(names.some((p) => p.includes(frag)), frag).toBe(true);
    });

    it('AC-53 composition wrapper D1: the oneOf is not closed; its closed branch keeps discrimination', () => {
      const w = walkSchemas(doc).find((x) => !x.isObject)!;
      const base = 'PostMetricsRow';
      const zs = Z[base]!;
      const row = synth(doc, doc.components.schemas[base], `#/components/schemas/${base}`);
      const put = (v: J) => setAt(row, ['metrics', 'synth-metric'], v);
      const A = oracle.validatorAt(`#/components/schemas/${base}`);
      const wrapperPath = w.ptr;
      expect(wrapperPath).toMatch(/metrics/);
      const check = (v: J, expectOk: boolean) => {
        const inst = put(v);
        expect(A(inst) === true, `ajv ${JSON.stringify(v)}`).toBe(expectOk);
        expect(zs.safeParse(inst).success, `zod ${JSON.stringify(v)}`).toBe(expectOk);
      };
      check(5, true);
      check({ state: 'pending' }, true);
      check({ state: 'pending', x: 1 }, false);
      check({ state: 'bogus' }, false);
      check('five', false);
    });

    it('AC-53 flattened AuditEventDetail (D2): every documented field accepted; unknown top-level rejected; nested open objects keep unknown keys', () => {
      const D = doc.components.schemas.AuditEventDetail;
      const hasKey = (n: J, k: string): boolean => (Array.isArray(n) ? n.some((x) => hasKey(x, k)) : n && typeof n === 'object' ? Object.entries(n).some(([kk, v]) => kk === k || hasKey(v, k)) : false);
      expect(hasKey(doc, 'allOf'), 'the C-1 contract contains no allOf keyword').toBe(false);
      const names = Object.keys(D.properties);
      const AE = Object.keys(doc.components.schemas.AuditEvent.properties);
      expect(AE).toHaveLength(11);
      expect(names.slice(0, 11)).toEqual(AE);
      for (const k of ['before', 'after', 'policy_decision', 'approval_request_id']) expect(names).toContain(k);
      const full = synth(doc, D, '#/components/schemas/AuditEventDetail');
      const onlyBase = Object.fromEntries(AE.map((k) => [k, full[k]]).filter(([k]) => (D.required ?? []).includes(k) || true));
      const zs = Z.AuditEventDetail!;
      const A = oracle.validatorAt('#/components/schemas/AuditEventDetail');
      for (const inst of [full, onlyBase]) {
        expect(A(inst), 'ajv').toBe(true);
        expect(zs.safeParse(inst).success, 'zod').toBe(true);
      }
      const unk = { ...full, synth_unknown_key: 1 };
      expect(A(unk)).toBe(false);
      expect(zs.safeParse(unk).success).toBe(false);
      for (const f of ['before', 'after', 'policy_decision']) {
        const withKey = { ...full, [f]: { synth_k: 1 } };
        const r = zs.safeParse(withKey);
        expect(A(withKey), `ajv ${f}`).toBe(true);
        expect(r.success, `zod ${f}`).toBe(true);
        expect(r.data[f].synth_k).toBe(1);
        const wrong = { ...full, [f]: 'not-an-object' };
        expect(A(wrong)).toBe(false);
        expect(zs.safeParse(wrong).success).toBe(false);
      }
      // the same object as getAuditEvent's 200 response
      const r = R.find((x) => x.id === 'getAuditEvent response 200')!;
      const zr = pickZod(Z, r.zodNames)!;
      expect(zr.safeParse(full).success).toBe(true);
      expect(zr.safeParse(unk).success).toBe(false);
      expect(ajvFor(r)(full)).toBe(true);
      expect(ajvFor(r)(unk)).toBe(false);
    });
  });

  it('AC-53: the sibling sanity check: the placement of Job.progress (type [object, "null"]) is found', () => {
    expect(found.has('#/components/schemas/Job/properties/progress')).toBe(true);
    expect(getPtr(doc, '#/components/schemas/Job/properties/progress').type).toEqual(['object', 'null']);
  });
});
