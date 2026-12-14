# ARC-001 B0 round 2: orval 8.53.0 on the merged C-1 contract

Evidence for the owner's round-2 gates (spec §2.11: T5, T6, T7, T10, T12, and reproducibility outside macOS). This
was run by the architect and is not CI. Nothing here is pipeline code, and nothing under `packages/` or `apps/`
changed. The generator is **not locked**: D-3 stays open until the owner closes it.

- **Contract:** `docs/03-build-pack/contracts/openapi.yaml` at `main` 59fc319 (C-1 merged).
  - sha256 `581fac6b71ac8a43fc0fac1bb53dae4bfa846af30aa14501733047bfbd52592d`.
  - This PR does not change it.
- **Generated trees:** not committed. Only the scripts, small result files and excerpts are committed. Regenerate
  with `run-round2.sh`.

## 1. Outcome

**The configuration trialled in round 1 fails T5. D-3 cannot close on that configuration.**

T5's pass column says there must be none "where zod accepts a request body the contract rejects". With the round-1
configuration (`../arc-001-b0/orval.config.mjs`), the generated zod does accept such bodies, in 11 places across
two classes:
- **`minProperties: 1` on 6 PATCH bodies.** orval drops the keyword, so `{}` is accepted.
- **`format: uri` on 5 request bodies.** zod's `url()` accepts strings that RFC 3986 rejects.

Section 3 gives the exact schemas, generated excerpts and failing cases. T6 shows the same `uri` cases.

**A candidate configuration passes every gate.** It is `orval.config.candidate.mjs`, which is the round-1
configuration plus three settings:
- `exactOptional: true`;
- one `schemaExtension` refinement for `minProperties`;
- one `schemaExtension` refinement for `format: uri`, using ajv-formats' own URI grammar.

Every remaining difference is either:
- response-only and listed with a proposed exception (T5);
- a case where zod is *stricter* than the contract, also listed (T6);
- or normalised by the §2.7.1 helper (T7).

Whether this counts as "fixed by configuration" in T5's sense is the owner's decision. The two refinements are
hand-written predicates inside the orval configuration, not built-in options.

| Gate | Round-1 config | Candidate config |
|---|---|---|
| T5 Ajv vs zod corpus | **FAIL** (11 request-body instances accepted that the contract rejects); closed objects reject 452/452 and open nodes are preserved 24/24 (§5.1a) | PASS with 2 proposed exceptions (response only); closed reject 452/452 and open preserved 24/24 (§5.1a) |
| T6 formats and patterns | **FAIL** for `uri` (10 request instances accepted, expected reject); rest listed | PASS with 8 listed differences (zod stricter) and 7 Ajv-oracle deviations listed |
| T7 types vs openapi-typescript | PASS: all 326 mismatches explained; normalisable by `exactOptional` + §2.7.1 helper | PASS: 34 mismatches, all normalised by the §2.7.1 helper (`tsc` exit 0) |
| T10 dependencies | PASS (configuration-independent): 0 advisories; 1 install script (`esbuild`), not needed; all licences permissive | same |
| T12 performance | n/a (measured on candidate) | PASS: generation max 0.39 s (macOS), p95 parse max 0.32 ms |
| Reproducibility outside macOS | PASS: byte-identical | PASS: byte-identical |

The reproducibility row covers macOS arm64, Linux arm64 and Linux amd64:
- all 24 hashed files are identical on the three platforms (§7);
- this includes both configurations' generated output, the D-4 inventory and the T5, T5-preservation and T6 result
  files;
- the platform-specific differences (native binary packages, the `tr_TR` locale) are recorded in §7, not
  normalised away.

§2.11's outcome rule says the trial stops on a failing gate. All gates were still measured, because each measurement
is read-only and the owner asked for the full set. Nothing was built and no other generator was tried.

## 2. Environment

- **Hosts:**
  - **macOS:** macOS 26.6.2, arm64 (Apple M2 Max), Node v24.18.0, pnpm 11.20.0.
  - **Linux:** two containers, both from `node:24.18.0-bookworm-slim` pinned by index digest
    `sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d`, with Node v24.18.0 and pnpm 11.20.0
    (`npm i -g pnpm@11.20.0`). Docker 29.6.1.
    - linux/arm64: manifest `sha256:af01d58b748ec92b1d6e8e11429aad424fd1e68c848185399dca0596a1ab8f5c`, native.
    - linux/amd64: manifest `sha256:d45d78e7929b46875bbd4e29bea672d5bc48186c6c3588306521c815e78352d6`, emulated
      (Rosetta).
- **Trial project:**
  - Made from `trial-package.json`, `trial-pnpm-workspace.yaml` and `trial-pnpm-lock.yaml` (this folder), installed
    with `pnpm install --frozen-lockfile` on every host.
  - Exact pins: orval 8.53.0, openapi-typescript 7.13.0, @redocly/cli 2.91.0, zod 4.6.7, ajv 8.20.0,
    ajv-formats 3.0.1, typescript 6.0.3, yaml 2.9.1. 121 packages.
- **Round-1 scripts reused unchanged:**
  - `../arc-001-b0/inventory.mjs` (sha256 `51d8e55e…e49f`);
  - `../arc-001-b0/coverage.mjs` (`c1f91aa6…f701`);
  - `../arc-001-b0/orval.config.mjs` (`eda757f2…93a2`).
- Every instance in this folder is SYNTHETIC (`example.test` hosts, invented ids). No real data and no outside
  submission. `pnpm audit` sends the package list to the npm registry.

## 3. Failures under the round-1 configuration (exact schema, generated excerpt, failing case)

### F1: `minProperties` is not validated on request bodies

orval reports this itself, but only with `override.zod.unsupported: 'error'`. Its default (`'warn'`) "generates it
anyway, without a message". `unsupported-scan.mjs` lists every such construct in C-1 (`results/unsupported-scan.json`):
exactly 6, all `minProperties: 1`. They are `TenantUpdate`, `WorkspaceUpdate`, `BrandUpdate`, `CampaignUpdate`,
`ContentItemUpdate` and `AssetUpdate`, the bodies of `updateTenant`, `updateWorkspace`, `updateBrand`,
`updateCampaign`, `updateContentItem` and `updateAsset`.

Contract (`#/components/schemas/TenantUpdate`):
```yaml
TenantUpdate:
  type: object
  x-bp-object-class: closed
  additionalProperties: false
  minProperties: 1
  properties:
    name: { type: string, minLength: 1, maxLength: 120 }
    legal_name: { type: string, maxLength: 200 }
    gstin: { type: string }
```
Generated (round-1 configuration):
```ts
export const TenantUpdate = zod.strictObject({
  "name": zod.string().min(tenantUpdateNameMin).max(tenantUpdateNameMax).optional(),
  "legal_name": zod.string().max(tenantUpdateLegalNameMax).optional(),
  "gstin": zod.string().optional()
});
```
Failing case: body `{}` on `updateTenant`. Ajv rejects it (`minProperties`); zod accepts it. The other five bodies
behave the same way.

### F2: `format: uri` accepts values RFC 3986 rejects

zod 4's `url()` parses with the WHATWG `URL` constructor, which repairs invalid input. Contract
(`#/components/schemas/KnowledgeSourceCreate/properties/url`):
```yaml
url:
  type: string
  format: uri
  maxLength: 2048
```
Generated:
```ts
"url": zod.url().max(knowledgeSourceCreateUrlMax).optional().describe('Required when kind is url. https only in production.'),
```
Failing cases:
- `{"kind":"url","url":"https://example.test/a b","asset_id":"6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f"}`: Ajv rejects
  it (space in path), zod accepts it.
- `"https://example.test/%zz"` (invalid percent-encoding): Ajv rejects it, zod accepts it.

The same applies to the other request sites:
- `ContentVersionCreate…variants.items.link_url` (via `createContentItem` and `createContentVersion`);
- `UnknownOutcomeResolution.platform_post_url`;
- `AssistedTaskComplete.platform_post_url`.

On responses the same two values are accepted at 29 more instances each (12 `uri` sites in all). These are not part of T5's
request-body rule, and the candidate configuration closes them too.

### What the candidate changes (generated excerpt)

```ts
export const TenantUpdate = (() => {
  const min = 1;
  return zod.strictObject({ ... }).refine(((v) => Object.keys(v).length >= min));
})();
// format: uri (every site):
zod.url().refine(((v) => /\/|:/.test(v) && new RegExp(src, 'i').test(v)))
// src = ajv-formats 3.0.1 URI grammar, emitted as a string constant
```

One side effect: with `exactOptional: true`, `.optional()` becomes `.exactOptional()` (361 sites).

## 4. Expected results, stated before each run, against actual results

The expected result for each gate is written at the top of its script, before the script's first run. The T6 values
and T6 expected outcomes are listed in `t6-formats-patterns.mjs` and were not changed after the run.

Disclosures about ordering:
- **The T5 corpus grew after its first run.** That run used 10,330 cases and found only the 10 `drop-required`
  differences. `unsupported-scan.mjs` then showed `minProperties`, so T5 gained two kinds of case:
  - a `minProperties` case per object that has the keyword (12 cases);
  - one "near miss" per formatted site (988 cases). The first run's `not-a-uri` value was rejected by both
    validators.

  The expected outcome for both new kinds comes from the contract (reject).
- **The candidate configuration was written after the failures were seen.** It is the configuration fix that T5's
  pass column allows; it is not a pre-registered candidate.
- **Follow-up G1/G2 (2026-12-14, after the first push).** The coordinator found that T5 did not check preservation
  and did not report per kind. `t5-preservation.mjs` was written with its expected results in the header before its
  first run, and that first run already showed 0 failures.
  - **The first run did not reach one closed node,** the D1 map value's second `oneOf` branch (154 of 155 reached).
    The script now reaches it through the map, and it rejects.
  - **A `t5-conformance.mjs` label was wrong.** The decoded query-parameter objects (39 cases) had been counted as
    `unknown-key-open` because the synthesiser's copy lacked `additionalProperties: false`. They are now counted as
    `unknown-key-closed`. No case changed result.
  - **Re-run on all three hosts.** Every host was re-run after these changes, and §5.5 and §7 show the final run.

| Gate | Expected (before) | Actual: round-1 config | Actual: candidate |
|---|---|---|---|
| T5 | zod and Ajv agree on every case; any difference listable; none accepting a bad request body | 11,330 cases, 56 disagreements. All have zod looser; 11 are on request bodies (F1, F2) | 11,330 cases, 10 disagreements, 0 on request parts |
| T5 preservation (G1, added after the first push) | closed reject; all 24 open nodes accepted and kept deep-equal in `.data` | 452/452 closed rejected; 90/90 open instances (24 nodes) preserved | same |
| T6 | zod matches the RFC or ECMA-262 meaning at all 291 sites and 136 values | 126/136 match. 2 values where zod accepts and the contract rejects (`uri`, 10 request instances); 8 where zod is stricter | 128/136 match. 0 where zod accepts and the contract rejects; 8 where zod is stricter (listed, §5.2) |
| T7 | E1/E2 (`?: T \| undefined` vs `?: T`) differ under `exactOptionalPropertyTypes`; E3 (defaults) agree; E4 everything else agrees | 437 parts, 326 failing directions: 292 E1/E2; 34 E3 (prediction wrong, §5.3); 0 other | 34 failing directions, all E3; 34/34 mutually assignable after the §2.7.1 helper; 0 other |
| T8 (re-run) | `tsc` 0 errors | exit 0 | exit 0 |
| T3/T9 (re-run) | every export present, no `z.coerce` | 437/437 exports (119 operations), 0 `coerce` | same |
| T2 | identical across runs, `TZ`/`LC_ALL`, working directory and OS | identical (§7) | identical (§7) |
| T10 | 0 high or critical advisories; `esbuild` install script present but not needed; permissive licences | as expected (§5.4) | — |
| T12 | generation well under 60 s; p95 well under 5 ms | — | as expected (§5.5) |

## 5. Gate detail

### 5.1 T5: the full Ajv-versus-zod corpus (`t5-conformance.mjs`)

**Roots (437):**
- every component schema (102);
- every operation's JSON body (39);
- every operation's path, query and header parameter object (94, 39 and 53), decoded as spec §2.5.2 describes;
- every operation's 2xx JSON response (110).

**Corpus:** one maximal SYNTHETIC valid instance per root, the contract's examples (38), and these mutations at
every schema node reached:
- wrong JSON type, `null` where not nullable;
- enum, const, pattern, minLength, maxLength, minimum and maximum (inclusive and exclusive), non-integer;
- maxItems, minItems, format (generic and near miss), minProperties;
- drop each required property, unknown key, typed-map good and wrong value;
- each later `oneOf` branch.

Ajv 2020-12 with ajv-formats is the oracle; zod is the subject.

**Per mutation kind (cases / disagreements), both configurations.** `unknown-key` is split by the node's
`additionalProperties` (follow-up G2, 2026-12-14):
- **closed** (`false`, including the decoded parameter objects): expect reject;
- **open** (`true`): expect accept. That the key is also *kept* in zod's output is §5.1a;
- **map** (a schema): the probe value is judged against the map's value schema.

| Kind | Round-1: cases | Round-1: disagree | Candidate: cases | Candidate: disagree |
|---|---|---|---|---|
| valid | 437 | 0 | 437 | 0 |
| example | 38 | 0 | 38 | 0 |
| wrong-type | 3,043 | 0 | 3,043 | 0 |
| null | 2,216 | 0 | 2,216 | 0 |
| drop-required | 1,549 | 10 | 1,549 | 10 |
| unknown-key-closed | 489 | 0 | 489 | 0 |
| unknown-key-open | 71 | 0 | 71 | 0 |
| unknown-key-map | 19 | 0 | 19 | 0 |
| map-good | 19 | 0 | 19 | 0 |
| map-wrong | 19 | 0 | 19 | 0 |
| enum | 397 | 0 | 397 | 0 |
| const | 7 | 0 | 7 | 0 |
| pattern | 54 | 0 | 54 | 0 |
| minLength | 112 | 0 | 112 | 0 |
| maxLength | 230 | 0 | 230 | 0 |
| minimum | 238 | 0 | 238 | 0 |
| maximum | 119 | 0 | 119 | 0 |
| non-integer | 255 | 0 | 255 | 0 |
| minItems | 10 | 0 | 10 | 0 |
| maxItems | 18 | 0 | 18 | 0 |
| format | 988 | 0 | 988 | 0 |
| format-near-miss | 988 | **34** (5 on request bodies, F2; 29 on schemas and responses) | 988 | 0 |
| minProperties | 12 | **12** (6 on request bodies, F1; 6 on the component schemas) | 12 | 0 |
| branch (`oneOf` 2nd branch) | 2 | 0 | 2 | 0 |
| **Total** | **11,330** | **56** | **11,330** | **10** |

In this PR's first push, 39 decoded query-parameter cases were counted as "open". They are closed (strict, §2.5.2), and
are now counted as closed. This changes only the label, not the cases. Every disagreement in both configurations has
zod accepting and Ajv rejecting; zod is never stricter here.

### 5.1a T5: closed objects reject, open objects are preserved (`t5-preservation.mjs`, follow-up G1)

`t5-conformance.mjs` compares accept and reject only. A generator that accepts an unknown key and then strips it
from its output (zod's plain `object`) passes that comparison and still loses the data; that is how hey-api failed in
round 1. This script checks zod's *output*.

**What it tests.** It covers every row of the C-1 D-4 inventory (179 object nodes), at every place a root reaches it:
- **Closed (155):** add key `zz_extra`. Ajv must reject and zod must reject.
- **Open (24: 17 `true` objects and 7 typed maps, which together are the 21 extensible and 3 provider rows):**
  - For objects, add `zz_extra` with a nested SYNTHETIC value. For maps, add an entry `zz_extra` that copies the
    map's existing good value.
  - Ajv must accept, and zod must accept.
  - `zz_extra` must be present in `.data` and deep-equal (`util.isDeepStrictEqual`) to what was sent.
  - The whole node in `.data` must be deep-equal to the node sent.
- **The second `oneOf` branch of the D1 map value** (a closed object) is reached by putting a branch-1 value into the
  map.

**Expected (stated in the script header before the run):** every closed object rejects; all 24 open nodes are
accepted and preserved, under both configurations. Any open node that is not preserved is a T5 failure that cannot
be listed as an exception.

| Class | Nodes | Nodes reached | Instances | Round-1: zod as expected | Round-1: key and node preserved | Candidate: zod as expected | Candidate: key and node preserved |
|---|---|---|---|---|---|---|---|
| closed objects | 155 | 155 | 452 | 452 rejected (Ajv 452) | n/a | 452 rejected (Ajv 452) | n/a |
| extensible objects (`true`) | 15 | 15 | 67 | 67 accepted | 67 / 67 (15 nodes) | 67 accepted | 67 / 67 (15 nodes) |
| extensible maps | 6 | 6 | 17 | 17 accepted | 17 / 17 (6 nodes) | 17 accepted | 17 / 17 (6 nodes) |
| provider objects (`true`) | 2 | 2 | 4 | 4 accepted | 4 / 4 (2 nodes) | 4 accepted | 4 / 4 (2 nodes) |
| provider maps | 1 | 1 | 2 | 2 accepted | 2 / 2 (1 node) | 2 accepted | 2 / 2 (1 node) |

Under both configurations there are 0 failures and 0 unreached nodes. The two result files are byte-identical
(`9a6f8758…`), because both configurations emit the same code for these nodes.

**Negative control, so a pass cannot be vacuous.** `run-round2.sh` rewrites the candidate output so every open object
strips: `looseObject(` becomes `object(`, and `record(string, unknown)` becomes `object({})`. On that output, the
script reports 0 of the 71 open-object instances preserved and 142 failures, and exits 1
(`results/t5p-negative-control.json`). Typed maps are not rewritten by the control, so they still pass in it.

The open-node failures are per node in `results/t5p-*.json`.

**The remaining disagreements (candidate):** 10 instances, all in responses, two pointers. In each, a required
property that also has a `default` is missing; zod fills in the default and Ajv rejects.

| Pointer | Instances | Proposed handling |
|---|---|---|
| `#/components/schemas/Workspace/properties/timezone` (`required`, `default: Asia/Kolkata`) | 5 (schema + 4 responses) | exception: response-only; zod's output still carries the field. Alternatively a contract change: drop `default` from the read-side schema (the server always sends it) |
| `#/components/schemas/PublishJob/properties/max_attempts` (`required`, `default: 3`) | 5 (schema + 4 responses) | same |

The exception file starts empty (§2.7). These two entries are proposals for the owner.

### 5.2 T6: formats and patterns (`t6-formats-patterns.mjs`)

**Sites and instances:**
- There are 291 sites with a `format` (date-time, date, uuid, email, uri) or a `pattern` (all 9 distinct patterns,
  16 contract sites).
- 136 values were tested at each applicable site, giving 16,110 instances.
- A value longer than the site's `maxLength` is expected to be rejected.

`uri-reference` has 2 sites, both response headers (`Location`). orval does not generate response headers, so they
have no zod schema to test.

**Patterns: 64/64 values match the expected result under both zod and Ajv.** The values include trailing `\n`,
non-ASCII digits, off-by-one lengths and case. The month 13 in `^\d{4}-\d{2}$` is accepted, because that is what
the contract's pattern says.

**Format differences where zod is stricter than the contract (candidate).** These are all listed; none are on
values the contract rejects:

| Format | Value | Expected (RFC) | Ajv | zod | Instances (of which request) |
|---|---|---|---|---|---|
| date-time | `2016-12-31T23:59:60Z` (leap second) | accept | accept | reject | 327 (14) |
| date-time | `2026-12-14t10:00:00z` (lower case, RFC 3339 §5.6 note) | accept | accept | reject | 327 (14) |
| uuid | `00000000-0000-0000-0000-000000000001` (version nibble 0) | accept | accept | reject | 601 (128) |
| uuid | version nibble 9 | accept | accept | reject | 601 (128) |
| uuid | variant nibble 0 | accept | accept | reject | 601 (128) |
| email | `synthetic@localhost` (single label) | accept | reject | reject | 6 (3) |
| email | `"quoted local"@example.test` | accept | reject | reject | 6 (3) |
| email | `synthetic@[192.0.2.1]` (address literal) | accept | reject | reject | 6 (3) |

**Where the Ajv oracle itself differs from the RFC.** In each case below Ajv accepts and zod rejects:
- date-time with a space separator;
- date-time with offset `+0530`;
- date-time with offset `+05`;
- uuid with a `urn:uuid:` prefix.

AC-30's differential test in B1 will report these as disagreements. They need listed exceptions or stricter Ajv
format functions. The three email rows above are cases where both validators are stricter than RFC 5321.

### 5.3 T7: type agreement with openapi-typescript (`t7-types.mjs`)

**Method:**
- `z.output<typeof X>` is compared with the openapi-typescript 7.13.0 type in both directions, for 437 parts (874
  assertions).
- The openapi-typescript output is generated with `contracts/redocly.generate.yaml` and has sha256 `6f369c2c…2400`,
  identical to C-1's D-12 proof.
- It is typechecked with TypeScript 6.0.3 under `strict`, `exactOptionalPropertyTypes` and
  `noUncheckedIndexedAccess`.

**Round-1 configuration:**
- 292 of the 326 failing directions are E1/E2, all in the zod-to-types direction: optional `T | undefined`
  against `T`.
- The candidate's `exactOptional: true` removes all of them.

**Prediction E3 was wrong.** openapi-typescript's `defaultNonNullable` makes a defaulted *schema property* required,
as predicted. It does not do so for:
- **defaulted query parameters,** in 33 list operations: `limit` (default 25); `latest` and `active` on two
  operations;
- **one inline body property,** `exportAuditEvents.format` (default `csv`).

z.output makes all of them required.

The §2.7.1 helper `DefaultsOptional<T, K> = Omit<T, K> & Partial<Pick<T, K>>` fixes all 34. K is the part's
non-required members that carry a `default`. With the helper, all 34 are mutually assignable (`tsc` exit 0). Other
mismatches: 0.

### 5.4 T10: dependencies, install scripts, licences

The gate scope is orval 8.53.0 + zod 4.6.7, alone in a fresh pnpm 11.20.0 project (`results/t10-package.json`,
`results/t10-pnpm-lock.yaml`):
- **Packages, transitive included:**
  - **Installed:** 91 name@version, the whole transitive tree on darwin-arm64. 2 direct (orval, zod), 89
    transitive.
  - **In the lockfile:** `pnpm audit` counts 134, which adds the 45 optional platform-binary entries for other
    platforms. The installed tree on each host has exactly one platform binary each for esbuild and oxc-parser
    (§7).
- **`pnpm audit`, all dependencies:**
  - **orval + zod scope:** 134 audited, 0 advisories at every severity (`results/t10-audit-orval-zod.json`).
  - **Full trial:** 164 audited, also 0 (`results/t10-audit-full-trial.json`).
- **Install scripts:**
  - One: `esbuild@0.28.2` (`postinstall`), under `@orval/core`.
  - Without an `allowBuilds` entry, `pnpm install` exits 1 (`ERR_PNPM_IGNORED_BUILDS`).
  - With `allowBuilds: { esbuild: false }` it exits 0, and every generation in this trial ran with the script
    **not** executed, on all three platforms. The script is therefore not needed.
  - B1's `pnpm-workspace.yaml` will need that entry.
- **Licences (orval scope, full list in `results/t10-licences-orval-zod.tsv`):**
  - MIT 80, ISC 4, BSD-2-Clause 3, BSD-3-Clause 1, Apache-2.0 1.
  - Python-2.0 1: `argparse` 2.0.1, the PSF licence, permissive.
  - (MIT OR CC0-1.0) 1: `type-fest`.
  - All are permissive.
- **Full trial:** 121 packages, the same licence families (`results/t10-licences-full-trial.tsv`).
- **The Linux-only binaries** (not in the darwin list) were read from their installed `package.json` on the Linux
  hosts. `@esbuild/linux-arm64`, `@esbuild/linux-x64`, `@oxc-parser/binding-linux-arm64-gnu` and
  `@oxc-parser/binding-linux-x64-gnu` are all MIT, and none has an install script. Other platforms' binaries (for
  example Windows) were not inspected.

### 5.5 T12: performance (`t12-perf.mjs`, candidate configuration)

**Method:**
- **Generation:** 5 sequential `orval` runs, wall clock including process start.
- **Parse:** each of the 34 list responses gets a SYNTHETIC valid page of 100 maximal items, which Ajv also checks.
  Each page has 100 warm-up runs, then 1,000 timed `safeParse` calls.

| Host | Generation (ms, 5 runs) | Worst p95 parse (ms) | List | Median p95 (ms) |
|---|---|---|---|---|
| macOS arm64 | 392, 385, 362, 362, 387 | 0.324 | listAssets | 0.093 |
| Linux arm64 (container) | 473, 479, 499, 496, 504 | 0.597 | listPublishJobs | 0.112 |
| Linux amd64 (emulated) | 1770, 1923, 1699, 1824, 1719 | 1.345 | listPublishJobs | 0.266 |

These are from the final run (`results/t12-*.json`). The first run's numbers were within the same range: macOS
340–352 ms, p95 0.299 ms.

The limits are 60 s for generation and 5 ms for p95, so the margin is at least 30x on generation and 3.7x on p95,
even under emulation.

**Inputs.** Generation reads the full C-1 contract. Parsing uses the 34 list responses, with page sizes from 3.6 KB
to 89 KB (`bytes` per list in the results). Items are maximal: every optional property is present, so the pages are
larger than typical ones. Generation and parsing are timed separately, in different processes: generation is spawned
orval; parsing is in-process `safeParse` only, with no JSON decoding.

## 6. Other findings for the owner

1. **Round 1's T1 result was wrong in one respect.** Round 1 recorded "no construct silently dropped". orval's
   default silently drops `minProperties` (F1), so that statement was not true. The round-1 record is left
   unchanged and this note corrects it.
2. **`unsupported: 'error'` cannot be combined with the candidate's fix.** With `'error'`, orval still reports
   `minProperties` as unvalidated even when the refinement covers it, so generation fails. The candidate therefore
   keeps the silent default. A future contract keyword that orval cannot validate would pass without a message
   unless B1 runs `unsupported-scan.mjs` (or an equivalent) as a check.
3. **`TenantUpdate.gstin` is `{ type: string }`.** `Tenant.gstin` carries the GSTIN `pattern` and `maxLength: 15`.
   This is a contract question; this PR does not change the contract.
4. **The `tr_TR.UTF-8` locale is not installed in the Linux image.** Only `C`, `C.utf8` and `POSIX` are, so the
   `LC_ALL` part of the T2 environment variant is weaker on Linux than on macOS. `TZ`, the working directory and the
   OS all varied as specified.

## 7. Cross-platform reproducibility (T2 outside macOS)

`results/hashes-{mac,linux-arm64,linux-amd64}.tsv` are identical (`diff` exit 0, 24 files; the first push said 22, but the count was 21).

`results/steps-*.tsv` record, per host:
- the Node and pnpm versions;
- the installed version of each tool, read from its own `package.json`: orval, @orval/zod, @orval/core,
  openapi-typescript, @redocly/cli, zod, ajv, ajv-formats, typescript, yaml and esbuild;
- whether the `tr_TR.UTF-8` locale exists;
- every step's exit code.

The three files are identical except these two lines, which are recorded as they are, not normalised:

| Line | macOS arm64 | Linux arm64 | Linux amd64 |
|---|---|---|---|
| `platform` | darwin/arm64 | linux/arm64 | linux/x64 |
| `locale tr_TR.UTF-8` | present | **absent** | **absent** |

Every step exits 0, except `t5p-negative-control`, which exits 1 on all three hosts, as designed.

**Platform-specific installed packages** (`results/packages-*.txt`, 121 on each host). The trees differ by exactly
two native binary packages, which the frozen lockfile selects per platform:

| | macOS arm64 | Linux arm64 | Linux amd64 |
|---|---|---|---|
| esbuild binary | `@esbuild/darwin-arm64@0.28.2` | `@esbuild/linux-arm64@0.28.2` | `@esbuild/linux-x64@0.28.2` |
| oxc-parser binary | `@oxc-parser/binding-darwin-arm64@0.159.0` | `@oxc-parser/binding-linux-arm64-gnu@0.159.0` | `@oxc-parser/binding-linux-x64-gnu@0.159.0` |

They do not change any output: every hash below matches.

**The locale difference.** On Linux, `LC_ALL=tr_TR.UTF-8` falls back to the C locale, so the locale part of the T2
variant was tested on macOS only.

| File | sha256 (all three hosts) |
|---|---|
| input `openapi.yaml` | `581fac6b71ac8a43fc0fac1bb53dae4bfa846af30aa14501733047bfbd52592d` |
| `d4-inventory.csv` (runs 1 and 2) | `3ebd0a86cea345a232eb007a62941c7b0a4cb756226734be8952c1de1c079c1f` (= C-1's committed hash) |
| `d4-inventory.json` (runs 1 and 2) | `492f71a7dc3c7b9e365858bc8ec7c7bb3949b339b858ed99bddd2ea14b1a8d3e` (= C-1) |
| `d4-summary.json` (runs 1 and 2) | `44839b1e628533f693fc199272d30035ad0a0e3a8d5540488bb41067b68319f3` (= C-1) |
| openapi-typescript `.ts` (runs 1 and 2) | `6f369c2c4087beeb3098dd642a77e38c36bb0b788244f8dcc4a7d3b5d67e2400` |
| orval round-1 config `zod.gen.ts` (run 1, run 2, `TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8`, other cwd) | `3c28169866a8674a0d587250dfe2ae85a7946f2776504dd6d176719646d44c35` (4,138 lines) |
| orval candidate `zod.gen.ts` (same four variants) | `c8e2765fdd60c244ec5f3c402dfc47e1e1161105089af3fd2dddc0d0ed811629` (4,192 lines) |
| `t5-r1.json` / `t5-cand.json` | `e36dc8c1…e941c9` / `5e77b019…f35ab8` |
| `t5p-r1.json` = `t5p-cand.json` / `t5p-negative-control.json` | `9a6f8758…484416` / `54c33877…f4ea50` |
| `t6-r1.json` / `t6-cand.json` | `bfbe6024…9296` / `9acb7f13…b9c` |

The T7 summaries are also identical on all three hosts (compared, not hashed: they hold compiler messages).

## 8. Commands (exit codes in `results/steps-*.tsv`)

```sh
# trial project (each host)
cp trial-package.json <trial>/package.json; cp trial-pnpm-workspace.yaml <trial>/pnpm-workspace.yaml
cp trial-pnpm-lock.yaml <trial>/pnpm-lock.yaml; (cd <trial> && pnpm install --frozen-lockfile)        # exit 0
# macOS
bash docs/03-build-pack/evidence/arc-001-b0-round2/run-round2.sh <repo> <trial> run                    # every step exit 0
# Linux: one named container per platform, removed by exact name afterwards
docker run --name bp-b0r2-linux-arm64 --platform linux/arm64 -v <repo>:/repo:ro -v <trial>:/trial -w /trial \
  node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d \
  bash -c 'npm i -g pnpm@11.20.0 && pnpm install --frozen-lockfile && bash /repo/docs/03-build-pack/evidence/arc-001-b0-round2/run-round2.sh /repo /trial run'
docker rm bp-b0r2-linux-arm64
# the same with --name bp-b0r2-linux-amd64 --platform linux/amd64, then docker rm bp-b0r2-linux-amd64
# T10 (orval + zod only)
pnpm install                    # exit 1: ERR_PNPM_IGNORED_BUILDS esbuild@0.28.2
# add allowBuilds: { esbuild: false } to pnpm-workspace.yaml
pnpm install --frozen-lockfile  # exit 0
pnpm audit --json               # exit 0, 0 advisories
pnpm licenses list --json       # exit 0
```

`run-round2.sh` runs, in order:
- the inventory, twice;
- openapi-typescript, twice;
- for each configuration: orval twice, plus the `TZ`/`LC_ALL` variant and the working-directory variant;
- coverage (T3/T9), `tsc` (T8), T5, T6 and T7;
- `unsupported-scan.mjs`;
- T12.

## 9. Files

| File | Purpose |
|---|---|
| `corpus.mjs` | shared roots, valid-instance synthesiser and helpers for T5/T6/T7/T12 |
| `t5-conformance.mjs`, `t6-formats-patterns.mjs`, `t7-types.mjs`, `t12-perf.mjs` | the gates; expected results in each header |
| `unsupported-scan.mjs` | lists every construct orval validates more loosely than the contract |
| `orval.config.candidate.mjs` | the candidate configuration (not adopted, not locked) |
| `run-round2.sh` | the runner used on all three hosts |
| `trial-package.json`, `trial-pnpm-workspace.yaml`, `trial-pnpm-lock.yaml` | the exact trial install |
| `t5-preservation.mjs` | T5 closed-reject and open-preservation check on zod's output (G1), with its negative control in `run-round2.sh` |
| `results/` | T5/T5-preservation/T6 full results, T7 results (round-1 summary only; full rows are 384 KB), T12 per host, hashes and steps per host, T10 audit, licences and lockfile |

sha256 of the scripts as committed:
- `corpus.mjs` `d6b81d209f18fb9a69ac9414bd3092e472956ea993db9302cc18eda972af420f`
- `t5-conformance.mjs` `4014445992937fc1f43c80f436ee35c44d5ad417de68be8d7b4796e49c0c136a`
- `t5-preservation.mjs` `def79bde56f1b077307dc391e92eaa2d37d62ef4752a27df688b683a8bb777e1`
- `t6-formats-patterns.mjs` `97e98e74543a88504e48387bb61ba607b03b0a937764d353dfb603562dfd6090`
- `t7-types.mjs` `9eeab68082314b8b6eb7111bd3e58b0ea74332ae4fe72a41faa8de1b4f606d22`
- `t12-perf.mjs` `baddd17417410b9bf2eaabd5543995fce55914667d0fbca6d38103bfe8e07d1b`
- `unsupported-scan.mjs` `b3fab6a99747249014d979c00be0e6a86ecd1a61cdbeadb7a0034b5ff99de18c`
- `orval.config.candidate.mjs` `f81ff1fc290ec2cab5a447a2a6786f52a9562f15b5af41bb540a93835324a4b2`
- `run-round2.sh` `52f9b0ccde757a679670de6c9b9be67a4b349dfcbbe6405655c01d8709868e36`

## 9a. The owner's round-2 review criteria, one line each

1. **T5: met (§5.1, §5.1a).** The complete §2.7.2 corpus plus `minProperties` is reported per mutation kind, not as
   an aggregate. Closed objects reject 452/452. Extensible and provider fields are preserved deep-equal in zod's
   output for 24/24 nodes (90 instances), under both configurations. A negative control proves the check can fail.
2. **T6 and T7: met.**
   - **T6 (§5.2):** checks runtime behaviour. Every value goes through the generated zod `safeParse` and Ajv at all
     291 sites (16,110 instances).
   - **T7 (§5.3):** is a type comparison under `tsc` 6.0.3 (strict settings): `z.output` of the generated zod
     against the generated openapi-typescript types, in both directions, for 437 parts. It is not a compile-only
     check.
3. **T10: met, with one gap (§5.4).**
   - **Covered:** the audit and the licence list cover the transitive tree. For orval and zod that is 91 installed
     packages (2 direct, 89 transitive), with 134 lockfile entries audited. For the full trial it is 121 installed
     and 164 audited. Install scripts are covered too (1, not needed).
   - **Gap:** licences of other platforms' optional binaries were checked for Linux only.
4. **T12: met (§5.5).**
   - Generation (spawned orval, 5 runs) and parsing (in-process `safeParse`, 1,000 timed runs after 100 warm-up,
     p50/p95/p99/max) are measured separately.
   - The method and inputs are stated: all 34 list responses, 100 maximal items each.
5. **Linux reproducibility: met (§7).**
   - Exact Node, pnpm and tool versions are read and recorded per host.
   - The generated files and inventory hashes match macOS byte for byte.
   - The platform differences are recorded, not normalised: platform line, `tr_TR` locale absent on Linux, and two
     native binary packages per host.

## 10. Recommendation (proposal only; the owner decides)

**Not on the round-1 configuration.** The evidence does not support closing D-3 with that configuration: it fails
T5's request-body rule.

**On the candidate configuration, the evidence would support closing D-3 only if the ruling includes that
configuration.** The ruling would then cover:
- the configuration itself, in particular its two refinements;
- the two proposed T5 exceptions (§5.1);
- the listed T6 differences and Ajv-oracle deviations (§5.2), which B1's `conformance-exceptions.yaml` needs;
- a B1 check that fails on any construct orval cannot validate (§6 item 2), because orval's own `'error'` mode
  cannot be used with the fix.

**If the owner does not accept hand-written refinements as "configuration",** the trial result is a failure on T5,
and §2.11's outcome rule applies.

## 11. Limits

- **The T5 corpus is maximal.** Each valid instance has every optional property, and mutations are applied one at a
  time. `oneOf` branches beyond the first are tested once per site. Combinations of mutations are not tested.
- **T6 and T7 scope:**
  - T6 tests 136 chosen values, not a grammar-complete set.
  - T7 compares `z.output`. `z.input` is not compared, because spec §2.7.1 names `z.output`.
- **The amd64 run is emulated (Rosetta),** so its T12 numbers are an upper bound. Its hashes are still exact.
- **No Windows host was tried.**
