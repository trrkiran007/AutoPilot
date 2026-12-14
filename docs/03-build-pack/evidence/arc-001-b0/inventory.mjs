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
//   node inventory.mjs --input <file.yaml> --walk-only 1     (walker self-test: list nodes and untraversed fields)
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

// After C-1 (spec AC-53: "the C-1 PR moves the script's review entries for AuditEventDetail to their flattened
// pointers"). Once AuditEventDetail is flat, the three Appendix B entries under the folded branch (B25-B27) live
// at AuditEventDetail/properties/<name>. Each review entry is matched at its approved pointer OR at its flattened
// pointer, so the same reviewed data classifies both the approved (pre-C-1) contract and the C-1 contract.
const FLATTEN_PREFIX_BEFORE = `${FLATTEN_FOLDED}/properties/`;
const FLATTEN_PREFIX_AFTER = `${FLATTEN_TARGET}/properties/`;
const afterFlatten = (p) => (p.startsWith(FLATTEN_PREFIX_BEFORE) ? FLATTEN_PREFIX_AFTER + p.slice(FLATTEN_PREFIX_BEFORE.length) : p);
const OPEN_REVIEW_FLAT = Object.fromEntries(Object.entries(OPEN_REVIEW).map(([k, v]) => [afterFlatten(k), v]));
let FLATTENED = false; // set in main(): true when the input contract already has AuditEventDetail flattened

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
  if (!a.input || (!a.out && a['walk-only'] === undefined)) {
    console.error('usage: node inventory.mjs --input <openapi.yaml> (--out <dir> [--revised <file>] | --walk-only 1)');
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
  return null; // not an object or composition node (string, array, `$ref` with annotations only, ...)
}

// ---------------------------------------------------------------------------------------------------------------
// Walker. Traverses every place OpenAPI 3.1 allows a Schema Object, and validates the field names of every
// OpenAPI 3.1 object type, so nothing it does not know can be skipped silently.
//
// OAS 3.1 schema locations, all traversed:
//   components.schemas; Parameter.schema and Parameter.content; Header.schema and Header.content;
//   MediaType.schema and MediaType.encoding.*.headers; RequestBody.content; Response.content and Response.headers;
//   Operation.parameters, requestBody, responses and callbacks (Callback = map of expressions to Path Items);
//   Path Item parameters and operations, in paths, webhooks, components.pathItems and callbacks;
//   components.parameters, requestBodies, responses, headers, callbacks and pathItems.
// JSON Schema 2020-12 subschema keywords, all traversed: properties, patternProperties, additionalProperties,
//   unevaluatedProperties, propertyNames, items, prefixItems, contains, unevaluatedItems, allOf, anyOf, oneOf, not,
//   if, then, else, dependentSchemas, $defs, contentSchema.
//
// `$ref` in a schema. JSON Schema 2020-12 (and so OAS 3.1) allows keywords next to `$ref`. The rule here:
//   - the `$ref` itself is never followed (its target is counted where it is defined);
//   - the node counts as an object or composition node in its own right only if its OWN keywords make it one
//     (`type: object` or a type array containing it, `properties`, `additionalProperties`, or oneOf/anyOf/allOf),
//     exactly as for a node without `$ref` (kindOf ignores `$ref`); `$ref` plus annotations only (description,
//     title, ...) is not a node;
//   - every sibling subschema keyword is always traversed, so an inline object under a sibling `properties`,
//     `allOf`, `items`, ... is found.
//
// Field validation (the "untraversed location" safeguard). Every object of these OAS 3.1 types is checked against
// the fields the specification defines for it (plus `x-` extensions; Reference Objects allow `$ref`, `summary` and
// `description`): OpenAPI (root), Info, Contact, License, Server, Server Variable, Components, Paths (keys must start
// with `/`), Path Item, Operation, External Documentation, Parameter, Request Body, Media Type, Encoding, Responses
// (keys must be `default`, a status code or a range such as `2XX`), Response, Callback, Example, Link, Header, Tag,
// Reference, Schema (JSON Schema 2020-12 core, applicator, validation, meta-data, format, content and unevaluated
// vocabularies, plus the OAS fields), Discriminator, XML, Security Scheme, OAuth Flows, OAuth Flow, Security
// Requirement (value must be an array of strings). An unknown field is an error naming its pointer.
// Not checked, because the specification leaves them free-form: the VALUES of example, examples (in schemas),
// default, const and enum; Example.value; Link.parameters and Link.requestBody values; Server Variable enum
// values; map keys that are names (component names, property names, media types, header names, callback
// expressions, security scheme names, OAuth scope names).
// ---------------------------------------------------------------------------------------------------------------
const untraversed = [];
const isExt = (k) => k.startsWith('x-');
const F = (...a) => new Set(a);
function checkFields(o, allowed, ptr, what) {
  if (!isObj(o)) return;
  for (const k of Object.keys(o)) if (!isExt(k) && !allowed.has(k)) untraversed.push(`${ptr}/${esc(k)} (unknown ${what} field)`);
}
function bad(ptr, msg) { untraversed.push(`${ptr} (${msg})`); }
const REF_FIELDS = F('$ref', 'summary', 'description');
// For OpenAPI objects that may be a Reference Object: returns true if it was a reference (already checked).
function isRef(o, ptr) {
  if (isObj(o) && typeof o.$ref === 'string') { checkFields(o, REF_FIELDS, ptr, 'reference'); return true; }
  return false;
}
const eachMap = (m, ptr, fn) => { if (isObj(m)) for (const k of Object.keys(m)) if (!isExt(k)) fn(m[k], `${ptr}/${esc(k)}`, k); };

// Order matches the first version of this script, so existing rows keep their order.
const SCHEMA_SUB_ONE = ['items', 'additionalProperties', 'unevaluatedProperties', 'unevaluatedItems', 'not', 'contains', 'propertyNames', 'if', 'then', 'else', 'contentSchema'];
const SCHEMA_SUB_MAP = ['properties', 'patternProperties', 'dependentSchemas', '$defs'];
const SCHEMA_SUB_LIST = ['prefixItems', ...COMPOSITION];
const SCHEMA_OTHER = new Set([
  // core and meta-data
  '$schema', '$id', '$ref', '$anchor', '$dynamicRef', '$dynamicAnchor', '$vocabulary', '$comment',
  'title', 'description', 'default', 'deprecated', 'readOnly', 'writeOnly', 'examples',
  // validation, format, content
  'type', 'enum', 'const', 'multipleOf', 'maximum', 'exclusiveMaximum', 'minimum', 'exclusiveMinimum',
  'maxLength', 'minLength', 'pattern', 'maxItems', 'minItems', 'uniqueItems', 'maxContains', 'minContains',
  'maxProperties', 'minProperties', 'required', 'dependentRequired', 'format', 'contentEncoding', 'contentMediaType',
  // OpenAPI 3.1 schema fields
  'discriminator', 'xml', 'externalDocs', 'example',
]);
const SCHEMA_FIELDS = new Set([...SCHEMA_SUB_ONE, ...SCHEMA_SUB_MAP, ...SCHEMA_SUB_LIST, ...SCHEMA_OTHER]);
const DISCRIMINATOR_FIELDS = F('propertyName', 'mapping');
const XML_FIELDS = F('name', 'namespace', 'prefix', 'attribute', 'wrapped');
const EXTERNAL_DOCS_FIELDS = F('description', 'url');

// Schema-aware walk: only schema positions.
function walkSchema(s, ptr, visit) {
  if (typeof s === 'boolean') return; // `true`/`false` schemas are not object nodes
  if (!isObj(s)) return;
  checkFields(s, SCHEMA_FIELDS, ptr, 'schema');
  checkFields(s.discriminator, DISCRIMINATOR_FIELDS, `${ptr}/discriminator`, 'discriminator');
  checkFields(s.xml, XML_FIELDS, `${ptr}/xml`, 'xml');
  checkFields(s.externalDocs, EXTERNAL_DOCS_FIELDS, `${ptr}/externalDocs`, 'external docs');
  // `$ref` is not followed. The node is visited either way; kindOf() decides from its own keywords whether it is an
  // object or composition node (`$ref` plus annotations only is not). Siblings are always traversed below.
  visit(s, ptr);
  if (isObj(s.properties)) for (const k of Object.keys(s.properties)) walkSchema(s.properties[k], `${ptr}/properties/${esc(k)}`, visit);
  if (isObj(s.patternProperties)) for (const k of Object.keys(s.patternProperties)) walkSchema(s.patternProperties[k], `${ptr}/patternProperties/${esc(k)}`, visit);
  for (const k of SCHEMA_SUB_ONE) if (isObj(s[k])) walkSchema(s[k], `${ptr}/${k}`, visit);
  for (const k of SCHEMA_SUB_LIST) if (Array.isArray(s[k])) s[k].forEach((sub, i) => walkSchema(sub, `${ptr}/${k}/${i}`, visit));
  for (const k of ['$defs', 'dependentSchemas']) if (isObj(s[k])) for (const n of Object.keys(s[k])) walkSchema(s[k][n], `${ptr}/${k}/${esc(n)}`, visit);
}

const MEDIA_FIELDS = F('schema', 'example', 'examples', 'encoding');
const ENCODING_FIELDS = F('contentType', 'headers', 'style', 'explode', 'allowReserved');
const PARAM_FIELDS = F('name', 'in', 'description', 'required', 'deprecated', 'allowEmptyValue', 'style', 'explode', 'allowReserved', 'schema', 'example', 'examples', 'content');
const HEADER_FIELDS = F('description', 'required', 'deprecated', 'allowEmptyValue', 'style', 'explode', 'allowReserved', 'schema', 'example', 'examples', 'content');
const RESPONSE_FIELDS = F('description', 'headers', 'content', 'links');
const REQUEST_BODY_FIELDS = F('description', 'content', 'required');
const OPERATION_FIELDS = F('tags', 'summary', 'description', 'externalDocs', 'operationId', 'parameters', 'requestBody', 'responses', 'callbacks', 'deprecated', 'security', 'servers');
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const PATH_ITEM_FIELDS = F('$ref', 'summary', 'description', 'servers', 'parameters', ...METHODS);
const COMPONENTS_FIELDS = F('schemas', 'responses', 'parameters', 'examples', 'requestBodies', 'headers', 'securitySchemes', 'links', 'callbacks', 'pathItems');
const ROOT_FIELDS = F('openapi', 'info', 'jsonSchemaDialect', 'servers', 'paths', 'webhooks', 'components', 'security', 'tags', 'externalDocs');
const INFO_FIELDS = F('title', 'summary', 'description', 'termsOfService', 'contact', 'license', 'version');
const CONTACT_FIELDS = F('name', 'url', 'email');
const LICENSE_FIELDS = F('name', 'identifier', 'url');
const SERVER_FIELDS = F('url', 'description', 'variables');
const SERVER_VARIABLE_FIELDS = F('enum', 'default', 'description');
const TAG_FIELDS = F('name', 'description', 'externalDocs');
const EXAMPLE_FIELDS = F('summary', 'description', 'value', 'externalValue');
const LINK_FIELDS = F('operationRef', 'operationId', 'parameters', 'requestBody', 'description', 'server');
const SECURITY_SCHEME_FIELDS = F('type', 'description', 'name', 'in', 'scheme', 'bearerFormat', 'flows', 'openIdConnectUrl');
const OAUTH_FLOWS_FIELDS = F('implicit', 'password', 'clientCredentials', 'authorizationCode');
const OAUTH_FLOW_FIELDS = F('authorizationUrl', 'tokenUrl', 'refreshUrl', 'scopes');
const RESPONSE_KEY = /^(default|[1-5][0-9][0-9]|[1-5]XX)$/;

function walkServers(list, ptr) {
  if (!Array.isArray(list)) return;
  list.forEach((sv, i) => {
    checkFields(sv, SERVER_FIELDS, `${ptr}/${i}`, 'server');
    eachMap(sv?.variables, `${ptr}/${i}/variables`, (v, p) => checkFields(v, SERVER_VARIABLE_FIELDS, p, 'server variable'));
  });
}
function walkSecurity(list, ptr) {
  if (!Array.isArray(list)) return;
  list.forEach((req, i) => {
    if (!isObj(req)) return bad(`${ptr}/${i}`, 'security requirement is not an object');
    for (const k of Object.keys(req)) if (!Array.isArray(req[k]) || req[k].some((x) => typeof x !== 'string')) bad(`${ptr}/${i}/${esc(k)}`, 'security requirement value is not an array of strings');
  });
}
function walkExamples(m, ptr) { eachMap(m, ptr, (e, p) => { if (!isRef(e, p)) checkFields(e, EXAMPLE_FIELDS, p, 'example'); }); }
function walkLink(l, ptr) {
  if (isRef(l, ptr)) return;
  checkFields(l, LINK_FIELDS, ptr, 'link');
  if (isObj(l?.server)) {
    checkFields(l.server, SERVER_FIELDS, `${ptr}/server`, 'server');
    eachMap(l.server.variables, `${ptr}/server/variables`, (v, p) => checkFields(v, SERVER_VARIABLE_FIELDS, p, 'server variable'));
  }
}
function walkSecurityScheme(sc, ptr) {
  if (isRef(sc, ptr)) return;
  checkFields(sc, SECURITY_SCHEME_FIELDS, ptr, 'security scheme');
  if (isObj(sc?.flows)) {
    checkFields(sc.flows, OAUTH_FLOWS_FIELDS, `${ptr}/flows`, 'OAuth flows');
    eachMap(sc.flows, `${ptr}/flows`, (f, p) => checkFields(f, OAUTH_FLOW_FIELDS, p, 'OAuth flow'));
  }
}
function walkContent(content, ptr, visit) {
  if (!isObj(content)) return;
  for (const mt of Object.keys(content)) {
    const m = content[mt];
    const mp = `${ptr}/${esc(mt)}`;
    checkFields(m, MEDIA_FIELDS, mp, 'media type');
    walkSchema(m?.schema, `${mp}/schema`, visit);
    walkExamples(m?.examples, `${mp}/examples`);
    eachMap(m?.encoding, `${mp}/encoding`, (e, p) => {
      checkFields(e, ENCODING_FIELDS, p, 'encoding');
      walkHeaders(e?.headers, `${p}/headers`, visit);
    });
  }
}
function walkParam(p, ptr, visit, fields = PARAM_FIELDS, what = 'parameter') {
  if (!isObj(p) || isRef(p, ptr)) return;
  checkFields(p, fields, ptr, what);
  walkSchema(p.schema, `${ptr}/schema`, visit);
  walkContent(p.content, `${ptr}/content`, visit);
  walkExamples(p.examples, `${ptr}/examples`);
}
function walkHeaders(h, ptr, visit) {
  eachMap(h, ptr, (x, p) => walkParam(x, p, visit, HEADER_FIELDS, 'header'));
}
function walkResponse(r, ptr, visit) {
  if (!isObj(r) || isRef(r, ptr)) return;
  checkFields(r, RESPONSE_FIELDS, ptr, 'response');
  walkContent(r.content, `${ptr}/content`, visit);
  walkHeaders(r.headers, `${ptr}/headers`, visit);
  eachMap(r.links, `${ptr}/links`, walkLink);
}
function walkRequestBody(b, ptr, visit) {
  if (!isObj(b) || isRef(b, ptr)) return;
  checkFields(b, REQUEST_BODY_FIELDS, ptr, 'request body');
  walkContent(b.content, `${ptr}/content`, visit);
}
function walkCallback(cb, ptr, visit) {
  if (!isObj(cb) || isRef(cb, ptr)) return;
  eachMap(cb, ptr, (item, p) => walkPathItem(item, p, visit));
}
function walkPathItem(item, base, visit) {
  if (!isObj(item)) return;
  checkFields(item, PATH_ITEM_FIELDS, base, 'path item');
  walkServers(item.servers, `${base}/servers`);
  (item.parameters ?? []).forEach((x, i) => walkParam(x, `${base}/parameters/${i}`, visit));
  for (const m of METHODS) {
    const op = item[m];
    if (!isObj(op)) continue;
    const op_ = `${base}/${m}`;
    checkFields(op, OPERATION_FIELDS, op_, 'operation');
    checkFields(op.externalDocs, EXTERNAL_DOCS_FIELDS, `${op_}/externalDocs`, 'external docs');
    walkServers(op.servers, `${op_}/servers`);
    walkSecurity(op.security, `${op_}/security`);
    (op.parameters ?? []).forEach((x, i) => walkParam(x, `${op_}/parameters/${i}`, visit));
    walkRequestBody(op.requestBody, `${op_}/requestBody`, visit);
    eachMap(op.responses, `${op_}/responses`, (r, p, st) => {
      if (!RESPONSE_KEY.test(st)) bad(p, 'unknown responses key');
      walkResponse(r, p, visit);
    });
    eachMap(op.callbacks, `${op_}/callbacks`, (cb, p) => walkCallback(cb, p, visit));
  }
}

function walkDocument(doc, visit) {
  checkFields(doc, ROOT_FIELDS, '#', 'document');
  if (isObj(doc.info)) {
    checkFields(doc.info, INFO_FIELDS, '#/info', 'info');
    checkFields(doc.info.contact, CONTACT_FIELDS, '#/info/contact', 'contact');
    checkFields(doc.info.license, LICENSE_FIELDS, '#/info/license', 'license');
  }
  walkServers(doc.servers, '#/servers');
  walkSecurity(doc.security, '#/security');
  checkFields(doc.externalDocs, EXTERNAL_DOCS_FIELDS, '#/externalDocs', 'external docs');
  (doc.tags ?? []).forEach((t, i) => {
    checkFields(t, TAG_FIELDS, `#/tags/${i}`, 'tag');
    checkFields(t?.externalDocs, EXTERNAL_DOCS_FIELDS, `#/tags/${i}/externalDocs`, 'external docs');
  });
  const c = doc.components ?? {};
  checkFields(c, COMPONENTS_FIELDS, '#/components', 'components');
  for (const n of Object.keys(c.schemas ?? {})) walkSchema(c.schemas[n], `#/components/schemas/${esc(n)}`, visit);
  for (const n of Object.keys(c.parameters ?? {})) walkParam(c.parameters[n], `#/components/parameters/${esc(n)}`, visit);
  for (const n of Object.keys(c.requestBodies ?? {})) walkRequestBody(c.requestBodies[n], `#/components/requestBodies/${esc(n)}`, visit);
  for (const n of Object.keys(c.responses ?? {})) walkResponse(c.responses[n], `#/components/responses/${esc(n)}`, visit);
  walkHeaders(c.headers, '#/components/headers', visit);
  walkExamples(c.examples, '#/components/examples');
  eachMap(c.links, '#/components/links', walkLink);
  eachMap(c.securitySchemes, '#/components/securitySchemes', walkSecurityScheme);
  for (const n of Object.keys(c.callbacks ?? {})) walkCallback(c.callbacks[n], `#/components/callbacks/${esc(n)}`, visit);
  for (const n of Object.keys(c.pathItems ?? {})) walkPathItem(c.pathItems[n], `#/components/pathItems/${esc(n)}`, visit);
  for (const p of Object.keys(doc.paths ?? {})) {
    if (isExt(p)) continue;
    if (!p.startsWith('/')) bad(`#/paths/${esc(p)}`, 'paths key does not start with /');
    walkPathItem(doc.paths[p], `#/paths/${esc(p)}`, visit);
  }
  for (const w of Object.keys(doc.webhooks ?? {})) walkPathItem(doc.webhooks[w], `#/webhooks/${esc(w)}`, visit);
}

function classify(node) {
  const { pointer, kind, current } = node;
  if (pointer === FLATTEN_TARGET && !FLATTENED) {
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
    const r = OPEN_REVIEW[pointer] ?? (FLATTENED ? OPEN_REVIEW_FLAT[pointer] : undefined);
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

  if (args['walk-only'] !== undefined) {
    // Walker self-test mode (no review checks, writes nothing): node list and untraversed locations.
    for (const n of nodes) console.log(`${n.kind}\t${n.current}\t${n.pointer}`);
    for (const u of untraversed) console.log(`UNTRAVERSED\t${u}`);
    process.exit(untraversed.length ? 1 : 0);
  }
  FLATTENED = nodes.some((n) => n.pointer === FLATTEN_TARGET && n.kind === 'object') && !nodes.some((n) => n.pointer === FLATTEN_FOLDED);
  const rows = nodes.map((n) => ({ ...n, ...classify(n) }));
  const errors = [];
  for (const u of untraversed) errors.push(`untraversed location: ${u}`);
  for (const r of rows) if (r.classification === 'UNREVIEWED') errors.push(`unreviewed: ${r.pointer} (${r.kind}, ${r.current})`);
  for (const r of rows) {
    if (r.classification === 'closed' && r.kind === 'object' && r.properties === 0 && !SHAPE_FROM[r.pointer]) {
      errors.push(`closed object with no properties and no shape source (would accept only {}): ${r.pointer}`);
    }
  }
  const seen = new Set(rows.map((r) => r.pointer));
  const reviewPointers = FLATTENED
    ? [...Object.keys(OPEN_REVIEW).map(afterFlatten), ...Object.keys(SHAPE_FROM), ...Object.values(SHAPE_FROM), FLATTEN_TARGET]
    : [...Object.keys(OPEN_REVIEW), ...Object.keys(SHAPE_FROM), ...Object.values(SHAPE_FROM), FLATTEN_TARGET, FLATTEN_FOLDED];
  for (const p of reviewPointers) if (!seen.has(p)) errors.push(`stale review entry: ${p}`);
  // x-bp-object-class, where the contract declares it (C-1 onwards), must equal the reviewed classification, and a
  // closed node must declare `false`. Once any node declares it, every object node must, and no wrapper may.
  const declared = new Map();
  walkDocument(doc, (s, ptr) => { if (typeof s['x-bp-object-class'] === 'string' || 'x-bp-object-class' in s) declared.set(ptr, s['x-bp-object-class']); });
  if (declared.size) {
    for (const r of rows) {
      const isObjectRow = r.kind === 'object' || r.kind === 'map';
      if (isObjectRow && r.group !== 'folded') {
        const want = r.classification === 'flatten-to-closed' ? 'closed' : r.classification;
        if (declared.get(r.pointer) !== want) errors.push(`x-bp-object-class mismatch: ${r.pointer} declares ${declared.get(r.pointer)}, reviewed ${want}`);
        if (want === 'closed' && r.current !== 'false') errors.push(`closed but additionalProperties is ${r.current}: ${r.pointer}`);
      } else if (declared.has(r.pointer)) errors.push(`composition wrapper declares x-bp-object-class: ${r.pointer}`);
    }
  }

  const count = (f) => rows.filter(f).length;
  const objectKinds = (r) => r.kind === 'object' || r.kind === 'map';
  const summary = {
    input_sha256: createHash('sha256').update(text).digest('hex'),
    scope: 'every Schema Object location of OpenAPI 3.1: components (schemas, parameters, requestBodies, responses, headers, callbacks, pathItems), paths and webhooks (path-item and operation parameters, request bodies, responses, response headers, callbacks recursively), media-type schemas and encoding headers, parameter and header content; recursively through every JSON Schema 2020-12 subschema keyword, including the siblings of $ref (a $ref is never followed; a node with $ref counts only if its own keywords make it an object or composition node); field names of every OAS 3.1 object type validated (unknown field fails the run); free-form values (examples, defaults, enums, const, link parameters) and name-keyed map keys not validated',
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
      total: count((r) => objectKinds(r) && r.group !== 'folded') + (FLATTENED ? 0 : 1), // + the flattened AuditEventDetail, before C-1
      closed: count((r) => objectKinds(r) && r.group !== 'folded' && r.classification === 'closed') + (FLATTENED ? 0 : 1),
      extensible: count((r) => r.classification === 'extensible'),
      provider: count((r) => r.classification === 'provider'),
      typed_maps: count((r) => r.kind === 'map' && r.group !== 'folded'),
      note: FLATTENED
        ? 'Retained objects = object/map nodes (AuditEventDetail is already flattened in this contract).'
        : 'Retained objects = object/map nodes minus the folded AuditEventDetail/allOf/1, plus the flattened AuditEventDetail (which is a composition node today).',
    },
    errors,
  };

  mkdirSync(args.out, { recursive: true });
  const cols = ['pointer', 'kind', 'properties', 'current', 'group', 'classification', 'proposed', 'review', 'note'];
  writeFileSync(join(args.out, 'd4-inventory.json'), JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]]))), null, 2) + '\n');
  writeFileSync(join(args.out, 'd4-inventory.csv'), [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n');
  writeFileSync(join(args.out, 'd4-summary.json'), JSON.stringify(summary, null, 2) + '\n');

  if (args.revised && FLATTENED) {
    console.error('--revised applies D-4 to the approved (pre-C-1) contract; this input is already flattened');
    process.exit(2);
  }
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
