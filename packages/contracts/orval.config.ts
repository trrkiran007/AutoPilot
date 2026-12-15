// orval 8.53.0, zod output only: the configuration LOCKED by the owner's D-3 closure (2026-12-15).
// It is exactly the B0 round-2 candidate configuration,
// docs/03-build-pack/evidence/arc-001-b0-round2/orval.config.candidate.mjs (the round-1 configuration
// docs/03-build-pack/evidence/arc-001-b0/orval.config.mjs plus `exactOptional` and the two `schemaExtension`
// refinements), with the input and output passed in by scripts/generate.ts instead of read from the environment.
// test/generate.test.ts ("D-3 lock fidelity") proves the equality, refinement source text included. Changing
// anything here reopens D-3: do not, without a new owner ruling.
//
// The two refinements (spec §2.11, round 2 F1 and F2; register unsupported-constructs.yaml R-1, R-2):
//   - `minProperties`, which orval does not validate ("is not validated"), checked with a refine;
//   - `format: uri`, checked with ajv-formats 3.0.1's own URI grammar (MIT), so zod and the Ajv oracle use one
//     grammar. zod's `url()` alone accepts what RFC 3986 rejects.
// orval serialises each `callable` with Function.prototype.toString(), so their source text is part of the
// generated output. They carry no type annotations on purpose: Node's type stripping would leave whitespace in
// the source text and change the output. Their types come from the declared entry type instead.

/** One `override.zod.schemaExtension` entry, as orval 8.53.0 reads it. */
interface Refinement {
  type: 'object' | 'string';
  format: string;
  validatorsGenerator: (s: { minProperties?: unknown }) => {
    callable: (v: never) => boolean;
    bindings: Record<string, unknown>;
  } | null;
}

// ajv-formats 3.0.1 dist/formats.js `URI` (line 174) and `NOT_URI_FRAGMENT` (line 173), copied verbatim.
const URI_SOURCE = String.raw`^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$`;

// The callables reference `min` and `src`, which orval emits from `bindings`; they are not in scope here.
declare const min: number;
declare const src: string;

// prettier-ignore
const schemaExtension: Refinement[] = [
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

/** The locked orval options for one run: read `input`, write `<outDir>/zod.gen.ts`. */
export function orvalOptions(input: string, outDir: string) {
  return {
    input: { target: input },
    output: {
      client: 'zod' as const,
      mode: 'single' as const,
      target: `${outDir}/zod.gen.ts`,
      override: {
        zod: {
          version: 4 as const,
          strict: { param: true, query: true, header: true, body: true, response: true },
          coerce: { param: false, query: false, header: false, body: false, response: false },
          generateReusableSchemas: true,
          dateTimeOptions: { offset: true },
          exactOptional: true,
          schemaExtension,
        },
      },
    },
  };
}
