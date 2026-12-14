#!/usr/bin/env node
// ARC-001 B0 round 2, T5: the full Ajv-versus-zod mutation and conformance corpus (spec §2.7.2, §2.11 T5).
// Expected (stated before the run): for every instance, zod and Ajv agree. Pass column: every disagreement fixed by
// configuration or listed with a proposed exception; NONE where zod accepts a request part the contract rejects.
//   node t5-conformance.mjs --contract <openapi.yaml> --zod <zod.gen.ts> --out <result.json>
import { writeFileSync } from 'node:fs';
import { load, roots, synth, setAt, delAt, getAt, clone, esc, isObjectNode, getPtr, FORMAT_VALUES } from './corpus.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ctx = await load(a.contract, a.zod);
const { doc } = ctx;
const R = roots(ctx);

const typesOf = (s) => (Array.isArray(s.type) ? s.type : s.type === undefined ? [] : [s.type]);
const wrongType = (s) => {
  const t = typesOf(s).filter((x) => x !== 'null')[0] ?? (isObjectNode(s) ? 'object' : undefined);
  return { string: 12345, integer: '12', number: '12', boolean: 'true', object: [], array: {} }[t];
};

const cases = [];
const corpusDefects = [];
for (const r of R) {
  if (r.missing) { corpusDefects.push(`${r.id}: no zod export ${r.zodName}`); continue; }
  const visits = [];
  const schema = r.synthSchema ?? getPtr(doc, r.ptr);
  let valid;
  try { valid = synth(doc, schema, r.ptr ?? `(${r.part})`, [], visits); } catch (e) { corpusDefects.push(`${r.id}: ${e.message}`); continue; }
  const add = (kind, at, inst, note = '') => cases.push({ root: r.id, part: r.part, request: r.request, kind, at, inst, note, r });
  add('valid', '', valid);
  // contract examples
  if (r.media?.example !== undefined) add('example', 'media', r.media.example);
  for (const [k, e] of Object.entries(r.media?.examples ?? {})) if (e?.value !== undefined) add('example', `media/${k}`, e.value);
  for (const [name, val] of r.paramExamples ?? []) add('example', `param ${name}`, setAt(valid, [name], val));
  const seen = new Set();
  for (const { ptr, path, schema: s } of visits) {
    const key = `${ptr}|${path.join('/')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const here = getAt(valid, path);
    const at = `${ptr} @/${path.join('/')}`;
    if (s.example !== undefined) add('example', at, setAt(valid, path, s.example));
    if (Array.isArray(s.examples)) s.examples.forEach((e, i) => add('example', `${at} [${i}]`, setAt(valid, path, e)));
    if (path.length && !typesOf(s).includes('null') && !(Array.isArray(s.enum) && s.enum.includes(null)) && s.const !== null) add('null', at, setAt(valid, path, null));
    const wt = wrongType(s);
    if (wt !== undefined && (path.length || r.part === 'body' || r.part === 'response' || r.part === 'schema')) add('wrong-type', at, setAt(valid, path, wt));
    if (Array.isArray(s.enum)) add('enum', at, setAt(valid, path, typeof s.enum.find((x) => x !== null) === 'number' ? 987654 : '__not_in_enum__'));
    if ('const' in s) add('const', at, setAt(valid, path, typeof s.const === 'string' ? `${s.const}_x` : '__not_const__'));
    if (typeof s.pattern === 'string') add('pattern', at, setAt(valid, path, '!!'));
    if (typeof s.minLength === 'number' && s.minLength > 0) add('minLength', at, setAt(valid, path, 'S'.repeat(s.minLength - 1)));
    if (typeof s.maxLength === 'number') add('maxLength', at, setAt(valid, path, typeof here === 'string' && here.length ? here[0].repeat(s.maxLength + 1) : 'S'.repeat(s.maxLength + 1)));
    if (typeof s.minimum === 'number') add('minimum', at, setAt(valid, path, s.minimum - 1));
    if (typeof s.exclusiveMinimum === 'number') add('minimum', at, setAt(valid, path, s.exclusiveMinimum));
    if (typeof s.maximum === 'number') add('maximum', at, setAt(valid, path, s.maximum + 1));
    if (typeof s.exclusiveMaximum === 'number') add('maximum', at, setAt(valid, path, s.exclusiveMaximum));
    if (typesOf(s).includes('integer')) add('non-integer', at, setAt(valid, path, (typeof here === 'number' ? here : 1) + 0.5));
    if (typeof s.maxItems === 'number' && Array.isArray(here)) add('maxItems', at, setAt(valid, path, Array.from({ length: s.maxItems + 1 }, () => clone(here[0]))));
    if (typeof s.minItems === 'number' && s.minItems > 0 && Array.isArray(here)) add('minItems', at, setAt(valid, path, here.slice(0, s.minItems - 1)));
    if (typeof s.format === 'string' && FORMAT_VALUES[s.format]) {
      add('format', at, setAt(valid, path, `not-a-${s.format}`));
      // one near miss per format, chosen before the run from the RFC grammar (T6 holds the full per-format list)
      const near = { 'date-time': '2026-12-14T10:00:00', date: '2026-12-32', uuid: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5', email: 'a..b@example.test', uri: 'https://example.test/a b' }[s.format];
      if (near !== undefined) add('format-near-miss', at, setAt(valid, path, near));
    }
    if (isObjectNode(s) && here && typeof here === 'object' && !Array.isArray(here)) {
      for (const req of s.required ?? []) if (req in here) add('drop-required', `${at} -${req}`, delAt(valid, [...path, req]));
      // minProperties and maxProperties are JSON Schema validation keywords the §2.7.2 list does not name; the contract uses minProperties
      if (typeof s.minProperties === 'number' && s.minProperties > 0) add('minProperties', at, setAt(valid, path, Object.fromEntries(Object.entries(here).slice(0, s.minProperties - 1))));
      if (typeof s.maxProperties === 'number') add('maxProperties', at, setAt(valid, path, { ...here, ...Object.fromEntries(Array.from({ length: s.maxProperties + 1 }, (_, i) => [`k${i + 10}`, here.k1 ?? 'SYNTHETIC'])) }));
      if (s.uniqueItems === true) corpusDefects.push(`${at}: uniqueItems not mutated`);
      const unknownApplies = !(r.part === 'header' || r.part === 'path') || path.length > 0;
      // Reported by object class (G1/G2, 2026-12-14): `false` = closed (expect reject); `true` = open (expect accept;
      // that the key is KEPT in zod's output is checked by t5-preservation.mjs); a schema = typed map (the probe value
      // 1 is judged against the map's value schema; map-good and map-wrong below are the map cases proper).
      const apv = s.additionalProperties;
      const uk = apv === false ? 'unknown-key-closed' : apv && typeof apv === 'object' ? 'unknown-key-map' : 'unknown-key-open';
      if (unknownApplies) add(uk, at, setAt(valid, [...path, 'zz_unknown'], 1));
      if (s.additionalProperties && typeof s.additionalProperties === 'object') {
        const good = getAt(valid, [...path, 'k1']);
        add('map-good', at, setAt(valid, [...path, 'k2'], clone(good)));
        add('map-wrong', at, setAt(valid, [...path, 'k2'], wrongType(s.additionalProperties.$ref ? getPtr(doc, s.additionalProperties.$ref) : s.additionalProperties) ?? Symbol.for('x')));
      }
    }
    for (const comb of ['oneOf', 'anyOf']) {
      if (Array.isArray(s[comb])) s[comb].forEach((b, i) => { if (i > 0) { try { add('branch', `${at} ${comb}/${i}`, setAt(valid, path, synth(doc, b, `${ptr}/${comb}/${i}`, [], []))); } catch (e) { corpusDefects.push(`${at}: ${e.message}`); } } });
    }
  }
}

const results = [];
for (const c of cases) {
  const ajvOk = c.r.ajv(c.inst);
  let zodOk;
  try { zodOk = c.r.zod.safeParse(c.inst).success; } catch (e) { zodOk = `throws: ${e.message}`; }
  results.push({ root: c.root, part: c.part, request: c.request, kind: c.kind, at: c.at, ajv: ajvOk, zod: zodOk, agree: ajvOk === zodOk, inst: c.inst });
}
const dis = results.filter((x) => !x.agree);
const validNotAjv = results.filter((x) => x.kind === 'valid' && !x.ajv);
const looserRequest = dis.filter((x) => x.request && x.zod === true && x.ajv === false);
const looser = dis.filter((x) => x.zod === true && x.ajv === false);
const stricter = dis.filter((x) => x.zod === false && x.ajv === true);
const byKind = {};
for (const x of results) { byKind[x.kind] ??= { cases: 0, disagree: 0 }; byKind[x.kind].cases++; if (!x.agree) byKind[x.kind].disagree++; }
const group = (list) => {
  const g = {};
  for (const x of list) { const k = `${x.kind} | ${x.at.replace(/ @.*$/, '').replace(/^#\/components\/schemas\//, '')}`; (g[k] ??= []).push(`${x.root} @${x.at.split(' @')[1] ?? ''}`); }
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { count: v.length, first: v.slice(0, 3) }]));
};
const summary = {
  roots: R.length, roots_missing_zod: R.filter((x) => x.missing).length, cases: results.length,
  agree: results.length - dis.length, disagree: dis.length,
  zod_looser_on_request_parts: looserRequest.length, zod_looser_total: looser.length, zod_stricter_total: stricter.length,
  valid_instances_rejected_by_ajv: validNotAjv.map((x) => x.root), corpus_defects: corpusDefects, by_kind: byKind,
};
writeFileSync(a.out, JSON.stringify({ summary, looser: group(looser), stricter: group(stricter), disagreements: dis.map(({ inst, ...x }) => ({ ...x, inst: JSON.stringify(inst).slice(0, 300) })) }, null, 1));
console.log(JSON.stringify(summary, null, 2));
