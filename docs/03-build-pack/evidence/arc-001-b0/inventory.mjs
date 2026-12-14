#!/usr/bin/env node
// ARC-001 B0 evidence tooling (not pipeline code; never run in CI).
//
// D-4 inventory of openapi.yaml: walks every schema in the document (components and inline schemas under paths,
// parameters, request bodies, responses and headers, recursively), and for every OBJECT node and every
// COMPOSITION node (oneOf / anyOf / allOf) emits:
//   pointer, kind, current additionalProperties, proposed classification, proposed additionalProperties, review ref.
//
// Usage (needs the `yaml` package resolvable from the current working directory, e.g. the B0 scratch project):
//   node inventory.mjs --input <openapi.yaml> --out <dir> [--revised <revised.yaml>]
// Writes <dir>/d4-inventory.json, <dir>/d4-inventory.csv and <dir>/d4-summary.json. With --revised, also writes
// the D-4-revised contract (input (b) of the B0 trial): additionalProperties per the proposed classification,
// x-bp-object-class on every object node, and AuditEventDetail flattened into one closed object.
//
// Deterministic: no clock, no environment, no absolute paths in the output; document order; fixed formatting.
// Exits 1 if any node with an explicit open value (true or a schema) has no review entry below, or a review entry
// matches no node (a stale review), so the classification cannot silently drift from the contract.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');

// ---------------------------------------------------------------------------------------------------------------
// The review (spec Appendices A, B, D and E; Appendix C is the lint rules). Every pointer here is a reviewed decision; the defaults are stated rules.
// ---------------------------------------------------------------------------------------------------------------

// Nodes whose CURRENT value is `true` or a schema: each needs an explicit reviewed class (Appendix B).
const OPEN_REVIEW = {
  '#/paths/~1webhooks~1{provider}/post/requestBody/content/application~1json/schema': ['provider', 'B1', 'Raw platform webhook; signature-verified, validated by the worker.'],
  '#/components/schemas/Error/properties/error/properties/details': ['extensible', 'B2', 'Typed per error code.'],
  '#/components/schemas/Job/properties/result': ['extensible', 'B3', 'Shape depends on job kind.'],
  '#/components/schemas/Job/properties/error': ['extensible', 'B4', 'Same envelope as Error.error.'],
  '#/components/schemas/BrandProfileVersion/properties/content': ['extensible', 'B5', 'Structured profile, evolving with onboarding.'],
  '#/components/schemas/BrandProfileVersion/properties/field_provenance': ['extensible', 'B6', 'Typed map: profile field -> FieldProvenance.'],
  '#/components/schemas/BrandProfileVersionCreate/properties/content': ['extensible', 'B7', 'Request twin of B5.'],
  '#/components/schemas/BrandProfileVersionCreate/properties/field_provenance': ['extensible', 'B8', 'Typed map, request twin of B6.'],
  '#/components/schemas/BrandRule/properties/body': ['extensible', 'B9', 'Per-kind rule body.'],
  '#/components/schemas/BrandRuleWrite/properties/body': ['extensible', 'B10', 'Request twin of B9.'],
  '#/components/schemas/ConnectedAccount/properties/capability_summary': ['extensible', 'B11', 'Typed map keyed by capability name.'],
  '#/components/schemas/Capability/properties/limit': ['provider', 'B12', 'Platform-specific limits (Gap G5).'],
  '#/components/schemas/CapabilitySnapshot/properties/capabilities': ['extensible', 'B13', 'Typed map keyed by capability name.'],
  '#/components/schemas/PolicyRule/properties/definition': ['extensible', 'B14', 'Per rule type.'],
  '#/components/schemas/PolicyRuleWrite/properties/definition': ['extensible', 'B15', 'Request twin of B14.'],
  '#/components/schemas/AutonomySettingsWrite/properties/overrides/items': ['closed', 'B16 (flag B-1)', 'Request twin of AutonomySettings overrides[]; declares no properties today, so it takes the read-side shape, then false.'],
  '#/components/schemas/AutonomySettingsWrite/properties/quiet_hours': ['closed', 'B17 (flag B-1)', 'Request twin of AutonomySettings.quiet_hours { tz, start, end }; takes that shape, then false.'],
  '#/components/schemas/AutonomySettingsWrite/properties/frequency': ['closed', 'B18 (flag B-1)', 'Request twin of AutonomySettings.frequency; takes that shape, then false.'],
  '#/components/schemas/ContentVersion/properties/body': ['extensible', 'B19', 'Per content type and platform.'],
  '#/components/schemas/AssetUploadGrant/properties/upload/properties/headers': ['provider', 'B20', 'Typed map of storage-provider signing headers.'],
  '#/components/schemas/ApprovalRequest/properties/quality_verdicts/items': ['closed', 'B21 (flag B-2)', 'Same verdict as ContentVersion.quality_verdicts[]; declares no properties today, so it takes that shape, then false.'],
  '#/components/schemas/ExternalApproval/properties/content/properties/caption_by_platform': ['extensible', 'B22', 'Typed map keyed by platform.'],
  '#/components/schemas/PublishJob/properties/last_error': ['extensible', 'B23', 'Error fields without correlation.'],
  '#/components/schemas/PostMetricsRow/properties/metrics': ['extensible', 'B24', 'Typed map keyed by metric name; value is a oneOf.'],
  '#/components/schemas/AuditEventDetail/allOf/1/properties/before': ['extensible', 'B25', 'Snapshot of the changed entity.'],
  '#/components/schemas/AuditEventDetail/allOf/1/properties/after': ['extensible', 'B26', 'Snapshot of the changed entity.'],
  '#/components/schemas/AuditEventDetail/allOf/1/properties/policy_decision': ['extensible', 'B27', 'Reasons, rule ids, result.'],
  '#/components/schemas/DataRequest/properties/consequences': ['extensible', 'B28', 'Erasure consequences text and lists.'],
};

// Closed-by-review nodes that declare no properties today. Closing them as they stand would accept only `{}`, so
// the proposal (and the --revised contract) first gives each the shape its read-side twin already declares.
const SHAPE_FROM = {
  '#/components/schemas/AutonomySettingsWrite/properties/overrides/items': '#/components/schemas/AutonomySettings/properties/overrides/items',
  '#/components/schemas/AutonomySettingsWrite/properties/quiet_hours': '#/components/schemas/AutonomySettings/properties/quiet_hours',
  '#/components/schemas/AutonomySettingsWrite/properties/frequency': '#/components/schemas/AutonomySettings/properties/frequency',
  '#/components/schemas/ApprovalRequest/properties/quality_verdicts/items': '#/components/schemas/ContentVersion/properties/quality_verdicts/items',
};

// Composition nodes and the object nodes inside them that the review handles specially (Appendix D).
const FLATTEN_TARGET = '#/components/schemas/AuditEventDetail';
const FLATTEN_FOLDED = '#/components/schemas/AuditEventDetail/allOf/1';

// Default rules (stated in spec §2.3.2):
//   object/map with additionalProperties absent  -> closed, false (Appendix A.1: every one reviewed, none open)
//   object/map with additionalProperties false   -> closed, false (Appendix E: already closed, unchanged)
//   composition node (oneOf/anyOf/allOf)          -> wrapper: takes no additionalProperties itself;
//                                                    except AuditEventDetail -> flattened into one closed object
//   AuditEventDetail/allOf/1                      -> folded into the flattened AuditEventDetail (Appendix A.2)

// ---------------------------------------------------------------------------------------------------------------

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!a.input || !a.out) {
    console.error('usage: node inventory.mjs --input <openapi.yaml> --out <dir> [--revised <file>]');
    process.exit(2);
  }
  return a;
}

const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const typesOf = (s) => (Array.isArray(s.type) ? s.type : s.type === undefined ? [] : [s.type]);
const COMPOSITION = ['oneOf', 'anyOf', 'allOf'];

function apValue(s) {
  if (!('additionalProperties' in s)) return 'absent';
  const v = s.additionalProperties;
  if (v === false) return 'false';
  if (v === true) return 'true';
  return 'schema';
}

function kindOf(s) {
  const comp = COMPOSITION.filter((k) => Array.isArray(s[k]));
  const isObject = typesOf(s).includes('object') || isObj(s.properties);
  if (comp.length && isObject) return 'other'; // composition with own object keywords: none expected
  if (comp.length) return comp.join('+');
  if (isObject) {
    if (!isObj(s.properties) && isObj(s.additionalProperties)) return 'map';
    return 'object';
  }
  if ('additionalProperties' in s) return 'other';
  return null; // not an object or composition node (string, array, $ref, ...)
}

// Schema-aware walk: only schema positions, never examples, enums, defaults or const values.
function walkSchema(s, ptr, visit) {
  if (!isObj(s)) return;
  if (typeof s.$ref === 'string') return; // a reference is not itself a node; its target is walked where defined
  visit(s, ptr);
  if (isObj(s.properties)) for (const k of Object.keys(s.properties)) walkSchema(s.properties[k], `${ptr}/properties/${esc(k)}`, visit);
  if (isObj(s.patternProperties)) for (const k of Object.keys(s.patternProperties)) walkSchema(s.patternProperties[k], `${ptr}/patternProperties/${esc(k)}`, visit);
  for (const k of ['items', 'additionalProperties', 'unevaluatedProperties', 'unevaluatedItems', 'not', 'contains', 'propertyNames', 'if', 'then', 'else']) {
    if (isObj(s[k])) walkSchema(s[k], `${ptr}/${k}`, visit);
  }
  for (const k of ['prefixItems', ...COMPOSITION]) {
    if (Array.isArray(s[k])) s[k].forEach((sub, i) => walkSchema(sub, `${ptr}/${k}/${i}`, visit));
  }
  for (const k of ['$defs', 'dependentSchemas']) {
    if (isObj(s[k])) for (const n of Object.keys(s[k])) walkSchema(s[k][n], `${ptr}/${k}/${esc(n)}`, visit);
  }
}

function walkContent(content, ptr, visit) {
  if (!isObj(content)) return;
  for (const mt of Object.keys(content)) walkSchema(content[mt]?.schema, `${ptr}/${esc(mt)}/schema`, visit);
}
function walkParam(p, ptr, visit) {
  if (!isObj(p) || p.$ref) return;
  walkSchema(p.schema, `${ptr}/schema`, visit);
  walkContent(p.content, `${ptr}/content`, visit);
}
function walkHeaders(h, ptr, visit) {
  if (!isObj(h)) return;
  for (const n of Object.keys(h)) walkParam(h[n], `${ptr}/${esc(n)}`, visit);
}
function walkResponse(r, ptr, visit) {
  if (!isObj(r) || r.$ref) return;
  walkContent(r.content, `${ptr}/content`, visit);
  walkHeaders(r.headers, `${ptr}/headers`, visit);
}
function walkRequestBody(b, ptr, visit) {
  if (!isObj(b) || b.$ref) return;
  walkContent(b.content, `${ptr}/content`, visit);
}

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

function walkDocument(doc, visit) {
  const c = doc.components ?? {};
  for (const n of Object.keys(c.schemas ?? {})) walkSchema(c.schemas[n], `#/components/schemas/${esc(n)}`, visit);
  for (const n of Object.keys(c.parameters ?? {})) walkParam(c.parameters[n], `#/components/parameters/${esc(n)}`, visit);
  for (const n of Object.keys(c.requestBodies ?? {})) walkRequestBody(c.requestBodies[n], `#/components/requestBodies/${esc(n)}`, visit);
  for (const n of Object.keys(c.responses ?? {})) walkResponse(c.responses[n], `#/components/responses/${esc(n)}`, visit);
  walkHeaders(c.headers, '#/components/headers', visit);
  for (const p of Object.keys(doc.paths ?? {})) {
    const item = doc.paths[p];
    const base = `#/paths/${esc(p)}`;
    (item.parameters ?? []).forEach((x, i) => walkParam(x, `${base}/parameters/${i}`, visit));
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      (op.parameters ?? []).forEach((x, i) => walkParam(x, `${base}/${m}/parameters/${i}`, visit));
      walkRequestBody(op.requestBody, `${base}/${m}/requestBody`, visit);
      for (const st of Object.keys(op.responses ?? {})) walkResponse(op.responses[st], `${base}/${m}/responses/${esc(st)}`, visit);
    }
  }
  for (const w of Object.keys(doc.webhooks ?? {})) {
    for (const m of METHODS) {
      const op = doc.webhooks[w]?.[m];
      if (!isObj(op)) continue;
      walkRequestBody(op.requestBody, `#/webhooks/${esc(w)}/${m}/requestBody`, visit);
      for (const st of Object.keys(op.responses ?? {})) walkResponse(op.responses[st], `#/webhooks/${esc(w)}/${m}/responses/${esc(st)}`, visit);
    }
  }
}

function classify(node) {
  const { pointer, kind, current } = node;
  if (pointer === FLATTEN_TARGET) {
    return { group: 'composition', classification: 'flatten-to-closed', proposed: 'false (after flattening)', review: 'D2', note: 'allOf [AuditEvent, detail] rewritten as one flat closed object.' };
  }
  if (pointer === FLATTEN_FOLDED) {
    return { group: 'folded', classification: 'folded-into-AuditEventDetail', proposed: 'n/a (removed)', review: 'A.2', note: 'Detail branch; its properties move into the flat AuditEventDetail.' };
  }
  if (COMPOSITION.some((k) => kind.split('+').includes(k))) {
    return { group: 'composition', classification: 'wrapper-exempt', proposed: 'none (wrapper)', review: 'D1', note: 'Composition wrapper; takes no additionalProperties; its object branches are classified as objects.' };
  }
  if (kind === 'other') {
    return { group: 'other', classification: 'UNREVIEWED', proposed: '?', review: '', note: 'Unexpected node shape.' };
  }
  if (current === 'true' || current === 'schema') {
    const r = OPEN_REVIEW[pointer];
    if (!r) return { group: 'B', classification: 'UNREVIEWED', proposed: '?', review: '', note: 'Open value with no review entry.' };
    const [cls, ref, note] = r;
    const proposed = cls === 'closed' ? (SHAPE_FROM[pointer] ? 'false (after taking the twin shape)' : 'false') : current === 'schema' ? 'schema (keep)' : 'true (keep)';
    return { group: 'B', classification: cls, proposed, review: ref, note };
  }
  if (current === 'false') return { group: 'E', classification: 'closed', proposed: 'false (unchanged)', review: 'E', note: 'Already closed.' };
  return { group: 'A', classification: 'closed', proposed: 'false', review: 'A.1', note: 'Application-owned; no value today.' };
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function getByPointer(doc, ptr) {
  return ptr.replace(/^#\//, '').split('/').reduce((o, seg) => o?.[seg.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
}

function main() {
  const args = parseArgs(process.argv);
  const text = readFileSync(args.input, 'utf8');
  const doc = YAML.parse(text);

  const nodes = [];
  walkDocument(doc, (s, ptr) => {
    const kind = kindOf(s);
    if (kind) nodes.push({ pointer: ptr, kind, current: apValue(s), properties: isObj(s.properties) ? Object.keys(s.properties).length : 0 });
  });

  const rows = nodes.map((n) => ({ ...n, ...classify(n) }));
  const errors = [];
  for (const r of rows) if (r.classification === 'UNREVIEWED') errors.push(`unreviewed: ${r.pointer} (${r.kind}, ${r.current})`);
  for (const r of rows) {
    if (r.classification === 'closed' && r.kind === 'object' && r.properties === 0 && !SHAPE_FROM[r.pointer]) {
      errors.push(`closed object with no properties and no shape source (would accept only {}): ${r.pointer}`);
    }
  }
  const seen = new Set(rows.map((r) => r.pointer));
  for (const p of [...Object.keys(OPEN_REVIEW), ...Object.keys(SHAPE_FROM), ...Object.values(SHAPE_FROM), FLATTEN_TARGET, FLATTEN_FOLDED]) if (!seen.has(p)) errors.push(`stale review entry: ${p}`);

  const count = (f) => rows.filter(f).length;
  const objectKinds = (r) => r.kind === 'object' || r.kind === 'map';
  const summary = {
    input_sha256: createHash('sha256').update(text).digest('hex'),
    scope: 'every schema node in the document: components (schemas, parameters, requestBodies, responses, headers) and inline schemas under paths and webhooks, recursively through properties, items, additionalProperties, composition branches and the other subschema keywords; $ref nodes are not nodes',
    totals: {
      all_nodes: rows.length,
      object_nodes: count(objectKinds),
      composition_nodes: count((r) => !objectKinds(r)),
    },
    objects_by_current_value: {
      absent: count((r) => objectKinds(r) && r.current === 'absent'),
      false: count((r) => objectKinds(r) && r.current === 'false'),
      true: count((r) => objectKinds(r) && r.current === 'true'),
      schema: count((r) => objectKinds(r) && r.current === 'schema'),
    },
    objects_by_kind: { object: count((r) => r.kind === 'object'), map: count((r) => r.kind === 'map') },
    composition_by_kind: Object.fromEntries(
      [...new Set(rows.filter((r) => !objectKinds(r)).map((r) => r.kind))].sort().map((k) => [k, count((r) => r.kind === k)]),
    ),
    groups: {
      appendix_A1_no_value_retained_objects: count((r) => r.group === 'A'),
      appendix_A2_no_value_folded_object_branch: count((r) => r.group === 'folded'),
      appendix_B_open_declared_objects: count((r) => r.group === 'B'),
      appendix_D_composition_nodes: count((r) => r.group === 'composition'),
      appendix_E_already_false_objects: count((r) => r.group === 'E'),
    },
    retained_objects_after_d4: {
      total: count((r) => objectKinds(r) && r.group !== 'folded') + 1, // + the flattened AuditEventDetail
      closed: count((r) => objectKinds(r) && r.group !== 'folded' && r.classification === 'closed') + 1,
      extensible: count((r) => r.classification === 'extensible'),
      provider: count((r) => r.classification === 'provider'),
      typed_maps: count((r) => r.kind === 'map' && r.group !== 'folded'),
      note: 'Retained objects = object/map nodes minus the folded AuditEventDetail/allOf/1, plus the flattened AuditEventDetail (which is a composition node today).',
    },
    errors,
  };

  mkdirSync(args.out, { recursive: true });
  const cols = ['pointer', 'kind', 'properties', 'current', 'group', 'classification', 'proposed', 'review', 'note'];
  writeFileSync(join(args.out, 'd4-inventory.json'), JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]]))), null, 2) + '\n');
  writeFileSync(join(args.out, 'd4-inventory.csv'), [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n');
  writeFileSync(join(args.out, 'd4-summary.json'), JSON.stringify(summary, null, 2) + '\n');

  if (args.revised) {
    const rev = YAML.parse(text);
    for (const r of rows) {
      if (r.group === 'folded' || r.group === 'composition') continue;
      const s = getByPointer(rev, r.pointer);
      if (SHAPE_FROM[r.pointer]) {
        const twin = getByPointer(YAML.parse(text), SHAPE_FROM[r.pointer]);
        if (twin.required) s.required = structuredClone(twin.required);
        s.properties = structuredClone(twin.properties);
      }
      if (r.classification === 'closed') s.additionalProperties = false;
      s['x-bp-object-class'] = r.classification;
    }
    const ev = rev.components.schemas.AuditEvent;
    const det = rev.components.schemas.AuditEventDetail.allOf[1];
    rev.components.schemas.AuditEventDetail = {
      type: 'object',
      description: 'One audit event with its detail fields (flattened from allOf [AuditEvent, detail] by D-4).',
      required: [...ev.required, ...(det.required ?? [])],
      additionalProperties: false,
      'x-bp-object-class': 'closed',
      properties: { ...structuredClone(ev.properties), ...structuredClone(det.properties) },
    };
    writeFileSync(args.revised, YAML.stringify(rev, { lineWidth: 0, aliasDuplicateObjects: false }));
  }

  console.log(JSON.stringify({ totals: summary.totals, objects_by_current_value: summary.objects_by_current_value, groups: summary.groups, retained_objects_after_d4: summary.retained_objects_after_d4, errors }, null, 2));
  if (errors.length) process.exit(1);
}

main();
