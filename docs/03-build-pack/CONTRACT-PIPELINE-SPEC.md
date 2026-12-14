# ARC-001: contract and code-generation pipeline from `openapi.yaml`

**Status:** Proposed (phase A of ARC-001, 2026-12-14). Owner: `bp-architect`. Review: the product owner reviews this
plan before any implementation agent is dispatched. `bp-security` reviews the runtime-validation boundary (§2.5) and
the dependency additions (§2.2) when they are built.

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

| # | Requirement | ACs (§3) |
|---|---|---|
| R1 | "Contract is authoritative: OpenAPI remains the source of truth for API interfaces." | AC-1 to AC-6 |
| R2 | "Deterministic generation: The same contract and generator versions always produce the same output." | AC-7 to AC-11 |
| R3 | "Type safety: Generated TypeScript types and client interfaces must match the contract." | AC-12 to AC-17 |
| R4 | "Runtime validation: Zod validation must protect runtime boundaries; generated TypeScript types alone are insufficient." | AC-18 to AC-31 |
| R5 | "No manual edits: Generated files must not become independently maintained sources of truth." | AC-32 to AC-37 |
| R6 | "Drift detection: CI must fail if generated outputs are stale or inconsistent with the contract." | AC-38 to AC-43 |
| R7 | "Reproducibility: A fresh checkout must be able to run the generation and validation pipeline." | AC-44 to AC-47 |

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

| Item | Source | Effect on this story |
|---|---|---|
| `openapi-typescript` for types, `openapi-fetch` for the client | ADR-0017 (tooling Proposed), C-03 (Decided) | Used as named. |
| zod at API boundaries, configuration, model outputs, webhooks, inter-service messages | D-014 (B-13) | zod validates requests and responses at the API. |
| "The OpenAPI file stays the contract, and the zod schemas must not drift from it" | ADR-0017 | §2.7 is the mechanism. |
| Vitest is the one test runner | D-015 (B-14) | All ACs run under Vitest, or as shell steps in CI. |
| Contracts change first, in their own PR | D-019, `CLAUDE.md` §4.6b | §2.9. |
| `bp-architect` owns `packages/contracts/` and `contracts/` | `CLAUDE.md` §3 | The pipeline lives in `packages/contracts/`. |

**Conflict found.** ADR-0017 says "OpenAPI is generated from code." R1 and `CLAUDE.md` §2 ("Code is generated from
these and must not drift from them") say the opposite: the authored file is the source and code is generated from
it. This spec follows R1. ADR-0017's sentence should be amended (D-2). DoD G1.4 "OpenAPI is published from CI" then
means CI publishes the authored, linted file, not a file generated from code.

### 1.2 What PR #5 left

- `packages/contracts/` is an empty stub (`package.json` with echo scripts, a README) written by `bp-devops`.
  `bp-architect` takes ownership of it with this story.
- `apps/api` serves `GET /api/v1/health` (`HealthController`). **The contract has no health operation**, so the one
  live route already drifts from the contract. Contract change C-1 (§2.10) adds it.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, build, the DB suite, gitleaks and `pnpm audit --prod`.
  There is no contract job.
- Toolchain: pnpm 11.20.0 (`packageManager`), Node 24 (`.nvmrc`), TypeScript `~6.0.3`, typescript-eslint 8.75.0
  (peers TypeScript `>=4.8.4 <6.1.0`). Recorded as Proposed ADR-0019 (PR #5 finding F1).

### 1.3 `openapi.yaml` lint result (run 2026-12-14 in a scratch directory; nothing committed)

The file parses, declares `openapi: 3.1.0`, has 118 operations, each with an `operationId`, and has only local
`$ref`s.

| Run | Errors | Warnings | Detail |
|---|---|---|---|
| `@redocly/cli@2.91.0 lint` (ruleset `recommended`) | 0 | 135 | 110 × `operation-4xx-response` (operations return errors through `default`, by design); 24 × `tag-description`; 1 × `operation-2xx-response` |
| Same, `recommended-strict` plus `no-invalid-schema-examples`, `no-invalid-media-type-examples`, `no-unused-components`, `operation-operationId-unique`, `no-ambiguous-paths`; 4xx and tag rules off | **1** | 0 | `operation-2xx-response` on `GET /social/oauth/callback` |
| Same, plus a rule requiring every object schema to declare `additionalProperties` (D-4) | 105 | 0 | 104 object schemas do not declare it (of 176: 45 `false`, 21 `true`, 7 a schema) |

Every example in the file validates against its schema. No unused components, ambiguous paths or duplicate
operation IDs.

The one real finding is `GET /social/oauth/callback`, which correctly returns only `302` and `400`. It matters because
**`openapi-typescript@7.13.0` refuses to generate from the contract as it stands**: it lints with Redocly's
`recommended` rules and treats that warning as fatal. It generates once a `redocly.yaml` downgrades the rule. The fix is
a lint configuration with a narrow exception for that operation (§2.3), not a fake `2xx`.

### 1.4 Generator probe (scratch, 2026-12-14; nothing committed)

Each generator was run twice on the contract and the outputs compared, then typechecked with TypeScript 6.0.3
(`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`).

| Generator | Ran on the contract | Two runs identical | Typechecks on TS 6 | Findings |
|---|---|---|---|---|
| `openapi-typescript@7.13.0` | Only with a `redocly.yaml` (§1.3) | Yes (6,989 lines) | Yes | Peers `typescript ^5.x`; the repo is on 6.0. Generation works; pnpm will warn. |
| `orval@8.53.0` (`client: 'zod'`) | Yes | Yes (954 exports) | Yes | `strict` option gives `z.strictObject` (rejects unknown keys); `date-time` accepts offsets; `coerce` option is **unsafe** (below). Does not emit `default` (error) responses unless asked for reusable schemas. |
| `@hey-api/openapi-ts@0.99.0` (zod plugin) | Yes | Yes (459 exports) | Yes | Emits component and per-operation schemas, including `zError`. `additionalProperties: false` becomes `z.object`, which **strips** unknown keys instead of rejecting them. `date-time` rejects `+05:30` offsets unless configured. No parameter coercion. Pre-1.0. |
| `openapi-zod-client@1.18.3` | Not run | — | — | Built on zodios and zod 3; no 3.1-specific work. Not considered further. |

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

| Command | What it does | Exit codes |
|---|---|---|
| `pnpm contracts:lint` | Lints the contract with the pinned Redocly CLI and `packages/contracts/redocly.yaml`. | 0 clean; 1 any error |
| `pnpm contracts:generate [--input <file>] [--out <dir>]` | Lints, then generates every file in §2.4 into `--out` (default: the generated directory) from `--input` (default: the contract). Deletes files in `--out` that it did not write. Writes `MANIFEST.json` last. | 0 success; 1 lint failure (nothing written); 2 generator failure (nothing written: it writes to a temporary directory and renames) |
| `pnpm contracts:check [--input <file>] [--dir <dir>]` | Verifies, without running the generators, that `MANIFEST.json` matches the contract's hash, the pinned generator versions, and the hash of every file in the directory, and that the directory holds no other file. Fast enough for pre-commit. | 0 consistent; 1 any mismatch, naming each file and reason |
| `pnpm contracts:drift` | `contracts:generate` into a temporary directory, then byte-compares it with the committed generated directory. The CI drift job runs this. | 0 identical; 1 any difference, listing files |

Every command prints nothing secret and needs no network after install. None reads the clock or the environment
except `--input` and `--out`.

### 2.2 Generator stack (recommended; D-3)

| Concern | Package (exact pin, devDependency of `packages/contracts` unless noted) | Why |
|---|---|---|
| Contract lint | `@redocly/cli@2.91.0` | The validator `bp-architect.md` names; OpenAPI 3.1 aware; configurable rules (§2.3). |
| TypeScript types | `openapi-typescript@7.13.0` | Already Decided (C-03). Types only; no runtime code. |
| Typed client | `openapi-fetch@0.17.0` (runtime dependency of `packages/contracts`) | Already Decided (C-03). About 6 kB; typed by the generated `paths`. |
| zod schemas | `orval@8.53.0`, zod output only (`client: 'zod'`, `override.zod.strict` on for body, query, param, header and response; `override.zod.coerce` **off**; reusable schemas on, so `Error` is emitted) | Rejects unknown keys (`z.strictObject`), which `additionalProperties: false` means; handles 3.1 `type: [x, "null"]`; date-times with offsets; stable major version. |
| zod runtime | `zod@4.6.7` (runtime dependency of `packages/contracts`) | D-014. |
| Formatting | `prettier@3.10.2` (already pinned at the root) | The generate script formats its output with the repo's Prettier config, so the files are stable under `pnpm lint`. |
| Conformance oracle (tests only; `bp-qa`) | `ajv@8` with `ajv/dist/2020` and `ajv-formats`, exact pins chosen by `bp-qa` | An independent JSON Schema 2020-12 validator. OpenAPI 3.1 schemas are JSON Schema 2020-12, so Ajv reads the contract as the contract means it. |

**Options weighed.**

1. **orval, zod output only (recommended).** For: `strictObject`, offsets, semver-stable 8.x, schemas per operation
   and part (`<Op>Body`, `<Op>QueryParams`, `<Op>Params`, `<Op>Header`, `<Op>Response`). Against: `strict` applies to
   every object, not only those with `additionalProperties: false`, so it is stricter than the contract wherever the
   keyword is missing (104 schemas). D-4 closes that by making the contract say what it means. A large dev-only
   dependency tree.
2. **`@hey-api/openapi-ts` zod plugin.** For: component and operation schemas, the error envelope included, active
   project. Against: strips unknown keys instead of rejecting them, so a request the contract calls invalid is
   accepted; pre-1.0, so any minor release may break; needs `dates.offset`. **The fallback** if the phase B spike
   (§5, step B0) finds a blocker in orval.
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

### 2.3 Contract lint configuration

`packages/contracts/redocly.yaml`: `extends: [recommended]`, plus as errors: `no-invalid-schema-examples`,
`no-invalid-media-type-examples`, `no-unused-components`, `operation-operationId`, `operation-operationId-unique`,
`no-ambiguous-paths`, `no-unresolved-refs`, and (if D-4 is accepted) a configurable rule that every object schema
declares `additionalProperties`. Off: `operation-4xx-response` (errors use `default`, by design) and `tag-description`.
`operation-2xx-response` stays an error with one documented exception for `GET /social/oauth/callback` (a redirect).
`openapi-typescript` reads the same file, so lint and generation agree.

### 2.4 Package layout and outputs

```
packages/contracts/
  package.json          exports "." (index), "./types", "./zod", "./client", "./operations"; exact pins
  redocly.yaml          §2.3
  orval.config.ts       zod output settings (§2.2)
  conformance-exceptions.yaml   reviewed list of known zod/contract differences (§2.7); starts empty
  scripts/generate.ts   orchestrates lint → openapi-typescript → orval → operations table → Prettier → banner → manifest
  scripts/check.ts      §2.1 contracts:check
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

`operations.gen.ts` is generated by an in-repo script from the contract, not by a third-party tool. It drives route
binding (§2.5.1) and parameter decoding (§2.5.2).

**Committed, not built at install (recommended; D-5).** Judged against the requirements:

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
(`strictObject`, so undeclared fields fail). On failure (D-6, recommended): the client gets `500` with
`code: internal_error`, and a structured log records the `operationId`, status and failing paths, **never the
values**. Error responses produced by the exception filter are validated against `Error` in tests.

#### 2.5.4 Error envelope (minimum for this story; §6.2)

A global exception filter emits the envelope for `validation_failed` (422), `unsupported_media_type` (415) and
`internal_error` (500), and nothing else in this story. `correlation_id` echoes a valid `X-Correlation-Id` request
header (`^[A-Za-z0-9-]{8,64}$`) or is a new UUID v4, and is sent back in the `X-Correlation-Id` response header.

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
   instance class, reason and the PR that added it. It starts empty. A difference not listed fails; an entry without
   a reason fails; an entry that no longer matches any difference fails (so stale exceptions are removed).

Expected first differences, for the spike to settle: zod's `email` and Ajv's `email` formats differ in edge cases;
`date-time` offset handling. Each becomes either a config change or a listed exception.

### 2.8 Web client

Owned by `bp-frontend-platform` in `apps/web/src/app/api/` (it owns `apps/web/src/app/`; the client is app-shell
infrastructure that every feature, content or platform, imports).

- `apps/web/src/app/api/client.ts` creates one client with `createApiClient({ baseUrl: '/api/v1' })` from
  `@brandpilot/contracts/client`, with openapi-fetch middleware that sends `X-Correlation-Id` and (later, with
  auth) `X-CSRF-Token`, and maps any non-`2xx` body through the `Error` zod schema to a typed `ApiError`. A body that
  is not a valid envelope becomes `ApiError` `internal_error` with the response status; it never reaches a component.
- Success responses are not zod-validated in production builds (the server validated them, §2.5.3); they are in
  development and tests (D-7).
- Features call `api.GET('/health')`-style typed methods only. `bp-frontend-platform.md` already says "Use the
  generated API client only".
- No screen or feature is added. A test proves a typed call compiles and runs against a mocked fetch.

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
3. If D-4 is accepted: declare `additionalProperties` on the 104 object schemas that lack it (`false` unless the
   schema is meant to be an open map). Behaviour change for clients that send undeclared keys; there are none yet.
4. Optional, if the owner wants a clean warning list: tag descriptions.

C-1 is independent of P-010 (the BP-SCHEMA-B15 contract PR). Either may merge first; the pipeline regenerates.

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

**AC-6 Generated files are derived only from the contract.** Changing a description-only string in a scratch copy
changes only the generated files that embed descriptions (or none), and changes the manifest's contract hash. No
generated file contains a value that is not traceable to the contract or the generator versions (no host, path, user
or time).

### 3.2 R2: deterministic generation

**AC-7 Two runs, identical bytes.** `contracts:generate --out A` then `--out B` from the same checkout: `diff -r A B`
is empty, file names and modes included.

**AC-8 Environment does not leak in.** Runs with `TZ=UTC` vs `TZ=Asia/Kolkata`, `LC_ALL=C` vs `LC_ALL=tr_TR.UTF-8`,
a different working directory (invoked from `packages/contracts/`), and a checkout at a different absolute path, all
produce identical bytes.

**AC-9 Order of input does not matter where the contract says it does not.** **(mut)** In a scratch copy, reorder
two keys of `components/schemas` (a YAML-only change with the same meaning). Generation succeeds; the type and zod
files may reorder declarations but `type-conformance` and the differential test (AC-24) still pass. *(Byte identity
is required only for identical input, AC-7.)*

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
field error at `/is_admin`. The stub is not called. *(Mass-assignment guard: stripping would let the request through.)*

**AC-21 Wrong type, format, length.** **(neg)** `email` as `1`, as `"not-an-email"`, and as a 255-character
address: each `422` with a field error at `/email`.

**AC-22 Query decoding.** `GET /api/v1/auth/sessions?limit=5` reaches the stub with `limit === 5` (a number). With no
`limit`, the stub receives `limit === 25` (contract default). **(neg)** `limit=0`, `limit=101`, `limit=abc`,
`limit=`, `limit=5.5`, `limit=5&limit=6`, and an undeclared `?foo=1` each give `422` with `location: "query"`.

**AC-23 Boolean decoding is not JavaScript truthiness.** Using the parameter decoder directly (it is exported for
tests) with the `listPauses` parameter table: `active=false` decodes to `false`, `active=true` to `true`, and
`active=0`, `active=False`, `active=` are rejected. With the `deleteAsset` table, `confirm=true` is accepted and
`confirm=false` is rejected. *(Regression for §1.4.)*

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

**AC-28 Correlation ID.** A valid `X-Correlation-Id: synth-corr-0001` is echoed in the header and in
`error.correlation_id`. **(neg)** An invalid one (`<script>`, or 200 characters) is replaced by a fresh UUID v4.

**AC-29 Every error the boundary emits is a valid envelope.** All error bodies from AC-19 to AC-28 pass the `Error`
zod schema and Ajv against the contract's `Error`, and their `code` is in `ErrorCode`.

**AC-30 Differential conformance (§2.7.2).** For every schema reachable from an operation, the QA corpus gives the
same accept or reject result under zod and Ajv, except entries in `conformance-exceptions.yaml`. The test prints the
corpus size and the exception count. **(mut)** Remove one exception entry that is in use: the test fails. Add an entry
with an empty reason: it fails. Add an entry that matches no difference: it fails.

**AC-31 Types alone are not trusted.** A request handled by a stub whose TypeScript signature says `email: string`
cannot be reached with `email: 1` (AC-21 shows the boundary stops it). *(This AC documents why R4 needs runtime
checks; it is satisfied by AC-21.)*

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
`contracts:check` and `contracts:drift`. *(`CLAUDE.md` is updated by the delivery lead; the PR proposes the lines.)*

### 3.8 Cross-cutting

**AC-48 No application API.** After ARC-001, `apps/api/src` contains no controller other than health and no module
under `apps/api/src/modules/`. `apps/web/src` gains no feature or screen.

**AC-49 Production dependencies.** `pnpm audit --prod --audit-level high` stays green. The new production
dependencies are exactly `zod` and `openapi-fetch` (through `@brandpilot/contracts`); every generator is a
devDependency and is absent from `pnpm --filter @brandpilot/api build` output and the web bundle.

**AC-50 Removed or weakened assertions.** Every PR in this story lists removed or weakened test assertions, or says
"none" (`CLAUDE.md` §4.6).

---

## 4. Test harness contract

- **Location.** `tests/contracts/` (pipeline, mutation, differential and type tests) and
  `apps/api/test/contract/` (HTTP tests), both owned by `bp-qa`. Vitest; type tests in Vitest typecheck mode.
- **Mutation tests** copy the repo's contract (and, for AC-33 to AC-36, the generated directory) into a temporary
  directory and use `--input`, `--out` and `--dir`. They never modify the working tree. CI-level mutations (AC-39,
  AC-41) are demonstrated once in throwaway PRs or branches and linked from the story PR, then closed unmerged.
- **Oracle.** The differential test loads the contract with its own YAML parser and Ajv 2020-12; it does not import
  `operations.gen.ts`, so a bug in our generator cannot hide itself.
- **Fixtures.** SYNTHETIC values only: emails under `example.test`, job IDs `job_SYNTH*`, correlation IDs `synth-*`.
- **Pass signal.** `pnpm test` exits 0 and prints the differential corpus size and exception count.

---

## 5. Work breakdown and agent assignment

Ordered steps. At most three implementers run at once (`CLAUDE.md` §4.6b), each in its own worktree on
`bp/ARC-001<x>-<slug>`.

| Step | Story | Agent | Writes only | Depends on | Concurrent with |
|---|---|---|---|---|---|
| A | ARC-001 phase A (this PR): spec, ADR-0019, P-011 | `bp-architect` | `docs/03-build-pack/`, `docs/DECISIONS.md` (Proposed entry only) | — | — |
| B0 | Spike, timebox half a day: orval settings against §2.7 and AC-20 to AC-24; result recorded in the B1 PR; fallback hey-api (D-3) | `bp-architect` | scratch only | owner approves this plan | QA-1 |
| C1 | Contract PR C-1 (§2.10) | `bp-architect` | `docs/03-build-pack/contracts/` | owner approves; D-4, D-8 | QA-1 |
| QA-1 | Tests written blind from §3 and §4, committed on `bp/ARC-001-qa` before any implementation merges | `bp-qa` | `tests/contracts/`, `apps/api/test/contract/` | owner approves | B0, C1, B1 |
| B1 | Pipeline: package, scripts, generated output, exceptions file, README | `bp-architect` | `packages/contracts/` | C1 merged | QA-1 |
| B2 | CI `contracts` job; root scripts; `.gitattributes`; ESLint and Prettier ignores and the import rule | `bp-devops` | `.github/workflows/`, root config files | B1 merged | B3, B4 |
| B3 | API boundary (§2.5): decorator, registry, decoder, interceptor, minimum exception filter; health bound | `bp-backend` | `apps/api/src/platform/contract/`, `apps/api/src/app.module.ts`, `app.setup.ts`, `health.controller.ts`, `apps/api/package.json` | B1 merged | B2, B4 |
| B4 | Web client (§2.8) | `bp-frontend-platform` | `apps/web/src/app/api/`, `apps/web/package.json` | B1 merged | B2, B3 |
| R | Review: `bp-security` on B3 (trust boundary: input validation, error leakage, response leakage, ReDoS from contract patterns) and on B1 (new dependencies); `bp-reviewer` on every PR | `bp-security`, `bp-reviewer` | none | each PR | — |

**Frontend agent choice.** `bp-frontend-platform`, because the client is created in `apps/web/src/app/`, which it
owns (`CLAUDE.md` §3), and it is shared infrastructure for both frontend agents. The backlog labels C-03 `FE#1`
(content operations), but no content-feature code is written here. `bp-frontend-content` consumes the client in its
own stories.

**Ownership gaps** (D-10): `apps/api/src/platform/` is not in the `CLAUDE.md` §3 table (proposed: `bp-backend`); root
config files (`package.json`, `.gitattributes`, `eslint.config.mjs`, `.prettierignore`) are not listed either
(proposed: `bp-devops`, who wrote them in PR #5).

**Merge order.** C1 → B1 → (B2, B3, B4 in any order; each merges QA-1's tests into its branch before human review).
Five PRs after this one, within the 3–5 a day the human reviewer can take.

---

## 6. Out of scope

### 6.1 Not in this story

- Any application API or business module: no controller other than health, nothing under `apps/api/src/modules/`.
- Any screen or feature in `apps/web`.
- `events.md` generation or validation (ARC-002, D-9).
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

**Minimum defined here.** Only three codes: `validation_failed` (422), `unsupported_media_type` (415) and
`internal_error` (500), all already in `ErrorCode`; `correlation_id` handling (§2.5.4); and the shape of
`details` for `validation_failed` (§2.10 item 2), because the frontend maps field errors by path
(`docs/01-discovery/frontend/frontend-architecture.md`, "Errors", which calls them `fieldErrors`; the contract's snake_case `details.field_errors`
wins). Everything else in BE-001 stays in BE-001.

---

## 7. Decisions needed from the owner

| ID | Question | Recommendation |
|---|---|---|
| D-1 | Story ID and scope: ARC-001 delivers C-03's generation and drift check and BE-001's minimum envelope (§6.2). | Accept. Mark C-03 "pipeline delivered by ARC-001; adoption in screens remains". |
| D-2 | ADR-0017 says "OpenAPI is generated from code"; R1 says the authored file is the source. | Amend ADR-0017 to contract-first: the authored `openapi.yaml` is the source, code is generated from it, and CI publishes the linted file (G1.4). Recorded as P-011. |
| D-3 | zod generator. | `orval@8.53.0`, zod output only, `strict` on, `coerce` off, after a half-day spike (B0). Fallback `@hey-api/openapi-ts@0.99.0`. Not hand-written. |
| D-4 | Closed objects: every object schema declares `additionalProperties`, enforced by lint (104 to update in C-1). | Accept, with `false` as the default. It makes orval's strictness equal to the contract, and turns "unknown key" into a contract decision instead of a generator accident. |
| D-5 | Commit generated files, or build them at install. | Commit (§2.4), with banner, manifest check and CI regenerate-and-diff. |
| D-6 | Response that fails its schema: fail closed (500) or log and pass. | Fail closed in every environment, logging paths but not values. It stops undeclared fields (possibly personal data) leaving the API. Revisit if it causes incidents in staging. |
| D-7 | Web client validating success responses. | Validate the error envelope always; success responses in development and tests only. Keeps the production bundle small and the server is the enforcement point. |
| D-8 | Validation error status and details. | `422 validation_failed` (the contract's existing convention), `details.field_errors[] { location, path, code }`, no input values echoed (§2.10, AC-27). |
| D-9 | `events.md` in scope? | No. Follow-up ARC-002: a JSON Schema 2020-12 catalogue in `contracts/events/` through this pipeline, before the first outbox consumer or SSE story. |
| D-10 | Ownership of `apps/api/src/platform/` and root config files. | `bp-backend` and `bp-devops` respectively; the delivery lead adds both rows to `CLAUDE.md` §3. |
| D-11 | Lint baseline. | §2.3: Redocly `recommended` plus the extra error rules; `operation-4xx-response` and `tag-description` off; one documented exception for the OAuth callback. |
| D-12 | `openapi-typescript@7.13.0` declares `typescript ^5.x`; the repo is on 6.0.3. | Accept: it uses TypeScript only to print code; output verified to typecheck on 6.0.3. Allow the peer in `pnpm-workspace.yaml` with a comment; revisit at the TypeScript 7 move (ADR-0019). |
| D-13 | Toolchain (PR #5 F1). | See ADR-0019 (Proposed): pnpm 11.x, Node 24 LTS, TypeScript 6.0.x until typescript-eslint supports 7. |

---

## 8. Risks

| ID | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| CP-R1 | Two generators read the contract differently (types say one thing, zod another). | Medium / High | Type conformance (§2.7.1) at compile time and the Ajv differential test (§2.7.2) at runtime; reviewed exceptions file. |
| CP-R2 | Unsafe parameter coercion (§1.4): `?active=false` read as `true`, `confirm=true` always rejected. | High if generator coercion is used / High (wrong filter results; a broken delete confirmation) | Our own decoder (§2.5.2), generator coercion off, AC-22 and AC-23. |
| CP-R3 | Closed objects (D-4) make additive server changes break strict clients. | Low / Medium | Web does not strictly validate success responses in production (D-7); additive changes go contract-first (§2.9). |
| CP-R4 | Generator churn: orval releases often; hey-api is pre-1.0; `openapi-typescript` peers TypeScript 5. | Medium / Medium | Exact pins, upgrades as their own PR with regeneration diff, spike-validated fallback; D-12. |
| CP-R5 | Supply chain: orval brings a large dev-only dependency tree. | Medium / Medium | Dev-only (AC-49); lockfile; pnpm 11 blocks install scripts unless allowed; `bp-security` reviews B1's dependency list. |
| CP-R6 | ReDoS: the contract's 14 `pattern`s become server-side regexes run on attacker input. | Low / High | `bp-security` reviews each pattern in B3; length limits apply before patterns where the contract has `maxLength`; follow-up lint for unsafe regexes if any pattern is flagged. |
| CP-R7 | Response validation fail-closed (D-6) turns a harmless server bug into a 500. | Medium / Medium | Caught first in tests and staging; logs name the operation and path; owner can revisit D-6. |
| CP-R8 | Large generated diffs swamp review at 0.5 FTE. | Medium / Medium | `linguist-generated`; reviewer reads the contract diff; CI proves the rest; generated files are never edited by hand. |
| CP-R9 | Format semantics differ between zod and JSON Schema (email, date-time). | High / Low | Differential test finds them; each becomes a config change or a listed exception. |
| CP-R10 | Webhooks: automatic body parsing would break signature verification. | Medium / High | Webhook routes excluded from automatic body validation until the webhook story, recorded in the registry (§2.5.2). |
| CP-R11 | The boundary layer grows into an application framework and pulls business logic in. | Low / Medium | AC-48; this story adds no module; reviewer checks scope. |
