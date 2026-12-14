# ARC-001 B0 evidence, round 1: D-4 inventory and generator trial

**Status: reviewed by the product owner, 2026-12-14.** Rulings, verbatim in spec §7 and `docs/DECISIONS.md` P-011:
- **D-3:** **First review (superseded), verbatim:** "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review. **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed."
  In short: the round-2 gates (T5, T6, T7, T10, T12, and cross-platform reproducibility outside macOS) run on the actual C-1 contract.
- **D-4:** "Approved for the current contract (2026-12-14); C-1 contract implementation subject to separate review."

B1 has not started, and is blocked until D-3 is formally closed. Nothing here is pipeline code. The scripts are evidence tooling, never run in CI, and
`openapi.yaml` is not changed on this branch.

Spec sections this supports: §2.3.2 (object classification and the D-4 totals), §2.10 item 3 (the C-1 change),
§2.11 (B0 trial), §3 AC-53 and AC-54, and Appendices A, B, D and E.

## Files

| File | What it is |
|---|---|
| `inventory.mjs` | Walks `openapi.yaml` and writes the D-4 inventory. With `--revised`, it also writes the D-4-revised contract (trial input (b)). The review decisions are reviewed data inside the script. |
| `d4-inventory.csv`, `d4-inventory.json` | One row per object or composition node: `pointer`, `kind`, `properties` (count), `current` (`absent`, `false`, `true`, `schema`), `group` (appendix), `classification`, `proposed`, `review` (row id), `note`. |
| `d4-summary.json` | Totals, scope statement, and the contract's sha256. |
| `d4-inventory.sha256` | sha256 of the three files above. |
| `verify-appendices.mjs` | Checks the spec's Appendices A, B, D and E and the §2.3.2 totals table against the inventory. |
| `run-b0.sh` | Runs the whole trial in a throwaway project and records every exit code and output hash. |
| `walker-fixtures/` | Synthetic walker self-tests: `all-locations.yaml` (an object schema in each OAS 3.1 schema location) and `unknown-field.yaml` (fields the walker must refuse). |
| `orval.config.mjs`, `heyapi.config.mjs` | Generator configurations used. |
| `trial-package.json` | Exact pins of the throwaway trial project. |
| `trial-redocly.yaml` | Lint configuration used to check that both inputs are valid OpenAPI with valid examples. |
| `coverage.mjs` | T3 coverage and T9 coercion check. |
| `semantics.mjs` | T4 named cases and the T5 unknown-field corpus. Ajv is the oracle; zod is the subject. |
| `results/<generator>-<input>.json` | T5 totals, T4 table, and every T5 case that did not agree. |
| `trial-steps.tsv`, `trial-hashes.tsv` | Exit code of every step, and the sha256 of every input and generated file. |

No generated tree is committed; the excerpts below are the only generated code here.

## Environment

| Item | Value |
|---|---|
| OS | macOS 26.6.2 (Darwin 25.6.0), arm64 |
| Node, npm | 24.18.0, 11.16.0 |
| Contract | `docs/03-build-pack/contracts/openapi.yaml` at `4b6a9a7` (this branch's base; unchanged on the branch), sha256 `f889560256f3b84d8490984d8572b88017896fb485176ada92f52122650b63f0` |
| C0 contract (PR #7) | `1baccb5`, sha256 `f546ab201f650c408ff4bc7ece1ee15312ffa94f938990963c38dac834783a18`; its inventory is byte-identical to the one above (C0 changes only a description) |
| Generators | `orval@8.53.0` (with `@orval/zod@8.53.0`), `@hey-api/openapi-ts@0.99.0` |
| Runtime and oracle | `zod@4.6.7`, `ajv@8.20.0` (`ajv/dist/2020`, draft 2020-12), `ajv-formats@3.0.1` |
| Other | `typescript@6.0.3`, `yaml@2.9.1`, `@redocly/cli@2.91.0` |
| Trial project | `/private/tmp/claude-501/s/985362246484/scratchpad/b0-trial/` (outside the repo); `package-lock.json` sha256 `c80a6dcbda73691440f04d7dbf48e7e5a7749c3c457ac4bfa62c235418f588a5` |

## 1. D-4 inventory

**Scope, and why.** Every schema node in the document, not only `components/schemas`. That means the other
`components` sections, inline schemas under paths (parameters, request bodies, responses, headers), and nested schemas
reached through `properties`, `items`, `additionalProperties`, composition branches and the other subschema
keywords. A `$ref` is not a node; its target is counted where it is defined. Examples, enums, defaults and `const`
values are never walked. **Walker coverage (third review):** every Schema Object location of OpenAPI 3.1 is traversed:
- `components` `schemas`, `parameters`, `requestBodies`, `responses`, `headers`, `callbacks` and `pathItems`;
- path items in `paths`, `webhooks`, `components.pathItems` and operation or component callbacks, recursively:
  their parameters, operations, request bodies, responses, response headers and callbacks;
- media-type `schema` and `encoding.*.headers`, and parameter and header `content`;
- every JSON Schema 2020-12 subschema keyword, `contentSchema` included, **including the siblings of `$ref`**.

**`$ref` with siblings (fourth review).** OAS 3.1 allows keywords next to `$ref`.
- The `$ref` is never followed; its target is counted where it is defined.
- A node carrying `$ref` counts as an object or composition node only if its own keywords make it one: `type: object`
  (or a type array containing it), `properties`, `additionalProperties`, or `oneOf`/`anyOf`/`allOf`. That is the same
  test as for any node. `$ref` plus annotations only (`description`, `title` and so on) is not a node.
- Sibling subschema keywords are always traversed, so an inline object under a sibling `properties`, `allOf`,
  `items` and so on is found.
- The round-3 walker returned at any `$ref` and skipped the siblings. The current contract has 615 `$ref`s and none
  has a sibling, so nothing was missed. The counts are unchanged at 176 object and 2 composition nodes.

**Field validation ("untraversed location").** Every object of these OAS 3.1 types is checked against the fields the
specification defines for it, plus `x-` extensions. An unknown field fails the run and is named by pointer.
- **Document level:** OpenAPI (root), Info, Contact, License, Server, Server Variable, Components, External
  Documentation, Tag.
- **Paths and operations:** Paths (keys must start with `/`), Path Item, Operation, Parameter, Request Body, Media
  Type, Encoding, Responses (keys must be `default`, a status code or a range such as `2XX`), Response, Callback,
  Example, Link, Header.
- **References:** Reference objects may carry only `$ref`, `summary` and `description`.
- **Schemas:** the Schema object covers the JSON Schema 2020-12 vocabularies plus the OAS fields; also Discriminator
  and XML.
- **Security:** Security Scheme, OAuth Flows, OAuth Flow, and Security Requirement (whose value must be an array of
  strings).

**Not validated, because the specification leaves them free-form:**
- the values of `example`, `examples` (in schemas), `default`, `const` and `enum`;
- `Example.value`;
- the values of `Link.parameters` and `Link.requestBody`;
- Server Variable `enum` values;
- map keys that are names: component, property, media-type, header, callback-expression, security-scheme and OAuth
  scope names.

This is the D-4 scope because the lint rule (spec Appendix C) checks every node, and because
inline objects are real wire shapes: 35 object nodes are inline list envelopes that zod validates like any component.

**Kinds.** An *object* node is `type: object`, a type array containing `object`, or has `properties`. A *map* is an
object node with no `properties` whose `additionalProperties` is a schema. `oneOf`, `anyOf` and `allOf` are
composition nodes when the node has no own `type: object` or `properties`. `other` would be any remaining shape;
there are none.

**Commands** (run from the trial project, so `yaml` resolves; each run writes to its own directory):

```
node <repo>/docs/03-build-pack/evidence/arc-001-b0/inventory.mjs --input <repo>/docs/03-build-pack/contracts/openapi.yaml --out final2/inv1 --revised final2/inv1/openapi.d4-revised.yaml   # exit 0
node <repo>/docs/03-build-pack/evidence/arc-001-b0/inventory.mjs --input <repo>/docs/03-build-pack/contracts/openapi.yaml --out final2/inv2 --revised final2/inv2/openapi.d4-revised.yaml   # exit 0
diff -r final2/inv1 final2/inv2                                                                                                                                                         # exit 0, no output
node <repo>/docs/03-build-pack/evidence/arc-001-b0/verify-appendices.mjs <repo>/docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md d4-inventory.json d4-summary.json                           # exit 0
```

**Two runs, identical hashes:**

| File | Run 1 sha256 | Run 2 sha256 |
|---|---|---|
| `d4-inventory.csv` | `3dd6b78fefdb6820515c28d286d04bcad1aac522641ac6b8f89f14890b3d4cef` | `3dd6b78fefdb6820515c28d286d04bcad1aac522641ac6b8f89f14890b3d4cef` |
| `d4-inventory.json` | `56fa4425f3484229a3b6a5f96b4c7ba22cc19c1ecf4b08e896cd3802fca7d700` | `56fa4425f3484229a3b6a5f96b4c7ba22cc19c1ecf4b08e896cd3802fca7d700` |
| `d4-summary.json` | `51ea73c345c4e05ea02346dfe08947685b30b129c474f84f8d54a1fc738d713b` | `51ea73c345c4e05ea02346dfe08947685b30b129c474f84f8d54a1fc738d713b` |
| `openapi.d4-revised.yaml` (input (b), not committed) | `01a372d726b55ed469822532acaa2ece5e9c21ca4b7c4be58d1d88a8e6467f0c` | `01a372d726b55ed469822532acaa2ece5e9c21ca4b7c4be58d1d88a8e6467f0c` |

**Walker changes (third and fourth reviews, 2026-12-14).**
- **Third review:** the walker was extended to every OAS 3.1 schema location, with the unknown-field guard.
- **Fourth review:**
  - `$ref` siblings are now traversed;
  - field validation now covers every OAS 3.1 object type (above), not only those on schema paths;
  - fixtures were added.

The fourth-review walker was rerun twice on the contract (directories `r4inv1`, `r4inv2`; `diff -r` empty):
- `d4-inventory.csv` and `d4-inventory.json` are byte-identical to every earlier run (hashes above, unchanged);
- 178 nodes (176 object, 2 composition), 0 errors and 0 untraversed locations: **the counts did not change**;
- `openapi.d4-revised.yaml` is unchanged (`01a372d7…7f0c`).

`d4-summary.json` changed only because its `scope` string now states the exact coverage. The sequence is `87d3adfa…c2a8`
(round 2), then `4c865b43…27e7` (third review), then `51ea73c3…713b` (now). With `scope` removed, all three are
identical. On the C0 contract (PR #7, `1baccb5`) the csv and json are again identical.

**Walker self-tests** (all synthetic, in `walker-fixtures/`). Run them from the trial project so `yaml` resolves:

```
E=<repo>/docs/03-build-pack/evidence/arc-001-b0
node $E/inventory.mjs --input $E/walker-fixtures/all-locations.yaml --walk-only 1          # exit 0: 22 nodes, 0 untraversed
node $E/inventory.mjs --input $E/walker-fixtures/ref-siblings.yaml --walk-only 1           # exit 0: 8 nodes, 0 untraversed
node $E/inventory.mjs --input $E/walker-fixtures/all-objects.yaml --walk-only 1            # exit 0: 1 node, 0 untraversed
node $E/inventory.mjs --input $E/walker-fixtures/unknown-field.yaml --walk-only 1          # exit 1: 3 untraversed
node $E/inventory.mjs --input $E/walker-fixtures/unknown-object-fields.yaml --walk-only 1  # exit 1: 19 untraversed
node $E/inventory.mjs --input $E/walker-fixtures/ref-siblings.yaml --out <dir>             # writes 8 rows; exit 1 (stale review entries, expected)
node $E/inventory.mjs --input <repo>/docs/03-build-pack/contracts/openapi.yaml --walk-only 1  # exit 0: 178 nodes
```

| Fixture | sha256 | Result |
|---|---|---|
| `all-locations.yaml` | `e1e23f8bca99115af4e951767967c4c991fbfd21d3168fb15230b5a6bc40be8f` | exit 0; 22 object nodes, one per location; 0 untraversed |
| `ref-siblings.yaml` | `189954a7189364d430bcf5705d200b0496571accd492039155e846a08ae5df09` | exit 0; the 8 nodes listed in its header. These include the inline objects under sibling `properties`, `allOf` and `items`, and in a path response. `RefWithItems` and `RefAnnotated` themselves are not nodes. The full inventory writes the same 8 rows to `d4-inventory.csv` |
| `all-objects.yaml` | `9331357b64ffedb475c7c1b8955b50b0385007450707a42e44fed6b6e6f9b76f` | exit 0; every OAS 3.1 object type used validly; 0 untraversed (no false positives) |
| `unknown-field.yaml` | `ac341d3c6c0b9b2f56d6bb344566306923f843cc701f1282f228d36d8c946ed1` | exit 1; `propertis`, `requestBodys`, `components.futureSchemaHome` |
| `unknown-object-fields.yaml` | `e59baf4b3d59dc92872db809a404b7c5ba29984c3d473536ac386f0cba928cb0` | exit 1; 19 named. They cover info, contact, license, server, server variable, security requirement, external docs, tag, example (twice), security scheme, OAuth flows, OAuth flow, paths key, reference, discriminator, xml, link and responses key |

`inventory.mjs` sha256 **of the B0-version script** (the one that produced the evidence above): `d4108a1d73b679326a2667500eada4e5e072223f4836ed48bd59232074e86988`. C-1 (PR #8) changed the script to match the flattened `AuditEventDetail` pointers and to check declared classes. The current hash, and proof that the changed script reproduces this evidence byte for byte, are in `../ARC-001-C1.md` §2.

The 22 locations in `all-locations.yaml` are:
- a path-level parameter, and a query parameter with `content`;
- a multipart body, its `encoding` header with `schema` and with `content`;
- a response body and a response header;
- an operation callback's parameter, request and response;
- a webhook path-level parameter and request;
- `contentSchema`, `$defs`, `dependentSchemas`, and `if`/`then`/`else`;
- `components.requestBodies`, `components.headers`, `components.callbacks` and `components.pathItems` (a header
  `content` schema).

`verify-appendices.mjs` passes (exit 0) on the spec at this commit.

The committed files are run 1's output (`d4-inventory.sha256`).

**Totals** (`d4-summary.json`; the same table is in spec §2.3.2, checked by `verify-appendices.mjs`):

| Count | Number | Breakdown |
|---|---|---|
| Schema nodes in scope | 178 | 176 object + 2 composition |
| Object nodes | 176 | 103 no value + 45 `false` + 21 `true` + 7 schema; 169 `object` + 7 `map` |
| Composition nodes | 2 | 1 `oneOf` (`PostMetricsRow.metrics` value), 1 `allOf` (`AuditEventDetail`) |
| Appendix A | 103 | A.1: 102 retained, proposed `false`; A.2: 1 folded (`AuditEventDetail/allOf/1`) |
| Appendix B | 28 | 21 `true` + 7 schema; proposed 17 + 7 kept, 4 flagged closed (B16 to B18, B21) |
| Appendix D | 2 | D1 `oneOf` wrapper (exempt), D2 `AuditEventDetail` (flatten) |
| Appendix E | 45 | already `false`, unchanged |
| Retained object schemas after D-4 | 176 | 176 − 1 folded + 1 flattened; 152 closed (102 + 4 + 45 + 1), 21 extensible, 3 provider; 7 typed maps |

**How the first draft got 177.** Its Appendix A had 104 rows: 102 object nodes plus the 2 composition nodes (old rows
93 and 101). It missed `#/components/schemas/Job/properties/progress`, which is `type: [object, "null"]`. Its sum
104 + 45 + 21 + 7 = 177 therefore counted two non-objects and omitted one object. The inventory gives 103 + 45 + 21 + 7
= 176 object nodes.

**A second correction the inventory forced.** B16 to B18 (`AutonomySettingsWrite` `overrides[]`, `quiet_hours`,
`frequency`) and B21 (`ApprovalRequest` `quality_verdicts[]`) are `{ type: object, additionalProperties: true }`
with **no properties**. The first draft proposed plain `false` for them, which would accept only `{}`. The script
now refuses a closed object with no properties unless a shape source is stated, and the proposal gives each its
read-side twin's shape and `required` first (spec Appendix B).

## 2. Trial inputs

| Input | What | sha256 | Valid OpenAPI? |
|---|---|---|---|
| (a) | The contract as committed | `f889560256f3…63f0` | `redocly lint` with `trial-redocly.yaml`: exit 0; 1 warning (`operation-2xx-response` on `oauthCallback`, fixed by C0) |
| (b) | `inventory.mjs --revised` output from (a): `additionalProperties` per the inventory, `x-bp-object-class` on all 176 object nodes, B16 to B18 and B21 given their twin's shape, `AuditEventDetail` flattened | `01a372d726b5…7f0c` | Same lint: exit 0, same 1 warning. Every example in the contract still validates against its closed schema (`no-invalid-schema-examples`, `no-invalid-media-type-examples` at `error`). |
| (b-nox) | (b) with every `x-bp-object-class` line removed (T11 only) | `95ac698bee39…cf31` | — |

Running the inventory on (b) gives 176 object nodes (152 `false`, 17 `true`, 7 schema, none without a value) and 1
composition node.

## 3. What each input means (expected results, fixed before the run)

The rule per input is in spec §2.11. In short: under (a), an object with no value is **open**, so a zod schema that
rejects an unknown key there **disagrees** with the contract. Under (b), it must reject. Open objects (`true`) must
accept an unknown key *and keep it*. Typed maps must accept a good value and reject a wrong-typed one. The T4
expected values are written in `semantics.mjs` (`CASES`, one `[a, b]` pair per case) and were not changed after
the run. T5's expected values come from the inventory, not from Ajv. Ajv 2020-12 is run as an independent check of
each expectation: **Ajv matched the expected result in every T4 and T5 case on both inputs (0 mismatches)**.

## 4. Commands and exit codes

```
cd /private/tmp/claude-501/s/985362246484/scratchpad/b0-trial
npm install --save-exact yaml@2.9.1 zod@4.6.7 ajv@8.20.0 ajv-formats@3.0.1 orval@8.53.0 @hey-api/openapi-ts@0.99.0 typescript@6.0.3 @redocly/cli@2.91.0
<repo>/docs/03-build-pack/evidence/arc-001-b0/run-b0.sh <repo> . final2
```

`run-b0.sh` runs, in order (each line of `trial-steps.tsv` is one step and its exit code; **all 31 steps exited 0**):

- the inventory twice, and a diff of the two runs;
- `redocly lint` on (a) and (b);
- for each generator and input: generation twice, once more with `TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8`, and (b-nox)
  for T11. The commands are `B0_INPUT=<in> B0_OUT=<out> node_modules/.bin/orval --config orval.config.mjs` and
  `B0_INPUT=<in> B0_OUT=<out> node_modules/.bin/openapi-ts --file heyapi.config.mjs`;
- `coverage.mjs`, then `tsc --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess --target es2023
  --module nodenext --moduleResolution nodenext --skipLibCheck`, then `semantics.mjs`, each on run 1 of every
  generator and input.

`semantics.mjs` exits 0 when it completes; its verdicts are in `results/`, not in its exit code. npm warned that
`esbuild@0.28.2` (an orval dependency) has a postinstall script not covered by `allowScripts`. The trial ran without
it; this belongs to T10, round 2.

## 5. Generated-file hashes (T1, T2, T11)

| Generator, input | Run 1 | Run 2 | TZ and locale variant | Identical |
|---|---|---|---|---|
| orval, (a) | `2a9c478716d9e002489b039a56b51d3269a8862b90b4be7e75f8dbbad174298f` | same | same | yes |
| orval, (b) | `d77726b8a99a6fc96797b4539fa0f8323b03868718303538b2c7b4ec04d6215d` | same | same | yes |
| hey-api, (a) | `17d264784de72391147bdd751dd3c8b2d65dc39e369dcaf485208082ed0ffd03` | same | same | yes |
| hey-api, (b) | `c0eedfe8a0961e82136962df930a090ada488cc88a577e99ea9174d608e94369` | same | same | yes |

Each generator writes one file, `zod.gen.ts`. T11: (b-nox) gave `d77726b8…215d` (orval) and `c0eedfe8…4369`
(hey-api), byte-identical to (b), so both generators ignore `x-bp-object-class`. Full list: `trial-hashes.tsv`.

## 6. Results

### Summary, expected against actual

| Test | Expected | orval (a) | orval (b) | hey-api (a) | hey-api (b) |
|---|---|---|---|---|---|
| T1 Generation | exit 0, no warning | exit 0, no warning | exit 0, no warning | exit 0, no warning | exit 0, no warning |
| T2 Determinism | identical hashes | identical | identical | identical | identical |
| T3 Coverage | 435 of 435 exports (101 schemas, 39 bodies, 94 path, 39 query, 53 header, 109 responses) | 435 of 435 | 435 of 435 | 435 of 435 | 435 of 435 |
| T4 Named cases (31) | all match | **24 pass, 7 fail** | **31 pass** | **22 pass, 9 fail** | **20 pass, 11 fail** |
| T5 Unknown-field corpus | all agree | 236 agree, **195 disagree** (of 431) | **430 of 430 agree** | 179 agree, **54 disagree, 198 strip** | 174 agree, **253 disagree, 3 strip** |
| T8 TypeScript 6.0.3 strict | 0 errors | 0 | 0 | 0 | 0 |
| T9 No `z.coerce` | 0 | 0 | 0 | 0 | 0 |
| T11 `x-bp-object-class` ignored | identical bytes | — | identical | — | identical |
| T5 full corpus, T6 formats and patterns, T7, T10, T12 | — | not run (round 2) | not run | not run | not run |

T5 probes every object node reachable from 125 roots: 85 object or composition component schemas, 5 inline JSON
request bodies and 35 inline 2xx JSON responses. That reaches 175 of the 176 object nodes. The 176th, the `oneOf` object branch, is never reached
because the synthesiser takes branch 0 (a number); T4-13a to T4-13e cover it. (a) has one more case than (b) because
`AuditEventDetail/allOf/1` is a separate node only in (a).

**Where T5 disagrees, by node** (`results/*.json`, `not_agreeing`):

- **orval (a):** all 195 are "contract open, zod rejects". They fall on 102 distinct nodes: the 101 A.1 objects T5
  reaches and `AuditEventDetail/allOf/1`. Every node without a value disagrees, and no other node does.
- **orval (b):** none.
- **hey-api (a):** 54 cases on the 45 Appendix E objects, which are `false` but accept unknown keys; 198 cases that
  accept but strip, on the 101 A.1 nodes, `AuditEventDetail/allOf/1` and `Capability.limit` (B12).
- **hey-api (b):** 253 cases on 151 closed nodes that accept unknown keys (45 E, 101 A.1, 4 flagged B, the flat
  `AuditEventDetail`); 3 cases where `Capability.limit` strips provider keys.

**Proposed handling of every disagreement.** orval on (a), all 195 T5 cases and 7 T4 cases: a **contract change**,
C-1 (D-4), after which the same cases agree (orval on (b)). hey-api, all cases on both inputs: no configuration fix
was found. hey-api is not proposed, so no exception is proposed either. The instance for each T5 case is the
synthesised SYNTHETIC instance of its root, with the mutation named by `probe` at `node` (`semantics.mjs`,
`synth`); the generators were also checked on 2026-12-14 with `npm view`: 8.53.0 and 0.99.0 are the latest releases.

### T4 named cases

Each cell shows the zod result. "(stripped)" means the unknown key was missing from zod's parsed output. **FAIL**
means the result differs from the expected one. Instances are SYNTHETIC; `semantics.mjs` has each mutation.

| Case | Schema | What | Expected (a) | orval (a) | hey-api (a) | Expected (b) | orval (b) | hey-api (b) |
|---|---|---|---|---|---|---|---|---|
| T4-01 | `Session` | Appendix A object (no value today; closed by D-4): unknown top-level key | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-02 | `Job` | Job.progress (missed by the old Appendix A): unknown key inside progress | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-03 | `ListSessionsResponse` | Inline list envelope (Appendix A): unknown top-level key | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-04 | `PauseCreate` | Already `false` (Appendix D) request body: unknown key | reject | reject | accept **FAIL** | reject | reject | accept **FAIL** |
| T4-05 | `Job` | B3 Job.result, extensible `true`, no properties: new key | accept | accept | accept | accept | accept | accept |
| T4-06 | `BrandRuleWrite` | B10 BrandRuleWrite.body, extensible request part: new key | accept | accept | accept | accept | accept | accept |
| T4-07 | `Capability` | B12 Capability.limit, provider `true` WITH declared properties: unknown key | accept | accept | accept (stripped) **FAIL** | accept | accept | accept (stripped) **FAIL** |
| T4-08 | `ReceiveWebhookBody` | B1 webhook body, provider `true`: platform payload | accept | accept | accept | accept | accept | accept |
| T4-09 | `Error` | B2 Error.error.details, extensible: new key | accept | accept | accept | accept | accept | accept |
| T4-10a | `AssetUploadGrant` | B20 upload.headers typed map (string values): good value | accept | accept | accept | accept | accept | accept |
| T4-10b | `AssetUploadGrant` | B20 upload.headers typed map: wrong-typed value (number) | reject | reject | reject | reject | reject | reject |
| T4-11a | `ConnectedAccount` | B11 capability_summary typed map ($ref enum): good value | accept | accept | accept | accept | accept | accept |
| T4-11b | `ConnectedAccount` | B11 capability_summary typed map: value outside the enum | reject | reject | reject | reject | reject | reject |
| T4-12a | `BrandProfileVersion` | B6 field_provenance typed map (FieldProvenance objects): good value | accept | accept | accept | accept | accept | accept |
| T4-12b | `BrandProfileVersion` | B6 field_provenance typed map: wrong-typed value (string) | reject | reject | reject | reject | reject | reject |
| T4-12c | `BrandProfileVersion` | B6 value object FieldProvenance (Appendix A, closed by D-4): unknown key inside a map value | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-13a | `PostMetricsRow` | B24 metrics oneOf map: number branch | accept | accept | accept | accept | accept | accept |
| T4-13b | `PostMetricsRow` | B24 metrics oneOf map: object branch { state } | accept | accept | accept | accept | accept | accept |
| T4-13c | `PostMetricsRow` | oneOf object branch (closed by D-4) with an unknown key | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-13d | `PostMetricsRow` | oneOf map: value matching no branch (string) | reject | reject | reject | reject | reject | reject |
| T4-13e | `PostMetricsRow` | oneOf map: object branch with a bad enum | reject | reject | reject | reject | reject | reject |
| T4-14a | `AutonomySettingsWrite` | B17 quiet_hours (flag B-1): the documented shape | accept | accept | accept | accept | accept | accept |
| T4-14b | `AutonomySettingsWrite` | B17 quiet_hours (flag B-1): documented shape plus unknown key | accept | accept | accept | reject | reject | accept (stripped) **FAIL** |
| T4-14c | `AutonomySettingsWrite` | B17 quiet_hours (flag B-1): empty object (b takes the required fields of the read twin) | accept | accept | accept | reject | reject | reject |
| T4-15 | `ApprovalRequest` | B21 quality_verdicts[] (flag B-2): unknown key in a verdict | accept | accept | accept | reject | reject | accept (stripped) **FAIL** |
| T4-16a | `AuditEventDetail` | AuditEventDetail with every documented field (event + detail) | accept | accept | accept | accept | accept | accept |
| T4-16b | `AuditEventDetail` | AuditEventDetail with only the AuditEvent fields | accept | accept | accept | accept | accept | accept |
| T4-16c | `AuditEventDetail` | AuditEventDetail: unknown top-level key | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |
| T4-16d | `AuditEventDetail` | AuditEventDetail: unknown key inside `before` (extensible) | accept | accept | accept | accept | accept | accept |
| T4-16e | `AuditEventDetail` | AuditEventDetail: `before` wrong type (string) | reject | reject | reject | reject | reject | reject |
| T4-17 | `GetAuditEventResponse` | getAuditEvent 200 (alias of AuditEventDetail): unknown top-level key | accept | reject **FAIL** | accept (stripped) **FAIL** | reject | reject | accept (stripped) **FAIL** |

## 7. Findings

### orval 8.53.0 (strict, no coerce): no failure of the semantics the owner named

On input (b), the D-4-revised contract, orval strict does all three:

1. **Preserves `additionalProperties: true`.** An object with no properties becomes
   `zod.record(zod.string(), zod.unknown())`: accepted, key kept (every such node in T5; named cases T4-05, T4-06,
   T4-08, T4-09, T4-16d). An object with
   properties and `true` becomes `zod.looseObject` (B12 `Capability.limit`: accepted, key kept). Excerpt (both
   inputs):
   ```ts
   "limit": zod.looseObject({
     "items_max": zod.int().optional(),
     "daily_publish_limit": zod.int().optional().describe('Read at runtime. Platform docs disagree (100 vs 50). Gap G5.')
   }).nullish()
   ```
2. **Preserves schema-valued maps.** `AssetUploadGrant.upload.headers` (B20) becomes
   `zod.record(zod.string(), zod.string())`, so a string value is accepted and `5` is rejected (T4-10a, T4-10b).
   `ConnectedAccount.capability_summary` (B11) becomes `zod.record(zod.string(), CapabilityStatus)` (T4-11a, b).
   `BrandProfileVersion.field_provenance` (B6) becomes `zod.record(zod.string(), FieldProvenance)`, and under (b)
   an unknown key inside a value is rejected (T4-12c). `PostMetricsRow.metrics` (B24) becomes a record of
   `zod.union([zod.number(), zod.strictObject({ state })])` (T4-13).
3. **Rejects unknown keys on closed objects under (b).** Every closed object is `zod.strictObject`. The flattened
   `AuditEventDetail` accepts every documented field and rejects an unknown one (T4-16a to T4-16e, T4-17):
   ```ts
   export const AuditEventDetail = zod.strictObject({
     "id": zod.uuid(),
     ... the other 10 AuditEvent properties ...
     "before": zod.record(zod.string(), zod.unknown()).nullish(),
     "after": zod.record(zod.string(), zod.unknown()).nullish(),
     "policy_decision": zod.record(zod.string(), zod.unknown()).nullish().describe('...'),
     "approval_request_id": zod.uuid().nullish()
   }).describe('One audit event with its detail fields (flattened from allOf [AuditEvent, detail] by D-4).');
   ```

**On input (a), orval strict disagrees with the contract, as expected.** `strict` makes every object a
`zod.strictObject`, including the 103 that the committed contract leaves open. Excerpt, `Session` (A.1), under (a):

```ts
export const Session = zod.strictObject({
  "id": zod.uuid(),
  "tenant_id": zod.uuid().optional(),
  "created_at": zod.iso.datetime({"offset":true}),
  ...
  "current": zod.boolean()
});
```

Failing case T4-01: a valid SYNTHETIC `Session` plus `"b0_unknown": "x"`. Ajv on (a) accepts it, and so does the
contract (no `additionalProperties`); orval rejects it (`unrecognized_keys`). T4-02, T4-03, T4-12c, T4-13c, T4-16c
and T4-17 fail the same way. **This is not an orval defect: orval does what `strict` asks.** It does mean orval strict
must not run against the contract before D-4 lands (spec CP-R17).

Two observations, neither a failure:

- **`oneOf` is emitted as `zod.union`, which accepts a value matching any branch, not exactly one.** For D1 the
  branches differ by JSON type, so no value can match both (T4-13a to T4-13e agree with Ajv's `oneOf`). A future
  `oneOf` whose branches can overlap would need `generateDiscriminatedUnion` or zod 4's `xor` (orval's opt-in), or a
  listed exception. Round 2 should add a lint or test guard.
- **`allOf` under (a)** becomes `AuditEvent.and(zod.strictObject({...detail}))`. zod 4 intersections report a key as
  unrecognised only if both sides reject it, so every documented field is accepted (T4-16a passes under (a)). An
  unknown top-level key is still rejected, which disagrees with (a). Flattening removes the construct.

### @hey-api/openapi-ts 0.99.0 (zod plugin): fails unknown-key rejection on both inputs; rejected (D-3)

Run in round 1 for comparison. The owner rejected it in this configuration on 2026-12-14 (D-3); it is not in round 2. hey-api emits `z.object`
for every object, whether its value is `false`, `true` or absent:

```ts
export const zPauseCreate = z.object({          // contract: additionalProperties: false
    scope: z.object({ level: z.enum([...]), scope_id: z.uuid().optional() }),
    workspace_id: z.uuid().optional(),
    reason: z.string().min(3).max(500),
    until: z.iso.datetime({ offset: true }).nullish()
});
export const zCapability = z.object({ ..., limit: z.object({ items_max: ..., daily_publish_limit: ... }).nullish() });  // limit: additionalProperties: true
```

`z.object` strips unknown keys. So:

- **A request body the contract rejects is accepted** (T4-04: `PauseCreate` plus `is_admin: true`, on both inputs).
  This breaks the mass-assignment guard of AC-20.
- **Provider keys are silently dropped** from `Capability.limit` (T4-07).

Typed maps are correct (`z.record` with the value schema). No option to emit strict or loose objects was found in
the 0.99.0 zod plugin's configuration types; a custom resolver was not explored. **Rejected in this tested
configuration (D-3, 2026-12-14):** it strips provider fields and accepts unknown fields on closed objects. Any other
generator would need its own compatibility trial.

## 8. Not done in round 1, and limits

- **Not run:** T5's full mutation corpus (enum, const, pattern, length, bounds, format, null, wrong type); T6's formats
  (`email`, `uri`, `date-time` offsets) and the 14 patterns; T7 type agreement with `openapi-typescript`; T10
  dependencies (audit, install scripts, licences); T12 performance; reproducibility outside macOS. These are the
  owner's round-2 gates. They run on the actual C-1 contract after C1 merges, orval only.
- **Input (b) has only the D-4 change.** `getHealth`, `ValidationFailedDetails` and the `maxLength`s (C-1 items 1, 2
  and 4) are not in it. Round 2 re-runs `run-b0.sh` on the real C-1 contract after C1 merges.
- **T3** checks that each operation with any 2xx JSON response has one `<Op>Response` export; it does not check each
  status separately for operations with several 2xx responses.
- **T5** builds one maximal instance per root (every optional property present, branch 0 of each `oneOf`, first enum
  value). It is an unknown-field probe, not a full conformance corpus.
- Run on macOS only. Cross-platform reproducibility outside macOS is a round-2 gate (D-3), and AC-11 in B1.

## 9. Owner's rulings on this evidence (2026-12-14)

- **D-4:** "D-4 is approved for the current contract. The C-1 OpenAPI changes still require a separate review."
  Approved: the 102 retained Appendix A objects as closed; the AuditEventDetail flattening; the 28 Appendix B
  open-valued objects, including the 4 corrected shapes; the 2 composition wrappers treated separately; the 45
  already-false objects staying closed. Status: **Approved for the current contract (2026-12-14); C-1 contract
  implementation subject to separate review.**
- **D-3:** **First review (superseded), verbatim:** "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review. **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed."
  - orval passed T1 to T4, T8, T9, T11 and the T5 unknown-field slice on the D-4-revised contract.
  - hey-api is rejected in its tested configuration: it strips provider fields and accepts unknown fields on closed
    objects.
  - Round-2 gates, on the actual C-1 contract after C1 merges: T5 (the full Ajv-versus-zod mutation and conformance
    corpus), T6 (formats and patterns), T7 (type agreement with `openapi-typescript`), T10 (full dependency,
    install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility
    outside macOS.
  - "B1 should remain blocked until these gates pass and the generator decision is formally closed."
