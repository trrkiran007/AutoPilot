# ARC-001: contract and code-generation pipeline from `openapi.yaml`

**Status:** Phase A, revised after the product owner's review of PR #6 (2026-12-14). The owner approved the direction
with amendments; each ruling is recorded verbatim in §7, with its status. Conditional decisions stay "conditions
pending" until their evidence is reviewed. Owner: `bp-architect`. The product owner reviews the B0 trial evidence
(§2.11) before B1 starts. **Second review (2026-12-14):** the D-4 counts are now machine-derived and reconciled
(§2.3.2), the appendices separate object schemas from composition nodes, AC-53 and AC-54 are corrected, and B0 round
1 has been run against both the committed and the D-4-revised contract. That evidence is submitted for review, not
approved, and B1 has not started. `bp-security` reviews the runtime-validation boundary (§2.5) and
the dependency additions (§2.2) when they are built. **Third review (2026-12-14):** the owner ruled on D-3 (orval
8.53.0 preferred, hey-api rejected in its tested configuration, lock not approved; round-2 gates on the actual C-1
contract) and D-4 (approved for the current contract; C-1 subject to separate review). This revision records both
verbatim (§7). It also corrects what §1.3 says about `openapi-typescript`, defines the lint-gate-then-generate sequence
(§2.3.1, AC-64), and states AC-54's walker coverage. **B1 remains blocked** until D-3 is formally closed.
**Fourth review (2026-12-14):**

- the walker traverses `$ref` siblings, and validates field names of every OAS 3.1 object type; the coverage
  statements now say exactly what is and is not checked;
- the counts are unchanged at 176 object and 2 composition nodes;
- both D-3 rulings are quoted in full, the first marked superseded;
- D-3 and D-4 are not reopened.

**D-3 closed (owner, 2026-12-15):** orval 8.53.0 with the round-2 candidate configuration is locked; the owner's
rulings and independent verification are quoted in §7. B1 may be dispatched once PR #11 is merged.

**S-I3n amendment (2026-12-18).** Two changes, both recorded in §3.10 ("S-I3n"):

- §2.8.1 (new) specifies the typed offline error, per owner ruling I3-D9. AC-70 to AC-74 (new) say how QA tests it.
  P-NET implements it and C-02a consumes it.
- AC-48 now states the structural rule that BE-004 put into the test, per owner ruling I3-W0-8. It keeps the
  original wording and its history.

**Story ID.** `BACKLOG.md` has no item for the pipeline itself. The nearest items are **C-03** (typed client,
`openapi-typescript` and `openapi-fetch`, drift check in CI; Decided) and **BE-001** (service skeleton, error envelope,
OpenAPI published from CI). `STATUS.md` lists the story as "Contract and codegen pipeline from openapi.yaml" with no
ID. This spec calls it **ARC-001**. ARC-001 delivers C-03's generation and drift check, and the part of BE-001's error
envelope that runtime validation needs (§6.2). C-03's remaining work is using the client in screens; BE-001 keeps the
rest of the skeleton (D-1 in §7).

**What this document is.** The contract for phase B. `bp-qa` writes the tests in `tests/contracts/` and
`apps/api/test/contract/` from this file alone, without seeing the implementation. The implementers build against the
same file. If the code and this file disagree, the code is wrong until this file changes in a reviewed PR.

**What it is not.** It writes no pipeline code, generated file or package change. It does not change `openapi.yaml`;
the contract changes it needs are listed in §2.10 for a separate contract PR. It implements no application API or
business module. The owner's sequencing rule, verbatim: "Do not start implementing application APIs or business
modules in this story."

**Sources.** `CLAUDE.md` §2, §3, §4; `docs/DECISIONS.md` D-013 to D-015, D-019; ADR-0001 and ADR-0017;
`contracts/openapi.yaml` and `contracts/events.md` at `4b6a9a7`; `DEFINITION-OF-DONE.md` B1 and G1.4; `BACKLOG.md`
C-03 and BE-001; PR #5 (the monorepo scaffold) and its review finding F1.

### The owner's requirements (verbatim)

| #   | Requirement                                                                                                              | ACs (§3)                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| R1  | "Contract is authoritative: OpenAPI remains the source of truth for API interfaces."                                     | AC-1 to AC-6, AC-48, AC-53, AC-54, AC-60 to AC-62, AC-64 to AC-69 |
| R2  | "Deterministic generation: The same contract and generator versions always produce the same output."                     | AC-7 to AC-11, AC-51                                              |
| R3  | "Type safety: Generated TypeScript types and client interfaces must match the contract."                                 | AC-12 to AC-17, AC-52, AC-59                                      |
| R4  | "Runtime validation: Zod validation must protect runtime boundaries; generated TypeScript types alone are insufficient." | AC-18 to AC-31, AC-53, AC-55 to AC-57                             |
| R5  | "No manual edits: Generated files must not become independently maintained sources of truth."                            | AC-32 to AC-37                                                    |
| R6  | "Drift detection: CI must fail if generated outputs are stale or inconsistent with the contract."                        | AC-38 to AC-43, AC-51                                             |
| R7  | "Reproducibility: A fresh checkout must be able to run the generation and validation pipeline."                          | AC-44 to AC-47, AC-58, AC-59                                      |

The full AC-to-requirement and AC-to-decision traceability is §3.10.

---

## 0. Conventions used in this spec

- **Contract.** `docs/03-build-pack/contracts/openapi.yaml`. "The contract" never means a generated file.
- **Generated directory.** `packages/contracts/src/generated/`. Every file in it is written by `contracts:generate`
  and by nothing else.
- **Commands** are run from the repo root after `corepack enable` and `pnpm install --frozen-lockfile`. Their names,
  arguments and exit codes are the interface in §2.1; tests call them as black boxes.
- **Scratch copy.** Mutation tests never edit the working tree's contract. They copy the contract to a temporary
  directory, change the copy, and pass `--input` and `--out` (§2.1).
- **Error envelope.** The `Error` schema in the contract (`components/schemas/Error`): `{ "error": { code, message,
category, retryable, retry_after_seconds?, correlation_id, details?, docs_url? } }`.
- **SYNTHETIC.** Every fixture value is synthetic and labelled so (`CLAUDE.md` §4.3). No real email address or token.

---

## 1. Inputs and context

### 1.1 What is already decided

| Item                                                                                  | Source                                      | Effect on this story                               |
| ------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------- |
| `openapi-typescript` for types, `openapi-fetch` for the client                        | ADR-0017 (tooling Proposed), C-03 (Decided) | Used as named.                                     |
| zod at API boundaries, configuration, model outputs, webhooks, inter-service messages | D-014 (B-13)                                | zod validates requests and responses at the API.   |
| "The OpenAPI file stays the contract, and the zod schemas must not drift from it"     | ADR-0017                                    | §2.7 is the mechanism.                             |
| Vitest is the one test runner                                                         | D-015 (B-14)                                | All ACs run under Vitest, or as shell steps in CI. |
| Contracts change first, in their own PR                                               | D-019, `CLAUDE.md` §4.6b                    | §2.9.                                              |
| `bp-architect` owns `packages/contracts/` and `contracts/`                            | `CLAUDE.md` §3                              | The pipeline lives in `packages/contracts/`.       |

**Conflict found.** ADR-0017 says "OpenAPI is generated from code." R1 and `CLAUDE.md` §2 ("Code is generated from
these and must not drift from them") say the opposite: the authored file is the source and code is generated from
it. This spec follows R1. ADR-0017's sentence is amended in this PR (D-2, approved by the owner). DoD G1.4 "OpenAPI is published from CI" then
means CI publishes the authored, linted file, not a file generated from code.

### 1.2 What PR #5 left

- `packages/contracts/` is an empty stub (`package.json` with echo scripts, a README) written by `bp-devops`.
  `bp-architect` takes ownership of it with this story.
- `apps/api` serves `GET /api/v1/health` (`HealthController`). **The contract has no health operation**, so the one
  live route already drifts from the contract. Contract change C-1 (§2.10) adds it.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, build, the DB suite, gitleaks and `pnpm audit --prod`.
  There is no contract job.
- Toolchain: pnpm 11.20.0 (`packageManager`), Node 24 (`.nvmrc`), TypeScript `~6.0.3`, typescript-eslint 8.75.0
  (peers TypeScript `>=4.8.4 <6.1.0`). Recorded in ADR-0019 (PR #5 finding F1; D-13, approved with conditions).

### 1.3 `openapi.yaml` lint result (run 2026-12-14 in a scratch directory; nothing committed)

The file parses, declares `openapi: 3.1.0`, has 118 operations, each with an `operationId`, and has only local
`$ref`s.

| Run                                                                                                                                                                                                 | Errors | Warnings | Detail                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@redocly/cli@2.91.0 lint` (ruleset `recommended`)                                                                                                                                                  | 0      | 135      | 110 × `operation-4xx-response` (operations return errors through `default`, by design); 24 × `tag-description`; 1 × `operation-2xx-response`                                                                                                                                                                           |
| Same, `recommended-strict` plus `no-invalid-schema-examples`, `no-invalid-media-type-examples`, `no-unused-components`, `operation-operationId-unique`, `no-ambiguous-paths`; 4xx and tag rules off | **1**  | 0        | `operation-2xx-response` on `GET /social/oauth/callback`                                                                                                                                                                                                                                                               |
| Same, plus a rule requiring every object schema to declare `additionalProperties` (D-4)                                                                                                             | —      | —        | Superseded by the machine inventory (§2.3.2): **103 of the 176 object nodes** declare no value (the others: 45 `false`, 21 `true`, 7 a schema), and there are 2 composition nodes. The first draft reported 104 here; that figure counted the two composition nodes and missed `Job/properties/progress` (Appendix A). |

Every example in the file validates against its schema. No unused components, ambiguous paths or duplicate
operation IDs.

The one real finding is `GET /social/oauth/callback`, which correctly returns only `302` and `400`. It matters for
the lint gate, not for generation. **`openapi-typescript@7.13.0` generates from the original contract.** With no
`redocly.yaml` its CLI lints with Redocly's `minimal` rules, under which this is not an error. It fails only when the
strict Redocly configuration is passed to it explicitly (`--redocly <strict redocly.yaml>`). Then it stops on
`operation-2xx-response` at `#/paths/~1social~1oauth~1callback/get/responses`, with exit 1 and no file written, even
when `.redocly.lint-ignore.yaml` is present, because the generator does not read that file (§2.3.1). Evidence: C0
evidence §5, `docs/03-build-pack/evidence/ARC-001-C0-oauth-callback.md` on PR #7 (`1baccb5`). Its runs are:

- `main`: exit 0 twice, sha256 `b63193c5…43fb`;
- C0: exit 0 twice, `b4f4e666…c936`;
- with `--redocly` and the strict configuration: exit 1 on every input.

_Correction: the first draft said `openapi-typescript` "refuses to generate from the contract as it stands"; that was
true only with a strict `redocly.yaml` in effect._ The fix for the lint gate is a narrow exception for that operation
(§2.3), not a fake `2xx`.

**Resolved first, in a separate contract PR (owner instruction): ARC-001-C0, PR #7.** The callback's success response
is the existing `302` redirect, because the callback is a browser navigation and must land back in the app. C0
states that in the `302` description and records one reviewed exception in
`contracts/.redocly.lint-ignore.yaml`. With C0: Redocly `recommended` gives 0 errors and **134** warnings (110
`operation-4xx-response`, 24 `tag-description`; 1 explicitly ignored); the strict set gives 0 problems with the
ignore file, and 1 error without it; and `openapi-typescript` generates without any configuration, as it already did
on `main`. The baseline in §2.3.3 is those 134.

### 1.4 Generator probe (scratch, 2026-12-14; nothing committed)

Each generator was run twice on the contract and the outputs compared, then typechecked with TypeScript 6.0.3
(`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`).

| Generator                                 | Ran on the contract                                                                   | Two runs identical | Typechecks on TS 6 | Findings                                                                                                                                                                                                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | ------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openapi-typescript@7.13.0`               | Yes with its default `minimal` rules; no with the strict `redocly.yaml` passed (§1.3) | Yes (6,989 lines)  | Yes                | Peers `typescript ^5.x`; the repo is on 6.0. Generation works; pnpm will warn.                                                                                                                                                                                    |
| `orval@8.53.0` (`client: 'zod'`)          | Yes                                                                                   | Yes (954 exports)  | Yes                | `strict` option gives `z.strictObject` (rejects unknown keys); `date-time` accepts offsets; `coerce` option is **unsafe** (below). Does not emit `default` (error) responses unless asked for reusable schemas.                                                   |
| `@hey-api/openapi-ts@0.99.0` (zod plugin) | Yes                                                                                   | Yes (459 exports)  | Yes                | Emits component and per-operation schemas, including `zError`. `additionalProperties: false` becomes `z.object`, which **strips** unknown keys instead of rejecting them. `date-time` rejects `+05:30` offsets unless configured. No parameter coercion. Pre-1.0. |
| `openapi-zod-client@1.18.3`               | Not run                                                                               | —                  | —                  | Built on zodios and zod 3; no 3.1-specific work. Not considered further.                                                                                                                                                                                          |

**Parameter coercion is unsafe in both generators.** Query, path and header values arrive as strings. With orval's
`coerce`, `?active=false` on `listPauses` becomes `true` (`z.coerce.boolean("false") === true`), inverting the
filter, and `?confirm=true` on `deleteAsset` and `deleteKnowledgeSource` is always rejected, because `confirm` is
generated as `z.literal(true)` without coercion. `z.coerce.number()` turns an empty `?limit=` into `0`. hey-api does
not coerce at all, so every integer or boolean query parameter would fail. The design therefore decodes parameters
itself (§2.5.2) and turns generator coercion off.

### 1.5 `contracts/events.md`

It describes two catalogues in prose and tables: SSE events on `GET /api/v1/events` and internal outbox events. There
is no machine-readable schema to generate from, and no code in this story produces or consumes events. **Out of
scope for ARC-001** (§6.1). D-014 covers inter-service messages, so the catalogue must become machine-readable before
the first outbox consumer or SSE story. Proposed follow-up **ARC-002**: a JSON Schema 2020-12 catalogue under
`contracts/events/`, fed through this same pipeline (D-9). BE-010 (SSE) is itself still a Gap.

`contracts/connector-interface.md` is an internal TypeScript interface, not a wire contract. Out of scope.

---

## 2. Design and interface

### 2.1 Commands (the interface tests call)

Root `package.json` scripts, each delegating to `packages/contracts`:

| Command                                                  | What it does                                                                                                                                                                                                                                                                                                      | Exit codes                                                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm contracts:lint`                                    | **The lint gate.** Lints the contract with the pinned Redocly CLI, `docs/03-build-pack/contracts/redocly.yaml` (strict) and `.redocly.lint-ignore.yaml`, then runs the baseline and exception check (§2.3.3, §2.3.4).                                                                                             | 0 clean; 1 any error                                                                                                               |
| `pnpm contracts:generate [--input <file>] [--out <dir>]` | Runs the lint gate (`contracts:lint` on `--input`) and stops if it fails; only then generates, in the sequence of §2.3.1, every file in §2.4 into `--out` (default: the generated directory) from `--input` (default: the contract). Deletes files in `--out` that it did not write. Writes `MANIFEST.json` last. | 0 success; 1 lint failure (nothing written); 2 generator failure (nothing written: it writes to a temporary directory and renames) |
| `pnpm contracts:check [--input <file>] [--dir <dir>]`    | Verifies, without running the generators, that `MANIFEST.json` matches the contract's hash, the pinned generator versions, and the hash of every file in the directory, and that the directory holds no other file. Fast enough for pre-commit.                                                                   | 0 consistent; 1 any mismatch, naming each file and reason                                                                          |
| `pnpm contracts:drift`                                   | `contracts:generate` into a temporary directory, then byte-compares it with the committed generated directory. The CI drift job runs this.                                                                                                                                                                        | 0 identical; 1 any difference, listing files                                                                                       |

Every command prints nothing secret and needs no network after install. None reads the clock or the environment
except `--input` and `--out`.

### 2.2 Generator stack (orval 8.53.0 locked with the round-2 candidate configuration; D-3 closed 2026-12-15)

The owner's D-3 rulings. **First review (superseded), verbatim:** "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review. **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed."

In short: orval is the only zod generator in this design. `@hey-api/openapi-ts` was
**rejected in its tested configuration** (0.99.0, zod plugin): it strips provider fields and accepts unknown fields on
closed objects (§2.11). Any other generator would need its own compatibility trial before it could be proposed. The
round-2 gates passed, and the owner closed D-3 on 2026-12-15, locking orval 8.53.0 with the round-2 candidate
configuration (§2.11, §7).

| Concern                                  | Package (exact pin, devDependency of `packages/contracts` unless noted)                                                                                                                            | Why                                                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract lint                            | `@redocly/cli@2.91.0`                                                                                                                                                                              | The validator `bp-architect.md` names; OpenAPI 3.1 aware; configurable rules (§2.3).                                                                                |
| TypeScript types                         | `openapi-typescript@7.13.0`                                                                                                                                                                        | Already Decided (C-03). Types only; no runtime code.                                                                                                                |
| Typed client                             | `openapi-fetch@0.17.0` (runtime dependency of `packages/contracts`)                                                                                                                                | Already Decided (C-03). About 6 kB; typed by the generated `paths`.                                                                                                 |
| zod schemas                              | `orval@8.53.0`, zod output only (`client: 'zod'`, `override.zod.strict` on for body, query, param, header and response; `override.zod.coerce` **off**; reusable schemas on, so `Error` is emitted) | Rejects unknown keys (`z.strictObject`), which `additionalProperties: false` means; handles 3.1 `type: [x, "null"]`; date-times with offsets; stable major version. |
| zod runtime                              | `zod@4.6.7` (runtime dependency of `packages/contracts`)                                                                                                                                           | D-014.                                                                                                                                                              |
| Formatting                               | `prettier@3.10.2` (already pinned at the root)                                                                                                                                                     | The generate script formats its output with the repo's Prettier config, so the files are stable under `pnpm lint`.                                                  |
| Conformance oracle (tests only; `bp-qa`) | `ajv@8` with `ajv/dist/2020` and `ajv-formats`, exact pins chosen by `bp-qa`                                                                                                                       | An independent JSON Schema 2020-12 validator. OpenAPI 3.1 schemas are JSON Schema 2020-12, so Ajv reads the contract as the contract means it.                      |

**Options weighed.**

1. **orval, zod output only (preferred; selected 2026-12-14, lock pending the round-2 gates).** For: `strictObject`, offsets, semver-stable 8.x, schemas per operation
   and part (`<Op>Body`, `<Op>QueryParams`, `<Op>Params`, `<Op>Header`, `<Op>Response`). Against: `strict` applies to
   every object, not only those with `additionalProperties: false`, so it is stricter than the contract wherever the
   keyword is missing (103 object nodes, §2.3.2). D-4 closes that by making the contract say what it means. A large dev-only
   dependency tree.
2. **`@hey-api/openapi-ts` zod plugin.** For: component and operation schemas, the error envelope included, active
   project. Against: strips unknown keys instead of rejecting them, so a request the contract calls invalid is
   accepted; pre-1.0, so any minor release may break; needs `dates.offset`. **Rejected (D-3, 2026-12-14)** in its
   tested configuration. B0 round 1 showed it strips provider fields and accepts unknown fields on closed objects
   (§2.11). It is not an approved alternative; using it would need a new compatibility trial.
3. **Hand-written zod with a conformance test.** For: full control. Against: 118 operations and 176 object schemas
   maintained twice by hand, which is exactly what R5 forbids. Rejected.
4. **Ajv at the boundary instead of zod.** For: no translation, so no drift. Against: R4 and D-014 require zod.
   Rejected for runtime; used as the test oracle instead (§2.7).
5. **`openapi-zod-client`.** zod 3 and zodios; no OpenAPI 3.1 work. Rejected.
6. **One generator for both types and zod (orval for everything).** Against: C-03 already decided
   `openapi-typescript` and `openapi-fetch`. Two generators means two readings of one contract; §2.7 checks that they
   agree.

All pins are exact (no `^` or `~`), in `packages/contracts/package.json` and the lockfile. Upgrading a generator is a
contract-pipeline PR by `bp-architect` that regenerates and shows the diff (§2.9).

### 2.3 Contract lint: rules, severities, baseline and exceptions (D-11)

Owner ruling D-11: "Approve only after documenting the lint rules, severity levels, warning baseline and exception
policy." This section is that documentation.

#### 2.3.1 Configuration and severities

The configuration lives with the contract, in `docs/03-build-pack/contracts/` (owned by `bp-architect`):

| File                        | Purpose                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `redocly.yaml`              | The gate's configuration. `extends: [recommended]` for `@redocly/cli@2.91.0`, with **every `warn` promoted to `error`**, the rules listed as off in Appendix C, and three repo rules. Read only by `contracts:lint`; never passed to `openapi-typescript`.                                                                                                  |
| `.redocly.lint-ignore.yaml` | The only file Redocly reads for suppressions. It holds the baseline entries and the approved exceptions, nothing else. Added by C0 (PR #7) with one exception (E-1); C1 (PR #8) adds the 134 baseline entries and exceptions E-2 and E-3.                                                                                                                   |
| `lint-baseline.json`        | The frozen warning baseline: one entry per (rule, JSON pointer). The baseline is captured from `main` at the C1 base (after C0, before C1) and becomes the frozen baseline when C1 merges. After that it only shrinks (§2.3.3).                                                                                                                             |
| `lint-exceptions.yaml`      | The register of approved exceptions (§2.3.4).                                                                                                                                                                                                                                                                                                               |
| `redocly.generate.yaml`     | Generation only, never a gate. Its whole content is `extends: [minimal]`: no `rules`, `decorators`, `plugins`, `preprocessors` or other `extends`. Passed to `openapi-typescript` as `--redocly`. It is the same rule set `openapi-typescript@7.13.0` uses when given no configuration (C0 evidence §5), written down so the pin is explicit and checkable. |

Appendix C lists every rule in Redocly 2.91.0's `recommended` set for OpenAPI 3.1, plus `struct`,
`no-unresolved-refs` and our three rules, with Redocly's default severity, ours, and why. In short: 2 structural
rules are errors; 21 `warn` rules become `error`; Redocly's `error` rules stay `error`; rules that are `off` in
`recommended` stay off, each with a reason; three repo rules are added as `error`
(`object-additional-properties-explicit`, `object-class-declared`, `pattern-has-max-length`).

Because every rule that runs is an error, **any finding that is neither in the baseline nor an approved exception
fails `contracts:lint`**. There are no warnings left to ignore.

**The generator does not see the exception.** `openapi-typescript@7.13.0` lints with the `lintDocument` of its bundled
`@redocly/openapi-core` 1.34.25, which does not read `.redocly.lint-ignore.yaml`. Given the strict `redocly.yaml`
(`--redocly`), it fails on the `oauthCallback` 302 even with the ignore file present: exit 1, no file written (C0
evidence §5, `docs/03-build-pack/evidence/ARC-001-C0-oauth-callback.md`, PR #7). So the strict configuration can be
the gate, or it can be given to the generator, but not both. The pipeline therefore has one gate and one generation
step, in this order, inside `contracts:generate`:

1. **Gate.** `contracts:lint` runs the Redocly CLI with the strict `redocly.yaml` and the reviewed exceptions in
   `.redocly.lint-ignore.yaml`, then the baseline and exception check. Any finding outside the baseline and the
   register fails it, and `contracts:generate` stops with exit 1 before writing anything. Every rule the project relies
   on (Appendix C, including the three repo rules) is enforced here and only here.
2. **Generation.** `openapi-typescript --redocly docs/03-build-pack/contracts/redocly.generate.yaml`, then orval
   (which does not lint). `redocly.generate.yaml` contains only `extends: [minimal]`. It does not re-trigger
   `operation-2xx-response` on the 302 callback: under `minimal`, `openapi-typescript` generates from `main`, where
   that operation has no exception at all (C0 evidence §5, exit 0 twice). It switches off no rule by name. The gate does not rely on generation-time lint for anything, so this weaker set disables
   nothing the gate checks: it is a structural sanity check, not a second gate.

The generation configuration cannot drift into a hidden gate bypass. `lint-baseline.ts` fails if
`redocly.generate.yaml` contains anything other than `extends: [minimal]`. It also fails if any script passes the
strict `redocly.yaml` to the generator, or calls the generator outside `contracts:generate`. AC-64 tests the sequence,
including a second 2xx-less operation that the generator alone would accept and the gate must refuse.

#### 2.3.2 Object classification (D-4)

Owner ruling D-4: "Revise. Apply `additionalProperties: false` to explicitly closed application-owned schemas. Do not
apply it indiscriminately to extensible objects or provider payloads. Review all 104 schemas individually."

There is no default value. Every object schema carries two explicit, reviewed keywords:

| `x-bp-object-class` | Meaning                                                                  | `additionalProperties`                   |
| ------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| `closed`            | Application-owned, fixed shape. A new field is a contract change.        | `false`                                  |
| `extensible`        | Open by design: per-kind bodies, maps keyed by data.                     | `true`, or a schema for typed map values |
| `provider`          | Shape set by a third party (platform webhooks, storage signing headers). | `true`, or a schema                      |

`rule/object-class-declared` fails if either keyword is missing or they disagree (for example `closed` with `true`).
Adding or changing either keyword is a contract change, reviewed in the contract PR like any other.

**What counts as a node (the D-4 scope).** Every schema in the document, not only `components/schemas`: inline
schemas under paths (parameters, request bodies, responses, headers), the other `components` sections, and nested
schemas reached through `properties`, `items`, `additionalProperties`, composition branches and the other subschema
keywords. A `$ref` is not a node; its target is classified where it is defined. This is the scope because the lint
rule (Appendix C) checks every node, and because inline objects are real wire shapes: 35 of the object nodes are
inline list envelopes that zod validates like any component. Two kinds of node exist:

- **Object node:** `type: object`, or a type array that contains `object` (for example `type: [object, "null"]`), or
  `properties`. A _typed map_ is an object node with no `properties` whose `additionalProperties` is a schema.
  Every object node takes both keywords.
- **Composition node:** a schema whose own keywords are `oneOf`, `anyOf` or `allOf`, with no `type: object` and no
  `properties`. **A composition wrapper does not itself take `additionalProperties` or `x-bp-object-class`, and the
  lint rule fails if it does.** Each branch is a node of its own: an object branch is classified like any object, and
  a `$ref` branch carries the class of its target. `allOf` may not combine a closed object with another branch that
  adds properties (each closed branch would reject the other's fields), so such a schema is written as one flat
  object. That is the handling of `AuditEventDetail` (Appendix D, D2). A closed object branch inside a `oneOf` must
  keep the branches distinguishable: closing a branch narrows what it matches, so it can make a value match no
  branch, never two (Appendix D, D1).

**The inventory is machine-derived.** `docs/03-build-pack/evidence/arc-001-b0/inventory.mjs` walks the contract and
writes, for every object and composition node, its JSON pointer, kind (`object`, `map`, `oneOf`, `anyOf`, `allOf`,
`other`), property count, current `additionalProperties` value, appendix group and proposed classification
(`d4-inventory.csv` and `.json`, with `d4-summary.json` and their sha256 in `d4-inventory.sha256`). The review
decisions live in the script as reviewed data, so it fails if an open-valued node has no review entry, if an entry
matches no node, or if a node proposed `closed` has no properties and no stated shape source. **Coverage:** the walker
traverses every Schema Object location of OpenAPI 3.1, including callbacks, `components.pathItems` and
`components.callbacks`, webhook and path-level parameters, and media-type `encoding` headers. It also covers every
JSON Schema 2020-12 subschema keyword, including the siblings of `$ref`.

**`$ref` rule.** A `$ref` is never followed. A node carrying `$ref` counts as an object or composition node only if
its own keywords make it one (the same test as for any node). Its sibling subschema keywords are always traversed.

**Field validation.** The walker validates the field names of every OAS 3.1 object type and fails on an unknown field
(other than `x-` extensions), naming the pointer, so a schema in an untraversed place cannot be skipped. The types
covered are the root, Info, Contact, License, Server, Server Variable, Components, Paths, Path Item, Operation,
External Documentation, Parameter, Request Body, Media Type, Encoding, Responses, Response, Callback, Example, Link,
Header, Tag, Reference, Schema, Discriminator, XML, Security Scheme, OAuth Flows, OAuth Flow and Security Requirement.
**Not validated** (free-form by specification):

- the values of `example`, `examples`, `default`, `const` and `enum`, and `Example.value`;
- the values of `Link.parameters` and `Link.requestBody`;
- name-keyed map keys.

**Effect on the counts.** The current contract has none of the locations added in the third review, and none of its
615 `$ref`s has a sibling. The walker therefore gives byte-identical csv and json, and **the counts are unchanged at
176 object and 2 composition nodes, as approved under D-4**. Synthetic self-tests cover each location, `$ref`
siblings and every object type (evidence README §1). Two runs give
byte-identical output (evidence README). `verify-appendices.mjs` checks that Appendices A, B, D and E list exactly the
inventory's nodes, each once, and that the totals below match `d4-summary.json`. **Every count of D-4 objects in this
spec, the ACs, the PR description and `DECISIONS.md` is one of these numbers.**

<!-- d4-totals:start -->

| D-4 count (contract at `4b6a9a7`; identical for C0 at `1baccb5`) | Number  | Where                                                                            |
| ---------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------- |
| Schema nodes in scope                                            | **178** | object nodes plus composition nodes                                              |
| Object nodes                                                     | **176** | Appendices A, B and E                                                            |
| Composition nodes                                                | **2**   | Appendix D: 1 `oneOf` wrapper, 1 `allOf` (`AuditEventDetail`)                    |
| Objects with no value (Appendix A)                               | **103** | A.1 plus A.2                                                                     |
| Objects declaring `false` (Appendix E)                           | **45**  | unchanged                                                                        |
| Objects declaring `true` (Appendix B)                            | **21**  | 17 kept, 4 flagged closed                                                        |
| Objects declaring a schema (Appendix B)                          | **7**   | typed maps, all kept                                                             |
| A.1 retained, proposed closed                                    | **102** | proposed `false`                                                                 |
| A.2 folded into AuditEventDetail                                 | **1**   | `AuditEventDetail/allOf/1`, removed by flattening                                |
| Retained object schemas after C-1                                | **176** | 176 object nodes, minus the folded branch, plus the flattened `AuditEventDetail` |
| Closed after C-1                                                 | **152** | 102 (A.1) + 4 (B-1, B-2) + 45 (E) + 1 (`AuditEventDetail`)                       |
| Extensible after C-1                                             | **21**  | Appendix B; 6 of them typed maps                                                 |
| Provider after C-1                                               | **3**   | Appendix B (B1, B12, B20); 1 of them a typed map                                 |
| Typed maps after C-1                                             | **7**   | 6 extensible + 1 provider                                                        |

<!-- d4-totals:end -->

176 object nodes = 103 + 45 + 21 + 7. The first draft of this spec stated 104 objects without a value and 176 in
all, and its numbers added to 177: its 104 included the two composition nodes and missed `Job/properties/progress`
(Appendix A explains). The owner's ruling above says "all 104 schemas"; it is quoted verbatim, and the review covers
all 103 object nodes without a value plus both composition nodes.

Whether orval ignores `x-bp-object-class` cleanly is B0 test T11 (it does, as did hey-api in round 1: evidence README).

#### 2.3.3 Warning baseline

- **134 entries:** 110 `operation-4xx-response` and 24 `tag-description`. The baseline is captured from `main` at the C1 base (after C0, before C1) and becomes the frozen baseline when C1 merges. (Before C0 there were 135; the
  135th, `operation-2xx-response` on `oauthCallback`, is exception E-1.) After C1 merges the baseline is
  shrink-only, and a new finding needs its own exception (§2.3.4). Exceptions are never baseline entries: E-1, E-2
  and E-3 are outside the 134. Owner, 2026-12-14 (PR #8): "Approve." Skipping the 24 optional tag descriptions in
  C1 is accepted.
- **CI enforces it.** `contracts:lint` runs Redocly with the ignore file; any new finding fails. Then
  `scripts/lint-baseline.ts` checks that every ignore-file entry is either in `lint-baseline.json` or a live
  exception, and that:
  - **it only shrinks:** `lint-baseline.json` on the PR has no entry that is missing on the merge base. A growing
    baseline fails CI. The only way to add a finding is an exception (§2.3.4).
  - **it stays honest:** an entry that no longer matches a real finding fails, so a fixed finding must be removed
    from the baseline in the same PR.
- Shrinking the baseline is ordinary contract work (for example giving the 24 tags descriptions); it needs no
  exception.

#### 2.3.4 Exception policy

- **What it is.** A finding we keep on purpose, at one JSON pointer, for one rule. A rule can never be turned off for
  the whole contract by an exception; turning a rule off is a change to Appendix C, which is a D-11 change and goes
  to the owner.
- **Where it is recorded.** Two places that must agree (checked by `lint-baseline.ts`): the pointer in
  `.redocly.lint-ignore.yaml` (which Redocly reads), and an entry in `lint-exceptions.yaml` with `id`, `rule`,
  `pointer`, `reason`, `approved_by`, `approved_on`, `pr`, and `expires_on` or `review_trigger`.
- **Who approves.** The product owner, as human tech lead (D-020), by approving the contract PR that adds the entry.
  `bp-architect` proposes; `bp-reviewer` checks the reason; no agent approves its own exception.
- **Expiry.** Each entry has `expires_on` (at most 90 days ahead) or, only for a permanent design fact, a
  `review_trigger` (for example "whenever `oauthCallback` changes"). On or after `expires_on`, CI fails until the
  entry is renewed by the owner or the finding is fixed.
- **Review triggers.** A `review_trigger` entry also has `review_scope` (a list of JSON pointers) and
  `reviewed_sha256` (the fingerprint recorded when the owner last confirmed it). `contracts:lint` recomputes the
  fingerprint and fails CI when it differs, until the PR re-confirms the entry by recording the new value. The lint
  message prints that value. Re-confirming is an owner approval in the PR.
  - **What the fingerprint covers.** It has three parts, and each target is included once, keyed by its pointer and
    sorted, so a reference cycle terminates. A component no scope reaches is not covered.
    - The values at the `review_scope` pointers.
    - The implicit inputs of a scope pointer that is an operation (`#/paths/<p>/<method>`). These are values outside
      the pointer that still decide the operation's behaviour: the path item's `parameters` and `servers`, root
      `servers`, and root `security` when the operation has no `security` of its own. A scope pointer that is a
      whole path item (`#/paths/<p>`) gets root `servers`, and root `security` if any of its operations has none of
      its own; its own `parameters` and `servers` are already in its value. An absent implicit input is hashed as
      null, so adding one fires. A component scope pointer has no implicit inputs.
    - Every local component all of these reference, transitively: each `$ref` in keyword position, and each security
      scheme named by a `security` requirement, root `security` included. References inside a referenced component
      are followed too.
  - **Normalisation.** Every value, in the scope, in each implicit input and in each referenced component, is normalised before hashing by
    removing `description`, `summary`, `example`, `examples` and `externalDocs` at every depth. Two exceptions: entries
    of a name map (`properties`, `responses`, `headers`, `content` and the rest) are kept whatever their name, so a
    property called `description` stays; and data values (`default`, `const`, `enum`, `x-*`) are kept byte for byte.
  - **What fires.** An annotation-only change does not fire the trigger, in the scope, in an implicit input or in a
    referenced component. Any behavioural change in any of them does. That covers parameters (operation- and
    path-level), request bodies, response codes, schemas and headers, security requirements (own or inherited) and
    schemes, servers (root and path-level), `operationId`, validation keywords, `$ref` targets, data values and vendor
    extensions.
  - **References that are data.** A `$ref` inside a data value (`default`, `const`, `enum`, `x-*`) is data, not a
    reference: it is not followed, and it stays in the hash as data, so changing it fires. A `$ref` inside an
    annotation (`example`, `examples`) is removed with the annotation.
  - **Fails closed.** A reference in the closure that is not a string, not local (`#/...`) or does not resolve fails
    `contracts:lint` with "cannot fingerprint the review_scope of <id>", naming the reference. It is never treated
    as unchanged. External references are also rejected by the unsupported-construct check (AC-69), independently.
    A percent-encoded fragment (such as `#/components/schemas/A%20B`) is not decoded, so it fails closed rather
    than resolving.
  - **Implementation and tests.** `scopeFingerprint` and `reviewClosure` in
    `packages/contracts/scripts/lint-baseline.ts`. The tests are in `packages/contracts/test/review-closure.test.ts`
    (references) and `packages/contracts/test/lint.test.ts` (round 4 S-2, data values). QA's AC-61 cases are in
    `tests/contracts/lint.test.ts`.
  - **Rulings.** The owner's E-2 option (a) ruling (2026-12-15) and the hold on PR #15 (2026-12-15) are recorded
    in `DECISIONS.md`, "ARC-001-B1: review-trigger fingerprints".
- **Register today** (`lint-exceptions.yaml`):
  - **E-1:** `operation-2xx-response` at `#/paths/~1social~1oauth~1callback/get/responses`. Reason: "success is a
    302 redirect". `review_trigger: oauthCallback changes`. Approved by the owner on PR #7.
  - **E-2:** `operation-4xx-response` at `#/paths/~1health/get/responses`. Reason: `getHealth` takes no input and
    no authentication; its only failures are 5xx through `default`. `review_trigger: getHealth changes`. Owner,
    2026-12-14 (PR #8): "Approve." "Do not add a fictitious 4xx response just to satisfy a generic lint rule."
  - **E-3:** `no-unused-components` at `#/components/schemas/ValidationFailedDetails`, a documentation component for
    `validation_failed` details. Owner, 2026-12-14 (PR #8): "Approve." The suppression is limited to that component.
    "B1's stale-suppression check must also ensure the exception is removed when the component becomes referenced or
    ceases to produce the lint finding." That is AC-67.
- **Interim rule until B1 is active** (owner, 2026-12-14, PR #8, verbatim): "Until B1 is active, every intervening
  OpenAPI contract PR must include an independent manual review of these four conditions. Do not rely on the current
  inventory script as if it already covers them." The four conditions are the D-4 structural checks of AC-65:
  - (a) an object node with `properties` but no `type`;
  - (b) a composition wrapper carrying `additionalProperties`;
  - (c) a composition wrapper carrying `x-bp-object-class`, and agreement between each object's class and its
    `additionalProperties`;
  - (d) an `allOf` with a closed branch.

  "Independent" means by someone other than the PR's author. The review is recorded in the PR body. AC-66 checks
  that it is there.

### 2.4 Package layout and outputs

```
packages/contracts/
  package.json          exports "." (index), "./types", "./zod", "./client", "./operations"; exact pins
  orval.config.ts       zod output settings (§2.2)
  conformance-exceptions.yaml   reviewed list of known zod/contract differences (§2.7); exactly V1–V5 (D-3)
  scripts/generate.ts   orchestrates the lint gate → openapi-typescript (redocly.generate.yaml) → orval → operations table → Prettier → banner → manifest
  scripts/check.ts      §2.1 contracts:check
  scripts/lint-baseline.ts   §2.3.3 baseline and exception check
  scripts/drift.ts      §2.1 contracts:drift
  src/index.ts          hand-written; re-exports only (the only hand-written file under src/)
  src/client.ts         hand-written; createApiClient(): a thin openapi-fetch factory, typed by generated paths
  src/generated/
    types.gen.ts        openapi-typescript: paths, components, operations
    zod.gen.ts          orval: zod schemas per operation and part, plus reusable component schemas
    operations.gen.ts   our script: operationId → { method, path, parameters: [{ name, in, required, schema type }], requestBody media type, response statuses }
    type-conformance.gen.ts   our script: one compile-time assertion per operation part (§2.7.1)
    MANIFEST.json       contract sha256, generator name@version list, sha256 of each file above
```

The lint configuration lives with the contract, not in this package: `docs/03-build-pack/contracts/redocly.yaml`,
`.redocly.lint-ignore.yaml`, `lint-baseline.json` and `lint-exceptions.yaml` (§2.3), plus the generation-only
configuration `redocly.generate.yaml` (§2.3.1). Only the Redocly CLI reads the ignore file; `openapi-typescript`
does not (§2.3.1).

`operations.gen.ts` is generated by an in-repo script from the contract, not by a third-party tool. It drives route
binding (§2.5.1) and parameter decoding (§2.5.2).

**Committed, not built at install (D-5, approved by the owner).** Judged against the requirements:

- **R2 (determinism).** Committing makes non-determinism visible: any byte change in a regenerated file is a diff
  that CI fails on. Building at install would hide a non-deterministic generator, because nobody compares two builds.
- **R5 (no manual edits).** Committing creates the risk of hand edits, which §2.6 detects three ways. Building at
  install removes the risk, but then the code a reviewer reads in a PR is not the code that runs.
- **R7 (fresh checkout).** Committed files make a fresh checkout typecheck, test and run in an IDE with no
  generation step, and `contracts:drift` proves the files can be regenerated from that checkout. A build step would
  have to run before `typecheck` in every package, and in every developer's editor.
- **Review.** A contract PR shows its consequence for the generated code. `.gitattributes` marks the directory
  `linguist-generated=true` so GitHub collapses it by default; the reviewer reads the contract diff and relies on
  `contracts:drift` for the rest.

### 2.5 NestJS API: zod at the request and response boundary

Owned by `bp-backend` in `apps/api/src/platform/contract/` (a new path; D-10). Nest's `class-validator`
`ValidationPipe` is not used.

#### 2.5.1 Binding a route to an operation

- A decorator `@ContractOperation('<operationId>')` on each controller handler binds it to one contract operation.
- At startup, a route registry compares every Nest route with `operations.gen.ts`. The app **refuses to start** if a
  route has no `@ContractOperation`, names an unknown `operationId`, or its method or path (Nest `:id` against
  contract `{id}`, under the `/api/v1` prefix) differs from the contract's; or if two routes bind one `operationId`.
- Contract operations with no route are allowed: the API is built up story by story. The registry can list them.
- `GET /api/v1/health` is bound to `getHealth` (added by C-1). After this story it is the only route in `AppModule`.

#### 2.5.2 Requests

For every bound route, a global interceptor runs before the handler (after any auth guard):

1. **Decode parameters.** Path, query and header values are decoded from strings using the declared schema type in
   `operations.gen.ts`, by our own code, not zod coercion: `integer` accepts only `-?[0-9]+` within safe-integer
   range; `number` a JSON number literal; `boolean` only `true` or `false`; `string` unchanged; a repeated query key
   for a non-array parameter is a validation failure. An undecodable value stays a string, so zod rejects it.
   Header names are matched case-insensitively; undeclared headers are ignored (proxies add headers).
   Undeclared query parameters are rejected (strict).
2. **Validate** each part with its zod schema from `zod.gen.ts` (`safeParse`). Media type: a JSON body on an
   operation whose `requestBody` is `application/json`; anything else is `415 unsupported_media_type`.
3. **Fail** with `422` and `code: validation_failed` in the error envelope (§6.2). The handler is not called.
4. **Pass** the parsed (output) values to the handler, typed as `z.output` of the schema, so the handler never sees
   unvalidated input or unknown keys.

**Webhooks** (`/webhooks/{provider}`) are excluded from automatic body validation until the webhook story: the
signature must be checked on the raw body first. The registry records the exclusion; it is not silent.

#### 2.5.3 Responses

After the handler, the same interceptor validates the returned body against the response schema for the status code
(`strictObject` for every object classified `closed`, Appendices A, B and E, so undeclared fields fail). Owner ruling D-6:
"Server-side response contract violations must fail closed, return a generic 500 response and produce a structured,
redacted internal diagnostic." Error responses produced by the exception filter are validated against `Error` in
tests.

**The client gets** `500` with a fixed body: `code: internal_error`, `category: internal`, `retryable: false`,
`message: "Something went wrong on our side. If it keeps happening, quote reference <correlation_id>."`, the
`correlation_id`, and no `details`. Nothing from the failed body, the zod error or the exception reaches the client:
no value, key, path, operation name, stack trace, exception class or file name. The same generic 500 is used for any
unhandled exception at the boundary.

**The internal diagnostic** is one structured JSON log record per violating response:

| Field                        | Content                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `event`                      | `contract.response_violation` (fixed)                                                                                                          |
| `level`                      | `error`                                                                                                                                        |
| `correlation_id`             | as sent to the client                                                                                                                          |
| `operation_id`               | for example `getJob`                                                                                                                           |
| `method`, `route`            | the contract's method and path **template** (`/jobs/{jobId}`), never the concrete URL                                                          |
| `status`                     | the status the handler tried to send                                                                                                           |
| `violations[]`               | up to 20 entries; `violation_count` gives the total                                                                                            |
| `violations[].schema_path`   | JSON Pointer into the contract, for example `#/components/schemas/Job/properties/state`                                                        |
| `violations[].instance_path` | JSON Pointer into the body, with array indexes replaced by `*` (`/data/*/state`)                                                               |
| `violations[].code`          | the zod issue code (`invalid_type`, `invalid_value`, `unrecognized_keys`, `too_big`, `too_small`, `invalid_format`, `invalid_union`, `custom`) |
| `violations[].keys`          | for `unrecognized_keys` only: key names matching `^[A-Za-z0-9_.-]{1,64}$`; any other key is written as `<redacted-key>`                        |
| `release`                    | the build's git SHA                                                                                                                            |

**Redacted, always:** every value from the body (received values, string fragments), the zod `message` text (it can
quote values), request and response bodies, headers, cookies, query strings, tenant, user and workspace identifiers,
and stack traces. The record is built from an allow-list of the fields above, not by deleting fields from the zod
error.

**Where it goes:** the API's structured logger, as one JSON line on stdout; from there through the log pipeline of
ADR-0013 (OpenTelemetry to Grafana Cloud, with the PII scrubber) once OPS-004 lands. A counter
`contract_response_violations_total{operation_id, code}` is exported for alerting. It is never sent to the client,
and never to an error tracker with a body or local variables attached.

#### 2.5.4 Error envelope (minimum for this story; §6.2)

A global exception filter emits the envelope for `validation_failed` (422), `unsupported_media_type` (415),
`payload_too_large` (413, from the body parser's size limit, so oversized input never reaches a regex; AC-55),
`internal_error` (500, the generic body of §2.5.3) and `not_found` (404, below), and nothing else in this story.
`not_found` is sent for any request no route answers: any path, inside or outside `/api/v1`, and any method the
app does not serve at that path. Its message is fixed and quotes nothing from the request. The reason: the
framework's default 404 page quotes the requested URL, which breaks AC-27 (errors never echo input) and AC-29 (every
error is a valid envelope); `bp-security` found this on B3 (PR #20, D-8). `not_found` is already in the contract's
`ErrorCode` enum, so the contract does not change. `correlation_id` echoes a valid `X-Correlation-Id` request
header or is a new UUID v4, and is sent back in the `X-Correlation-Id` response header. "Valid" means a UUID: the
contract's `CorrelationId` response header is `format: uuid` and is normative (owner, ARC-001-B1 round 2, F2), so a
request value that is not a UUID is never echoed.

### 2.6 Preventing and detecting manual edits

1. **Banner.** Every generated file starts with:
   `// GENERATED FILE. DO NOT EDIT. Source: docs/03-build-pack/contracts/openapi.yaml (sha256 <hash>).`
   `// Generators: <name>@<version>, ... Regenerate with: pnpm contracts:generate`. No timestamp, path of the machine,
   user name or Node version (R2).
2. **Manifest check** (`contracts:check`): one changed byte, one deleted file or one extra file in the generated
   directory fails, naming the file. Runs in CI and is cheap enough for a pre-commit hook.
3. **Regenerate and diff** (`contracts:drift`) in CI: catches a hand edit even if someone also updates the manifest.
4. **Lint.** ESLint and Prettier ignore the generated directory (the generator's output is the canonical form);
   a repo ESLint rule (`no-restricted-imports`) forbids importing from `packages/contracts/src/generated/*` by
   relative path, so consumers use the package exports.
5. **Review.** `.gitattributes`: `packages/contracts/src/generated/** linguist-generated=true eol=lf`.

### 2.7 Keeping zod from drifting from the OpenAPI it came from

Two generators read one contract. Three checks keep them honest:

1. **Type conformance (compile time; generated).** `type-conformance.gen.ts` asserts, for every operation's request
   body, path, query and header parameters, and every `2xx` JSON response, that `z.output` of the zod schema and the
   matching `openapi-typescript` type are mutually assignable. `pnpm typecheck` fails on any mismatch. Known
   differences (for example a `default` that makes a field required in `z.output`) are normalised by a documented
   helper, or listed in `conformance-exceptions.yaml`.
2. **Differential runtime test (QA; independent).** For every schema reachable from an operation, `bp-qa` builds a
   deterministic corpus: every `example` and `examples` value in the contract, plus mutations of a valid instance
   (drop each required property; add an unknown property; violate each `enum`, `const`, `pattern`, `minLength`,
   `maxLength`, `minimum`, `maximum`, `maxItems` and `format`; `null` where not nullable; wrong JSON type). Ajv
   (2020-12, with formats) and the generated zod must give the same accept or reject result for every instance.
3. **Exceptions are reviewed.** `conformance-exceptions.yaml` lists each allowed difference with schema pointer,
   instance class, reason and the PR that added it. It holds exactly V1–V5, the differences the owner accepted at the
   D-3 closure (2026-12-15: "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior."), and
   nothing else; any addition needs its own owner approval. V6–V8 are product email policy (zod and Ajv both reject)
   and V9–V12 are tightened in QA's Ajv harness, so neither is an entry. A difference not listed fails; an entry without
   a reason fails; an entry that no longer matches any difference fails (so stale exceptions are removed).

Expected first differences, for the B0 trial to settle (T5, T6): zod's `email` and Ajv's `email` formats differ in edge cases;
`date-time` offset handling. Each becomes either a config change or a listed exception.

### 2.8 Web client

Owned by `bp-frontend-platform` in `apps/web/src/app/api/` (it owns `apps/web/src/app/`; the client is app-shell
infrastructure that every feature, content or platform, imports).

- `apps/web/src/app/api/client.ts` creates one client with `createApiClient({ baseUrl: '/api/v1' })` from
  `@brandpilot/contracts/client`, with openapi-fetch middleware that sends `X-Correlation-Id` and (later, with
  auth) `X-CSRF-Token`, and maps any non-`2xx` body through the `Error` zod schema to a typed `ApiError`. A body that
  is not a valid envelope becomes `ApiError` `internal_error` with the response status; it never reaches a component.
- Success responses are not zod-validated in production builds (the server validated them, §2.5.3); they are in
  development and tests. Owner ruling D-7: "Approve error validation always and success validation in development
  and tests, with production shadow validation considered separately."
- **Follow-up ARC-003, production shadow validation (named; not in this story):** validate a sample of production
  success responses in the browser without blocking the UI, and report violations with the redacted fields of
  §2.5.3. Needs its own owner decision on sampling rate, bundle cost and where reports go.
- Features call `api.GET('/health')`-style typed methods only. `bp-frontend-platform.md` already says "Use the
  generated API client only".
- No screen or feature is added. A test proves a typed call compiles and runs against a mocked fetch.

#### 2.8.1 Network failures: the typed offline error (S-I3n; owner ruling I3-D9)

**Ruling.** I3-D9 (owner, 2026-12-17) is recorded in full in `docs/DECISIONS.md`, I-3 register. Its operative
sentences, verbatim:

- "The shared web API client must map genuine transport-level network failures to the typed offline error."
- "`ResourceState` must use that error to display the Offline state."
- "Screens must not each implement their own raw `TypeError` handling."
- "Preserve the existing handling of HTTP responses and application errors."
- "Do not classify ordinary HTTP 4xx/5xx responses, validation failures or intentional request cancellation as
  offline network failures."
- "QA must verify that a genuine network failure produces the Offline state and that ordinary server/application
  errors do not incorrectly produce it."

**Before this amendment,** a `fetch` that threw reached the caller as the platform's own error, usually a raw
`TypeError`. The `client.ts` header comment says so, and the B4 review (PR #28) left it open.

**Who does what.**

- **P-NET** (`bp-frontend-platform`) implements this in `apps/web/src/app/api/`.
- **C-02a** (`bp-frontend-content`) consumes it in `ResourceState`.
- `bp-qa` tests it blind from AC-70 to AC-74 (Q-I3-4).

The contract does not change. Offline is not a server response, so it has no `ErrorCode`, no envelope and no entry
in `openapi.yaml`.

**What `client.ts` exports.** After P-NET, `apps/web/src/app/api/client.ts` exports exactly:

- the runtime values `api`, `ApiError`, `OfflineError` and `isOfflineError`;
- the type `ApiClientError`, which is `ApiError | OfflineError`.

`OfflineError` may be defined in a sibling module, but consumers import it from `client.ts`.

**`OfflineError`.**

| Member           | Value                                                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| base class       | `globalThis.Error`. It is **not** an `ApiError`, because it has no HTTP status and no envelope, and it is not a `TypeError`.                                                                                                                            |
| `name`           | `'OfflineError'`                                                                                                                                                                                                                                        |
| `message`        | A fixed, non-empty developer string, the same for every instance. It contains no URL, path, query, method, header or body text, and no text from the original error. Screens never render it; they use the Offline copy of `design/i3/00-shared.md` §3. |
| `retryable`      | `true`                                                                                                                                                                                                                                                  |
| `correlation_id` | The UUID this request was sent with in `X-Correlation-Id` (§2.5.4). The request may have reached the server even though no response came back, so the id is kept for diagnosis.                                                                         |
| `cause`          | The original rejection value, unchanged. It is for debugging only and is never rendered.                                                                                                                                                                |

`OfflineError` has no `status`, `code`, `category`, `details` or `body`.

**`isOfflineError(value: unknown): value is OfflineError`.** It returns `true` for every `OfflineError` the client
raises. It returns `false` for anything else: an `ApiError`, a `TypeError`, a `DOMException`, a plain `Error`, a
plain object such as `{ name: 'OfflineError' }`, `null`, `undefined` and strings. It is a class check, not a name
check, so a look-alike object is never Offline.

**Classification has one decision point.** The client decides Offline only when the `fetch(request)` call itself
rejects, before any `Response` exists. In openapi-fetch this is the `onError` middleware hook. Errors thrown in
`onRequest`, and anything that happens after a `Response` exists, never reach it. At that point the client applies
these rules in order:

1. **Cancelled.** If `request.signal.aborted` is `true`, re-throw the original value unchanged. It is never Offline.
   This covers an `AbortError`, a `TimeoutError` from `AbortSignal.timeout`, and a custom `abort(reason)`. A
   `TypeError` that races an abort is also cancelled, not Offline.
2. **Abort-shaped.** Otherwise, if the value is a `DOMException` named `AbortError` or `TimeoutError`, re-throw it
   unchanged. It is never Offline.
3. **Transport failure.** Otherwise, if the value is a `TypeError`, reject with a new `OfflineError` whose `cause` is
   that value. A value counts as a `TypeError` if it is `instanceof TypeError`, or if it is an `Error` whose `name`
   is `'TypeError'` (the second test catches errors from another realm). The Fetch standard reports every network
   error as a `TypeError`. Browsers word the message differently ("Failed to fetch", "NetworkError when attempting
   to fetch resource.", "Load failed"), so the message is never inspected.
4. **Anything else.** Re-throw the value unchanged. It is never Offline.

The client never consults `navigator.onLine`, the error message or `status === 0`. It does not retry, so a failed
call makes exactly one `fetch`. It keeps no "offline" state between calls: each call is classified only by its own
outcome. Retrying is the caller's choice, for example through "Try again". A mutating retry reuses its
`Idempotency-Key` (`design/i3/00-shared.md` §3).

**Never Offline.** Once a `Response` exists, the outcome is never Offline, whatever the status. The existing
handling (§2.8 above) is preserved:

- Any non-2xx response rejects with `ApiError`, as today. That includes a `502`, `503` or `504` from a proxy with an
  HTML or empty body: such a response is `ApiError` `internal_error` with that status, and it shows as Error.
- `422 validation_failed`, and every other envelope code, is `ApiError`.
- A 2xx that breaks the contract in development and tests is `ApiError` `internal_error`, as today (D-7).
- A non-2xx whose body fails to read, for example because the stream errors mid-body, is a body that is not a valid
  envelope. It becomes `ApiError` `internal_error` with the response's status. P-NET makes this explicit; today the
  read error escapes raw.
- **Known limitation.** A 2xx whose body fails to read is outside I3-D9. It keeps its present behaviour: it rejects
  with the read error, unchanged. It is never `OfflineError`, and `ResourceState` shows it as Error.

**How `ResourceState` uses the error (C-02a).**

- **The state comes from the rejection value alone.** If `isOfflineError(error)` is true, the state is Offline:
  `data-state="offline"`, the shared Offline copy of `design/i3/00-shared.md` §3, and a "Try again" button that
  calls the screen's retry. Any other rejection value is Error (`data-state="error"`). An `ApiError` uses its
  `message` and `retryable`. Any other value, including a raw `TypeError` the client did not produce, uses the
  generic `internal_error` copy.
- **No other test for Offline.** `ResourceState` and screens never decide Offline from `instanceof TypeError`, an
  error message, `navigator.onLine` or an HTTP status. No screen catches `TypeError` itself.
- **Cancellation.** The data layer (P-02 and P-07's query set-up) does not pass a cancelled request to
  `ResourceState` as an error. If one reaches it anyway, it is never shown as Offline.
- **Forms.** In the form variant (`design/i3/00-shared.md` §3), a failed save shows the Offline banner for an
  `OfflineError` and the Error banner for anything else. Typed values are kept either way.

### 2.9 How a contract change flows

1. **Contract PR** (`bp-architect`): edits `openapi.yaml`, runs `contracts:generate`, commits the contract, the
   regenerated directory and any `conformance-exceptions.yaml` entry together. CI must be green, including
   `pnpm typecheck` across consumers, so `main` is never stale. Changes within v1 are additive; a breaking change
   needs `/api/v2` (ADR-0017). The PR template's "Contracts touched" names the operations.
2. **Merge** by the human tech lead.
3. **Consumer PRs** (`bp-backend`, frontend agents) then bind routes and call the client. A consumer PR that edits
   the contract or the generated directory fails review; CI catches the latter.
4. **Generator upgrade**: a `bp-architect` PR that changes a pin and regenerates, nothing else.

### 2.10 Contract changes this story needs (separate contract PR C-1; not made in phase A)

1. Add `GET /health`, `operationId: getHealth`, `security: []`, response `200` `{ status: "ok" }`
   (`additionalProperties: false`), plus `default` error. Closes the drift noted in §1.2.
2. Add `components/schemas/ValidationFailedDetails`: `{ field_errors: [{ location: body|query|path|header, path:
string (JSON Pointer), code: string }] }`, `additionalProperties: false`, documented as the `details` of
   `validation_failed` (§6.2). Additive: `Error.details` is already an open object.
3. D-4 as revised by the owner, exactly as the inventory proposes (§2.3.2; the B0 trial's input (b) is this change,
   produced by `inventory.mjs --revised`): `additionalProperties: false` on the 102 retained object nodes that declare
   nothing today (Appendix A.1); `AuditEventDetail` flattened into one closed object, which removes its `allOf` and
   folds the detail branch (Appendix D, D2; A.2); the four flagged objects B16 to B18 and B21 given their read-side
   twin's shape and then `false` (Appendix B); no change to the 24 other Appendix B objects or the 45 of Appendix E;
   and `x-bp-object-class` on all 176 object nodes. Composition wrappers get neither keyword (Appendix D). Result:
   176 object nodes (152 closed, 21 extensible, 3 provider) and 1 composition node. Items 1 and 2 add three more
   closed object nodes (the `getHealth` 200 body, `ValidationFailedDetails` and its `field_errors` item), so the full
   C-1 contract has **179 object nodes, 155 closed**; QA regenerates the inventory from it (AC-53).
4. Add `maxLength` to the 14 string schemas that have a `pattern` but no length limit (`rule/pattern-has-max-length`,
   AC-55). Each limit is the longest string the pattern can match, or 64 for open-ended identifiers. (14 is the C0
   count. C-1 also copied `quiet_hours.start` and `.end`, with their `maxLength`, into `AutonomySettingsWrite`, so
   the C-1 contract has **16 pattern sites**; AC-55 lists them.)
5. Optional, to shrink the baseline: tag descriptions (24 entries).

C0 (the OAuth callback, PR #7) merges before C-1. C-1 is independent of P-010 (the BP-SCHEMA-B15 contract PR). Either may merge first; the pipeline regenerates.

### 2.11 B0 generator trial (D-3)

Owner rulings on D-3. **First review (superseded), verbatim:** "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review. **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed."

**Who and when.** `bp-architect`. Round 1 ran on 2026-12-14 at the owner's request, as B0 evidence, before C0 merges
and before any B1 work. It used the contract as committed at `4b6a9a7`; C0 (PR #7) changes only a description, and
its D-4 inventory is byte-identical. The trial runs in a throwaway npm project outside the repo. The repo gets the
tooling, the inventory, small result files and a few generated excerpts, never a generated tree. **Evidence:
`docs/03-build-pack/evidence/arc-001-b0/README.md`, submitted for the owner's review. The owner reviews it before B1
is dispatched. The owner reviewed round 1 on 2026-12-14 (ruling above); D-3 stays open until round 2 passes.** **Round 2 was reviewed on 2026-12-14. D-3 remains open; the owner's ruling is in the §7 D-3 row and DECISIONS.md. Before closure, the owner reviews the Linux results, samples the conformance and format tests, and decides how the response-side default mismatches (T5) and the format differences (T6) are handled.** **D-3 was closed by the owner on 2026-12-15 (below, and §7).**

**Inputs.** Generation, determinism and coverage run on both, and every semantic test is judged against the contract
as that input means it:

- **(a) the contract as committed:** `openapi.yaml`, sha256 `f889560256f3…63f0`.
- **(b) the D-4-revised contract:** written by `inventory.mjs --revised` from (a) (sha256 `01a372d726b5…7f0c`):
  §2.10 item 3 exactly, meaning `additionalProperties` per the inventory, `x-bp-object-class` on every object node,
  B16 to B18 and B21 given their twin's shape, and `AuditEventDetail` flattened. C-1's other items (`getHealth`,
  `ValidationFailedDetails`, `maxLength`s) are not in round 1. They do not change unknown-key semantics. Round 2 runs
  on the real C-1 contract after C1 merges (`run-b0.sh` plus the round-2 gates), orval only.

**Candidates and pins (round 1).** `orval@8.53.0` (`client: 'zod'`; `strict` on for param, query, header, body and response;
`coerce` off; `generateReusableSchemas`; zod version 4; `dateTimeOptions.offset`), and `@hey-api/openapi-ts@0.99.0`
(zod plugin, `dates.offset`). Runtime and oracle: `zod@4.6.7`, `ajv@8.20.0` (`ajv/dist/2020`), `ajv-formats@3.0.1`,
`typescript@6.0.3`, `yaml@2.9.1`, `@redocly/cli@2.91.0`. The configurations are committed next to the evidence. If a
newer release of either generator exists on the trial date, the trial also reports it, but the candidates are these
pins (on 2026-12-14, `npm view` gave 8.53.0 and 0.99.0 as the latest). Round 2 tests `orval@8.53.0` only (D-3);
hey-api was a round-1 candidate and is rejected in that configuration.

**What the contract means, per input (the expected result of every semantic cell, fixed before the run):**

| Node (inventory group)                          | Input (a): contract as committed                                                | Input (b): D-4-revised                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Object with no value (A.1, 102 nodes)           | **open**: an unknown key is valid                                               | **closed**: an unknown key is invalid                                 |
| Object declaring `false` (E, 45)                | closed: invalid                                                                 | closed: invalid                                                       |
| Extensible or provider, `true` (B, 17 kept)     | open: valid, and the key must survive parsing                                   | same                                                                  |
| Flagged B16 to B18, B21 (`true`, no properties) | open: anything is valid                                                         | closed with the twin's shape: `{}` and unknown keys invalid           |
| Typed map (B, 7)                                | new key with a valid value: valid and kept; with a wrong-typed value: invalid   | same                                                                  |
| `oneOf` object branch (A61, under D1)           | open                                                                            | closed; `5` and `{ state }` stay valid, `{ state, x }` invalid        |
| `AuditEventDetail` (D2)                         | `allOf` of two open objects: every documented field valid; an unknown key valid | flat and closed: every documented field valid; an unknown key invalid |

So under (a), a zod schema that rejects an unknown key on an A.1 object **disagrees** with the contract; under (b) it
must reject. Under either input, a zod schema that "accepts" an open object by stripping the unknown key is recorded as
**accepts but strips**, a failure for extensible and provider objects. Ajv 2020-12 is the independent oracle: each
case's Ajv result must equal the expected result, or the expectation is wrong and the case does not count.

**Trial matrix.** "Pass" for a semantic cell means the zod result equals the expected result above, and an accepted
unknown key on an open object is kept.

| Test                      | What is checked                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Pass (expected result, both inputs unless stated)                                                                                                     | Round 1                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| T1 Generation             | Runs on both inputs with exit 0; list every construct the generator warns about, skips or degrades.                                                                                                                                                                                                                                                                                                                                                                        | Exit 0; no construct silently dropped.                                                                                                                | Run                                                                                                    |
| T2 Determinism            | Two runs; then `TZ=UTC` vs `Asia/Kolkata`, `LC_ALL=C` vs `tr_TR.UTF-8`, a different working directory. sha256 of every output file per run.                                                                                                                                                                                                                                                                                                                                | All hashes identical.                                                                                                                                 | Two runs, and one run with `TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8`; the working-directory variant not run |
| T3 Coverage               | Every operation part (body, path, query, header, each 2xx JSON response) and every component schema has a zod export; counts compared with a parse of the contract (101 schemas, 39 bodies, 94 path, 39 query, 53 header, 109 response: 435).                                                                                                                                                                                                                              | 100%.                                                                                                                                                 | Run (one response export per operation; see the README's limits)                                       |
| T4 Unknown keys           | For every retained object (inventory): a valid instance plus one unknown key; plus 31 named cases on real schemas, with the expected result per case and input written in `semantics.mjs` before the run, covering `true` objects with and without properties, typed maps (good and wrong-typed values), the `oneOf` branch and `AuditEventDetail`. `closed` must reject; `extensible` and `provider` must accept and keep the key; typed maps must validate their values. | Zero mismatches. Under (a), a strict generator is expected to fail the 7 named cases on objects that (a) leaves open.                                 | Run (per-object part as T5's unknown-key probes)                                                       |
| T5 Validator agreement    | The §2.7.2 corpus (examples plus mutations) under zod and Ajv 2020-12 with formats. Round 1 runs its unknown-field slice: every object node reachable from a component schema, inline JSON request body or inline 2xx JSON response (175 of 176; the 176th, the `oneOf` branch, is T4-13), with an unknown key at each object node and a good and a wrong-typed value in each typed map. Expected from the inventory; Ajv as oracle; zod as subject.                       | Every disagreement either fixed by configuration or listed with a proposed exception; **none where zod accepts a request body the contract rejects.** | Unknown-field slice run; examples and other mutations not run                                          |
| T6 OpenAPI 3.1 constructs | `type: [x, "null"]`, `const`, `enum`, `default`, `oneOf` (PostMetricsRow), `allOf` (AuditEventDetail before flattening, and `unevaluatedProperties: false` as the alternative), formats `uuid`, `email`, `uri`, `date-time` with `Z` and `+05:30`, all 14 patterns.                                                                                                                                                                                                        | Each construct accepted and rejected as the contract says, or listed.                                                                                 | `oneOf`, `allOf` before flattening and `[object, "null"]` run (T4, T5); the rest not run               |
| T7 Type agreement         | `z.output` of each operation part against the `openapi-typescript` type (mutual assignability).                                                                                                                                                                                                                                                                                                                                                                            | Every mismatch explained and normalisable (§2.7.1) or listed.                                                                                         | Not run                                                                                                |
| T8 TypeScript             | Output typechecks with TypeScript 6.0.3 under the repo's strict settings (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`).                                                                                                                                                                                                                                                                                                                             | Zero errors.                                                                                                                                          | Run                                                                                                    |
| T9 No coercion            | The output contains no `z.coerce`.                                                                                                                                                                                                                                                                                                                                                                                                                                         | None.                                                                                                                                                 | Run                                                                                                    |
| T10 Dependencies          | Package count, install scripts needed (pnpm 11 `allowBuilds`), `pnpm audit` on all (not only prod) dependencies, licences.                                                                                                                                                                                                                                                                                                                                                 | No high or critical advisory; no install script needed; permissive licences.                                                                          | Not run (npm reported one install script, `esbuild`, under orval)                                      |
| T11 Vendor extensions     | `x-bp-object-class` present on every object; input (b) with and without it.                                                                                                                                                                                                                                                                                                                                                                                                | Ignored without warning or output change.                                                                                                             | Run                                                                                                    |
| T12 Performance           | Generation time; parse time of a 100-item list response (p95 of 1,000 runs).                                                                                                                                                                                                                                                                                                                                                                                               | Generation under 60 s; parse p95 under 5 ms.                                                                                                          | Not run                                                                                                |

**Round 1 result (detail, hashes and excerpts in the evidence README):**

| Generator, input | T1   | T2   | T3   | T4 (31)                                                                                  | T5 (cases)                                                                              | T8   | T9   | T11  |
| ---------------- | ---- | ---- | ---- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---- | ---- | ---- |
| orval, (a)       | Pass | Pass | Pass | **7 fail**, as expected: strict rejects unknown keys on objects (a) leaves open          | 195 of 431 disagree, all "contract open, zod rejects", on the 102 nodes without a value | Pass | Pass | —    |
| orval, (b)       | Pass | Pass | Pass | **31 pass**                                                                              | **430 of 430 agree**                                                                    | Pass | Pass | Pass |
| hey-api, (a)     | Pass | Pass | Pass | **9 fail**: strips unknown keys, and accepts them on `false` objects (`PauseCreate`)     | 54 disagree (closed `false` objects accept unknown keys) + 198 accept but strip         | Pass | Pass | —    |
| hey-api, (b)     | Pass | Pass | Pass | **11 fail**: closed objects accept unknown keys; `Capability.limit` strips provider keys | 253 disagree (closed objects accept unknown keys) + 3 accept but strip                  | Pass | Pass | Pass |

Ajv equalled the expected result in every case on both inputs (0 mismatches), so the expectations are the contract's
own. **orval strict met all three semantics the owner named** on input (b): it keeps `additionalProperties: true` open
(`z.record(z.string(), z.unknown())` with no properties, `z.looseObject` with properties), validates schema-valued maps
(`z.record(z.string(), <value schema>)`), and rejects unknown keys on closed objects (`z.strictObject`). It is correct
only once D-4 lands. On input (a) it closes every object the contract leaves open, so orval strict must not be used
against the contract before C-1. hey-api fails T4 on both inputs. It emits `z.object` for every object, which strips
unknown keys instead of rejecting them, so a request body the contract rejects is accepted (`PauseCreate` with
`is_admin`). It also strips provider keys from objects that declare properties and `true`. **hey-api is therefore
rejected in its tested configuration (D-3, 2026-12-14)**; no post-processing step or alternative configuration is
proposed, and any other generator would need its own compatibility trial.

**Round 1 outcome (owner's ruling, 2026-12-14).** orval 8.53.0 is selected as the preferred zod generator. It passed
T1 to T4, T8, T9 and T11 on input (b), and the T5 unknown-field slice. hey-api is rejected in its tested configuration.
The final lock is not approved.

**Round 2 (the owner's gates), on the actual C-1 contract after C1 merges, not on a scratch version:**

- T5: the full Ajv-versus-zod mutation and conformance corpus;
- T6: formats and patterns;
- T7: type agreement with `openapi-typescript`;
- T10: the full dependency, install-script and licence audit;
- T12: generation and parsing performance;
- cross-platform reproducibility outside macOS: T2 rerun on Linux, with hashes compared with macOS.

**Outcome rules for round 2.** If orval meets every gate's pass column, the evidence goes to the owner, who decides
whether to close D-3 and lock the generator. If any gate fails, the trial stops and returns the failing tests to the
owner. Nothing is built, and no other generator is substituted: an alternative would need its own compatibility trial
and a new ruling. B1 stays blocked until the owner formally closes D-3 (closed 2026-12-15, below).

**Round 2 result (2026-12-14, for owner review).** Evidence: `docs/03-build-pack/evidence/arc-001-b0-round2/README.md`.
With the round-1 configuration orval fails T5: zod accepts request bodies the contract rejects (`minProperties` on six
PATCH bodies; `format: uri` on five bodies). A candidate configuration (`exactOptional` and two `schemaExtension`
refinements) meets every gate's pass column, with listed differences. D-3 cannot close on the round-1 configuration;
whether the candidate counts as "fixed by configuration" is for the owner. The generator is not locked. (The owner locked it on 2026-12-15 by closing D-3; see below.)

**D-3 decision pack (2026-12-14), reviewed by the owner.** Evidence on the format policy, platform scope and
independent verification: `docs/03-build-pack/evidence/arc-001-d3-decision-pack/README.md`.

**Closure (owner, 2026-12-15).** The owner's answer to "Do you formally approve closing D-3?": "Close D-3". Owner decisions, verbatim: V1–V5: "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior." V6–V8: "Reject these three listed email forms as product policy. QA must establish the wider validation boundary." V9–V12: "Tighten Ajv in the QA differential harness. No Zod or generator change." Platform scope: "Approve the precisely tested macOS 26.6.2 Apple silicon and pinned Debian 12 Docker environments, with the documented architecture limitations." Independent verification: "Passed on the owner's Mac." Locked: `orval` 8.53.0 with the round-2 candidate configuration (`docs/03-build-pack/evidence/arc-001-b0-round2/orval.config.candidate.mjs`: `exactOptional` and the two `schemaExtension` refinements), trial lockfile sha256 `225abd61…c2e0`, generated `zod.gen.ts` sha256 `c8f39bcc…626f`. The round-2 ruling's B1 conditions stand: the unsupported-construct check is mandatory, and AC-68 is mandatory. Follow-ups, as that ruling allows: Windows reproducibility, the remaining platform-binary licence checks, and QA's email-boundary comparison and Ajv tightening. Evidence: `docs/03-build-pack/evidence/arc-001-d3-decision-pack/README.md` §3.6 (the owner's run).

**Evidence format.** `docs/03-build-pack/evidence/arc-001-b0/README.md`, containing:

1. Environment: OS, CPU architecture, Node and npm versions, every package pin, the contract commit and file sha256.
2. Every command run, verbatim, and the scripts under `docs/03-build-pack/evidence/arc-001-b0/` (not run in CI).
3. A results table by test, candidate and input, with expected against actual and the measured numbers.
4. Every disagreement from T4 to T7: pointer, instance (SYNTHETIC), zod result, Ajv or TypeScript result, and
   proposed handling (configuration change, contract change, or exception).
5. The output hashes for both runs of each generator and input.
6. The dependency report from T10 (round 2).
7. A recommendation, stated as a proposal for the owner. The generator stays unlocked until the owner approves.

### 2.12 Proof of TypeScript 6 compatibility for `openapi-typescript` (D-12)

Owner ruling D-12: "Conditional approval. Prove actual compatibility with TypeScript 6; compiler success alone is not
sufficient." `openapi-typescript@7.13.0` declares a peer of `typescript ^5.x`. The proof has three parts, all
required, recorded in the B1 PR and checked by AC-59:

1. **Same output under both compilers.** Generate `types.gen.ts` with TypeScript 5.9.3 (in an isolated install) and
   with 6.0.3 (the repo's). The files must be byte-identical. _Preliminary result (scratch, 2026-12-14, C0
   contract): identical, 6,989 lines._ This shows the generator's printing does not depend on the compiler major.
2. **Type-level tests** (`expectTypeOf`, Vitest typecheck mode, TypeScript 6.0.3) on representative operations
   that cover the contract's constructs: `startOtp` (closed body), `listSessions` (query with default, list
   envelope), `getJob` (path pattern, header, nullable fields), `createPublishRequest` (complex body, idempotency
   header), `getAuditEvent` (flattened `AuditEventDetail`, open `before`/`after`),
   `listPostMetrics` (typed map with a `oneOf` value), and `getExternalApproval` (public, `security: []`). Each test
   asserts the exact property types, optionality and nullability, and holds `@ts-expect-error` lines for wrong use.
3. **Runtime client tests** under the TypeScript 6 build: the `openapi-fetch` client, typed by the generated
   `paths`, against a mocked `fetch` for the same operations. They check URL building with path parameters, query
   serialisation (including booleans and defaults), headers, JSON bodies, `2xx` parsing, and a non-`2xx` body parsed
   through the `Error` schema into `ApiError`.

The peer mismatch is allowed explicitly in `pnpm-workspace.yaml` with a comment pointing here. The proof is re-run on
every upgrade of `openapi-typescript` or TypeScript (AC-58 forces that, because both are pinned).

### 2.13 Toolchain version check in CI (D-13)

Owner ruling D-13: "Conditional approval. Verify exact pinned Node, pnpm, TypeScript and generator versions in CI."
`bp-devops` adds a CI job `toolchain` (first in the workflow; the others need it) running
`scripts/verify-toolchain.mjs`, which fails on any mismatch and lists every one:

| Tool                     | Pinned in                                                                              | Checked against                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Node                     | `.nvmrc`, changed from `24` to an exact version (for example `24.18.0`)                | `process.version`; `engines.node` still `>=24 <25`                                                    |
| pnpm                     | `packageManager` (`pnpm@11.20.0`)                                                      | `pnpm --version`                                                                                      |
| TypeScript               | an exact version (for example `6.0.3`, not `~6.0.3`) in every workspace `package.json` | each declaration equal; the lockfile resolves exactly one `typescript` version; `tsc --version` equal |
| Generators and formatter | exact versions in `packages/contracts/package.json` (§2.2)                             | the lockfile resolution; the installed package's `version`; `MANIFEST.json`                           |
| Redocly CLI              | exact version in `packages/contracts/package.json`                                     | as above                                                                                              |

A range (`^`, `~`, `*`, `x`), tag or URL for any of these fails. ADR-0019 records the toolchain; this job enforces it.

### 2.14 One-writer enforcement (D-10)

Owner ruling D-10: "Approve the ownership split, with explicit one-writer enforcement."

**Mechanism.** A path-ownership check in CI, owned by `bp-devops`:

1. **Map.** `.github/ownership.yaml` maps path globs to one owner agent each, mirroring `CLAUDE.md` §3 (most specific
   glob wins; every tracked path must match some glob, so the map is complete).
2. **Author.** The PR template's first line already names the owner agent (`Owner agent: bp-<seat>`). The job reads
   it from the PR body.
3. **Check.** The job lists the PR's changed files (`git diff --name-only <merge-base>...HEAD`) and maps each to its
   owner. A file owned by another agent fails the job unless the PR body has a line
   `Handoff: <glob> from bp-<owner> — <reason>` covering it. The job prints each such file and the handoff that
   allowed it, so the human reviewer sees every cross-area write.
4. **Lockfile rule.** `pnpm-lock.yaml` may change in a PR that also changes a `package.json` the author owns, without
   a handoff.
5. **Drift.** A test (QA) parses `CLAUDE.md` §3 and `ownership.yaml` and fails if they disagree, so the table stays
   the source and the map follows it.
6. **Limits.** It checks what a PR touches, not who typed it; a stated handoff is visible but not proof of the
   owner's consent. The human reviewer approves each handoff by merging.

**Proposed `CLAUDE.md` §3 rows** (the owner adds them; exact text):

```
| `apps/api/src/platform/` (cross-cutting API infrastructure: contract binding, request and response validation, error envelope) | `bp-backend` |
| `apps/api/package.json` | `bp-backend` |
| `apps/web/package.json` | `bp-frontend-platform` |
| `apps/worker/package.json` | `bp-integrations` |
| Root configuration: `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `.gitattributes`, `.gitignore`, `.prettierrc.json`, `.prettierignore`, `eslint.config.mjs`, `tsconfig.base.json`, `scripts/`, `.github/ownership.yaml` | `bp-devops` |
| `pnpm-lock.yaml` | whoever changes a `package.json` they own, in the same PR; otherwise `bp-devops` |
| Cross-area writes | only with a `Handoff:` line in the PR body naming the path, the owning agent and the reason; checked in CI (path-ownership job) |
```

---

## 3. Acceptance criteria

Every AC is black-box: it uses the commands in §2.1, the package exports in §2.4, the HTTP behaviour in §2.5, and git.
"Fails" means a non-zero exit code (commands) or a red job (CI). Unless stated, each AC starts from a clean checkout of
the branch under test. Negative and mutation ACs are marked **(neg)** and **(mut)**.

### 3.1 R1: the contract is authoritative

**AC-1 The contract lints clean.** `pnpm contracts:lint` exits 0 on `main` after C-1. **(mut)** In a scratch copy,
add an operation without `operationId`, an example that violates its schema, an unresolved `$ref`, and (D-4) an
object schema without `additionalProperties`, one at a time: each makes `contracts:lint --input <copy>` exit 1 and
names the rule.

**AC-2 Generation refuses an invalid contract.** **(neg)** `contracts:generate --input <invalid copy> --out <tmp>`
exits 1 and writes no file to `<tmp>`.

**AC-3 Every route is a contract operation.** **(neg)** A test-only Nest module with a handler lacking
`@ContractOperation` fails to start, naming the handler. **(neg)** A handler bound to `noSuchOperation` fails to
start. **(neg)** A handler bound to `getJob` but mounted at `POST /jobs/:jobId` fails to start (method mismatch);
mounted at `GET /job/:jobId` fails (path mismatch). **(neg)** Two handlers bound to one `operationId` fail.

**AC-4 Production routes are exactly the contract's implemented set.** The production `AppModule` starts, and its
route table is exactly `{ GET /api/v1/health → getHealth }`.

**AC-5 Health conforms.** `GET /api/v1/health` returns `200`, a body that the generated `getHealth` response schema
and Ajv both accept, and an `X-Correlation-Id` header.

**AC-6 Generated files are derived only from the contract.** (Amended by the owner, 2026-12-15; the §2.6 banner,
with the contract's sha256 in every generated file, stays mandatory.) A description-only contract change may update
the source SHA-256 in every generated file's first provenance-banner line and the corresponding contract and
generated-file hashes in `MANIFEST.json`. After normalising only the source SHA-256 value in that first banner line:

- `operations.gen.ts` and `type-conformance.gen.ts` remain byte-identical.
- Description-bearing outputs change only where they actually embed the changed description.
- `MANIFEST.json` changes only in the relevant contract and generated-output hashes.
- Generator versions, configuration, runtime code and all unrelated content remain unchanged.

Regression tests verify each of these conditions. No generated file contains a value that is not traceable to the
contract or the generator versions (no host, path, user or time).

### 3.2 R2: deterministic generation

**AC-7 Two runs, identical bytes.** `contracts:generate --out A` then `--out B` from the same checkout: `diff -r A B`
is empty, file names and modes included.

**AC-8 Environment does not leak in.** Runs with `TZ=UTC` vs `TZ=Asia/Kolkata`, `LC_ALL=C` vs `LC_ALL=tr_TR.UTF-8`,
a different working directory (invoked from `packages/contracts/`), and a checkout at a different absolute path, all
produce identical bytes.

**AC-9 Order of input does not matter where the contract says it does not.** **(mut)** In a scratch copy, reorder
two keys of `components/schemas` (a YAML-only change with the same meaning). Generation succeeds; the type and zod
files may reorder declarations but `type-conformance` and the differential test (AC-24) still pass. _(Byte identity
is required only for identical input, AC-7.)_

**AC-10 Versions are pinned.** Every generator and formatter in §2.2 appears in `packages/contracts/package.json`
with an exact version (no `^`, `~`, `*`, range, tag or URL). `MANIFEST.json` lists the same name@version pairs.
**(mut)** Changing one pin without regenerating makes `contracts:check` fail, naming the generator.

**AC-11 Same output on macOS and Linux.** The generated directory produced on the CI Linux runner equals the
committed one (AC-38). `bp-qa` also runs `contracts:drift` once on macOS and records the result in the PR.

### 3.3 R3: types and client match the contract

**AC-12 Every operation has types and schemas.** For each of the 118 (+1 after C-1) operation IDs in the contract,
`operations.gen.ts` has an entry with the contract's method and path, and `zod.gen.ts` exports the schemas the
operation needs (body if it has a JSON body; params, query, header if it declares them; one response schema per
`2xx` JSON response). QA derives the expected list from the contract with its own parser.

**AC-13 Type conformance compiles.** `pnpm typecheck` passes, including `type-conformance.gen.ts`. **(mut)** In a
scratch build, edit the zod output so one body property's type differs from the `openapi-typescript` type (string vs
integer): typecheck fails at that operation.

**AC-14 A wrong request body type fails typecheck.** A QA type test (`*.test-d.ts`, Vitest typecheck mode) holds
`@ts-expect-error` lines for: calling `startOtp` with `{ email: 1 }`; omitting `email`; adding an undeclared key to a
body literal; calling `getJob` without the `jobId` path parameter. Each must be a type error (so the
`@ts-expect-error` is used); a line that compiles fails the test.

**AC-15 A wrong response use fails typecheck.** `@ts-expect-error` lines for: reading `data.nonexistent` from a
`getJob` `200`; assigning `Job['state']` to a value outside its enum.

**AC-16 Contract change propagates to consumers.** **(mut)** In a scratch branch, rename a response property of
`getHealth` in the contract, run `contracts:generate`, then `pnpm typecheck`: the API's health controller (or the
web test that reads it) fails to compile.

**AC-17 Client paths are the contract's.** `@ts-expect-error` on `api.GET('/healthz')` (unknown path) and on
`api.POST('/health')` (method not in contract).

### 3.4 R4: zod protects the runtime boundary

HTTP ACs run against a **test-only** Nest module in `apps/api/test/contract/` (owned by `bp-qa`) that binds stub
handlers, returning canned SYNTHETIC data, to three real operations: `startOtp` (JSON body), `listSessions` (query),
`getJob` (path parameter, header, response). The stubs are never registered in `AppModule` (AC-4). Each response's
body is checked with the `Error` zod schema **and** with Ajv against the contract's `Error` schema.

**AC-18 Valid request reaches the handler.** `POST /api/v1/auth/otp/start` with `{"email":"synthetic+1@example.test"}`
reaches the stub (spy called once) with exactly that object.

**AC-19 Missing required field.** **(neg)** Body `{}` → `422`; envelope `code: validation_failed`,
`category: validation`, `retryable: false`, a non-empty `message`, `correlation_id` equal to the response's
`X-Correlation-Id`; `details.field_errors` contains `{ location: "body", path: "/email", code: <string> }`. The stub
is not called.

**AC-20 Unknown property rejected.** **(neg)** `{"email":"synthetic+1@example.test","is_admin":true}` → `422`, a
field error at `/is_admin`. The stub is not called. _(Mass-assignment guard: stripping would let the request through.)_

**AC-21 Wrong type, format, length.** **(neg)** `email` as `1`, as `"not-an-email"`, and as a 255-character
address: each `422` with a field error at `/email`.

**AC-22 Query decoding.** `GET /api/v1/auth/sessions?limit=5` reaches the stub with `limit === 5` (a number). With no
`limit`, the stub receives `limit === 25` (contract default). **(neg)** `limit=0`, `limit=101`, `limit=abc`,
`limit=`, `limit=5.5`, `limit=5&limit=6`, and an undeclared `?foo=1` each give `422` with `location: "query"`.

**AC-23 Boolean decoding is not JavaScript truthiness.** Using the parameter decoder directly (it is exported for
tests) with the `listPauses` parameter table: `active=false` decodes to `false`, `active=true` to `true`, and
`active=0`, `active=False`, `active=` are rejected. With the `deleteAsset` table, `confirm=true` is accepted and
`confirm=false` is rejected. _(Regression for §1.4.)_

**AC-24 Path and header parameters.** `GET /api/v1/jobs/job_SYNTH1` reaches the stub. **(neg)**
`/jobs/notajob` → `422`, `location: "path"`. **(neg)** `Prefer: wait=11` → `422`, `location: "header"`.
`Prefer: wait=10` is accepted. An undeclared header (`X-Foo: 1`) is ignored.

**AC-25 Media type.** **(neg)** `POST /auth/otp/start` with `Content-Type: text/plain` → `415`,
`code: unsupported_media_type`, valid envelope. Malformed JSON → `422 validation_failed` with a body-level error
(`path: ""`), valid envelope.

**AC-26 Response validation, fail closed.** **(neg)** The `getJob` stub, switched by a test flag to return a body
with an undeclared field (`internal_note: "SYNTHETIC-SECRET"`), and then one with `state: "exploded"`: each gives
`500`, `code: internal_error`, a valid envelope, and the response body contains neither `SYNTHETIC-SECRET` nor
`exploded`. The structured log names `getJob` and the failing path and does not contain the value.

**AC-27 Errors never echo input.** For AC-19 to AC-25, the response body never contains the submitted value
(`"not-an-email"`, the 255-character address, `abc`, `SYNTHETIC-SECRET`).

**AC-28 Correlation ID.** A valid `X-Correlation-Id: 5b0c7a42-3c1e-4f6b-9d28-7e1a4c9f0b13` (a SYNTHETIC UUID) is echoed in the header and in
`error.correlation_id`. **(neg)** An invalid one (`<script>`, or 200 characters) is replaced by a fresh UUID v4.

**AC-29 Every error the boundary emits is a valid envelope.** All error bodies from AC-19 to AC-28 pass the `Error`
zod schema and Ajv against the contract's `Error`, and their `code` is in `ErrorCode`.

**AC-30 Differential conformance (§2.7.2).** For every schema reachable from an operation, the QA corpus gives the
same accept or reject result under zod and Ajv, except entries in `conformance-exceptions.yaml`. The test prints the
corpus size and the exception count. **(mut)** Remove one exception entry that is in use: the test fails. Add an entry
with an empty reason: it fails. Add an entry that matches no difference: it fails.

**AC-31 Types alone are not trusted.** A request handled by a stub whose TypeScript signature says `email: string`
cannot be reached with `email: 1` (AC-21 shows the boundary stops it). _(This AC documents why R4 needs runtime
checks; it is satisfied by AC-21.)_

### 3.5 R5: no manual edits

**AC-32 Banner.** Every file in the generated directory except `MANIFEST.json` starts with the banner of §2.6,
containing the contract's actual sha256 and the pinned versions.

**AC-33 A hand-edited generated file fails.** **(mut)** Change one character in `zod.gen.ts` (for example
`.max(254)` → `.max(255)`): `pnpm contracts:check` exits 1 naming `zod.gen.ts`; `pnpm contracts:drift` exits 1; the
CI contract job is red.

**AC-34 Hand edit plus forged manifest still fails.** **(mut)** As AC-33, and also update that file's hash in
`MANIFEST.json`: `contracts:check` passes, but `contracts:drift` exits 1 and CI is red.

**AC-35 Deleted or extra files fail.** **(mut)** Delete `operations.gen.ts`: check and drift fail. **(mut)** Add
`src/generated/extra.ts`: check and drift fail, naming it.

**AC-36 Banner removal fails.** **(mut)** Remove the banner from `types.gen.ts`: check and drift fail.

**AC-37 Consumers import through package exports.** **(neg)** A file in `apps/web/src` or `apps/api/src` importing
`../../packages/contracts/src/generated/zod.gen` (relative path) fails `pnpm lint`.

### 3.6 R6: CI fails on drift

**AC-38 CI contract job exists and is required.** `.github/workflows/ci.yml` has a job `contracts` that runs, in
order: `pnpm install --frozen-lockfile`, `contracts:lint`, `contracts:check`, `contracts:drift`, and fails the run on
any non-zero exit. It runs on every pull request and on push to `main`. Actions are pinned to commit SHAs (existing
CI rule).

**AC-39 Contract change without regeneration fails.** **(mut)** A PR that adds an optional property to `Job` in
`openapi.yaml` and nothing else: `contracts:check` fails (contract hash) and `contracts:drift` fails; CI red.

**AC-40 Contract change with regeneration passes.** The same PR plus `pnpm contracts:generate`: CI green
(contract, typecheck, test).

**AC-41 Stale generated output after a generator upgrade fails.** **(mut)** Change the orval pin and lockfile
without regenerating: CI red (AC-10 and drift).

**AC-42 Inconsistent outputs fail.** **(mut)** Regenerate `zod.gen.ts` from a different contract (a scratch copy
with one extra property) and commit it with the real `types.gen.ts`: `contracts:check` fails, and `pnpm typecheck`
fails in `type-conformance.gen.ts` or the differential test fails.

**AC-43 Untracked generated files fail.** **(mut)** In CI, `contracts:drift` also fails if regeneration would create
a file that is not committed (`git status --porcelain` on the generated directory is empty after drift).

### 3.7 R7: reproducible from a fresh checkout

**AC-44 Fresh-checkout run.** In a clean `node:24` container (no global packages, no pnpm store, no
`node_modules`), with network only to the npm registry: `git clone` → `corepack enable` →
`pnpm install --frozen-lockfile` → `pnpm contracts:lint` → `pnpm contracts:generate` → `git status --porcelain` is
empty → `pnpm contracts:check` → `pnpm typecheck` → `pnpm test`: every step exits 0. `bp-qa` records the commands
and output in the PR.

**AC-45 No hidden tools.** Generation uses only packages in the lockfile: no `npx <unpinned>`, no globally
installed binary, no Docker, no Java. **(neg)** Running `contracts:generate` with `PATH` reduced to Node, pnpm and
coreutils succeeds.

**AC-46 No network at generation time.** After install, `contracts:generate` and `contracts:check` succeed with
networking disabled (container run with `--network none`). The contract has only local `$ref`s (§1.3).

**AC-47 Documented.** `packages/contracts/README.md` and `CLAUDE.md` §6 list `contracts:lint`, `contracts:generate`,
`contracts:check` and `contracts:drift`. _(`CLAUDE.md` is updated by the delivery lead; the PR proposes the lines.)_

### 3.8 Cross-cutting

**AC-48 Every API route is a bound contract operation, and modules stay in their seats.** This text was amended by
S-I3n on 2026-12-18, under owner ruling I3-W0-8. The history follows the rule.

- **(a) Bound.** Every route handler that Nest registers from `apps/api/src` carries exactly one
  `@ContractOperation('<operationId>')`. Its argument is an `operationId` in `openapi.yaml`. No route handler is
  unbound.
- **(b) Bound once.** No `operationId` is bound by more than one route handler anywhere in `apps/api/src`.
- **(c) Seated modules.** `apps/api/src/modules/` contains only directories. Each is named in a `CLAUDE.md` §3 row of
  the form `apps/api/src/modules/{...}`. A file directly in `modules/`, or a directory not named there, fails.
- **(d) Web.** `apps/web/src` gains no feature or screen: there is no `features/`, `screens/` or `pages/` directory.
  This sentence is unchanged from the original wording; see the open question under "History".

(a) and (b) apply to every registered route, whichever file declares it. Three checks test them:

- the static test in `tests/contracts/repo.test.ts`, which reads the source;
- AC-3, the start-up registry of §2.5.1, which reads decorator metadata and refuses to start;
- AC-4, the runtime route-table test in `apps/api/test/contract/routes.spec.ts`. It runs in `apps/api`'s `main`
  Vitest project, so it runs under `pnpm test` in CI.

**Known limitations of the static test, owed to `bp-qa`.** bp-reviewer noted these on BE-004:

1. **Same operation, two files.** The test checks double binding within one file only. The same `operationId`
   bound in two different controller files passes it.
2. **Comment-only bindings.** Matching is textual. A `@ContractOperation('…')` inside a comment or a string counts as
   a binding, so it can make an unbound route look bound. A commented-out route decorator also changes the count.
3. **File names.** Only files named `*.controller.ts` are scanned, so a controller in a file with another name is
   not checked.

The runtime checks cover all three. The §2.5.1 registry refuses an unbound route, and a second handler for one
`operationId`, whatever the file. It reads metadata, not text. AC-4 compares the full production route table with
the implemented list and with the contract. The static test is an early warning; the runtime checks enforce the
rule. `bp-qa` owes one of two things: a fix to the static test for these three gaps, or a note in the test that it
relies on AC-3 and AC-4 for them. Until then they stay listed here.

**History.**

- **Original wording (ARC-001 phase A, D-1):** "After ARC-001, `apps/api/src` contains no controller other than
  health and no module under `apps/api/src/modules/`. `apps/web/src` gains no feature or screen."
- **Why it changed.** The intent was a sequencing rule for the ARC-001 pipeline PRs. The owner's words were: "Do not
  start implementing application APIs or business modules in this story." No application code was to be smuggled in,
  and the boundary layer was not to grow into an application framework (CP-R11). An absence check like that ends
  when the first feature story starts, and it can never pass again.
- **BE-004.** BE-004 (PRs #35 and #38, merged) added `apps/api/src/modules/tenancy` and three routes. Under
  SPRINT-PLAYBOOK §2.1 step 4, `bp-qa` replaced the absence check (commit `caf6756`) with the structural checks (a)
  to (c). PR #35 disclosed the replacement as a removed assertion (`CLAUDE.md` §4.6). It also explained that the
  guarantee against unbound or invented routes is stronger, and that a new module directory named in §3 is now
  allowed. AC-4's exact route set was amended in the same PR, to the implemented set plus a structural test.
- **Owner ruling I3-W0-8 (2026-12-18).** The ruling says "Record the normative `CONTRACT-PIPELINE-SPEC.md` §3.8
  amendment in **S-I3n**, rather than treating it as a new product decision in `DECISIONS.md`." The text above is
  that amendment. The ruling is in PR #40, which is open. It is not yet on `main`; see `CLAUDE.md` §4.10b.
- **Open question for the owner: (d).** BE-004 left the web half unchanged, and I3-W0-8 does not address it. P-03a
  (W1) creates `apps/web/src/features/auth`, the first path under `features/` that `CLAUDE.md` §3 assigns. At that
  point (d) fails for the same reason the API half did. The proposed replacement mirrors (c):
  `apps/web/src/features/` contains only the directories that `CLAUDE.md` §3 names, and there is no `screens/` or
  `pages/` directory. It needs the owner's ruling before P-03a.

**AC-49 Production dependencies.** `pnpm audit --prod --audit-level high` stays green. The new production
dependencies are exactly `zod` and `openapi-fetch` (through `@brandpilot/contracts`); every generator is a
devDependency and is absent from `pnpm --filter @brandpilot/api build` output and the web bundle.

**AC-50 Removed or weakened assertions.** Every PR in this story lists removed or weakened test assertions, or says
"none" (`CLAUDE.md` §4.6).

### 3.9 Added after the owner's reviews (AC-51 to AC-74)

AC-53 and AC-54 were revised after the owner's second review (2026-12-14); §3.10 lists what changed. After the
third review (2026-12-14), AC-54 states its coverage and enforces it, and AC-64 (lint gate before generation) was added.

**AC-51 Double generation in CI.** **(neg)** The CI `contracts` job generates twice into two temporary directories
and byte-compares them with each other and with the committed directory, on every run (not only once in QA). A
generator that embeds anything run-specific (a time, a random id, an absolute path) fails the job. _(Strengthens
AC-7.)_

**AC-52 Schema coverage.** For every schema under `components/schemas` (after C-1), `types.gen.ts` has the type and
`zod.gen.ts` has a zod schema with the same name (or the name mapping documented in the package README). QA derives
the expected list from the contract with its own parser. **(mut)** Adding a component schema to a scratch copy
without regenerating fails `contracts:check`. _(With AC-12, covers every operation and every schema.)_

**AC-53 Unknown fields follow the D-4 classification, object by object.** The set under test is the **retained
object schemas** of the C-1 contract: every object node, found by QA's own walker over the whole document (scope of
§2.3.2), with composition wrappers excluded. QA's walker must find the same pointers, kinds and classes as
`inventory.mjs` run on the C-1 contract (the C-1 PR moves the script's review entries for `AuditEventDetail` to their
flattened pointers and commits the regenerated inventory). Expected, by the arithmetic of §2.10 item 3: 179 object
nodes, of which 155 are closed, 21 extensible and 3 provider; 7 of them are typed maps. Any difference fails, and is resolved by a contract or
inventory change, never by editing the expected list. For **each** retained object, a valid SYNTHETIC instance of the
schema that contains it gets one unknown key at that object. The instance is checked with the generated zod schema
**and** with Ajv 2020-12 on the contract:

- `closed`: both reject.
- `extensible` or `provider`: both accept, and the key is still present in zod's parsed output (stripping counts as a
  failure).
- Typed maps: both accept a new key with a valid value and keep it, and both reject a new key with a wrong-typed
  value. This covers `AssetUploadGrant.upload.headers` (string values), `ConnectedAccount.capability_summary` (an enum
  `$ref`), `BrandProfileVersion.field_provenance` (closed object values) and `PostMetricsRow.metrics` (`oneOf` values).

**Composition wrappers:** the `oneOf` wrapper (Appendix D, D1) is not closed: it has neither keyword, and the `metrics`
map accepts `5` and `{ "state": "pending" }`. Its closed object branch rejects `{ "state": "pending", "x": 1 }`, and
rejects `{ "state": "bogus" }` and `"five"`. Discrimination holds: no SYNTHETIC value in the test set is accepted by
both branches; Ajv's `oneOf` (exactly one) and zod agree on every value. **Flattened `AuditEventDetail`** (D2): an
instance with every documented field (the 11 `AuditEvent` properties and `before`, `after`, `policy_decision`,
`approval_request_id`) is accepted by zod and Ajv, both for the component and for `getAuditEvent`'s 200 response, and
so is one with only the `AuditEvent` fields. An unknown top-level key is rejected by both. An unknown key inside
`before`, `after` or `policy_decision` is accepted and kept. A wrong type for `before` is rejected. The C-1 contract
contains no `allOf`.

Over HTTP: an unknown key in a closed request body gives `422` with a field error (AC-20), and an unknown key in a
closed response gives the generic `500` (AC-26). **(neg)** An unknown key inside an extensible part of a request (for
example a new key in `BrandRuleWrite.body`) is accepted and reaches the handler. **(neg)** An unknown key in a closed
request body nested inside a typed map value (`field_provenance.<key>.<unknown>` on `createBrandProfileVersion`) gives
`422`. The test prints the number of retained objects checked; it must equal the inventory's count.

**AC-54 Every object is classified; no wrapper is.** `contracts:lint` passes only if every object node (`type: object`,
a type array containing `object`, or `properties`) declares both `additionalProperties` and `x-bp-object-class`, and
they agree (§2.3.2). It also requires that no composition wrapper declares either keyword, and that no `allOf` combines
a closed object branch (direct or through `$ref`) with another branch that adds properties. **(mut)** In scratch
copies, each of the following fails lint, naming the rule and pointer:

- `additionalProperties` removed from one object;
- `x-bp-object-class` removed from another;
- `closed` with `true` on a third;
- `additionalProperties` removed from `Job/properties/progress` (a `type: [object, "null"]` node, which the first
  draft missed);
- `additionalProperties: false` added to the `oneOf` wrapper of D1;
- `AuditEventDetail` restored as `allOf: [AuditEvent, {…}]` with `AuditEvent` closed.

The unmodified C-1 contract passes, with its one `oneOf` wrapper carrying neither keyword.

**Coverage of AC-54 (and of AC-53's walker).** The rule and QA's walker cover every location where OpenAPI 3.1 allows a
Schema Object:

- `components` `schemas`, `parameters`, `requestBodies`, `responses`, `headers`, `callbacks` and `pathItems`;
- path items in `paths`, `webhooks`, `components.pathItems` and callbacks, recursively: their parameters and
  operations, and operation parameters, request bodies, responses, response headers and callbacks;
- media-type `schema` and `encoding.*.headers`, and parameter and header `content`;
- every JSON Schema 2020-12 subschema keyword (`properties`, `patternProperties`, `additionalProperties`,
  `unevaluatedProperties`, `propertyNames`, `items`, `prefixItems`, `contains`, `unevaluatedItems`, `allOf`, `anyOf`,
  `oneOf`, `not`, `if`, `then`, `else`, `dependentSchemas`, `$defs`, `contentSchema`), **including those next to a
  `$ref`**.

A `$ref` is never followed. A node carrying `$ref` is an object or composition node only if its own keywords make it
one (`type: object` or a type array containing it, `properties`, `additionalProperties`, `oneOf`/`anyOf`/`allOf`).

**Enforcement of that coverage.** The field names of every OAS 3.1 object type (the list in §2.3.2) are validated.
An unknown field (other than `x-` extensions), a `paths` key without a leading `/`, a `responses` key that is not
`default`, a status code or a range, or a Reference object carrying anything but `$ref`, `summary` and `description`
fails, named as an untraversed location. **Not validated:** the free-form values listed in §2.3.2 (example, default,
const and enum values, link parameter values) and name-keyed map keys.

**(mut)** In scratch copies:

- object schemas are placed under an operation callback, under `components.pathItems`, under a multipart `encoding`
  header, and under a sibling `properties`, `allOf` and `items` of a `$ref`. Each is found and fails lint without the
  two keywords;
- a misspelt schema keyword (`propertis`), an unknown operation field (`requestBodys`) and an unknown `components`
  section each fail, naming the pointer;
- one unknown field each in Info, Contact, License, Server, Server Variable, Tag, External Documentation, Example,
  Link, Security Scheme, OAuth Flows, OAuth Flow, Discriminator, XML and a Reference object fails, naming the
  pointer.

The reference implementation is `inventory.mjs` (B0 evidence §1, walker self-test).

**AC-55 Pathological regex input is bounded.** For each of the 16 pattern sites of the C-1 contract (9 distinct
patterns; the inventory below): (a) a static
check with a ReDoS analyser (`recheck`, exact pin chosen by `bp-qa`) reports the pattern safe; (b) the generated zod
schema, given adversarial strings (the pattern's near-miss repeated to its `maxLength`, then to 10 times its
`maxLength`, then 1 MB), returns within **5 ms per input** on the CI runner, and over-length strings are rejected by
`maxLength` before the pattern runs; (c) over HTTP, a 1 MB value in a patterned query, path or header parameter, and
in a patterned body field, is rejected within **200 ms**, at the boundary that owns it (below), measured as stated
under "Timing measurement" below. **(mut)** A
scratch contract with `pattern: "^(a+)+$"` fails (a). _(The body-size limit itself is BE-001's; this AC needs only
that one exists and returns the envelope.)_

AC-55(c) distinguishes two boundaries (owner, ARC-001-B1 round 2, F4):

- **Application-level validation failures return the API error envelope.** A patterned body field of 1 MB gets
  `413 payload_too_large` (body parser limit) or `422 validation_failed`, as an `Error` envelope. A patterned query,
  path or header value that fits in the request head but fails its `maxLength` or `pattern` gets `422`, as an
  envelope.
- **A request head over the HTTP parser's limit is rejected at the transport boundary**, before NestJS or the
  application sees it, and gets no envelope: Node answers `431 Request Header Fields Too Large` with an empty body,
  or resets the connection while the client is still sending. A 1 MB query, path or header value is always this
  case. The configured limit is Node 24.18.0's default `http.maxHeaderSize`, **16,384**, which
  `apps/api/src/main.ts` does not override (NestJS 12.6.3, Express 5.3.0). This spec does not state a byte-exact
  head limit: what Node's parser counts against that setting was not established, and the measured effective limit
  is slightly above it. Measurements on Node 24.18.0, 2026-12-15:
  - QA's node-limits probe: the largest accepted request head was about **16,406 bytes**.
  - bp-architect's check (the built `apps/api`, raw sockets), which measured the size of one query or header
    **value**, not the whole head: a 16,200-byte value gets `200`; 16,384-byte and 17,000-byte values get `431` with
    an empty body; 64 KiB and 1 MiB values get a connection reset within 1 ms.

**AC-55 expected responses (owner, 2026-12-15).** Each input has exactly one expected outcome:

- a 1 MB query, path or header value: transport rejection (`431` or a reset connection), no envelope;
- a 1 MB body that exceeds the body parser's limit: `413 payload_too_large`, as an envelope;
- a 12 KB query, path or header value that fits in the request head: `422 validation_failed`, as an envelope;
- any request head over 16 KiB: `431` or a reset connection, no envelope.

No test expects an application envelope for an input that Node rejects at the transport layer.

**Timing measurement (owner, 2026-12-15).** These criteria say what is measured; they are not evidence that it is met.

- **AC-55(c) and the node-limits checks:** for each rejection path, 5 unmeasured warm-up requests, then 40 measured
  requests sent one after another to the same running server. Each of the 40 is asserted individually: it gets its
  expected response above, and the handler-invocation counter, read before and after the 40, does not change. The
  nearest-rank 95th percentile of the 40 response times (the 38th smallest) is under 200 ms, and the slowest is under
  1,000 ms.
- **AC-55(b):** one warm-up per exact probe input, then one measured execution; every measured probe is strictly under
  5 ms. No percentile relaxation.
- **Isolation:** the wall-clock tests run as a separate, serial phase after the ordinary tests, and no other test,
  container, database or installation job runs at the same time on the same host.
- **Evidence still owed:** these measurements are re-run on the CI runner and against the real B3 boundary. Results
  from the Express stand-in are preliminary.

  The limit is not raised.

Pattern sites (C-1 contract, 16):

| Pointer                                                                              | Pattern                                            | maxLength |
| ------------------------------------------------------------------------------------ | -------------------------------------------------- | --------- |
| `#/components/schemas/Job/properties/id`                                             | `^job_[0-9A-Za-z]+$`                               | 64        |
| `#/components/schemas/OtpVerifyRequest/properties/code`                              | `^[0-9]{6}$`                                       | 6         |
| `#/components/schemas/Tenant/properties/gstin`                                       | `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` | 15        |
| `#/components/schemas/Workspace/properties/slug`                                     | `^[a-z0-9-]{3,48}$`                                | 48        |
| `#/components/schemas/WorkspaceCreate/properties/slug`                               | `^[a-z0-9-]{3,48}$`                                | 48        |
| `#/components/schemas/PolicyRuleWrite/properties/rule_key`                           | `^[a-z][a-z0-9_.-]{1,63}$`                         | 64        |
| `#/components/schemas/AutonomySettings/properties/quiet_hours/properties/start`      | `^([01][0-9]\|2[0-3]):[0-5][0-9]$`                 | 5         |
| `#/components/schemas/AutonomySettings/properties/quiet_hours/properties/end`        | same                                               | 5         |
| `#/components/schemas/AutonomySettingsWrite/properties/quiet_hours/properties/start` | same                                               | 5         |
| `#/components/schemas/AutonomySettingsWrite/properties/quiet_hours/properties/end`   | same                                               | 5         |
| `#/components/schemas/Asset/properties/sha256`                                       | `^[a-f0-9]{64}$`                                   | 64        |
| `#/components/schemas/AssetUploadCreate/properties/sha256`                           | `^[a-f0-9]{64}$`                                   | 64        |
| `#/components/parameters/RuleKey/schema`                                             | `^[a-z][a-z0-9_.-]{1,63}$`                         | 64        |
| `#/paths/~1usage/get/parameters/1/schema`                                            | `^\d{4}-\d{2}$`                                    | 7         |
| `#/paths/~1jobs~1{jobId}/parameters/0/schema`                                        | `^job_[0-9A-Za-z]+$`                               | 64        |
| `#/paths/~1jobs~1{jobId}/get/parameters/0/schema`                                    | `^wait=([0-9]\|10)$`                               | 7         |

**AC-56 Safe error responses.** For every error response the boundary can produce (`422`, `415`, `413`, `500`):
the body is a valid envelope (AC-29); it never contains the submitted value (AC-27); and it never contains a stack
trace, exception class name, file path, `node_modules`, SQL text, the operation name or the zod `message`. **(neg)**
A stub handler that throws `new Error("SYNTHETIC-INTERNAL at /srv/app.js:12")` gives the generic `500`, whose
`message` is exactly the fixed text of §2.5.3, and whose body contains none of `SYNTHETIC-INTERNAL`, `/srv`, `Error:`
or `at `.

**AC-57 Response-violation diagnostic.** For AC-26's two cases, exactly one log record with
`event: contract.response_violation` is written, with `correlation_id` equal to the response's, `operation_id:
getJob`, `route: /jobs/{jobId}` (template, no concrete id), `status`, `violation_count`, and per violation a
`schema_path` into the contract, an `instance_path` and a zod issue `code`; for the undeclared field, `keys:
["internal_note"]`. **(neg)** The record contains neither `SYNTHETIC-SECRET` nor `exploded`, no zod `message`, no
request or response body, no header or cookie value, no `job_SYNTH1`, and no stack trace. **(neg)** An unrecognised
key `"<img src=x>"` appears as `<redacted-key>`. The counter `contract_response_violations_total` increases by one
per case.

**AC-58 Toolchain versions verified in CI.** The CI `toolchain` job (§2.13) passes on the branch. **(mut)** Each of
the following, alone, fails it with a message naming the tool: `.nvmrc` set to a different patch version; a
different `packageManager` version; one workspace `package.json` with `typescript: "~6.0.3"`; a second TypeScript
version in the lockfile; an orval (or the approved generator's) pin changed without the lockfile; `MANIFEST.json`
naming a different generator version than the installed one.

**AC-59 TypeScript 6 compatibility proven.** The three proofs of §2.12 are in the repo and pass: (1) a script
generates `types.gen.ts` under TypeScript 5.9.3 and 6.0.3 and the outputs are byte-identical; (2) the `expectTypeOf`
tests for the seven listed operations pass under 6.0.3, each with at least one `@ts-expect-error` negative; (3) the
runtime client tests for the same operations pass against a mocked `fetch`.

**AC-60 Lint baseline only shrinks.** On `main` after C1 merges, `lint-baseline.json` has 134 entries (110
`operation-4xx-response`, 24 `tag-description`). The baseline is captured from `main` at the C1 base (after C0, before C1) and becomes the frozen baseline when C1 merges. E-1 to E-3 are not in it. **(mut)** Add a new operation with no explicit 4xx: `contracts:lint` fails. **(mut)** Add its
pointer to `.redocly.lint-ignore.yaml` and to `lint-baseline.json`: the baseline check fails (baseline grew).
**(mut)** Fix one tag description but leave its baseline entry: the check fails (stale entry). Fix it and remove the
entry: passes, and the baseline is 133.

**AC-61 Exceptions are approved and expire.** **(mut)** An ignore-file entry with no `lint-exceptions.yaml` entry
fails. An exception entry missing `reason`, `approved_by`, `pr`, or both `expires_on` and `review_trigger` fails. An
`expires_on` in the past fails. An `expires_on` more than 90 days after `approved_on` fails. A PR that makes a
behavioural change to the `oauthCallback` operation without re-confirming E-1 fails. So does a PR that makes a
behavioural change to a component it references, directly or transitively, such as `Error`, or to one of its implicit
inputs (§2.3.4), such as a path-level parameter or root `servers`. A PR that changes only
`description`, `summary`, `example`, `examples` or `externalDocs`, in the operation or in a component it references,
does not fire E-1 (§2.3.4, "Review triggers").

**AC-62 One-writer enforcement.** The path-ownership job (§2.14) passes on each ARC-001 PR. **(mut)** A PR whose body
says `Owner agent: bp-frontend-platform` and which changes `apps/api/src/platform/x.ts` fails, naming the file and its
owner; adding `Handoff: apps/api/src/platform/x.ts from bp-backend — <reason>` makes it pass and prints the handoff.
A file matching no glob in `ownership.yaml` fails. `ownership.yaml` disagreeing with `CLAUDE.md` §3 fails the QA test.

**AC-63 QA independence is visible.** The history shows `bp-qa`'s tests for each ARC-001 implementation PR committed
before that PR's implementation commits were merged into it (rule 6a), and each PR lists every removed or weakened
assertion or says "none" (AC-50).

**AC-64 The lint gate runs first; generation cannot re-trigger or bypass it (§2.3.1).**

- (1) On the C-1 contract, `contracts:generate` runs `contracts:lint` (Redocly CLI, strict `redocly.yaml`, the ignore
  file, then the baseline and exception check) and then `openapi-typescript --redocly
docs/03-build-pack/contracts/redocly.generate.yaml`. Both exit 0, and the log shows the gate finishing before
  generation starts.
- (2) **(neg)** A scratch copy with a second operation that has no `2xx` (the `oauthCallback` operation cloned to
  `/social/oauth/callback-probe`, same `302` and `400`) fails the gate. `contracts:lint --input <copy>` exits 1 and
  names `operation-2xx-response` at `#/paths/~1social~1oauth~1callback-probe/get/responses`, while E-1 stays ignored.
  `contracts:generate --input <copy> --out <tmp>` exits 1 and writes nothing to `<tmp>`. The test also runs
  `openapi-typescript --redocly redocly.generate.yaml` on the copy directly and records exit 0. That proves the gate,
  not the generator, is what stops it.
- (3) **(neg)** With E-1 removed from `.redocly.lint-ignore.yaml` (scratch copy), the gate fails on `oauthCallback`,
  and `contracts:generate` exits 1 and writes nothing.
- (4) `redocly.generate.yaml` parses to exactly `{ extends: [minimal] }`. **(mut)** Adding a `rules:` entry, a second
  `extends` or a `plugins` key makes `contracts:lint` (the `lint-baseline.ts` step) fail, naming the file.
- (5) `types.gen.ts` produced with `redocly.generate.yaml` is byte-identical to `openapi-typescript`'s output with no
  configuration on the same contract.
- (6) Canary: `openapi-typescript --redocly docs/03-build-pack/contracts/redocly.yaml` (the strict configuration) on the
  C-1 contract still exits 1 on `oauthCallback`. If a later `openapi-typescript` starts reading the ignore file, this
  case fails, and the sequence is reviewed rather than silently left as it is.

**AC-65 The four D-4 structural checks are explicit, mandatory and independently tested (B1).** Owner, 2026-12-14
(PR #8): deferral to B1 "Approve conditionally". `contracts:lint` includes one explicit validator for each of the
following conditions. Each validator is a mandatory step whose failure fails `contracts:lint`, not an optional
diagnostic or report:

- (a) an object node with `properties` but no `type` must declare `additionalProperties` and `x-bp-object-class`;
- (b) a composition wrapper (`oneOf`, `anyOf` or `allOf` with no `type: object` and no `properties`) must not
  declare `additionalProperties`;
- (c) a composition wrapper must not declare `x-bp-object-class`, and every object node's `x-bp-object-class` must
  agree with its `additionalProperties`. `closed` requires `false`; `extensible` and `provider` require `true` or a
  schema;
- (d) an `allOf` must not combine a closed object branch, direct or through `$ref`, with another branch.

**(mut)** Each condition has its own negative mutation test. The test is written independently of the validator by
`bp-qa` (rule 6a). It changes one scratch copy of the C-1 contract so that only that condition is broken, and
asserts that `contracts:lint` exits 1 naming that condition's validator and pointer:

- (a) add `ZProbe: { properties: { a: { type: string } } }`;
- (b) add `additionalProperties: false` to the D1 `oneOf` wrapper;
- (c1) add `x-bp-object-class: closed` to the D1 wrapper;
- (c2) set a closed object's value to `true`;
- (d) add an `allOf` of `$ref: AuditEvent` with a closed object branch.

Each mutation alone must fail. The unmodified C-1 contract passes. Redocly configurable rules in `redocly.yaml` do
not satisfy this AC. C1 evidence §5 shows they miss all four conditions.

**AC-66 Interim manual review (until B1 is active).** Every OpenAPI contract PR that merges after C1 and before
B1's `contracts:lint` enforces AC-65 has a section in its body titled "D-4 structural review (interim rule)". It
records a reviewer other than the PR's author and a pass or fail for each of conditions (a) to (d). It does not
cite `inventory.mjs` as covering them. `bp-reviewer` checks this on each such PR. The rule lapses when AC-65 passes
on `main`.

**AC-67 Stale suppressions are removed (E-3 and every exception).** `lint-baseline.ts` (B1) runs Redocly without
the ignore file, compares the findings with every entry in `.redocly.lint-ignore.yaml`, and fails on any entry that
no longer matches a finding.

- **(mut)** Reference `ValidationFailedDetails` from any schema, for example via a `$ref` in a scratch schema that is
  itself used. The `no-unused-components` finding disappears and `contracts:lint` fails on the stale E-3 entry until
  E-3 is removed from both `.redocly.lint-ignore.yaml` and `lint-exceptions.yaml`.
- **(mut)** Delete `ValidationFailedDetails`: the same failure.
- **(mut)** Widen E-3 to a second component pointer: fails, because the entry has no exception register row.
- The same stale check applies to E-1, E-2 and every baseline entry (AC-60).

**AC-68 Copied schemas cannot drift apart (B1).** Owner, 2026-12-14 (B0 round 2 authorisation), verbatim: "Keep
the explicit schemas rather than introducing a closed allOf composition that would reintroduce the issue D-4
resolved." Restated in full by the owner (DECISIONS.md B0R2-CD2), verbatim: "Keep the duplicated contract schemas explicitly defined in full. Do not refactor them into `$ref` or `allOf` compositions at this stage. Their duplication is accepted, but schema drift is not." B1 must include automated structural-equivalence tests ensuring: "`AuditEventDetail` retains the same 11 shared properties and definitions as `AuditEvent`." "`AutonomySettingsWrite.overrides.items`, `quiet_hours` and `frequency` remain structurally identical to their corresponding read-side definitions in `AutonomySettings`." "Independent mutations to either copy cause the relevant test to fail." "These checks are mandatory B1 acceptance criteria, not optional diagnostics." C-1 keeps two sets of deliberate copies, so `contracts:lint` includes one mandatory validator (not an
optional diagnostic) that compares them as parsed JSON values, by deep equality including annotations
(`description`, `example`); keyword order inside a schema object is ignored, property order is not:

- **(a) `AuditEventDetail` and `AuditEvent`.** The first eleven entries of `AuditEventDetail.properties` have the
  same names, in the same order, as the eleven entries of `AuditEvent.properties`, and each property schema is
  deep-equal to its counterpart. `AuditEvent` has exactly eleven properties; if it gains or loses one, the check
  fails until `AuditEventDetail` is changed to match. The subset of `AuditEventDetail.required` that names those
  eleven properties equals `AuditEvent.required`.
- **(b) `AutonomySettingsWrite` and `AutonomySettings`.** `properties.overrides.items`, `properties.quiet_hours`
  and `properties.frequency` of `AutonomySettingsWrite` are each deep-equal to the same pointer under
  `AutonomySettings`.

The failure message names both pointers and the first differing keyword. Negative tests (QA, in
`tests/contracts/`, each on a copy of the contract; each changes **one side only** and must fail, with the
named pointer):

- **(neg)** `AuditEvent` side only: add `maxLength: 500` to `properties.summary`; fails.
- **(neg)** `AuditEventDetail` side only: the same change to its `properties.summary`; fails.
- **(neg)** `AuditEvent` side only: add a twelfth property `source: { type: string }`; fails.
- **(neg)** `AuditEventDetail` side only: swap the order of `entity_type` and `entity_id`; fails.
- **(neg)** `AuditEvent` side only: add `summary` to `required`; fails.
- **(neg)** `AutonomySettings` side only: change `quiet_hours.properties.start.pattern`; fails.
- **(neg)** `AutonomySettingsWrite` side only: the same change; fails.
- **(neg)** `AutonomySettings` side only: add `regenerate_text` to `overrides.items.properties.action.enum`; fails.
- **(neg)** `AutonomySettingsWrite` side only: change `frequency.properties.max_posts_per_channel_per_day.maximum`
  to 12; fails.
- **(pos)** Each of the last five changes made on **both** sides together passes AC-68 (other ACs may still apply).

**AC-69 Unsupported OpenAPI constructs fail unless reviewed (B1).** Owner, D-3 round-2 ruling (2026-12-14), kept by
the D-3 closure (2026-12-15), verbatim: "The mandatory B1 unsupported-construct check must detect any newly
unsupported OpenAPI construct and fail unless it is covered by an explicitly reviewed exception or refinement." The
check has two mandatory parts, both automated and failing; the committed register is
`packages/contracts/unsupported-constructs.yaml`, and every entry in it carries a reason, an approver, an approval
date and the decision it rests on.

1. **Static, in `contracts:lint`.** Every schema node in a location the generated zod validates (component schemas,
   parameters, `application/json` request bodies, `2xx` `application/json` responses) uses only the keywords,
   `format` values and JSON types the register lists as supported (proven by B0 round 2's T5/T6), or a refinement
   the register lists and `orval.config.ts` implements. A schema in any other location (for example a response
   header, a non-JSON body) fails unless the register lists that location class as not validated. A register
   entry that no longer matches anything fails (stale), and so does a refinement that is not in `orval.config.ts`.
2. **orval's own report, in `contracts:generate`.** After the lint gate and before writing anything, orval 8.53.0
   runs in its `unsupported: 'error'` mode with the registered constructs neutralised at their registered
   pointers; every construct orval reports as not validated fails, naming its pointer, unless the register lists it
   at that pointer. A registered pointer that no longer carries its construct fails (stale).

- **(neg)** Add `uniqueItems: true` to an array property of `PageInfo`: `contracts:lint` fails, naming the pointer.
- **(neg)** Add `format: ipv4` to a string property: fails.
- **(neg)** Add a `text/plain` request body with a schema: fails (location not validated, not registered).
- **(neg)** Add a register location entry that matches nothing: fails (stale).
- **(neg)** Add `maxProperties: 5` to `PageInfo`: `contracts:generate` fails, naming `#/components/schemas/PageInfo`,
  and writes nothing.
- **(neg)** Add `minProperties: 1` to a schema not in the register's `minProperties` pointer list: fails.
- **(neg)** Remove `minProperties` from `TenantUpdate`: fails (stale register pointer).
- **(pos)** Add `uniqueItems` to the register's supported keywords: the static part passes.

**Added by S-I3n (AC-70 to AC-74): the typed offline error (§2.8.1, owner ruling I3-D9).**

The tests for AC-70 to AC-73 live in `apps/web/src/app/api/` (`client.spec.ts` or a sibling `*.spec.ts`; `bp-qa`
owns both). They stub `globalThis.fetch` as the B4 tests do, and import only from `client.ts`.

- **Cancellable stub.** A test that needs a cancellable request uses a stub that settles from the request's own
  signal. If `request.signal.aborted` is already true, the stub rejects with `request.signal.reason`. Otherwise it
  waits for the `abort` event, then rejects with that reason.
- **Fixtures.** Every value is SYNTHETIC.

AC-74 lives with `ResourceState` (C-02a).

**AC-70 A transport failure becomes `OfflineError`.** Stub `fetch` to reject with `new TypeError(m)`, once for each
`m` in `"Failed to fetch"`, `"NetworkError when attempting to fetch resource."`, `"Load failed"` and `""`. For each,
`api.GET('/health')` rejects with a value `v` such that:

- `v instanceof OfflineError` and `isOfflineError(v)` are true;
- `v instanceof ApiError` is false;
- `v.name` is `'OfflineError'` and `v.retryable` is `true`;
- `v.cause` is the same object the stub threw (`toBe`);
- `v.correlation_id` equals the `X-Correlation-Id` header of the `Request` the stub received;
- `v.message` is identical across all four cases, is non-empty, and contains none of `/api/v1`, `/health`, `GET`,
  or `m` when `m` is non-empty.

The stub is called exactly once per call. Also:

- **Other realm.** A `TypeError` from another realm (`vm.runInNewContext('new TypeError("Failed to fetch")')`) gives
  `OfflineError`.
- **Mutation.** A mutating call gives `OfflineError`: `api.POST('/auth/otp/start')` with
  `{ email: 'synthetic+1@example.test' }`.
- **Exports.** The runtime export names of `client.ts` are exactly `api`, `ApiError`, `OfflineError` and
  `isOfflineError`.
- **Type.** A type test shows that `ApiClientError` accepts both an `ApiError` and an `OfflineError`.

**AC-71 HTTP responses are never Offline.** **(neg)** Each case below rejects with a value for which
`isOfflineError` is `false`.

- **Valid envelope.** For each status in 400, 401, 403, 404, 409, 412, 415, 422, 429, 500, 502, 503 and 504, a valid
  envelope gives `ApiError` with that status and the envelope's `code`.
- **No envelope.** The same statuses with a `text/html` body (`<html>SYNTHETIC bad gateway</html>`), and with an
  empty body, give `ApiError` `internal_error` with that status.
- **Validation failure.** A `422 validation_failed` with `details.field_errors` gives `ApiError`.
- **Contract violation.** A `200` whose body breaks the contract (development and tests, D-7) gives `ApiError`
  `internal_error`.
- **Failed read, non-2xx.** A `500` whose body stream errors mid-read gives `ApiError` `internal_error` with status
  `500`. The stream is `new ReadableStream({ start(c) { c.error(new TypeError('terminated')) } })`.
- **Failed read, 2xx.** A `200` with the same erroring stream rejects with a value that is not an `OfflineError`.
  This is the known limitation in §2.8.1; the test pins only that it is not Offline.

**AC-72 Cancellation is never Offline.** **(neg)** Use the cancellable stub, with `{ signal }` passed in the call's
options. Each case below rejects with a value for which `isOfflineError` is `false`.

- **(a) Aborted before the call.** The rejection's `name` is `'AbortError'`.
- **(b) Aborted while in flight.** The same.
- **(c) Custom reason.** `controller.abort(reason)`, where `reason` is `new Error('SYNTHETIC reason')`: the rejection
  is that same object (`toBe`).
- **(d) Timeout.** `AbortSignal.timeout(1)`: the rejection's `name` is `'TimeoutError'`.
- **(e) Race.** The signal is aborted, and then the stub rejects with `new TypeError('Failed to fetch')` instead of
  the reason: the rejection is that `TypeError`, unchanged (rule 1 of §2.8.1).
- **(f) Abort-shaped, no signal.** No signal is aborted, and the stub rejects with
  `new DOMException('SYNTHETIC', 'AbortError')`: the rejection is that same object.

**AC-73 Other rejections pass through, and nothing is latched.** **(neg)** The stub rejects, in turn, with
`new Error('SYNTHETIC')`, `new RangeError('SYNTHETIC')`, `new DOMException('SYNTHETIC', 'SecurityError')` and the
string `'SYNTHETIC'`. Each call rejects with that same value (`toBe`), and `isOfflineError` is `false`.

- **Not latched.** A call that gave `OfflineError` is followed by a call whose stub returns a valid `200`; the second
  call resolves.
- **`navigator.onLine` ignored.** With `navigator.onLine` stubbed to `false`, a `200` resolves. With it stubbed to
  `true`, a `TypeError` gives `OfflineError`.
- **`isOfflineError` truth table.** It is `true` only for the `OfflineError` from AC-70. It is `false` for an
  `ApiError`, `new TypeError('Failed to fetch')`, `new DOMException('x', 'AbortError')`, `new Error()`,
  `{ name: 'OfflineError' }`, `null`, `undefined` and `'OfflineError'`.

**AC-74 `ResourceState` shows Offline only for the typed error (C-02a).** Render `ResourceState` with each rejection
value below and a retry spy.

- **Offline.** An `OfflineError`, produced by the client through the AC-70 stub, gives `data-state="offline"`. The
  heading "You're offline." from `design/i3/00-shared.md` §3 is shown, and "Try again" calls the retry spy once.
- **Error.** These give `data-state="error"` and no Offline copy:
  - an `ApiError` for `500`, `503`, `504`, `422 validation_failed` and `internal_error`;
  - a raw `new TypeError('Failed to fetch')` passed directly, which shows that the state keys on the typed error and
    not on `TypeError`;
  - `new Error('SYNTHETIC')` and the string `'SYNTHETIC'`.
- **End to end.** On one I-3 screen that loads through `api`, stubbing `fetch` to reject with a `TypeError` shows
  Offline, and a `503` envelope shows Error.
- **Static.** Outside `apps/web/src/app/api/`, no source file under `apps/web/src` contains `instanceof TypeError`,
  `'Failed to fetch'` or `navigator.onLine`. Test files are excluded. This holds until a spec amendment allows it.

### 3.10 Traceability

**The owner's eight items, mapped:**

| Item                                         | Already covered by         | Added                                                                                                                           |
| -------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Deterministic double generation              | AC-7, AC-8, AC-11          | AC-51 (every CI run)                                                                                                            |
| Schema coverage (every operation and schema) | AC-12 (operations)         | AC-52 (schemas)                                                                                                                 |
| Validator agreement (zod vs Ajv)             | AC-30                      | AC-53 (per object class)                                                                                                        |
| Unknown-field handling per D-4               | AC-20, AC-26               | AC-53 (every retained object, composition wrappers, flattened `AuditEventDetail`), AC-54 (lint, including wrappers and `allOf`) |
| Pathological regex input                     | none                       | AC-55                                                                                                                           |
| Safe error responses                         | AC-26, AC-27, AC-29        | AC-56, AC-57                                                                                                                    |
| Stale generated output                       | AC-39, AC-41, AC-42, AC-43 | —                                                                                                                               |
| Toolchain reproducibility                    | AC-44, AC-45, AC-46        | AC-58, AC-59                                                                                                                    |

**Every AC:**

| AC    | Requirement | Decision | AC    | Requirement                                      | Decision     |
| ----- | ----------- | -------- | ----- | ------------------------------------------------ | ------------ |
| AC-1  | R1          | D-11     | AC-33 | R5, R6                                           | D-5          |
| AC-2  | R1          | —        | AC-34 | R5, R6                                           | D-5          |
| AC-3  | R1          | —        | AC-35 | R5, R6                                           | D-5          |
| AC-4  | R1          | —        | AC-36 | R5                                               | D-5          |
| AC-5  | R1, R4      | —        | AC-37 | R5                                               | D-10         |
| AC-6  | R1, R2      | —        | AC-38 | R6                                               | —            |
| AC-7  | R2          | —        | AC-39 | R6                                               | —            |
| AC-8  | R2          | —        | AC-40 | R6                                               | —            |
| AC-9  | R2          | —        | AC-41 | R6, R2                                           | D-3          |
| AC-10 | R2          | D-13     | AC-42 | R6, R3                                           | —            |
| AC-11 | R2, R7      | —        | AC-43 | R6                                               | D-5          |
| AC-12 | R3, R1      | —        | AC-44 | R7                                               | —            |
| AC-13 | R3          | —        | AC-45 | R7                                               | —            |
| AC-14 | R3          | —        | AC-46 | R7                                               | —            |
| AC-15 | R3          | —        | AC-47 | R7                                               | —            |
| AC-16 | R3, R1      | —        | AC-48 | R1, `CLAUDE.md` §3 (sequencing rule until S-I3n) | D-1, I3-W0-8 |
| AC-17 | R3          | —        | AC-49 | R4 (supply chain)                                | D-3          |
| AC-18 | R4          | —        | AC-50 | D-019                                            | —            |
| AC-19 | R4          | D-8      | AC-51 | R2, R6                                           | D-5          |
| AC-20 | R4          | D-4      | AC-52 | R3, R1                                           | —            |
| AC-21 | R4          | —        | AC-53 | R4, R1                                           | D-4, D-3     |
| AC-22 | R4          | —        | AC-54 | R1                                               | D-4, D-11    |
| AC-23 | R4          | —        | AC-55 | R4                                               | —            |
| AC-24 | R4          | —        | AC-56 | R4                                               | D-6, D-8     |
| AC-25 | R4          | —        | AC-57 | R4                                               | D-6          |
| AC-26 | R4          | D-6      | AC-58 | R7, R2                                           | D-13         |
| AC-27 | R4          | D-8      | AC-59 | R3, R7                                           | D-12         |
| AC-28 | R4          | —        | AC-60 | R1                                               | D-11         |
| AC-29 | R4          | —        | AC-61 | R1                                               | D-11         |
| AC-30 | R4, R1      | D-3      | AC-62 | `CLAUDE.md` §3                                   | D-10         |
| AC-31 | R4          | —        | AC-63 | D-019                                            | —            |
| AC-32 | R5          | D-5      | AC-64 | R1, R6                                           | D-11         |
|       |             |          | AC-65 | R1                                               | D-4, D-11    |
|       |             |          | AC-66 | R1                                               | D-4          |
|       |             |          | AC-67 | R1                                               | D-11         |
|       |             |          | AC-68 | R1                                               | D-4, B0R2-CD |
|       |             |          | AC-69 | R1, R4                                           | D-3          |
|       |             |          | AC-70 | `CLAUDE.md` §4.9                                 | I3-D9        |
|       |             |          | AC-71 | `CLAUDE.md` §4.9                                 | I3-D9, D-7   |
|       |             |          | AC-72 | `CLAUDE.md` §4.9                                 | I3-D9        |
|       |             |          | AC-73 | `CLAUDE.md` §4.9                                 | I3-D9        |
|       |             |          | AC-74 | `CLAUDE.md` §4.9                                 | I3-D9        |

**AC-53 and AC-54, second review (2026-12-14).**

| AC    | Before                                                                                                                                                                                                                                                                                                                                                              | After                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-53 | "Every object listed in Appendices A and B": 104 + 28 rows. That set held 2 composition nodes, which it would have tested as objects, and the folded `allOf` branch. It missed `Job/properties/progress` and the 45 objects already `false`. It did not check that accepted keys survive parsing, and had no test for wrappers or the flattened `AuditEventDetail`. | Every **retained object schema** in the machine inventory of the C-1 contract (179, of which 155 closed, 21 extensible, 3 provider), found by QA's own walker and compared with `inventory.mjs`. Accepted unknown keys must be kept. Typed maps cover a good and a wrong-typed value each. New explicit cases: the `oneOf` wrapper is not closed, its closed branch does not break discrimination, and the flattened `AuditEventDetail` accepts every documented field and rejects unknown ones. One new HTTP negative (unknown key in a closed map value). |
| AC-54 | Lint requires both keywords on "every object schema"; "a union wrapper without either keyword passes".                                                                                                                                                                                                                                                              | Object node defined to include type arrays containing `object`. Lint also fails a wrapper that carries either keyword, and an `allOf` with a closed branch. Three new mutation cases (`Job.progress`, a keyword on the D1 wrapper, `AuditEventDetail` restored as `allOf`).                                                                                                                                                                                                                                                                                 |

**Removed or weakened:** none. The only narrowing: the two composition nodes are no longer in AC-53's per-object
unknown-key set. Under the old wording they would have been tested as if they were objects, which they are not. They
are now tested as wrappers, by the composition-wrapper cases in AC-53 and the mutations in AC-54. Every other
assertion is kept or strengthened.

**Third review (2026-12-14).**

- **AC-54:** now states its coverage (every OpenAPI 3.1 Schema Object location, every 2020-12 subschema keyword). It
  enforces that coverage by failing on any unknown field, with new mutation cases for callbacks, `pathItems`, encoding
  headers and misspelt or unknown fields.
- **AC-64** (new) tests the lint-gate-then-generate sequence. Its negative cases are a second 2xx-less operation and a
  removed exception. It also pins the generation configuration and adds a canary for the strict configuration.

Removed or weakened: none.

**Fourth review (2026-12-14).** AC-54's coverage is extended in three ways:

- the siblings of `$ref` are traversed;
- the `$ref` node rule is stated;
- field validation covers every OAS 3.1 object type, with the free-form exclusions listed.

AC-54 gained the matching mutation cases. Removed or weakened: none. The third revision's sentence "any field
outside the OpenAPI 3.1 and JSON Schema 2020-12 field lists anywhere in the contract fails" overstated what was
checked; it is replaced by an exact list, which is now true. The free-form values the list excludes were never
checked.

**C-1 review (PR #8, 2026-12-14).**

- **Added:** AC-65 (the four D-4 structural checks as explicit, mandatory validators in `contracts:lint`, each with
  an independent negative mutation), AC-66 (the interim manual review until B1), and AC-67 (stale suppressions,
  E-3 first).
- **Changed:** AC-60 now says the 134 are captured at the C1 base and frozen when C1 merges.

Removed or weakened: none.

**B0 round 2 (2026-12-14).** **Added:** AC-68 (the copy-drift invariant for `AuditEventDetail`/`AuditEvent` and
`AutonomySettingsWrite`/`AutonomySettings`, a mandatory `contracts:lint` validator with one-side-only negative
tests). Removed or weakened: none.

**ARC-001-B1 (2026-12-15).** **Added:** AC-69 (the unsupported-construct check the D-3 round-2 ruling made mandatory
for B1: a static part in `contracts:lint` and orval's own report in `contracts:generate`, each failing unless the
construct is in the reviewed register). Removed or weakened: none.

**ARC-001-B1 round 2 corrections (2026-12-15; documentation only, owner rulings F2–F4).**

- **Changed (F2):** §2.5.4, AC-28 and §4 used the non-UUID example `synth-corr-0001`; the contract's `CorrelationId`
  is `format: uuid` and stays normative, so a valid correlation id is a UUID.
- **Changed (F3):** AC-55 counted 14 patterns, the C0 count of §2.10 item 4. The C-1 contract has 16 pattern sites
  (9 distinct); the inventory is listed under AC-55. No pattern is removed or changed.
- **Changed (F4):** AC-55(c) separates application validation failures (envelope) from request heads over Node's
  parser limit (`http.maxHeaderSize` 16,384; effective accepted head measured at about 16,406 bytes; `431` or a
  reset, no envelope), with the runtime measurements. The limit is not raised.
- **Changed:** `conformance-exceptions.yaml` holds exactly V1–V5 (D-3), not "starts empty".

Removed or weakened: AC-55(c) no longer expects an error envelope for a 1 MB query, path or header value, because such
a request never reaches the application; it now expects transport-level rejection within 200 ms (owner ruling F4).
No other AC or assertion is removed or weakened.

**AC-6 and AC-55 timing (owner, 2026-12-15).**

- **Changed:** AC-6 allows the banner's contract sha256 to change on a description-only edit, with the conditions in
  AC-6. §2.6 is unchanged.
- **Changed:** AC-55 states one expected response per input, and how the 200 ms and 5 ms bounds are measured.

Removed or weakened, disclosed: the 200 ms bound of AC-55(c) is asserted on the 95th percentile of 40 warmed requests,
with a 1,000 ms ceiling, instead of on every request: up to 2 of 40 may take 200 ms or more. Per-request correctness
and the handler-never-runs check are not relaxed. The 5 ms bound of AC-55(b) is not relaxed.

**Review-trigger fingerprints (2026-12-15; owner's E-2 option (a) ruling and hold on PR #15).**

- **Changed (§2.3.4):** the old text said a `review_trigger` entry "fails CI when a PR changes anything under its
  pointer". That was wrong in two directions. The new "Review triggers" bullet states what `contracts:lint` does.
  - **Narrower (option (a), owner-approved):** an annotation-only change does not fire. The removed keys are
    `description`, `summary`, `example`, `examples` and `externalDocs`.
  - **Wider (the hold):** the fingerprint now covers every local component the scope references, transitively,
    including security schemes named by a `security` requirement. Before, a behavioural change to a referenced
    component, such as `Error` for E-1 and E-2, did not fire.
  - **Wider (implicit inputs):** for an operation scope the fingerprint also covers the path item's `parameters`
    and `servers`, root `servers`, root `security` when the operation has no `security` of its own, and the schemes
    those name. A whole path-item scope gets the same rule. Before, a path-level parameter or server, a root server
    change, or an inherited root security change did not fire.
  - **Fails closed:** a reference in the closure that is external or does not resolve fails lint.
- **Changed (AC-61):** the E-1 case says "a behavioural change". It now covers referenced components, and states
  that an annotation-only edit does not fire.
- **Changed (`lint-exceptions.yaml`):** E-1 and E-2 have new `reviewed_sha256` values, recomputed on the unchanged
  contract (sha256 `749d4cd1...341d`). They changed only because the algorithm now includes referenced components
  and implicit inputs: root `servers`, and the absent path-level `parameters` and `servers`. Root `security` is not
  an input of either, because both declare `security: []`. E-3's value is unchanged, because its scope is two
  components that reference nothing.

Removed or weakened, disclosed: one narrowing. A change to only `description`, `summary`, `example`, `examples` or
`externalDocs` no longer fires a review trigger. The owner approved this (E-2 option (a), 2026-12-15). No test
assertion is removed or weakened. The trigger now covers more than before: referenced components, implicit inputs,
and fail-closed references. AC-6 is unchanged.

**Unmatched routes return `not_found` (2026-12-16; documentation only; for owner ruling).**

- **Changed (§2.5.4, §6.2):** the filter's emitted set grows from four codes to five. `not_found` (404) is sent, as
  the standard envelope with the correlation id, for any request no route answers, inside or outside `/api/v1`,
  any method. The framework's default 404 page quotes the URL, which breaks AC-27 and AC-29; `bp-security` found it
  on B3 (PR #20, D-8), and `bp-qa` wrote the failing tests first (`apps/api/test/contract/unknown-routes.spec.ts`).
  `not_found` is already in `ErrorCode`; `openapi.yaml` is unchanged.

Removed or weakened: none. No AC changes; the amendment brings §2.5.4 and §6.2 into line with AC-27 and AC-29.

**S-I3n (2026-12-18; documentation only; owner rulings I3-D9 and I3-W0-8).**

- **Added (§2.8.1):** the typed offline error. `client.ts` exports `OfflineError`, `isOfflineError` and the type
  `ApiClientError` beside `api` and `ApiError`. Offline is decided at one point only: the `fetch` call rejecting
  with a `TypeError` while the request's signal is not aborted. Cancellation, other rejections and every received
  `Response` are never Offline. `ResourceState` shows Offline only when `isOfflineError` is true. The one
  behavioural change to existing handling: a non-2xx body that fails to read becomes `ApiError` `internal_error`
  instead of escaping raw. P-NET implements it; C-02a consumes it.
- **Added:** AC-70 to AC-74, the tests `bp-qa` writes blind for §2.8.1 (Q-I3-4).
- **Changed (AC-48):** the scaffold-era absence rule is replaced by the structural rule that BE-004 put into
  `tests/contracts/repo.test.ts` (`caf6756`, PR #35): every route is bound once to a real `operationId`, and modules
  sit only in their `CLAUDE.md` §3 directories. The original wording, the reason for the change and the ruling are in
  AC-48's "History". The static test's three known gaps are listed there, owed to `bp-qa`. The web sentence (d) is
  unchanged and has an open question for the owner.
- **Changed:** the R1 row and the traceability row for AC-48, and the CP-R11 mitigation.

Removed or weakened, disclosed: AC-48 no longer forbids application controllers or module directories. That is the
weakening BE-004 already made in the test and disclosed in PR #35; this amendment only makes the spec say the same.
The guarantee that replaces it is stronger against unbound or invented routes. No other AC or assertion is removed or
weakened. `openapi.yaml` is unchanged.

---

## 4. Test harness contract

- **Location.** `tests/contracts/` (pipeline, mutation, differential and type tests) and
  `apps/api/test/contract/` (HTTP tests), both owned by `bp-qa`. Vitest; type tests in Vitest typecheck mode.
- **Mutation tests** copy the repo's contract (and, for AC-33 to AC-36, the generated directory) into a temporary
  directory and use `--input`, `--out` and `--dir`. They never modify the working tree. CI-level mutations (AC-39,
  AC-41) are demonstrated once in throwaway PRs or branches and linked from the story PR, then closed unmerged.
- **Oracle.** The differential test loads the contract with its own YAML parser and Ajv 2020-12; it does not import
  `operations.gen.ts`, so a bug in our generator cannot hide itself.
- **Fixtures.** SYNTHETIC values only: emails under `example.test`, job IDs `job_SYNTH*`, correlation IDs SYNTHETIC UUIDs (the contract's
  `CorrelationId` is `format: uuid`; §2.5.4).
- **Pass signal.** `pnpm test` exits 0 and prints the differential corpus size and exception count.
- **Independence (D-019).** `bp-qa` authors its tests independently, from this spec, before seeing the
  implementation, and commits them before the implementation branch merges (AC-63). It must disclose every removed or
  weakened assertion in the PR and its report, or say "none".

---

## 5. Work breakdown and agent assignment

Ordered steps. At most three implementers run at once (`CLAUDE.md` §4.6b), each in its own worktree on
`bp/ARC-001<x>-<slug>`.

| Step | Story                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Agent                        | Writes only                                                                                                                      | Depends on                                                                                                                                                                                                                                          | Concurrent with |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| A    | ARC-001 phase A (PR #6): spec, ADR-0017 amendment, ADR-0019, P-011                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `bp-architect`               | `docs/03-build-pack/`, `docs/DECISIONS.md`                                                                                       | —                                                                                                                                                                                                                                                   | C0              |
| C0   | OAuth callback success response (PR #7; owner instruction)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `bp-architect`               | `docs/03-build-pack/contracts/`                                                                                                  | —                                                                                                                                                                                                                                                   | A               |
| B0   | Generator trial (§2.11). **Round 1** done in this PR (evidence `evidence/arc-001-b0/`); owner ruled 2026-12-14: orval 8.53.0 preferred, hey-api rejected in its tested configuration, lock not approved. **Round 2 (owner's gates)** on the actual C-1 contract after C1 merges: T5 full Ajv-versus-zod corpus, T6 formats and patterns, T7 type agreement with `openapi-typescript`, T10 full dependency, install-script and licence audit, T12 performance, and cross-platform reproducibility outside macOS. Its own PR. **Owner gate: the owner formally closes D-3 on the round-2 evidence (closed 2026-12-15).** | `bp-architect`               | `docs/03-build-pack/evidence/`                                                                                                   | Round 1: none (done). Round 2: C1 merged                                                                                                                                                                                                            | QA-1            |
| C1   | Contract PR C-1 (§2.10): health, field errors, the D-4 values from the inventory (Appendices A, B, D, E), `x-bp-object-class`, flattened `AuditEventDetail`, `maxLength`s, lint config, baseline and exception register                                                                                                                                                                                                                                                                                                                                                                                                | `bp-architect`               | `docs/03-build-pack/contracts/`                                                                                                  | B0 round 1 reviewed (done); D-4 approved for the current contract (done); C-1's own separate review; D-11 conditions met. The baseline is captured from `main` at the C1 base (after C0, before C1) and becomes the frozen baseline when C1 merges. | QA-1            |
| QA-1 | Tests written blind from §3 and §4, committed on `bp/ARC-001-qa` before any implementation merges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `bp-qa`                      | `tests/contracts/`, `apps/api/test/contract/`                                                                                    | this plan approved                                                                                                                                                                                                                                  | B0, C1, B1      |
| B1   | Pipeline: package, scripts (including `lint-baseline.ts`, with the four D-4 structural validators of AC-65, the stale-suppression check of AC-67 and the copy-drift validator of AC-68, all mandatory in `contracts:lint`), generated output, exceptions file, README, D-12 proofs                                                                                                                                                                                                                                                                                                                                     | `bp-architect`               | `packages/contracts/`                                                                                                            | C1 merged; B0 round 2 passed; **D-3 formally closed by the owner (done 2026-12-15; dispatch once PR #11 merges)**                                                                                                                                   | QA-1            |
| B2   | CI jobs `toolchain` (§2.13), `contracts`, path ownership (§2.14); root scripts; exact `.nvmrc` and TypeScript pins; `.gitattributes`; ESLint and Prettier ignores and the import rule                                                                                                                                                                                                                                                                                                                                                                                                                                  | `bp-devops`                  | `.github/`, root configuration, `scripts/`; the three app `package.json` TypeScript pins through stated handoffs                 | B1 merged                                                                                                                                                                                                                                           | B3, B4          |
| B3   | API boundary (§2.5): decorator, registry, decoder, interceptor, minimum exception filter, response diagnostic; health bound                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `bp-backend`                 | `apps/api/src/platform/contract/`, `apps/api/src/app.module.ts`, `app.setup.ts`, `health.controller.ts`, `apps/api/package.json` | B1 merged                                                                                                                                                                                                                                           | B2, B4          |
| B4   | Web client (§2.8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `bp-frontend-platform`       | `apps/web/src/app/api/`, `apps/web/package.json`                                                                                 | B1 merged                                                                                                                                                                                                                                           | B2, B3          |
| R    | Review: `bp-security` on B3 (trust boundary: input validation, error and diagnostic redaction, response leakage, ReDoS) and on B0/B1 (new dependencies); `bp-reviewer` on every PR                                                                                                                                                                                                                                                                                                                                                                                                                                     | `bp-security`, `bp-reviewer` | none                                                                                                                             | each PR                                                                                                                                                                                                                                             | —               |

**Frontend agent choice.** `bp-frontend-platform`, because the client is created in `apps/web/src/app/`, which it
owns (`CLAUDE.md` §3), and it is shared infrastructure for both frontend agents. The backlog labels C-03 `FE#1`
(content operations), but no content-feature code is written here. `bp-frontend-content` consumes the client in its
own stories.

**Ownership** (D-10): the proposed `CLAUDE.md` §3 rows and the enforcement are in §2.14.

**Merge order.** C0 → C1 (separate review of the C-1 contract changes; B0 round 1 evidence is in this PR and already ruled on) → B0 round 2 on the merged C-1 contract → owner formally closes D-3 → B1 → (B2, B3, B4 in any order; each merges QA-1's tests into its
branch before human review). At most three implementers run at once (B2, B3, B4), with `bp-qa` alongside. Seven PRs
after this one. The round-2 gates passed and D-3 was formally closed on 2026-12-15; B1 may be dispatched once PR #11 is merged.

---

## 6. Out of scope

### 6.1 Not in this story

- Any application API or business module: no controller other than health, nothing under `apps/api/src/modules/`.
- Any screen or feature in `apps/web`.
- `events.md` generation or validation (ARC-002, D-9).
- Production shadow validation of success responses in the web client (ARC-003, D-7).
- Webhook body validation (needs raw-body signature checks first; INT stories).
- The rest of BE-001: idempotency, pagination helpers, rate-limit headers, the full error-code catalogue, publishing
  the OpenAPI file as a CI artefact (G1.4). ARC-001 makes publishing trivial (the linted file), but the artefact step
  belongs to BE-001 or OPS.
- Contract tests with recorded cassettes (INT-015) and the contract-check row in `CLAUDE.md` §6 for those.
- Zod for configuration, model outputs and worker messages (D-014's other boundaries): later stories reuse the
  generated schemas where they come from the contract.

### 6.2 BE-001's error envelope: the minimum needed here

**Needed.** R4's ACs must say what a rejected request returns, and the contract already requires the envelope on every
error. Without it, AC-19 to AC-29 have nothing to check.

**Minimum defined here.** Only five codes: `validation_failed` (422), `unsupported_media_type` (415),
`payload_too_large` (413), `internal_error` (500) and `not_found` (404, for unmatched routes and methods only, so the
framework's URL-quoting default page is never sent; §2.5.4), all already in `ErrorCode`; `correlation_id` handling (§2.5.4); and the shape of
`details` for `validation_failed` (§2.10 item 2), because the frontend maps field errors by path
(`docs/01-discovery/frontend/frontend-architecture.md`, "Errors", which calls them `fieldErrors`; the contract's snake_case `details.field_errors`
wins). Everything else in BE-001 stays in BE-001.

---

## 7. Decisions from the product owner

The product owner reviewed PR #6 on 2026-12-14 and approved the direction with amendments. The rulings are quoted
verbatim. **Status values:** "Approved (owner, 2026-12-14)", or "Approved with conditions; conditions pending", which
stays until the owner has reviewed the evidence named in the last column. No conditional decision is marked approved
before that. D-4 carries the status the owner set in the second review (2026-12-14). D-3 was closed by the owner on 2026-12-15; its row quotes the closure.

| ID   | Question                                                                                    | Owner's ruling (verbatim)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Status                                                                                                                                          | Condition and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1  | Story ID and scope (ARC-001; C-03's generation and drift check; BE-001's minimum envelope). | "Approve ARC-001."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **Approved (owner, 2026-12-14)**                                                                                                                | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| D-2  | ADR-0017 said "OpenAPI is generated from code".                                             | "Approve. Amend ADR-0017 so the authored OpenAPI contract is the authoritative API source."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | **Approved (owner, 2026-12-14)**                                                                                                                | Amendment made in this PR (ADR-0017, "API contract").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D-3  | zod generator.                                                                              | **Closure (owner, 2026-12-15).** The owner's answer to "Do you formally approve closing D-3?": "Close D-3". Owner decisions, verbatim: V1–V5: "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior." V6–V8: "Reject these three listed email forms as product policy. QA must establish the wider validation boundary." V9–V12: "Tighten Ajv in the QA differential harness. No Zod or generator change." Platform scope: "Approve the precisely tested macOS 26.6.2 Apple silicon and pinned Debian 12 Docker environments, with the documented architecture limitations." Independent verification: "Passed on the owner's Mac." **Round 2 review (2026-12-14), verbatim:** "D-3 remains open. The round-two evidence identifies Orval 8.53.0 with the candidate configuration as the preferred implementation, but I am not yet approving the final generator lock. Before closure, the product owner must independently review the Linux reproducibility results, sample the conformance and format tests, and explicitly decide how the response-side default mismatches and documented format differences are handled. The mandatory B1 unsupported-construct check must detect any newly unsupported OpenAPI construct and fail unless it is covered by an explicitly reviewed exception or refinement. AC-68 remains mandatory. Windows-specific reproducibility and remaining platform-binary licence checks may be tracked as follow-ups, provided the supported platform scope is documented. B1 remains blocked until the product owner formally closes D-3." **First review (superseded), verbatim:** "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review. **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed." | **D-3 CLOSED (owner, 2026-12-15).** orval 8.53.0 with the round-2 candidate configuration locked; hey-api rejected in its tested configuration. | Locked: `orval` 8.53.0 with the round-2 candidate configuration (`evidence/arc-001-b0-round2/orval.config.candidate.mjs`: `exactOptional` and the two `schemaExtension` refinements), trial lockfile sha256 `225abd61…c2e0`, generated `zod.gen.ts` sha256 `c8f39bcc…626f`. The round-2 ruling's B1 conditions stand: the unsupported-construct check is mandatory, and AC-68 is mandatory. Follow-ups, as that ruling allows: Windows reproducibility, the remaining platform-binary licence checks, and QA's email-boundary comparison and Ajv tightening. Evidence: `evidence/arc-001-d3-decision-pack/README.md` §3.6 (the owner's run). B1 may be dispatched once PR #11 is merged. |
| D-4  | `additionalProperties` on object schemas.                                                   | First review: "Revise. Apply `additionalProperties: false` to explicitly closed application-owned schemas. Do not apply it indiscriminately to extensible objects or provider payloads. Review all 104 schemas individually." **Second review (2026-12-14), verbatim:** "D-4 is approved for the current contract. The C-1 OpenAPI changes still require a separate review." Approved: the 102 retained Appendix A objects as closed; the AuditEventDetail flattening; the 28 Appendix B open-valued objects, including the 4 corrected shapes; the 2 composition wrappers treated separately; the 45 already-false objects staying closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | **Approved for the current contract (2026-12-14); C-1 contract implementation subject to separate review.**                                     | Inventory and appendices (A 103: 102 retained, 1 folded; B 28, 4 corrected shapes; D 2 composition nodes; E 45) reviewed. The C-1 PR that applies them is reviewed separately.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D-5  | Commit generated files or build them.                                                       | "Approve committed generated files, protected by deterministic regeneration and drift verification."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | **Approved (owner, 2026-12-14)**                                                                                                                | Protection is AC-7, AC-8, AC-33 to AC-43, AC-51.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D-6  | Response that fails its schema.                                                             | "Revise. Server-side response contract violations must fail closed, return a generic 500 response and produce a structured, redacted internal diagnostic."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | **Approved with conditions; conditions pending**                                                                                                | The diagnostic is specified in §2.5.3; condition met when AC-26, AC-56 and AC-57 pass and the owner reviews them in B3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D-7  | Web client validation of success responses.                                                 | "Approve error validation always and success validation in development and tests, with production shadow validation considered separately."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | **Approved (owner, 2026-12-14)**                                                                                                                | Production shadow validation is follow-up **ARC-003** (§2.8).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| D-8  | Validation error status and details.                                                        | "Approve 422 for validation failures. Never echo untrusted input."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **Approved (owner, 2026-12-14)**                                                                                                                | Enforced by AC-19, AC-27, AC-56.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D-9  | `events.md` in scope?                                                                       | "Approve deferral of event contracts to ARC-002."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | **Approved (owner, 2026-12-14)**                                                                                                                | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| D-10 | Ownership of `apps/api/src/platform/` and root configuration.                               | "Approve the ownership split, with explicit one-writer enforcement."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | **Approved with conditions; conditions pending**                                                                                                | Enforcement mechanism (§2.14) built in B2 and AC-62 passing; the owner adds the `CLAUDE.md` §3 rows (exact text in §2.14).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| D-11 | Lint baseline.                                                                              | "Approve only after documenting the lint rules, severity levels, warning baseline and exception policy."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | **Approved with conditions; conditions pending**                                                                                                | Documentation is §2.3 and Appendix C; the owner reviews it. Then AC-60 and AC-61 pass in B1/B2. **PR #8 (C-1), 2026-12-14:** E-2 "Approve."; E-3 "Approve."; baseline "Approve." (134, captured at the C1 base, frozen when C1 merges); the four non-configurable D-4 checks deferred to B1, "Approve conditionally", with the safeguards of AC-65 and the interim rule of §2.3.4 (AC-66); E-3 stale-suppression check AC-67. Recorded verbatim in `DECISIONS.md`.                                                                                                                                                                                                                       |
| D-12 | `openapi-typescript` peers TypeScript 5; repo is on 6.0.                                    | "Conditional approval. Prove actual compatibility with TypeScript 6; compiler success alone is not sufficient."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | **Approved with conditions; conditions pending**                                                                                                | The three proofs of §2.12 (AC-59), recorded in B1; the owner reviews them. Preliminary: TS 5.9.3 and 6.0.3 give byte-identical output (scratch).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D-13 | Toolchain (PR #5 F1, ADR-0019).                                                             | "Conditional approval. Verify exact pinned Node, pnpm, TypeScript and generator versions in CI."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Approved with conditions; conditions pending**                                                                                                | CI `toolchain` job (§2.13) passing with its mutation cases (AC-58), built in B2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**AC-6 amendment (owner, 2026-12-15), verbatim:** "Keep the SHA-256 contract hash in every generated file's
provenance banner. Do not remove it or move it exclusively to MANIFEST.json." The amended AC-6 text in §3.1 is the
owner's wording. "Update AC-6 in PR #14. Preserve §2.6's mandatory generated-file banner requirement."

**Separate instruction, recorded:** "Resolve the OAuth callback success-response defect in a separate contract PR
before implementing ARC-001." Done as ARC-001-C0 (PR #7), waiting for the owner's merge.

**QA, for the record:** `bp-qa` authors its tests independently, from this spec and before seeing the
implementation, and must disclose every removed or weakened assertion (D-019; `CLAUDE.md` §4.6 and §4.6a).

---

## 8. Risks

| ID     | Risk                                                                                                                                                                                                            | Likelihood / impact                                                                            | Mitigation                                                                                                                                                                                                                                                                                                               |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CP-R1  | Two generators read the contract differently (types say one thing, zod another).                                                                                                                                | Medium / High                                                                                  | Type conformance (§2.7.1) at compile time and the Ajv differential test (§2.7.2) at runtime; reviewed exceptions file.                                                                                                                                                                                                   |
| CP-R2  | Unsafe parameter coercion (§1.4): `?active=false` read as `true`, `confirm=true` always rejected.                                                                                                               | High if generator coercion is used / High (wrong filter results; a broken delete confirmation) | Our own decoder (§2.5.2), generator coercion off, AC-22 and AC-23.                                                                                                                                                                                                                                                       |
| CP-R3  | Closed objects (D-4) make additive server changes break strict clients.                                                                                                                                         | Low / Medium                                                                                   | Web does not strictly validate success responses in production (D-7); additive changes go contract-first (§2.9).                                                                                                                                                                                                         |
| CP-R4  | Generator churn: orval releases often; `openapi-typescript` peers TypeScript 5.                                                                                                                                 | Medium / Medium                                                                                | Exact pins, upgrades as their own PR with regeneration diff; D-12. No second generator is approved (D-3): if orval becomes unusable, any alternative needs its own compatibility trial and a new ruling.                                                                                                                 |
| CP-R5  | Supply chain: orval brings a large dev-only dependency tree.                                                                                                                                                    | Medium / Medium                                                                                | Dev-only (AC-49); lockfile; pnpm 11 blocks install scripts unless allowed; `bp-security` reviews B1's dependency list.                                                                                                                                                                                                   |
| CP-R6  | ReDoS: the contract's 14 `pattern`s become server-side regexes run on attacker input.                                                                                                                           | Low / High                                                                                     | `bp-security` reviews each pattern in B3; length limits apply before patterns where the contract has `maxLength`; follow-up lint for unsafe regexes if any pattern is flagged.                                                                                                                                           |
| CP-R7  | Response validation fail-closed (D-6) turns a harmless server bug into a 500.                                                                                                                                   | Medium / Medium                                                                                | Caught first in tests and staging; logs name the operation and path; owner can revisit D-6.                                                                                                                                                                                                                              |
| CP-R8  | Large generated diffs swamp review at 0.5 FTE.                                                                                                                                                                  | Medium / Medium                                                                                | `linguist-generated`; reviewer reads the contract diff; CI proves the rest; generated files are never edited by hand.                                                                                                                                                                                                    |
| CP-R9  | Format semantics differ between zod and JSON Schema (email, date-time).                                                                                                                                         | High / Low                                                                                     | Differential test finds them; each becomes a config change or a listed exception.                                                                                                                                                                                                                                        |
| CP-R10 | Webhooks: automatic body parsing would break signature verification.                                                                                                                                            | Medium / High                                                                                  | Webhook routes excluded from automatic body validation until the webhook story, recorded in the registry (§2.5.2).                                                                                                                                                                                                       |
| CP-R11 | The boundary layer grows into an application framework and pulls business logic in.                                                                                                                             | Low / Medium                                                                                   | AC-48 (structural since S-I3n: every route bound to a contract operation, modules only in their `CLAUDE.md` §3 seats); reviewer checks scope.                                                                                                                                                                            |
| CP-R12 | orval fails a round-2 gate on the C-1 contract (for example, formats, patterns or type agreement).                                                                                                              | Low / High                                                                                     | The trial stops and returns to the owner (§2.11); no other generator is substituted (an alternative needs its own trial); B1 stays blocked. Round 1: orval strict matches the D-4-revised contract on every unknown-field case; hey-api was rejected (strips provider fields, accepts unknown fields on closed objects). |
| CP-R17 | orval strict is used against a contract that still has objects with no `additionalProperties` value, so valid payloads are rejected (round 1: 102 nodes on the committed contract).                             | Medium / High                                                                                  | C-1 (D-4) merges before B1; AC-54 makes a missing value a lint error, so the condition cannot return.                                                                                                                                                                                                                    |
| CP-R13 | Classification mistakes in the D-4 review: an object marked `closed` that clients extend, `extensible` that should be closed, or a node missed (the first draft missed `Job.progress` and miscounted wrappers). | Medium / Medium                                                                                | Machine inventory with a reviewed-data table and refusal rules (§2.3.2); `verify-appendices.mjs` ties the appendices to it; row-by-row owner review (D-4); AC-53 tests every retained object against an independent QA walker; a reclassification is an ordinary contract PR.                                            |
| CP-R14 | The lint baseline (134) normalises debt that is never paid.                                                                                                                                                     | Medium / Low                                                                                   | Shrink-only check (AC-60); new operations must declare a 4xx; tag descriptions are a cheap first shrink.                                                                                                                                                                                                                 |
| CP-R15 | Path ownership check is bypassed by stating handoffs freely.                                                                                                                                                    | Medium / Medium                                                                                | Every handoff is printed in the job output for the human reviewer, who approves it by merging (§2.14).                                                                                                                                                                                                                   |
| CP-R16 | Exact Node pin (`.nvmrc`) lags security releases.                                                                                                                                                               | Medium / Medium                                                                                | Patch upgrades are a one-line `bp-devops` PR; the `toolchain` job makes the mismatch visible, not silent.                                                                                                                                                                                                                |

---

## Appendix A. Object schemas with no `additionalProperties` today (103) (D-4)

Generated from, and checked against, the machine inventory `evidence/arc-001-b0/d4-inventory.csv` (§2.3.2; rows with
`group` = `A` or `folded`), by `evidence/arc-001-b0/verify-appendices.mjs`. Source contract: `openapi.yaml` at this
branch's base (`4b6a9a7`). The inventory of the C0 contract (PR #7, `1baccb5`) is byte-identical, because C0 changes
only a description. Pointers are JSON Pointers into `openapi.yaml`. Composition nodes are **not** in this appendix;
they are in Appendix D.

**Counts: 103 object nodes = 102 retained (A.1, all closed application-owned, proposed `false`) + 1 object branch
folded into the flattened `AuditEventDetail` (A.2).** No extensible object or provider payload is among them: in this
contract those already declare `true` or a schema (Appendix B).

_Correction from the first draft._ The first draft had 104 rows: 102 object nodes plus the two composition nodes (its
rows 93 and 101). It missed `Job/properties/progress`, a `type: [object, "null"]` node. That is why its D-4 totals added
to 177. Row A3 below is the missed node; the composition nodes are now in Appendix D.

### A.1 Retained object schemas, closed application-owned (102)

| #    | JSON pointer                                                                                                              | Classification            | Proposed `additionalProperties` | Reason                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A1   | `#/components/schemas/PageInfo`                                                                                           | Closed, application-owned | `false`                         | Pagination info; fixed by the pagination convention.                                                                         |
| A2   | `#/components/schemas/Job`                                                                                                | Closed, application-owned | `false`                         | Job envelope; per-kind parts are `result` and `error` (already `true`).                                                      |
| A3   | `#/components/schemas/Job/properties/progress`                                                                            | Closed, application-owned | `false`                         | Job progress counters `{ done, total }`, nullable; fixed shape. Missed by the first draft (a `type: [object, "null"]` node). |
| A4   | `#/components/schemas/Job/properties/links`                                                                               | Closed, application-owned | `false`                         | Link relations the API defines; a new relation is a contract change.                                                         |
| A5   | `#/components/schemas/JobAccepted`                                                                                        | Closed, application-owned | `false`                         | 202 wrapper around Job.                                                                                                      |
| A6   | `#/components/schemas/Me`                                                                                                 | Closed, application-owned | `false`                         | Caller identity; closed so no other user or tenant field leaks.                                                              |
| A7   | `#/components/schemas/Me/properties/user`                                                                                 | Closed, application-owned | `false`                         | User summary (id, display name); personal data kept to the declared fields.                                                  |
| A8   | `#/components/schemas/Session`                                                                                            | Closed, application-owned | `false`                         | Session metadata; closed so no session secret or internal field can leak.                                                    |
| A9   | `#/components/schemas/SessionCreated`                                                                                     | Closed, application-owned | `false`                         | Sign-in response carrying the CSRF token; nothing undeclared may ride along with a credential.                               |
| A10  | `#/components/schemas/Tenant`                                                                                             | Closed, application-owned | `false`                         | Tenant record incl. GSTIN; closed to keep billing and legal fields to the declared set.                                      |
| A11  | `#/components/schemas/Entitlement`                                                                                        | Closed, application-owned | `false`                         | One entitlement; keys are an enum the API owns.                                                                              |
| A12  | `#/components/schemas/EntitlementSet`                                                                                     | Closed, application-owned | `false`                         | Plan entitlements computed by the API.                                                                                       |
| A13  | `#/components/schemas/UsageMeter`                                                                                         | Closed, application-owned | `false`                         | Usage meter computed by the API.                                                                                             |
| A14  | `#/components/schemas/UsageLedgerEntry`                                                                                   | Closed, application-owned | `false`                         | Metering ledger row; cost data the API owns.                                                                                 |
| A15  | `#/components/schemas/Workspace`                                                                                          | Closed, application-owned | `false`                         | Workspace record owned by the API.                                                                                           |
| A16  | `#/components/schemas/Membership`                                                                                         | Closed, application-owned | `false`                         | Tenant membership and role; authorisation data the API owns.                                                                 |
| A17  | `#/components/schemas/Invitation`                                                                                         | Closed, application-owned | `false`                         | Invitation with a masked email; closed so the unmasked address can never be added by accident.                               |
| A18  | `#/components/schemas/Brand`                                                                                              | Closed, application-owned | `false`                         | Brand record owned by the API.                                                                                               |
| A19  | `#/components/schemas/FieldProvenance`                                                                                    | Closed, application-owned | `false`                         | Used in a request (BrandProfileVersionCreate) and responses; closed rejects unknown keys from clients.                       |
| A20  | `#/components/schemas/BrandProfileVersion`                                                                                | Closed, application-owned | `false`                         | Profile version envelope; the open part is `content` (B5), not the envelope.                                                 |
| A21  | `#/components/schemas/BrandRule`                                                                                          | Closed, application-owned | `false`                         | Rule envelope; the per-kind open part is `body` (already `true`).                                                            |
| A22  | `#/components/schemas/KnowledgeSource`                                                                                    | Closed, application-owned | `false`                         | Knowledge source record; URL reduced to `url_host` on purpose.                                                               |
| A23  | `#/components/schemas/SocialConnection`                                                                                   | Closed, application-owned | `false`                         | Connection record; token material is never part of it, and closed keeps it so.                                               |
| A24  | `#/components/schemas/OAuthStartResponse`                                                                                 | Closed, application-owned | `false`                         | Authorize URL and state expiry produced by the API.                                                                          |
| A25  | `#/components/schemas/ConnectedAccount`                                                                                   | Closed, application-owned | `false`                         | Account record normalised by the API; `capability_summary` is a typed map (already explicit).                                |
| A26  | `#/components/schemas/Capability`                                                                                         | Closed, application-owned | `false`                         | Normalised capability entry; the provider-shaped `limit` stays `true` (already).                                             |
| A27  | `#/components/schemas/CapabilitySnapshot`                                                                                 | Closed, application-owned | `false`                         | Snapshot normalised by the API; `capabilities` is a typed map (already explicit).                                            |
| A28  | `#/components/schemas/WebhookSubscription`                                                                                | Closed, application-owned | `false`                         | Subscription status as the API records it; no provider payload inside.                                                       |
| A29  | `#/components/schemas/PolicyRule`                                                                                         | Closed, application-owned | `false`                         | Rule envelope; the per-type `definition` stays `true` (already).                                                             |
| A30  | `#/components/schemas/PolicyRule/properties/scope`                                                                        | Closed, application-owned | `false`                         | Scope level and id; fixed shape.                                                                                             |
| A31  | `#/components/schemas/AutonomySettings`                                                                                   | Closed, application-owned | `false`                         | Autonomy settings version owned by the API.                                                                                  |
| A32  | `#/components/schemas/AutonomySettings/properties/overrides/items`                                                        | Closed, application-owned | `false`                         | Override entry; fixed shape (request twin: B16).                                                                             |
| A33  | `#/components/schemas/AutonomySettings/properties/quiet_hours`                                                            | Closed, application-owned | `false`                         | tz, start, end; fixed shape (request twin: B16 to B18).                                                                      |
| A34  | `#/components/schemas/AutonomySettings/properties/frequency`                                                              | Closed, application-owned | `false`                         | Two numeric limits; fixed shape (request twin: B16 to B18).                                                                  |
| A35  | `#/components/schemas/Pause`                                                                                              | Closed, application-owned | `false`                         | Pause record; safety control the API owns.                                                                                   |
| A36  | `#/components/schemas/Pause/properties/scope`                                                                             | Closed, application-owned | `false`                         | Scope level and id; fixed shape.                                                                                             |
| A37  | `#/components/schemas/Campaign`                                                                                           | Closed, application-owned | `false`                         | Campaign record owned by the API.                                                                                            |
| A38  | `#/components/schemas/ContentPillar`                                                                                      | Closed, application-owned | `false`                         | Content pillar owned by the API.                                                                                             |
| A39  | `#/components/schemas/ContentItem`                                                                                        | Closed, application-owned | `false`                         | Content item owned by the API.                                                                                               |
| A40  | `#/components/schemas/ContentVersion`                                                                                     | Closed, application-owned | `false`                         | Version envelope; the open part is `body` (already `true`).                                                                  |
| A41  | `#/components/schemas/ContentVersion/properties/quality_verdicts/items`                                                   | Closed, application-owned | `false`                         | Quality verdict (check, verdict, reason codes) from our Quality Agent (AI-010 owns its schema).                              |
| A42  | `#/components/schemas/Asset`                                                                                              | Closed, application-owned | `false`                         | Asset record; signed read URL is declared, nothing else from storage.                                                        |
| A43  | `#/components/schemas/AssetUploadGrant`                                                                                   | Closed, application-owned | `false`                         | Upload grant wrapper.                                                                                                        |
| A44  | `#/components/schemas/AssetUploadGrant/properties/upload`                                                                 | Closed, application-owned | `false`                         | Our normalised signed-upload instruction; provider-specific headers stay in the open `headers` map (already explicit).       |
| A45  | `#/components/schemas/ApprovalRequest`                                                                                    | Closed, application-owned | `false`                         | Approval record; governance data the API owns.                                                                               |
| A46  | `#/components/schemas/ApprovalEvent`                                                                                      | Closed, application-owned | `false`                         | Approval history row; governance data the API owns.                                                                          |
| A47  | `#/components/schemas/ExternalApprovalLink`                                                                               | Closed, application-owned | `false`                         | External link metadata; the secret URL is only in the issue response.                                                        |
| A48  | `#/components/schemas/ExternalApprovalLinkIssued`                                                                         | Closed, application-owned | `false`                         | One-time response carrying the link URL; closed so nothing else accompanies a bearer URL.                                    |
| A49  | `#/components/schemas/ExternalApproval`                                                                                   | Closed, application-owned | `false`                         | Shown to a no-account outside reviewer; closed so no internal field reaches them.                                            |
| A50  | `#/components/schemas/ExternalApproval/properties/content`                                                                | Closed, application-owned | `false`                         | Caption map (already typed) and media list; fixed shape.                                                                     |
| A51  | `#/components/schemas/ExternalApproval/properties/content/properties/media/items`                                         | Closed, application-owned | `false`                         | Signed media URL and provenance; fixed shape.                                                                                |
| A52  | `#/components/schemas/ExternalDecisionResult`                                                                             | Closed, application-owned | `false`                         | Result shown to the outside reviewer.                                                                                        |
| A53  | `#/components/schemas/PublishRequestAccepted`                                                                             | Closed, application-owned | `false`                         | 202 wrapper.                                                                                                                 |
| A54  | `#/components/schemas/PublishRequestAccepted/properties/publish_request`                                                  | Closed, application-owned | `false`                         | Request id and targets; fixed shape.                                                                                         |
| A55  | `#/components/schemas/PublishRequestAccepted/properties/publish_request/properties/targets/items`                         | Closed, application-owned | `false`                         | One target; fixed shape.                                                                                                     |
| A56  | `#/components/schemas/PublishJob`                                                                                         | Closed, application-owned | `false`                         | Publish job record; `last_error` stays `true` (already).                                                                     |
| A57  | `#/components/schemas/PublishJob/properties/links`                                                                        | Closed, application-owned | `false`                         | Link relations the API defines.                                                                                              |
| A58  | `#/components/schemas/PublishAttempt`                                                                                     | Closed, application-owned | `false`                         | Attempt row; platform detail reduced to `error_class` and `platform_code` on purpose.                                        |
| A59  | `#/components/schemas/PlatformPost`                                                                                       | Closed, application-owned | `false`                         | Post record normalised by the API; no raw platform payload.                                                                  |
| A60  | `#/components/schemas/PostMetricsRow`                                                                                     | Closed, application-owned | `false`                         | Row wrapper; `metrics` is a typed map (already explicit).                                                                    |
| A61  | `#/components/schemas/PostMetricsRow/properties/metrics/additionalProperties/oneOf/1`                                     | Closed, application-owned | `false`                         | Capability-state marker `{ state }`; fixed shape.                                                                            |
| A62  | `#/components/schemas/AssistedTask`                                                                                       | Closed, application-owned | `false`                         | Assisted task record owned by the API.                                                                                       |
| A63  | `#/components/schemas/PublishKit`                                                                                         | Closed, application-owned | `false`                         | Manual publish kit we assemble; fixed shape.                                                                                 |
| A64  | `#/components/schemas/PublishKit/properties/media/items`                                                                  | Closed, application-owned | `false`                         | Signed media URL, provenance, file name; fixed shape.                                                                        |
| A65  | `#/components/schemas/CalendarEntry`                                                                                      | Closed, application-owned | `false`                         | Calendar projection computed by the API.                                                                                     |
| A66  | `#/components/schemas/AuditEvent`                                                                                         | Closed, application-owned | `false`                         | Audit row; governance data. Closing it requires flattening AuditEventDetail (Appendix D, D2).                                |
| A67  | `#/components/schemas/DataRequest`                                                                                        | Closed, application-owned | `false`                         | Data request record; `consequences` stays `true` (already).                                                                  |
| A68  | `#/paths/~1auth~1sessions/get/responses/200/content/application~1json/schema`                                             | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A69  | `#/paths/~1me~1memberships/get/responses/200/content/application~1json/schema`                                            | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A70  | `#/paths/~1usage/get/responses/200/content/application~1json/schema`                                                      | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A71  | `#/paths/~1usage~1ledger/get/responses/200/content/application~1json/schema`                                              | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A72  | `#/paths/~1workspaces/get/responses/200/content/application~1json/schema`                                                 | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A73  | `#/paths/~1workspaces~1{workspaceId}~1members/get/responses/200/content/application~1json/schema`                         | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A74  | `#/paths/~1workspaces~1{workspaceId}~1invitations/get/responses/200/content/application~1json/schema`                     | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A75  | `#/paths/~1workspaces~1{workspaceId}~1brands/get/responses/200/content/application~1json/schema`                          | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A76  | `#/paths/~1brands~1{brandId}~1profile~1versions/get/responses/200/content/application~1json/schema`                       | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A77  | `#/paths/~1brands~1{brandId}~1rules/get/responses/200/content/application~1json/schema`                                   | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A78  | `#/paths/~1brands~1{brandId}~1rules~1{ruleKey}~1versions/get/responses/200/content/application~1json/schema`              | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A79  | `#/paths/~1brands~1{brandId}~1knowledge-sources/get/responses/200/content/application~1json/schema`                       | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A80  | `#/paths/~1workspaces~1{workspaceId}~1social~1connections/get/responses/200/content/application~1json/schema`             | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A81  | `#/paths/~1social~1connections~1{connectionId}~1webhook-subscriptions/get/responses/200/content/application~1json/schema` | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A82  | `#/paths/~1workspaces~1{workspaceId}~1social~1accounts/get/responses/200/content/application~1json/schema`                | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A83  | `#/paths/~1social~1accounts~1{accountId}~1capabilities/get/responses/200/content/application~1json/schema`                | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A84  | `#/paths/~1workspaces~1{workspaceId}~1policies/get/responses/200/content/application~1json/schema`                        | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A85  | `#/paths/~1workspaces~1{workspaceId}~1autonomy~1versions/get/responses/200/content/application~1json/schema`              | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A86  | `#/paths/~1pauses/get/responses/200/content/application~1json/schema`                                                     | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A87  | `#/paths/~1workspaces~1{workspaceId}~1campaigns/get/responses/200/content/application~1json/schema`                       | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A88  | `#/paths/~1workspaces~1{workspaceId}~1content-pillars/get/responses/200/content/application~1json/schema`                 | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A89  | `#/paths/~1workspaces~1{workspaceId}~1content-items/get/responses/200/content/application~1json/schema`                   | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A90  | `#/paths/~1content-items~1{itemId}~1versions/get/responses/200/content/application~1json/schema`                          | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A91  | `#/paths/~1workspaces~1{workspaceId}~1assets/get/responses/200/content/application~1json/schema`                          | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A92  | `#/paths/~1workspaces~1{workspaceId}~1approvals/get/responses/200/content/application~1json/schema`                       | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A93  | `#/paths/~1approval-events/get/responses/200/content/application~1json/schema`                                            | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A94  | `#/paths/~1approvals~1{approvalId}~1external-links/get/responses/200/content/application~1json/schema`                    | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A95  | `#/paths/~1workspaces~1{workspaceId}~1publish-jobs/get/responses/200/content/application~1json/schema`                    | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A96  | `#/paths/~1publish-jobs~1{jobId}~1attempts/get/responses/200/content/application~1json/schema`                            | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A97  | `#/paths/~1workspaces~1{workspaceId}~1calendar/get/responses/200/content/application~1json/schema`                        | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A98  | `#/paths/~1workspaces~1{workspaceId}~1published-posts/get/responses/200/content/application~1json/schema`                 | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A99  | `#/paths/~1workspaces~1{workspaceId}~1analytics~1posts/get/responses/200/content/application~1json/schema`                | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A100 | `#/paths/~1workspaces~1{workspaceId}~1assisted-tasks/get/responses/200/content/application~1json/schema`                  | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A101 | `#/paths/~1audit-events/get/responses/200/content/application~1json/schema`                                               | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |
| A102 | `#/paths/~1data-requests/get/responses/200/content/application~1json/schema`                                              | Closed, application-owned | `false`                         | List envelope `{ data, page }` (or `{ data }`); fixed by the pagination convention.                                          |

### A.2 Object branch folded by flattening (1)

| #    | JSON pointer                                    | Classification                               | Proposed `additionalProperties` | Handling                                                                                                                                                                                                                                                                              |
| ---- | ----------------------------------------------- | -------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A103 | `#/components/schemas/AuditEventDetail/allOf/1` | Folded into the flattened `AuditEventDetail` | none: the node is removed       | The detail half of the `allOf`. Its four properties (`before`, `after`, `policy_decision`, `approval_request_id`) move into the flat, closed `AuditEventDetail` (Appendix D, D2). `before`, `after` and `policy_decision` keep `true` (B25 to B27). Not counted as a retained object. |

## Appendix B. Object schemas that already declare `true` or a schema (28)

Generated from, and checked against, the inventory (rows with `group` = `B`). Reviewed because the lint rule now
requires every object to carry a reviewed value. **Counts: 28 = 21 `true` + 7 schema-valued (typed maps). Proposed:
24 keep their value (21 extensible, 6 of them typed maps; 3 provider payload, 1 of them a typed map), and 4 are
flagged as closed application-owned (B-1: B16 to B18; B-2: B21).**

_Correction from the first draft._ B16 to B18 and B21 declare **no properties** today (`{ type: object,
additionalProperties: true }`). Setting `false` on them as they stand would accept only `{}`. The proposal is
therefore to give each the shape its read-side twin already declares (`AutonomySettings` `overrides[]`,
`quiet_hours` and `frequency`; `ContentVersion` `quality_verdicts[]`), including the twin's `required`, and then set
`false`. The inventory script refuses any closed object that has no properties and no stated shape source.

| #   | JSON pointer                                                                              | Current | Classification                           | Proposal                                                                                                                                                                                                                     |
| --- | ----------------------------------------------------------------------------------------- | ------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | `#/paths/~1webhooks~1{provider}/post/requestBody/content/application~1json/schema`        | `true`  | Provider payload                         | Raw platform webhook; verified by signature, validated by the worker. Keep `true`.                                                                                                                                           |
| B2  | `#/components/schemas/Error/properties/error/properties/details`                          | `true`  | Extensible                               | Typed per `code`; `ValidationFailedDetails` (C-1) documents one shape. Keep `true`.                                                                                                                                          |
| B3  | `#/components/schemas/Job/properties/result`                                              | `true`  | Extensible                               | Shape depends on job kind. Keep `true`.                                                                                                                                                                                      |
| B4  | `#/components/schemas/Job/properties/error`                                               | `true`  | Extensible                               | Same envelope as `Error.error`. Keep `true`; could become a `$ref` later.                                                                                                                                                    |
| B5  | `#/components/schemas/BrandProfileVersion/properties/content`                             | `true`  | Extensible                               | Structured profile, evolving with onboarding. Keep `true`.                                                                                                                                                                   |
| B6  | `#/components/schemas/BrandProfileVersion/properties/field_provenance`                    | schema  | Extensible (typed map)                   | Keys are profile fields; values `FieldProvenance`. Keep.                                                                                                                                                                     |
| B7  | `#/components/schemas/BrandProfileVersionCreate/properties/content`                       | `true`  | Extensible                               | Request twin of the above. Keep `true`.                                                                                                                                                                                      |
| B8  | `#/components/schemas/BrandProfileVersionCreate/properties/field_provenance`              | schema  | Extensible (typed map)                   | Keep.                                                                                                                                                                                                                        |
| B9  | `#/components/schemas/BrandRule/properties/body`                                          | `true`  | Extensible                               | Per-kind body (word list, claim pattern, caption). Keep `true`.                                                                                                                                                              |
| B10 | `#/components/schemas/BrandRuleWrite/properties/body`                                     | `true`  | Extensible                               | Request twin. Keep `true`.                                                                                                                                                                                                   |
| B11 | `#/components/schemas/ConnectedAccount/properties/capability_summary`                     | schema  | Extensible (typed map)                   | Keys are capability names. Keep.                                                                                                                                                                                             |
| B12 | `#/components/schemas/Capability/properties/limit`                                        | `true`  | Provider payload (normalised)            | Platform-specific limits (Gap G5). Keep `true`.                                                                                                                                                                              |
| B13 | `#/components/schemas/CapabilitySnapshot/properties/capabilities`                         | schema  | Extensible (typed map)                   | Keys are capability names. Keep.                                                                                                                                                                                             |
| B14 | `#/components/schemas/PolicyRule/properties/definition`                                   | `true`  | Extensible                               | Per rule type. Keep `true`.                                                                                                                                                                                                  |
| B15 | `#/components/schemas/PolicyRuleWrite/properties/definition`                              | `true`  | Extensible                               | Request twin. Keep `true`.                                                                                                                                                                                                   |
| B16 | `#/components/schemas/AutonomySettingsWrite/properties/overrides/items`                   | `true`  | **Closed, application-owned (flag B-1)** | Request twin of `AutonomySettings` `overrides[]`. Declares no properties today, so `true` accepts anything. Recommend: the twin's shape (`scope_type`, `scope_value`, `action`, `mode`, all required), then `false`, in C-1. |
| B17 | `#/components/schemas/AutonomySettingsWrite/properties/quiet_hours`                       | `true`  | **Closed, application-owned (flag B-1)** | Request twin of `AutonomySettings.quiet_hours`. Declares no properties today. Recommend: the twin's shape (`tz`, `start`, `end`, all required), then `false`, in C-1.                                                        |
| B18 | `#/components/schemas/AutonomySettingsWrite/properties/frequency`                         | `true`  | **Closed, application-owned (flag B-1)** | Request twin of `AutonomySettings.frequency`. Declares no properties today. Recommend: the twin's shape (two optional limits), then `false`, in C-1.                                                                         |
| B19 | `#/components/schemas/ContentVersion/properties/body`                                     | `true`  | Extensible                               | Per content type and platform. Keep `true`.                                                                                                                                                                                  |
| B20 | `#/components/schemas/AssetUploadGrant/properties/upload/properties/headers`              | schema  | Provider payload (typed map)             | Storage-provider signing headers. Keep.                                                                                                                                                                                      |
| B21 | `#/components/schemas/ApprovalRequest/properties/quality_verdicts/items`                  | `true`  | **Closed, application-owned (flag B-2)** | Same verdict as `ContentVersion` `quality_verdicts[]` (A.1). Declares no properties today. Recommend: that shape (`check` and `verdict` required, `reason_codes`), or a shared `$ref`, then `false`, in C-1.                 |
| B22 | `#/components/schemas/ExternalApproval/properties/content/properties/caption_by_platform` | schema  | Extensible (typed map)                   | Keys are platforms. Keep.                                                                                                                                                                                                    |
| B23 | `#/components/schemas/PublishJob/properties/last_error`                                   | `true`  | Extensible                               | Error fields without correlation. Keep `true`.                                                                                                                                                                               |
| B24 | `#/components/schemas/PostMetricsRow/properties/metrics`                                  | schema  | Extensible (typed map)                   | Keys are metric names that differ per platform. Keep.                                                                                                                                                                        |
| B25 | `#/components/schemas/AuditEventDetail/allOf/1/properties/before`                         | `true`  | Extensible                               | Snapshot of the changed entity. Keep `true`.                                                                                                                                                                                 |
| B26 | `#/components/schemas/AuditEventDetail/allOf/1/properties/after`                          | `true`  | Extensible                               | Keep `true`.                                                                                                                                                                                                                 |
| B27 | `#/components/schemas/AuditEventDetail/allOf/1/properties/policy_decision`                | `true`  | Extensible                               | Keep `true`.                                                                                                                                                                                                                 |
| B28 | `#/components/schemas/DataRequest/properties/consequences`                                | `true`  | Extensible                               | Erasure consequences text and lists. Keep `true`.                                                                                                                                                                            |

## Appendix C. Lint rules and severities (D-11)

`@redocly/cli@2.91.0`, ruleset `recommended` for OpenAPI 3.1, plus the structural rules and our three rules. "Ours" is
the severity in `docs/03-build-pack/contracts/redocly.yaml`. Every rule that runs is an `error`; current findings are
in the baseline (§2.3.3) or the exception register (§2.3.4).

| Rule                                                | Redocly default | Ours      | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------- | --------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `struct`                                            | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-unresolved-refs`                                | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `array-parameter-serialization`                     | off             | **off**   | No array parameters in the contract today; revisit when one is added.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `boolean-parameter-prefixes`                        | off             | **off**   | Style only; existing names (`active`, `confirm`) are deliberate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `component-name-unique`                             | off             | **off**   | Single-file contract.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `info-contact`                                      | off             | **off**   | Internal API.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `info-license`                                      | warn            | **error** | Promoted; the contract already declares a licence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `info-license-strict`                               | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-ambiguous-paths`                                | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-duplicated-enum-values`                         | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-duplicated-tag-names`                           | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-empty-servers`                                  | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-enum-type-mismatch`                             | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-http-verbs-in-paths`                            | off             | **off**   | Custom methods use `:verb` suffixes (`:cancel`, `:retry`) by design.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `no-identical-paths`                                | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-illogical-composition-keywords`                 | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-invalid-media-type-examples`                    | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-invalid-parameter-examples`                     | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-invalid-schema-examples`                        | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-mixed-number-range-constraints`                 | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-path-trailing-slash`                            | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-required-schema-properties-undefined`           | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-schema-type-mismatch`                           | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-server-example.com`                             | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-server-trailing-slash`                          | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-server-variables-empty-enum`                    | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-undefined-server-variable`                      | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `no-unsafe-markdown`                                | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `no-unused-components`                              | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `operation-2xx-response`                            | warn            | **error** | One reviewed exception: `oauthCallback` (302 redirect, C0, PR #7).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `operation-4xx-problem-details-rfc7807`             | off             | **off**   | Not used: the contract has its own error envelope (`Error`), not RFC 7807.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `operation-4xx-response`                            | warn            | **error** | Baseline holds the 110 current operations, which return errors through `default`. A new operation must declare at least one explicit 4xx (DoD B1: every error code documented).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `operation-description`                             | off             | **off**   | Every operation has a summary (`operation-summary`, error); long descriptions are optional.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `operation-operationId`                             | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `operation-operationId-unique`                      | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `operation-operationId-url-safe`                    | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `operation-parameters-unique`                       | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `operation-singular-tag`                            | off             | **off**   | Style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `operation-summary`                                 | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `operation-tag-defined`                             | off             | **off**   | Tags are declared anyway; style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `parameter-description`                             | off             | **off**   | Style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `path-declaration-must-exist`                       | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `path-http-verbs-order`                             | off             | **off**   | Style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `path-not-include-query`                            | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `path-params-defined`                               | off             | **off**   | Deprecated alias of `path-parameters-defined` (error).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `path-parameters-defined`                           | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `path-segment-plural`                               | off             | **off**   | Style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `paths-kebab-case`                                  | off             | **off**   | Style only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `request-mime-type`                                 | off             | **off**   | Configurable rule, not configured; media types are checked in review and by the boundary (415).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `required-string-property-missing-min-length`       | off             | **off**   | Too noisy for ids and enums; length rules are set per field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `request-contains-parameter`                        | off             | **off**   | Configurable rule, not configured.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `response-contains-header`                          | off             | **off**   | Configurable rule, not configured.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `response-contains-property`                        | off             | **off**   | Configurable rule, not configured.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `response-mime-type`                                | off             | **off**   | Configurable rule, not configured.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `scalar-property-missing-example`                   | off             | **off**   | Examples are encouraged, not required.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `security-defined`                                  | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `security-scopes-defined`                           | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `spec-components-invalid-map-name`                  | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `spec-example-values`                               | error           | **error** | Kept as error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `spec-no-invalid-parameter-combinations`            | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `spec-ref-siblings`                                 | warn            | **error** | Promoted to error; no current findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `spec-strict-refs`                                  | off             | **off**   | Off in `recommended`; `$ref` siblings are covered by `spec-ref-siblings`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tag-description`                                   | warn            | **error** | Baseline holds the 24 current tags; a new tag needs a description.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `tags-alphabetical`                                 | off             | **off**   | Tags follow product order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `rule/object-additional-properties-explicit` (ours) | —               | **error** | Every object node (`type: object`, a type array containing `object`, or `properties`) anywhere in the document (every OAS 3.1 Schema Object location, including `$ref` siblings, per AC-54's coverage; an unknown field in any OAS 3.1 object type is itself an error; free-form values are not checked) declares `additionalProperties`. A composition wrapper (`oneOf`, `anyOf` or `allOf` with no `type: object` and no `properties`) must **not** declare it; its branches are checked as nodes of their own. An `allOf` that combines a closed object branch (direct or through `$ref`) with another branch that adds properties fails (D-4, §2.3.2, Appendix D). |
| `rule/object-class-declared` (ours)                 | —               | **error** | Every object node declares `x-bp-object-class` from §2.3.2, consistent with its `additionalProperties`; a composition wrapper must not declare it (D-4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `rule/pattern-has-max-length` (ours)                | —               | **error** | Every string schema with a `pattern` also has a `maxLength`, which bounds regex input (AC-55). Current patterns without one get a `maxLength` in C-1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

## Appendix D. Composition nodes (2) (D-4)

Generated from, and checked against, the inventory (rows with `group` = `composition`). A composition node is a schema
whose own keywords are `oneOf`, `anyOf` or `allOf`, with no `type: object` and no `properties`. **Rule (§2.3.2): a
composition wrapper does not itself take `additionalProperties` or `x-bp-object-class`.** Each branch is a schema of
its own. An object branch is an object node and is classified like any other (Appendices A, B and E). A `$ref` branch
carries the class of the schema it points to. `allOf` may not combine a closed object with another branch that adds
properties, because under JSON Schema each closed branch rejects the other's fields; such a schema is written as one
flat object instead. **Counts: 2 composition nodes today (1 `oneOf`, 1 `allOf`); after C-1, 1 (the `oneOf`).**

| #   | JSON pointer                                                                  | Kind    | Classification               | Handling of the wrapper and each branch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------- | ------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `#/components/schemas/PostMetricsRow/properties/metrics/additionalProperties` | `oneOf` | Wrapper, exempt              | The value schema of the typed map `metrics` (B24). The wrapper carries no `additionalProperties` and no `x-bp-object-class`. Branch 0 is `type: number`, not an object. Branch 1 is the object `{ state }`, which is row A61 in A.1 and is closed (`false`). The branches are told apart by JSON type (number or object), so closing branch 1 cannot make a value match both branches. It only makes `{ state, <unknown> }` match neither, which is the intended rejection. Proven in B0 (T4-13a to T4-13e).                                                                                                                                                                                                        |
| D2  | `#/components/schemas/AuditEventDetail`                                       | `allOf` | Flatten to one closed object | Today it is `allOf: [AuditEvent, { before, after, policy_decision, approval_request_id }]`. With `AuditEvent` closed (A.1), the `allOf` would reject every detail field. C-1 rewrites it as one object: `type: object`, the 11 `AuditEvent` properties plus the 4 detail properties, `required` equal to `AuditEvent`'s five, `additionalProperties: false` and `x-bp-object-class: closed`. Branch 0 (`$ref AuditEvent`) is replaced by a copy of its properties; branch 1 is folded (A.2). After C-1 it is an object node, counted among the 152 closed. The alternative, `unevaluatedProperties: false`, is not proposed, because flattening needs no generator support. Proven in B0 (T4-16a to T4-16e, T4-17). |

## Appendix E. Object schemas that already declare `false` (45)

Generated from, and checked against, the inventory (rows with `group` = `E`). Listed so that every object node is in
exactly one appendix. All are closed application-owned objects, mostly request bodies. No change to their value is
proposed; C-1 adds `x-bp-object-class: closed` to each.

| #   | JSON pointer                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------- |
| E1  | `#/components/schemas/Error`                                                                                      |
| E2  | `#/components/schemas/Error/properties/error`                                                                     |
| E3  | `#/components/schemas/OtpStartRequest`                                                                            |
| E4  | `#/components/schemas/OtpVerifyRequest`                                                                           |
| E5  | `#/components/schemas/TenantUpdate`                                                                               |
| E6  | `#/components/schemas/WorkspaceCreate`                                                                            |
| E7  | `#/components/schemas/WorkspaceUpdate`                                                                            |
| E8  | `#/components/schemas/InvitationCreate`                                                                           |
| E9  | `#/components/schemas/BrandCreate`                                                                                |
| E10 | `#/components/schemas/BrandUpdate`                                                                                |
| E11 | `#/components/schemas/BrandProfileVersionCreate`                                                                  |
| E12 | `#/components/schemas/BrandRuleWrite`                                                                             |
| E13 | `#/components/schemas/KnowledgeSourceCreate`                                                                      |
| E14 | `#/components/schemas/OAuthStartRequest`                                                                          |
| E15 | `#/components/schemas/PolicyRuleWrite`                                                                            |
| E16 | `#/components/schemas/PolicyRuleWrite/properties/scope`                                                           |
| E17 | `#/components/schemas/AutonomySettingsWrite`                                                                      |
| E18 | `#/components/schemas/PauseCreate`                                                                                |
| E19 | `#/components/schemas/PauseCreate/properties/scope`                                                               |
| E20 | `#/components/schemas/CampaignCreate`                                                                             |
| E21 | `#/components/schemas/CampaignUpdate`                                                                             |
| E22 | `#/components/schemas/ContentPillarWrite`                                                                         |
| E23 | `#/components/schemas/ContentItemCreate`                                                                          |
| E24 | `#/components/schemas/ContentItemUpdate`                                                                          |
| E25 | `#/components/schemas/MediaRef`                                                                                   |
| E26 | `#/components/schemas/ContentVersionCreate`                                                                       |
| E27 | `#/components/schemas/ContentVersionCreate/properties/body`                                                       |
| E28 | `#/components/schemas/ContentVersionCreate/properties/body/properties/variants/items`                             |
| E29 | `#/components/schemas/AssetUploadCreate`                                                                          |
| E30 | `#/components/schemas/AssetUpdate`                                                                                |
| E31 | `#/components/schemas/ApprovalRequestCreate`                                                                      |
| E32 | `#/components/schemas/ApprovalDecision`                                                                           |
| E33 | `#/components/schemas/ExternalApprovalLinkCreate`                                                                 |
| E34 | `#/components/schemas/ExternalDecision`                                                                           |
| E35 | `#/components/schemas/PublishTargetRequest`                                                                       |
| E36 | `#/components/schemas/PublishTargetRequest/properties/platform_options`                                           |
| E37 | `#/components/schemas/PublishRequestCreate`                                                                       |
| E38 | `#/components/schemas/UnknownOutcomeResolution`                                                                   |
| E39 | `#/components/schemas/AssistedTaskComplete`                                                                       |
| E40 | `#/components/schemas/DataRequestCreate`                                                                          |
| E41 | `#/components/schemas/DataRequestCreate/properties/subject`                                                       |
| E42 | `#/paths/~1workspaces~1{workspaceId}~1members~1{membershipId}/patch/requestBody/content/application~1json/schema` |
| E43 | `#/paths/~1invitations:accept/post/requestBody/content/application~1json/schema`                                  |
| E44 | `#/paths/~1pauses~1{pauseId}:resume/post/requestBody/content/application~1json/schema`                            |
| E45 | `#/paths/~1audit-events:export/post/requestBody/content/application~1json/schema`                                 |
