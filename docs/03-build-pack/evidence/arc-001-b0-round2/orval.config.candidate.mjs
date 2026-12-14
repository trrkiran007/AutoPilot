// ARC-001 B0 round 2: CANDIDATE orval configuration (evidence only; not locked, not adopted; the owner decides).
// = round-1 config (../arc-001-b0/orval.config.mjs) + `exactOptional: true` (T7: z.output then matches the
// openapi-typescript types under exactOptionalPropertyTypes) + two schemaExtension refinements that close the two looseness
// classes round 2 found on request bodies: `minProperties` (orval: "is not validated") and `format: uri` (zod's
// `url()` accepts what RFC 3986 rejects). The URI test is ajv-formats 3.0.1's own `uri` check (MIT), so zod and the
// Ajv oracle use one grammar. `unsupported` stays at its default ('warn', silent): with 'error', orval 8.53.0 still
// reports `minProperties` as unvalidated even when this refinement covers it, so generation would fail. The
// unsupported-scan.mjs run (with 'error', on the round-1 config) is what lists the constructs orval cannot validate.
import base from '../arc-001-b0/orval.config.mjs';

// ajv-formats 3.0.1 dist/formats.js `URI` (line 174) and `NOT_URI_FRAGMENT` (line 173), copied verbatim.
const URI_SOURCE = String.raw`^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$`;

const zod = base.b0.output.override.zod;
zod.exactOptional = true;
zod.schemaExtension = [
  {
    type: 'object',
    format: '',
    validatorsGenerator: (s) =>
      typeof s.minProperties === 'number' && s.minProperties > 0
        ? { callable: (v) => Object.keys(v).length >= min, bindings: { min: s.minProperties } }
        : null,
  },
  {
    type: 'string',
    format: 'uri',
    validatorsGenerator: () => ({ callable: (v) => /\/|:/.test(v) && new RegExp(src, 'i').test(v), bindings: { src: URI_SOURCE } }),
  },
];
export default base;
