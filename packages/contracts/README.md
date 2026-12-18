# @brandpilot/contracts

Types, zod schemas, an operations table and a typed client, all generated from
`docs/03-build-pack/contracts/openapi.yaml` (ADR-0001, ADR-0017). The pipeline is specified in
`docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` (ARC-001). Owner: `bp-architect`.

Never edit `src/generated/` by hand. Change the contract, then run `pnpm contracts:generate` and commit both.

## Exports

| Import                             | What                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `@brandpilot/contracts`            | everything below; zod schemas as `schemas`                                    |
| `@brandpilot/contracts/types`      | `paths`, `components`, `operations` (openapi-typescript)                      |
| `@brandpilot/contracts/zod`        | one zod schema per component schema and per operation part (orval)            |
| `@brandpilot/contracts/client`     | `createApiClient(options)`: an `openapi-fetch` client typed by `paths`        |
| `@brandpilot/contracts/operations` | `contractOperations`: operationId → method, path, parameters, body, responses |

## Commands (run from the repo root)

| Command                                    | What it does                                                                                                                                                                                                                               | Exit                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `pnpm contracts:lint`                      | Redocly gate (strict `redocly.yaml` plus the ignore file), baseline and exception checks, D-4 structural validators, copy drift, unsupported-construct static check                                                                        | 0 clean, 1 findings                                    |
| `pnpm contracts:generate`                  | lint gate, then orval's unsupported-construct report, then openapi-typescript, orval, the operations table, the type-conformance file, Prettier, banner and `MANIFEST.json`; written to a staging directory and swapped in only on success | 0, 1 gate failed (nothing written), 2 generator failed |
| `pnpm contracts:check`                     | `MANIFEST.json` against the contract hash, the pinned generator versions, the config inputs and each file's hash and banner; no generator runs                                                                                             | 0, 1                                                   |
| `pnpm contracts:drift`                     | generates twice into temp directories; both runs must be byte-identical to each other and to `src/generated/`                                                                                                                              | 0, 1                                                   |
| `pnpm --filter @brandpilot/contracts test` | this package's tests, including the negative test of every validator and the D-12 proofs                                                                                                                                                   |                                                        |

Every command takes `--input <openapi.yaml>`. `generate` takes `--out <dir>`, `check` and `drift` take `--dir <dir>`.
The configuration files (`redocly.yaml`, `redocly.generate.yaml`, `.redocly.lint-ignore.yaml`, `lint-baseline.json`,
`lint-exceptions.yaml`, `unsupported-constructs.yaml`) are read from the input's directory when present there, else
from their committed location. Tests use that to mutate scratch copies; the working tree is never touched.

**Baseline base.** The shrink-only check compares `lint-baseline.json` with the copy at
`git merge-base HEAD origin/main` (or `--base <ref>`). In a shallow clone without `origin/main`, fetch it first
(`git fetch --depth=50 origin main`), or the check falls back to `HEAD` and says so.

## What the lint enforces

- **Gate (spec §2.3.1, AC-64).** Redocly CLI 2.91.0 with `redocly.yaml` and `.redocly.lint-ignore.yaml` runs first.
  openapi-typescript only ever gets `redocly.generate.yaml`, which must be exactly `{ extends: [minimal] }`.
  `scripts/lib/generators.ts` is the only file allowed to invoke a generator; no `package.json` script may.
- **Baseline and exceptions (AC-60, AC-61, AC-67).** `lint-baseline.json` (132 entries; 134 at capture) only shrinks. Every
  ignore-file entry is either in the baseline or an approved exception (E-1 to E-3) with a reason, approver, PR,
  and an expiry of at most 90 days or a review trigger. A review trigger is pinned by `review_scope` and
  `reviewed_sha256`. The fingerprint covers the scope, an operation's implicit inputs (path-level `parameters` and `servers`, root
  `servers`, inherited root `security`), and every local component they reference, transitively, with
  `description`, `summary`, `example`, `examples` and `externalDocs` removed (spec §2.3.4). On a behavioural change,
  in the scope or in a referenced component, lint fails and prints the new fingerprint to re-confirm; an
  annotation-only change does not fire. An external or unresolvable reference fails closed. A suppression that no longer matches a Redocly finding fails (stale).
- **D-4 structure (AC-54, AC-65).** Every object node, found by a walker that also reports any location it cannot
  traverse, has `x-bp-object-class` and a matching `additionalProperties`; plus the four validators (a) to (d).
- **Copy drift (AC-68).** `AuditEventDetail` keeps `AuditEvent`'s properties first, in order and identical, and the
  same `required`; `AutonomySettingsWrite` keeps `AutonomySettings`' `overrides.items`, `quiet_hours` and `frequency`.
- **Unsupported constructs (AC-69).** See below.

## Unsupported constructs (AC-69)

`unsupported-constructs.yaml` is the reviewed register. It lists the keywords, formats and types the pipeline is
proven to validate (B0 round 2, T5/T6), the two refinements in `orval.config.ts` (R-1 `minProperties`, R-2
`format: uri`), the location classes zod does not validate (L-1 response headers, L-2 non-JSON `2xx` bodies), and
the pointers where orval reports a construct it does not validate natively (O-1, `minProperties` on six PATCH
bodies, handled by R-1). Anything else fails: in `contracts:lint` (static) or in `contracts:generate`, which runs
orval 8.53.0 in `unsupported: 'error'` mode before writing. Adding an entry needs a reason, an approver, a date and
a decision; that is the review. An entry whose `approved_on` is not a date (for example "pending") stays visible
but covers nothing: the gate fails exactly as if it were absent. L-1 and L-2 were approved by the product owner on
2026-12-15 with scope limits (`docs/DECISIONS.md`, B1-L1 and B1-L2). L-1 covers response-header schemas only, never
request-header parameters. L-2 carries a `scope` naming its two operation / status / media-type pairs
(`GET /events` 200 `text/event-stream`, `GET /webhooks/{provider}` 200 `text/plain`); a third non-JSON `2xx` body,
or any non-JSON request body, still fails. A `response-2xx-non-json` entry without a `scope` is rejected.
Locations are classified from their containers, whatever the schema is: a non-JSON media type, a media type or
parameter without a `schema`, and a parameter outside path/query/header are found whether the schema is inline, a
`$ref` or absent. A JSON media type whose schema is a `$ref` is validated where the referenced schema is defined.
`contracts:lint` also checks `redocly.yaml` against Appendix C of the spec statically, so a rule set to `off` or
`warn` fails even when the contract gives it nothing to report. The check also fails if a row of the table cannot
be read, and every Appendix C rule must appear in `redocly.yaml`.

The gate fails closed on structures the pipeline does not validate: top-level `webhooks`, operation `callbacks`, a
path item by `$ref`, and component kinds other than `schemas`, `parameters`, `requestBodies`, `responses`, `headers`
and `securitySchemes`. Every `$ref` must name the component kind its position requires (`#/components/parameters/`,
`requestBodies/`, `responses/`, `headers/`, and `schemas/<name>` for any schema). So a request-header parameter cannot
take its schema from `#/components/headers/…`, which is a response-header (L-1) location.

## Locked configuration (D-3)

`orval.config.ts` is the round-2 candidate configuration (`evidence/arc-001-b0-round2/orval.config.candidate.mjs`)
verbatim; a test compares the two, refinement source text included, and another checks that orval's raw output on
the C-2 contract is the owner's locked `zod.gen.ts` (sha256 `c8f39bcc…626f`). The refinement callables are
serialised by orval with `Function.prototype.toString()`, so they carry no type annotations and are excluded from
Prettier. Changing any generator version or this file is its own PR with the regeneration diff.

`conformance-exceptions.yaml` lists the zod-versus-JSON-Schema differences the owner accepted at D-3 closure (V1–V5);
bp-qa's differential test (AC-30) reads it.

## TypeScript 6 (D-12)

openapi-typescript 7.13.0 declares a peer of TypeScript 5; the repo uses 6.0.3, allowed in `pnpm-workspace.yaml`.
The three proofs of spec §2.12 run with the package tests:

1. `scripts/proof-ts5.ts`: `types.gen.ts` under TypeScript 5.9.3 (isolated install from `proofs/ts5/`, its own
   lockfile) and 6.0.3 is byte-identical. Needs the npm registry or a warm pnpm store.
2. `test/d12-types.test-d.ts`: `expectTypeOf` tests for the seven representative operations, with
   `@ts-expect-error` negatives.
3. `test/d12-client.test.ts`: the client against a mocked `fetch` for the same operations.

Re-run them on any upgrade of openapi-typescript or TypeScript.

## QA wiring

bp-qa's independent suite (QA-1) is the workspace package `@brandpilot/contract-tests` in `tests/contracts/`, with its
own pins in the one workspace lockfile. Run it with `pnpm --filter @brandpilot/contract-tests run qa:test`. Its
scripts are named `qa:*`, so root `pnpm test` runs only this package's own tests, not QA's.
