// Walker over every place OpenAPI 3.1 allows a Schema Object, with field validation of every OAS 3.1 object type
// (spec §2.3.2, AC-54). Ported from the B0 reference implementation
// (docs/03-build-pack/evidence/arc-001-b0/inventory.mjs, walkDocument and helpers) without changing its rules:
//   - schema locations: components (schemas, parameters, requestBodies, responses, headers, callbacks, pathItems);
//     path items in paths, webhooks, components.pathItems and callbacks, recursively; media-type schema and
//     encoding.*.headers; parameter and header schema and content;
//   - every JSON Schema 2020-12 subschema keyword, including the siblings of `$ref`; a `$ref` is never followed;
//   - an unknown field (other than `x-`) in any OAS 3.1 object type is reported as an untraversed location.
// Not validated (free-form by specification): the values of example, examples, default, const and enum;
// Example.value; Link.parameters and Link.requestBody values; name-keyed map keys.
import { esc, isObj, type Obj } from './common.ts';

export type Visit = (schema: Obj, ptr: string) => void;

export const COMPOSITION = ['oneOf', 'anyOf', 'allOf'] as const;
export const SCHEMA_SUB_ONE = [
  'items',
  'additionalProperties',
  'unevaluatedProperties',
  'unevaluatedItems',
  'not',
  'contains',
  'propertyNames',
  'if',
  'then',
  'else',
  'contentSchema',
] as const;
export const SCHEMA_SUB_MAP = [
  'properties',
  'patternProperties',
  'dependentSchemas',
  '$defs',
] as const;
export const SCHEMA_SUB_LIST = ['prefixItems', ...COMPOSITION] as const;
export const SCHEMA_OTHER = new Set([
  // core and meta-data
  '$schema',
  '$id',
  '$ref',
  '$anchor',
  '$dynamicRef',
  '$dynamicAnchor',
  '$vocabulary',
  '$comment',
  'title',
  'description',
  'default',
  'deprecated',
  'readOnly',
  'writeOnly',
  'examples',
  // validation, format, content
  'type',
  'enum',
  'const',
  'multipleOf',
  'maximum',
  'exclusiveMaximum',
  'minimum',
  'exclusiveMinimum',
  'maxLength',
  'minLength',
  'pattern',
  'maxItems',
  'minItems',
  'uniqueItems',
  'maxContains',
  'minContains',
  'maxProperties',
  'minProperties',
  'required',
  'dependentRequired',
  'format',
  'contentEncoding',
  'contentMediaType',
  // OpenAPI 3.1 schema fields
  'discriminator',
  'xml',
  'externalDocs',
  'example',
]);
const SCHEMA_FIELDS = new Set<string>([
  ...SCHEMA_SUB_ONE,
  ...SCHEMA_SUB_MAP,
  ...SCHEMA_SUB_LIST,
  ...SCHEMA_OTHER,
]);
const F = (...a: string[]): Set<string> => new Set(a);
const DISCRIMINATOR_FIELDS = F('propertyName', 'mapping');
const XML_FIELDS = F('name', 'namespace', 'prefix', 'attribute', 'wrapped');
const EXTERNAL_DOCS_FIELDS = F('description', 'url');
const MEDIA_FIELDS = F('schema', 'example', 'examples', 'encoding');
const ENCODING_FIELDS = F('contentType', 'headers', 'style', 'explode', 'allowReserved');
const PARAM_FIELDS = F(
  'name',
  'in',
  'description',
  'required',
  'deprecated',
  'allowEmptyValue',
  'style',
  'explode',
  'allowReserved',
  'schema',
  'example',
  'examples',
  'content',
);
const HEADER_FIELDS = F(
  'description',
  'required',
  'deprecated',
  'allowEmptyValue',
  'style',
  'explode',
  'allowReserved',
  'schema',
  'example',
  'examples',
  'content',
);
const RESPONSE_FIELDS = F('description', 'headers', 'content', 'links');
const REQUEST_BODY_FIELDS = F('description', 'content', 'required');
const OPERATION_FIELDS = F(
  'tags',
  'summary',
  'description',
  'externalDocs',
  'operationId',
  'parameters',
  'requestBody',
  'responses',
  'callbacks',
  'deprecated',
  'security',
  'servers',
);
export const METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;
const PATH_ITEM_FIELDS = F('$ref', 'summary', 'description', 'servers', 'parameters', ...METHODS);
const COMPONENTS_FIELDS = F(
  'schemas',
  'responses',
  'parameters',
  'examples',
  'requestBodies',
  'headers',
  'securitySchemes',
  'links',
  'callbacks',
  'pathItems',
);
const ROOT_FIELDS = F(
  'openapi',
  'info',
  'jsonSchemaDialect',
  'servers',
  'paths',
  'webhooks',
  'components',
  'security',
  'tags',
  'externalDocs',
);
const INFO_FIELDS = F(
  'title',
  'summary',
  'description',
  'termsOfService',
  'contact',
  'license',
  'version',
);
const CONTACT_FIELDS = F('name', 'url', 'email');
const LICENSE_FIELDS = F('name', 'identifier', 'url');
const SERVER_FIELDS = F('url', 'description', 'variables');
const SERVER_VARIABLE_FIELDS = F('enum', 'default', 'description');
const TAG_FIELDS = F('name', 'description', 'externalDocs');
const EXAMPLE_FIELDS = F('summary', 'description', 'value', 'externalValue');
const LINK_FIELDS = F(
  'operationRef',
  'operationId',
  'parameters',
  'requestBody',
  'description',
  'server',
);
const SECURITY_SCHEME_FIELDS = F(
  'type',
  'description',
  'name',
  'in',
  'scheme',
  'bearerFormat',
  'flows',
  'openIdConnectUrl',
);
const OAUTH_FLOWS_FIELDS = F('implicit', 'password', 'clientCredentials', 'authorizationCode');
const OAUTH_FLOW_FIELDS = F('authorizationUrl', 'tokenUrl', 'refreshUrl', 'scopes');
const REF_FIELDS = F('$ref', 'summary', 'description');
const RESPONSE_KEY = /^(default|[1-5][0-9][0-9]|[1-5]XX)$/;

const isExt = (k: string): boolean => k.startsWith('x-');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Walks the whole document, calling `visit` for every schema object; returns the untraversed locations. */
export function walkDocument(doc: unknown, visit: Visit): string[] {
  const untraversed: string[] = [];
  const checkFields = (o: unknown, allowed: Set<string>, ptr: string, what: string): void => {
    if (!isObj(o)) return;
    for (const k of Object.keys(o))
      if (!isExt(k) && !allowed.has(k))
        untraversed.push(`${ptr}/${esc(k)} (unknown ${what} field)`);
  };
  const bad = (ptr: string, msg: string): void => {
    untraversed.push(`${ptr} (${msg})`);
  };
  const isRef = (o: unknown, ptr: string): boolean => {
    if (isObj(o) && typeof o.$ref === 'string') {
      checkFields(o, REF_FIELDS, ptr, 'reference');
      return true;
    }
    return false;
  };
  const eachMap = (
    m: unknown,
    ptr: string,
    fn: (v: unknown, p: string, k: string) => void,
  ): void => {
    if (isObj(m)) for (const k of Object.keys(m)) if (!isExt(k)) fn(m[k], `${ptr}/${esc(k)}`, k);
  };

  const walkSchema = (s: unknown, ptr: string): void => {
    if (!isObj(s)) return; // boolean schemas are not object nodes
    checkFields(s, SCHEMA_FIELDS, ptr, 'schema');
    checkFields(s.discriminator, DISCRIMINATOR_FIELDS, `${ptr}/discriminator`, 'discriminator');
    checkFields(s.xml, XML_FIELDS, `${ptr}/xml`, 'xml');
    checkFields(s.externalDocs, EXTERNAL_DOCS_FIELDS, `${ptr}/externalDocs`, 'external docs');
    visit(s, ptr);
    if (isObj(s.properties))
      for (const k of Object.keys(s.properties))
        walkSchema(s.properties[k], `${ptr}/properties/${esc(k)}`);
    if (isObj(s.patternProperties))
      for (const k of Object.keys(s.patternProperties))
        walkSchema(s.patternProperties[k], `${ptr}/patternProperties/${esc(k)}`);
    for (const k of SCHEMA_SUB_ONE) if (isObj(s[k])) walkSchema(s[k], `${ptr}/${k}`);
    for (const k of SCHEMA_SUB_LIST)
      arr(s[k]).forEach((sub, i) => walkSchema(sub, `${ptr}/${k}/${i}`));
    for (const k of ['$defs', 'dependentSchemas']) {
      const m = s[k];
      if (isObj(m)) for (const n of Object.keys(m)) walkSchema(m[n], `${ptr}/${k}/${esc(n)}`);
    }
  };
  const walkServers = (list: unknown, ptr: string): void => {
    arr(list).forEach((sv, i) => {
      checkFields(sv, SERVER_FIELDS, `${ptr}/${i}`, 'server');
      eachMap(isObj(sv) ? sv.variables : undefined, `${ptr}/${i}/variables`, (v, p) =>
        checkFields(v, SERVER_VARIABLE_FIELDS, p, 'server variable'),
      );
    });
  };
  const walkSecurity = (list: unknown, ptr: string): void => {
    arr(list).forEach((req, i) => {
      if (!isObj(req)) return bad(`${ptr}/${i}`, 'security requirement is not an object');
      for (const k of Object.keys(req)) {
        const v = req[k];
        if (!Array.isArray(v) || v.some((x) => typeof x !== 'string'))
          bad(`${ptr}/${i}/${esc(k)}`, 'security requirement value is not an array of strings');
      }
    });
  };
  const walkExamples = (m: unknown, ptr: string): void => {
    eachMap(m, ptr, (e, p) => {
      if (!isRef(e, p)) checkFields(e, EXAMPLE_FIELDS, p, 'example');
    });
  };
  const walkLink = (l: unknown, ptr: string): void => {
    if (isRef(l, ptr)) return;
    checkFields(l, LINK_FIELDS, ptr, 'link');
    if (isObj(l) && isObj(l.server)) {
      checkFields(l.server, SERVER_FIELDS, `${ptr}/server`, 'server');
      eachMap(l.server.variables, `${ptr}/server/variables`, (v, p) =>
        checkFields(v, SERVER_VARIABLE_FIELDS, p, 'server variable'),
      );
    }
  };
  const walkSecurityScheme = (sc: unknown, ptr: string): void => {
    if (isRef(sc, ptr)) return;
    checkFields(sc, SECURITY_SCHEME_FIELDS, ptr, 'security scheme');
    if (isObj(sc) && isObj(sc.flows)) {
      checkFields(sc.flows, OAUTH_FLOWS_FIELDS, `${ptr}/flows`, 'OAuth flows');
      eachMap(sc.flows, `${ptr}/flows`, (f, p) =>
        checkFields(f, OAUTH_FLOW_FIELDS, p, 'OAuth flow'),
      );
    }
  };
  const walkHeaders = (h: unknown, ptr: string): void => {
    eachMap(h, ptr, (x, p) => walkParam(x, p, HEADER_FIELDS, 'header'));
  };
  const walkContent = (content: unknown, ptr: string): void => {
    if (!isObj(content)) return;
    for (const mt of Object.keys(content)) {
      const m = content[mt];
      const mp = `${ptr}/${esc(mt)}`;
      checkFields(m, MEDIA_FIELDS, mp, 'media type');
      if (!isObj(m)) continue;
      walkSchema(m.schema, `${mp}/schema`);
      walkExamples(m.examples, `${mp}/examples`);
      eachMap(m.encoding, `${mp}/encoding`, (e, p) => {
        checkFields(e, ENCODING_FIELDS, p, 'encoding');
        if (isObj(e)) walkHeaders(e.headers, `${p}/headers`);
      });
    }
  };
  const walkParam = (p: unknown, ptr: string, fields = PARAM_FIELDS, what = 'parameter'): void => {
    if (!isObj(p) || isRef(p, ptr)) return;
    checkFields(p, fields, ptr, what);
    walkSchema(p.schema, `${ptr}/schema`);
    walkContent(p.content, `${ptr}/content`);
    walkExamples(p.examples, `${ptr}/examples`);
  };
  const walkResponse = (r: unknown, ptr: string): void => {
    if (!isObj(r) || isRef(r, ptr)) return;
    checkFields(r, RESPONSE_FIELDS, ptr, 'response');
    walkContent(r.content, `${ptr}/content`);
    walkHeaders(r.headers, `${ptr}/headers`);
    eachMap(r.links, `${ptr}/links`, walkLink);
  };
  const walkRequestBody = (b: unknown, ptr: string): void => {
    if (!isObj(b) || isRef(b, ptr)) return;
    checkFields(b, REQUEST_BODY_FIELDS, ptr, 'request body');
    walkContent(b.content, `${ptr}/content`);
  };
  const walkCallback = (cb: unknown, ptr: string): void => {
    if (!isObj(cb) || isRef(cb, ptr)) return;
    eachMap(cb, ptr, (item, p) => walkPathItem(item, p));
  };
  const walkPathItem = (item: unknown, base: string): void => {
    if (!isObj(item)) return;
    checkFields(item, PATH_ITEM_FIELDS, base, 'path item');
    walkServers(item.servers, `${base}/servers`);
    arr(item.parameters).forEach((x, i) => walkParam(x, `${base}/parameters/${i}`));
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      const opPtr = `${base}/${m}`;
      checkFields(op, OPERATION_FIELDS, opPtr, 'operation');
      checkFields(op.externalDocs, EXTERNAL_DOCS_FIELDS, `${opPtr}/externalDocs`, 'external docs');
      walkServers(op.servers, `${opPtr}/servers`);
      walkSecurity(op.security, `${opPtr}/security`);
      arr(op.parameters).forEach((x, i) => walkParam(x, `${opPtr}/parameters/${i}`));
      walkRequestBody(op.requestBody, `${opPtr}/requestBody`);
      eachMap(op.responses, `${opPtr}/responses`, (r, p, st) => {
        if (!RESPONSE_KEY.test(st)) bad(p, 'unknown responses key');
        walkResponse(r, p);
      });
      eachMap(op.callbacks, `${opPtr}/callbacks`, (cb, p) => walkCallback(cb, p));
    }
  };

  if (!isObj(doc)) {
    bad('#', 'document is not an object');
    return untraversed;
  }
  checkFields(doc, ROOT_FIELDS, '#', 'document');
  if (isObj(doc.info)) {
    checkFields(doc.info, INFO_FIELDS, '#/info', 'info');
    checkFields(doc.info.contact, CONTACT_FIELDS, '#/info/contact', 'contact');
    checkFields(doc.info.license, LICENSE_FIELDS, '#/info/license', 'license');
  }
  walkServers(doc.servers, '#/servers');
  walkSecurity(doc.security, '#/security');
  checkFields(doc.externalDocs, EXTERNAL_DOCS_FIELDS, '#/externalDocs', 'external docs');
  arr(doc.tags).forEach((t, i) => {
    checkFields(t, TAG_FIELDS, `#/tags/${i}`, 'tag');
    if (isObj(t))
      checkFields(
        t.externalDocs,
        EXTERNAL_DOCS_FIELDS,
        `#/tags/${i}/externalDocs`,
        'external docs',
      );
  });
  const c = isObj(doc.components) ? doc.components : {};
  checkFields(c, COMPONENTS_FIELDS, '#/components', 'components');
  const names = (m: unknown): string[] => (isObj(m) ? Object.keys(m) : []);
  const at = (m: unknown, k: string): unknown => (isObj(m) ? m[k] : undefined);
  for (const n of names(c.schemas)) walkSchema(at(c.schemas, n), `#/components/schemas/${esc(n)}`);
  for (const n of names(c.parameters))
    walkParam(at(c.parameters, n), `#/components/parameters/${esc(n)}`);
  for (const n of names(c.requestBodies))
    walkRequestBody(at(c.requestBodies, n), `#/components/requestBodies/${esc(n)}`);
  for (const n of names(c.responses))
    walkResponse(at(c.responses, n), `#/components/responses/${esc(n)}`);
  walkHeaders(c.headers, '#/components/headers');
  walkExamples(c.examples, '#/components/examples');
  eachMap(c.links, '#/components/links', walkLink);
  eachMap(c.securitySchemes, '#/components/securitySchemes', walkSecurityScheme);
  for (const n of names(c.callbacks))
    walkCallback(at(c.callbacks, n), `#/components/callbacks/${esc(n)}`);
  for (const n of names(c.pathItems))
    walkPathItem(at(c.pathItems, n), `#/components/pathItems/${esc(n)}`);
  for (const p of names(doc.paths)) {
    if (isExt(p)) continue;
    if (!p.startsWith('/')) bad(`#/paths/${esc(p)}`, 'paths key does not start with /');
    walkPathItem(at(doc.paths, p), `#/paths/${esc(p)}`);
  }
  for (const w of names(doc.webhooks)) walkPathItem(at(doc.webhooks, w), `#/webhooks/${esc(w)}`);
  return untraversed;
}

export const typesOf = (s: Obj): unknown[] =>
  Array.isArray(s.type) ? s.type : s.type === undefined ? [] : [s.type];

export const compositionKeys = (s: Obj): string[] => COMPOSITION.filter((k) => Array.isArray(s[k]));

/**
 * Composition node (spec §2.3.2): a schema whose own keywords are oneOf, anyOf or allOf, with no `type: object`
 * (or type array containing it) and no `properties`.
 */
export const isCompositionNode = (s: Obj): boolean =>
  compositionKeys(s).length > 0 && !typesOf(s).includes('object') && !isObj(s.properties);

/**
 * Object node (spec §2.3.2, AC-54): `type: object`, a type array containing `object`, or `properties`; or, not
 * being a composition node, a node whose own keywords include `additionalProperties` (the AC-54 `$ref` rule).
 */
export const isObjectNode = (s: Obj): boolean =>
  typesOf(s).includes('object') ||
  isObj(s.properties) ||
  (!isCompositionNode(s) && Object.hasOwn(s, 'additionalProperties'));
