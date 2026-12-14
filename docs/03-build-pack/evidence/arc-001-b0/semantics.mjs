#!/usr/bin/env node
// ARC-001 B0 evidence tooling (not pipeline code; never run in CI).
//
// Judges generated zod against the contract's own semantics, for one input and one generator:
//   T4  named unknown-key and typed-map cases on real schemas (expected result stated in CASES below, per input)
//   T5  differential corpus: every object node reachable from a component schema, an inline JSON request body
//       or an inline 2xx JSON response. A full SYNTHETIC instance is synthesised; then, at each object node, one
//       unknown key is added (and, for typed maps, one good and one wrong-typed value). The EXPECTED result comes
//       from the D-4 inventory (input a: open unless `false`; input b: closed unless extensible/provider), Ajv
//       2020-12 is the independent oracle, and zod is the subject.
//
// Usage (from the B0 scratch project, so `yaml`, `ajv`, `ajv-formats` and `zod` resolve from the cwd):
//   node semantics.mjs --input <a|b> --contract <yaml> --inventory <d4-inventory.json> --gen <orval|heyapi> \
//     --zod <generated zod.gen.ts> --out <result.json>
// Node 24 loads the generated .ts directly (type stripping).

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');
const Ajv2020 = require('ajv/dist/2020').default;
const addFormats = require('ajv-formats').default;

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const doc = YAML.parse(readFileSync(args.contract, 'utf8'));
const inventory = JSON.parse(readFileSync(args.inventory, 'utf8'));
const Z = await import(pathToFileURL(resolve(args.zod)).href);
const zname = (n) => (args.gen === 'heyapi' ? `z${n}` : n);

const ajv = new Ajv2020({ strict: false, allErrors: false, validateFormats: true });
addFormats(ajv);
ajv.addSchema(doc, 'urn:b0:contract');
const ajvCache = new Map();
const ajvValidate = (ptr, v) => {
  if (!ajvCache.has(ptr)) ajvCache.set(ptr, ajv.getSchema(`urn:b0:contract${ptr}`));
  return ajvCache.get(ptr)(v);
};

// ---- D-4 expectation from the inventory (built from input a) --------------------------------------------------
const inv = new Map(inventory.map((r) => [r.pointer, r]));
const toA = (p) => p.replace('#/components/schemas/AuditEventDetail/properties/', '#/components/schemas/AuditEventDetail/allOf/1/properties/');
function expectOpen(ptr) {
  // Does the contract (as this input means it) accept an unknown key at this object node?
  if (args.input === 'a') {
    const r = inv.get(ptr);
    if (!r) throw new Error(`no inventory row for ${ptr}`);
    return r.current !== 'false';
  }
  if (ptr === '#/components/schemas/AuditEventDetail') return false; // flattened, closed
  const r = inv.get(toA(ptr));
  if (!r) throw new Error(`no inventory row for ${ptr}`);
  return r.classification === 'extensible' || r.classification === 'provider';
}

// ---- synthesiser -----------------------------------------------------------------------------------------------
const PATTERN_VALUES = {
  '^([01][0-9]|2[0-3]):[0-5][0-9]$': '09:30',
  '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$': '29ABCDE1234F1Z5',
  '^[0-9]{6}$': '123456',
  '^[a-f0-9]{64}$': 'a'.repeat(64),
  '^[a-z0-9-]{3,48}$': 'synthetic-slug',
  '^[a-z][a-z0-9_.-]{1,63}$': 'synthetic_key',
  '^\\d{4}-\\d{2}$': '2026-12',
  '^job_[0-9A-Za-z]+$': 'job_SYNTH1',
  '^wait=([0-9]|10)$': 'wait=5',
};
const FORMAT_VALUES = {
  uuid: '00000000-0000-4000-8000-000000000001',
  'date-time': '2026-12-14T10:00:00+05:30',
  date: '2026-12-14',
  email: 'synthetic+1@example.test',
  uri: 'https://example.test/synthetic',
  'uri-reference': '/synthetic',
};
const deref = (ref) => ref.replace(/^#\//, '').split('/').reduce((o, s) => o[s.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
const isObjectNode = (s) => (Array.isArray(s.type) ? s.type.includes('object') : s.type === 'object') || (s.properties && typeof s.properties === 'object');

function synth(s, ptr, path, probes) {
  if (s.$ref) return synth(deref(s.$ref), s.$ref, path, probes);
  if ('const' in s) return s.const;
  if (Array.isArray(s.enum)) return s.enum.find((x) => x !== null);
  if (s.oneOf) return synth(s.oneOf[0], `${ptr}/oneOf/0`, path, probes);
  if (s.anyOf) return synth(s.anyOf[0], `${ptr}/anyOf/0`, path, probes);
  if (s.allOf) {
    const out = {};
    s.allOf.forEach((sub, i) => Object.assign(out, synth(sub, `${ptr}/allOf/${i}`, path, probes)));
    return out;
  }
  const types = Array.isArray(s.type) ? s.type.filter((t) => t !== 'null') : [s.type];
  if (isObjectNode(s)) {
    const o = {};
    for (const [k, sub] of Object.entries(s.properties ?? {})) o[k] = synth(sub, `${ptr}/properties/${esc(k)}`, [...path, k], probes);
    const ap = s.additionalProperties;
    if (ap && typeof ap === 'object') {
      o.k1 = synth(ap, `${ptr}/additionalProperties`, [...path, 'k1'], probes);
      probes.push({ path, ptr, map: true, valueSchema: ap, valuePtr: `${ptr}/additionalProperties` });
    } else {
      if (ap === true && !s.properties) o.k1 = 'SYNTHETIC';
      probes.push({ path, ptr, map: false });
    }
    if (s.minProperties && Object.keys(o).length < s.minProperties) o.k1 = 'SYNTHETIC';
    return o;
  }
  const t = types[0];
  if (t === 'array') {
    const n = Math.max(1, s.minItems ?? 0);
    return Array.from({ length: n }, (_, i) => synth(s.items ?? {}, `${ptr}/items`, [...path, i], i === 0 ? probes : []));
  }
  if (t === 'string') {
    if (s.pattern) return PATTERN_VALUES[s.pattern] ?? 'UNKNOWN_PATTERN';
    if (s.format && FORMAT_VALUES[s.format]) return FORMAT_VALUES[s.format];
    return 'S'.repeat(Math.max(s.minLength ?? 0, 9)).slice(0, s.maxLength ?? 1e9) || 'S';
  }
  if (t === 'integer' || t === 'number') return Math.max(s.minimum ?? 1, s.exclusiveMinimum !== undefined ? s.exclusiveMinimum + 1 : 1);
  if (t === 'boolean') return true;
  return 'SYNTHETIC';
}

const clone = (v) => structuredClone(v);
function at(obj, path) {
  return path.reduce((o, k) => o[k], obj);
}
function zodRun(schema, v) {
  const r = schema.safeParse(v);
  return { ok: r.success, data: r.success ? r.data : undefined };
}

// ---- roots -----------------------------------------------------------------------------------------------------
const pascal = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const roots = [];
for (const n of Object.keys(doc.components.schemas)) {
  const s = doc.components.schemas[n];
  if (isObjectNode(s) || s.allOf || s.oneOf || s.anyOf) roots.push({ ptr: `#/components/schemas/${esc(n)}`, zod: zname(n) });
}
for (const [p, item] of Object.entries(doc.paths)) {
  for (const [m, op] of Object.entries(item)) {
    if (!op || typeof op !== 'object' || !op.operationId) continue;
    const body = op.requestBody?.content?.['application/json']?.schema;
    if (body && !body.$ref) roots.push({ ptr: `#/paths/${esc(p)}/${m}/requestBody/content/application~1json/schema`, zod: zname(`${pascal(op.operationId)}Body`) });
    const ok = Object.keys(op.responses ?? {}).filter((c) => /^2/.test(c) && op.responses[c].content?.['application/json']);
    for (const c of ok) {
      const rs = op.responses[c].content['application/json'].schema;
      if (rs && !rs.$ref) roots.push({ ptr: `#/paths/${esc(p)}/${m}/responses/${c}/content/application~1json/schema`, zod: zname(`${pascal(op.operationId)}Response`) });
    }
  }
}

// ---- T5 corpus -------------------------------------------------------------------------------------------------
const results = [];
const missing = [];
const synthInvalid = [];
const seenNodes = new Set();
for (const root of roots) {
  const zs = Z[root.zod];
  if (!zs || typeof zs.safeParse !== 'function') {
    missing.push(root);
    continue;
  }
  const probes = [];
  const base = synth(deref(root.ptr), root.ptr, [], probes);
  if (!ajvValidate(root.ptr, base)) {
    synthInvalid.push({ root: root.ptr, errors: ajvValidate.errors });
    continue;
  }
  const baseZ = zodRun(zs, base);
  results.push({ root: root.ptr, zod: root.zod, node: root.ptr, probe: 'valid-instance', expected: true, ajv: true, zodOk: baseZ.ok, preserved: null });
  for (const pr of probes) {
    seenNodes.add(pr.ptr);
    if (pr.map) {
      const good = clone(base);
      const gv = synth(pr.valueSchema, pr.valuePtr, [], []);
      at(good, pr.path).k_b0_new = gv;
      const z1 = zodRun(zs, good);
      results.push({ root: root.ptr, zod: root.zod, node: pr.ptr, probe: 'map-new-key-good-value', expected: true, ajv: ajvValidate(root.ptr, good), zodOk: z1.ok, preserved: z1.ok ? 'k_b0_new' in at(z1.data, pr.path) : null });
      const bad = clone(base);
      at(bad, pr.path).k_b0_new = typeof gv === 'number' ? 'not-a-number' : 987654321;
      const z2 = zodRun(zs, bad);
      results.push({ root: root.ptr, zod: root.zod, node: pr.ptr, probe: 'map-new-key-wrong-type', expected: false, ajv: ajvValidate(root.ptr, bad), zodOk: z2.ok, preserved: null });
    } else {
      const inst = clone(base);
      at(inst, pr.path).b0_unknown_key = 'SYNTHETIC';
      const z = zodRun(zs, inst);
      results.push({ root: root.ptr, zod: root.zod, node: pr.ptr, probe: 'unknown-key', expected: expectOpen(pr.ptr), ajv: ajvValidate(root.ptr, inst), zodOk: z.ok, preserved: z.ok ? 'b0_unknown_key' in at(z.data, pr.path) : null });
    }
  }
}

const verdict = (r) => (r.zodOk !== r.expected ? 'DISAGREE' : r.expected && r.preserved === false ? 'ACCEPTS-BUT-STRIPS' : 'AGREE');
const summary = {
  input: args.input,
  generator: args.gen,
  roots: roots.length,
  roots_without_zod_export: missing.map((m) => `${m.zod} (${m.ptr})`),
  roots_synth_invalid: synthInvalid.map((s) => s.root),
  object_nodes_probed: seenNodes.size,
  cases: results.length,
  ajv_vs_expected_mismatches: results.filter((r) => r.ajv !== r.expected).map((r) => `${r.node} ${r.probe} expected=${r.expected} ajv=${r.ajv}`),
  zod_vs_expected: {
    agree: results.filter((r) => verdict(r) === 'AGREE').length,
    disagree: results.filter((r) => verdict(r) === 'DISAGREE').length,
    accepts_but_strips: results.filter((r) => verdict(r) === 'ACCEPTS-BUT-STRIPS').length,
  },
  disagreements_by_probe: {},
};
for (const r of results) {
  const v = verdict(r);
  if (v === 'AGREE') continue;
  const k = `${r.probe}: expected ${r.expected ? 'accept' : 'reject'}, zod ${r.zodOk ? 'accepts' : 'rejects'}${v === 'ACCEPTS-BUT-STRIPS' ? ' (key stripped)' : ''}`;
  summary.disagreements_by_probe[k] = (summary.disagreements_by_probe[k] ?? 0) + 1;
}

// ---- T4 named cases: expected results stated here, per input, before running ----------------------------------
// expect: [input a, input b]; true = the contract accepts the instance. `keep` = for an accepted unknown key, the
// path whose last segment must survive parsing (an open object must not silently drop the key).
const C = (id, schemaName, ptr, desc, mutate, expect, keep) => ({ id, schemaName, ptr, desc, mutate, expect, keep });
const S = (n) => `#/components/schemas/${n}`;
const OP = (p, m, c) => `#/paths/${esc(p)}/${m}/responses/${c}/content/application~1json/schema`;
const BODY = (p, m) => `#/paths/${esc(p)}/${m}/requestBody/content/application~1json/schema`;
const CASES = [
  C('T4-01', 'Session', S('Session'), 'Appendix A object (no value today; closed by D-4): unknown top-level key', (o) => { o.b0_unknown = 'x'; }, [true, false], ['b0_unknown']),
  C('T4-02', 'Job', S('Job'), 'Job.progress (missed by the old Appendix A): unknown key inside progress', (o) => { o.progress.b0_unknown = 'x'; }, [true, false], ['progress', 'b0_unknown']),
  C('T4-03', 'ListSessionsResponse', OP('/auth/sessions', 'get', '200'), 'Inline list envelope (Appendix A): unknown top-level key', (o) => { o.b0_unknown = 'x'; }, [true, false], ['b0_unknown']),
  C('T4-04', 'PauseCreate', S('PauseCreate'), 'Already `false` (Appendix D) request body: unknown key', (o) => { o.is_admin = true; }, [false, false]),
  C('T4-05', 'Job', S('Job'), 'B3 Job.result, extensible `true`, no properties: new key', (o) => { o.result = { anything: 1, nested: { a: 'b' } }; }, [true, true], ['result', 'nested']),
  C('T4-06', 'BrandRuleWrite', S('BrandRuleWrite'), 'B10 BrandRuleWrite.body, extensible request part: new key', (o) => { o.body.b0_new_rule_field = ['SYNTHETIC']; }, [true, true], ['body', 'b0_new_rule_field']),
  C('T4-07', 'Capability', S('Capability'), 'B12 Capability.limit, provider `true` WITH declared properties: unknown key', (o) => { o.limit = { items_max: 10, b0_platform_limit: 3 }; }, [true, true], ['limit', 'b0_platform_limit']),
  C('T4-08', 'ReceiveWebhookBody', BODY('/webhooks/{provider}', 'post'), 'B1 webhook body, provider `true`: platform payload', (o) => { o.object = 'page'; o.entry = [{ id: 'SYNTHETIC' }]; }, [true, true], ['entry']),
  C('T4-09', 'Error', S('Error'), 'B2 Error.error.details, extensible: new key', (o) => { o.error.details = { field_errors: [] , b0_extra: 1 }; }, [true, true], ['error', 'details', 'b0_extra']),
  C('T4-10a', 'AssetUploadGrant', S('AssetUploadGrant'), 'B20 upload.headers typed map (string values): good value', (o) => { o.upload.headers['x-amz-meta-synthetic'] = 'v'; }, [true, true], ['upload', 'headers', 'x-amz-meta-synthetic']),
  C('T4-10b', 'AssetUploadGrant', S('AssetUploadGrant'), 'B20 upload.headers typed map: wrong-typed value (number)', (o) => { o.upload.headers['Content-Length'] = 5; }, [false, false]),
  C('T4-11a', 'ConnectedAccount', S('ConnectedAccount'), 'B11 capability_summary typed map ($ref enum): good value', (o) => { o.capability_summary = { publish_image: o.capability_summary.k1 }; }, [true, true], ['capability_summary', 'publish_image']),
  C('T4-11b', 'ConnectedAccount', S('ConnectedAccount'), 'B11 capability_summary typed map: value outside the enum', (o) => { o.capability_summary = { publish_image: 'bogus' }; }, [false, false]),
  C('T4-12a', 'BrandProfileVersion', S('BrandProfileVersion'), 'B6 field_provenance typed map (FieldProvenance objects): good value', (o) => { o.field_provenance.tone = structuredClone(o.field_provenance.k1); }, [true, true], ['field_provenance', 'tone']),
  C('T4-12b', 'BrandProfileVersion', S('BrandProfileVersion'), 'B6 field_provenance typed map: wrong-typed value (string)', (o) => { o.field_provenance.tone = 'not-an-object'; }, [false, false]),
  C('T4-12c', 'BrandProfileVersion', S('BrandProfileVersion'), 'B6 value object FieldProvenance (Appendix A, closed by D-4): unknown key inside a map value', (o) => { o.field_provenance.k1.b0_unknown = 1; }, [true, false], ['field_provenance', 'k1', 'b0_unknown']),
  C('T4-13a', 'PostMetricsRow', S('PostMetricsRow'), 'B24 metrics oneOf map: number branch', (o) => { o.metrics = { likes: 5 }; }, [true, true], ['metrics', 'likes']),
  C('T4-13b', 'PostMetricsRow', S('PostMetricsRow'), 'B24 metrics oneOf map: object branch { state }', (o) => { o.metrics = { reach: { state: 'pending' } }; }, [true, true], ['metrics', 'reach']),
  C('T4-13c', 'PostMetricsRow', S('PostMetricsRow'), 'oneOf object branch (closed by D-4) with an unknown key', (o) => { o.metrics = { reach: { state: 'pending', b0: 1 } }; }, [true, false], ['metrics', 'reach', 'b0']),
  C('T4-13d', 'PostMetricsRow', S('PostMetricsRow'), 'oneOf map: value matching no branch (string)', (o) => { o.metrics = { reach: 'five' }; }, [false, false]),
  C('T4-13e', 'PostMetricsRow', S('PostMetricsRow'), 'oneOf map: object branch with a bad enum', (o) => { o.metrics = { reach: { state: 'bogus' } }; }, [false, false]),
  C('T4-14a', 'AutonomySettingsWrite', S('AutonomySettingsWrite'), 'B17 quiet_hours (flag B-1): the documented shape', (o) => { o.quiet_hours = { tz: 'Asia/Kolkata', start: '22:00', end: '07:00' }; }, [true, true]),
  C('T4-14b', 'AutonomySettingsWrite', S('AutonomySettingsWrite'), 'B17 quiet_hours (flag B-1): documented shape plus unknown key', (o) => { o.quiet_hours = { tz: 'Asia/Kolkata', start: '22:00', end: '07:00', b0: 1 }; }, [true, false], ['quiet_hours', 'b0']),
  C('T4-14c', 'AutonomySettingsWrite', S('AutonomySettingsWrite'), 'B17 quiet_hours (flag B-1): empty object (b takes the required fields of the read twin)', (o) => { o.quiet_hours = {}; }, [true, false]),
  C('T4-15', 'ApprovalRequest', S('ApprovalRequest'), 'B21 quality_verdicts[] (flag B-2): unknown key in a verdict', (o) => { o.quality_verdicts = [{ check: 'pii', verdict: 'pass', b0: 1 }]; }, [true, false], ['quality_verdicts', 0, 'b0']),
  C('T4-16a', 'AuditEventDetail', S('AuditEventDetail'), 'AuditEventDetail with every documented field (event + detail)', (o) => { o.before = { a: 1 }; o.after = { a: 2 }; o.policy_decision = { result: 'allow' }; o.approval_request_id = FORMAT_VALUES.uuid; }, [true, true], ['approval_request_id']),
  C('T4-16b', 'AuditEventDetail', S('AuditEventDetail'), 'AuditEventDetail with only the AuditEvent fields', (o) => { delete o.before; delete o.after; delete o.policy_decision; delete o.approval_request_id; }, [true, true]),
  C('T4-16c', 'AuditEventDetail', S('AuditEventDetail'), 'AuditEventDetail: unknown top-level key', (o) => { o.b0_unknown = 'x'; }, [true, false], ['b0_unknown']),
  C('T4-16d', 'AuditEventDetail', S('AuditEventDetail'), 'AuditEventDetail: unknown key inside `before` (extensible)', (o) => { o.before = { b0_any: 1 }; }, [true, true], ['before', 'b0_any']),
  C('T4-16e', 'AuditEventDetail', S('AuditEventDetail'), 'AuditEventDetail: `before` wrong type (string)', (o) => { o.before = 'x'; }, [false, false]),
  C('T4-17', 'GetAuditEventResponse', OP('/audit-events/{eventId}', 'get', '200'), 'getAuditEvent 200 (alias of AuditEventDetail): unknown top-level key', (o) => { o.b0_unknown = 'x'; }, [true, false], ['b0_unknown']),
];
const t4 = [];
for (const c of CASES) {
  let ptr = c.ptr;
  let node;
  try { node = deref(ptr); } catch { node = undefined; }
  if (!node) { t4.push({ id: c.id, schema: c.schemaName, desc: c.desc, error: `pointer not in input: ${ptr}` }); continue; }
  const zs = Z[zname(c.schemaName)];
  const base = synth(node, ptr, [], []);
  const inst = structuredClone(base);
  c.mutate(inst);
  const expected = c.expect[args.input === 'a' ? 0 : 1];
  const ajvOk = ajvValidate(ptr, inst);
  const z = zs ? zodRun(zs, inst) : { ok: null };
  let preserved = null;
  if (z.ok && c.keep) { try { preserved = at(z.data, c.keep.slice(0, -1))?.[c.keep.at(-1)] !== undefined; } catch { preserved = false; } }
  const pass = z.ok === expected && (preserved !== false);
  t4.push({ id: c.id, schema: c.schemaName, desc: c.desc, expected: expected ? 'accept' : 'reject', ajv: ajvOk ? 'accept' : 'reject', ajv_matches_expected: ajvOk === expected, zod: z.ok === null ? 'NO EXPORT' : z.ok ? 'accept' : 'reject', preserved, result: pass ? 'PASS' : 'FAIL' });
}
summary.t4 = { pass: t4.filter((r) => r.result === 'PASS').length, fail: t4.filter((r) => r.result !== 'PASS').length, ajv_mismatch: t4.filter((r) => r.ajv_matches_expected === false).length };
console.log(t4.map((r) => [r.id, r.expected, `ajv=${r.ajv}`, `zod=${r.zod}`, `kept=${r.preserved}`, r.result, r.error ?? ''].join(' | ')).join('\n'));

// Only the cases that do not agree are written out (with the totals), to keep the evidence small.
const notAgree = results.map((r) => ({ ...r, verdict: verdict(r) })).filter((r) => r.verdict !== 'AGREE').map(({ root, zod, ...r }) => r);
writeFileSync(args.out, JSON.stringify({ summary, t4, not_agreeing: notAgree }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
