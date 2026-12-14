# ARC-001-C0 evidence: `GET /social/oauth/callback` (PR #7)

Recorded 2026-12-14 by `bp-architect`. Every command below ran outside the repo, in a scratch directory, on copies of
the committed files (sha256 matched before each run). Nothing was installed into the repo.

## 1. What changed after the product owner's review

| # | Ruling | Change in `contracts/openapi.yaml` |
|---|---|---|
| 1 | Keep the 302 and the narrow Redocly exception | No change to the 302 status or to the ignore entry (still one rule, one JSON pointer). |
| 2 | Unknown or invalid `state` also returns 400; all descriptions must agree | Operation description, `state` parameter (new description), 302 description, 400 description and the `startOAuthConnection` description now all say: a missing, unknown, invalid, expired or reused `state` returns 400. |
| 3 | `Location` on the 302 is `required: true` | `required: true` added. Schema stays `string`, `format: uri-reference`: the redirect target is a path into the web app, resolved against the deployed origin (`servers: /api/v1` is origin-relative), not an absolute URI. |

The ignore file's header comment was corrected (section 5): it said `openapi-typescript` reads the file, which it does
not.

## 2. Environment

| Item | Value |
|---|---|
| OS | macOS 26.6.2 (Darwin 25.6.0) |
| Node | v24.18.0 |
| pnpm | 11.20.0 (not used to run the tools; the tools ran through `npx`) |
| npm / npx | 11.16.0 |
| `@redocly/cli` | 2.91.0 (`npx --yes @redocly/cli@2.91.0 --version`) |
| `openapi-typescript` | 7.13.0 (`npx --yes openapi-typescript@7.13.0 --version` prints `v7.13.0`); bundles `@redocly/openapi-core` 1.34.25 |

## 3. Inputs (sha256)

| File | sha256 |
|---|---|
| `openapi.yaml` on `main` (4b6a9a7) | `f889560256f3b84d8490984d8572b88017896fb485176ada92f52122650b63f0` |
| `openapi.yaml` at PR #7 before this change (b85742e) | `5e88253be0a45bfae7c507d812b3fa89939bc1255983634c44db4c8a827c9518` |
| `openapi.yaml` after this change | `f546ab201f650c408ff4bc7ece1ee15312ffa94f938990963c38dac834783a18` |
| `.redocly.lint-ignore.yaml` after this change | `ce777b7edcf59f28cc4969dc4a1d45e0ccfab59b61c2a9de0f311629f70dc470` |
| Scratch `redocly.yaml` (strict set, section 4.2; not committed) | `c473b8db512b89038d236037a4d0704fa77c418e7ee8b3c77518b7db2c9ddefe` |

## 4. Lint

### 4.1 Redocly built-in `recommended` (no `redocly.yaml`)

Command, run twice in a directory holding `openapi.yaml` and `.redocly.lint-ignore.yaml`:

```
npx --yes @redocly/cli@2.91.0 lint openapi.yaml --format=summary --max-problems 1000
```

| Input | Run | Exit | Errors | Warnings | Ignored |
|---|---|---|---|---|---|
| `main` (no ignore file) | 1, 2 | 0, 0 | 0 | 135 (110 `operation-4xx-response`, 24 `tag-description`, 1 `operation-2xx-response`) | 0 |
| PR #7 before this change (b85742e) | 1, 2 | 0, 0 | 0 | 134 (110, 24) | 1 |
| **After this change** | 1, 2 | 0, 0 | **0** | **134** (110, 24) | 1 |
| After this change, ignore file removed | 1, 2 | 0, 0 | 0 | 135 (110, 24, 1 `operation-2xx-response`) | 0 |

Warning count before this change: 134. After: 134. The description and `Location` changes add no finding.
Output hash of both "after" runs, with the timing line (`validated in N ms`) removed:
`ee1ba4e55d7a784185bf85fdfb8655ef2be4223fe9831e830ff3fec7ec55a6d3` (identical).

Summary excerpt (after, run 1):

```
validating openapi.yaml...
warning operation-4xx-response: 110
warning tag-description: 24
Woohoo! Your API description is valid. 🎉
You have 134 warnings.
1 problem is explicitly ignored.
```

Under `recommended`, `operation-2xx-response` is a **warning**, so it does not fail lint on its own.

### 4.2 Strict set (the one the exception is for)

The ARC-001 spec (§1.3, second row; §2.3.1) runs the contract with every rule as an error. The scratch configuration
reproducing that row:

```yaml
extends: [recommended-strict]
rules:
  no-invalid-schema-examples: error
  no-invalid-media-type-examples: error
  no-unused-components: error
  operation-operationId: error
  operation-operationId-unique: error
  no-ambiguous-paths: error
  no-identical-paths: error
  path-params-defined: error
  no-unresolved-refs: error
  operation-4xx-response: off
  tag-description: off
```

Same command, run twice, with that `redocly.yaml` next to the contract:

| Input | Run | Exit | Errors | Warnings | Ignored |
|---|---|---|---|---|---|
| `main` | 1, 2 | 1, 1 | 1 (`operation-2xx-response`) | 0 | 0 |
| After this change, **ignore file removed** | 1, 2 | 1, 1 | **1 (`operation-2xx-response`)** | 0 | 0 |
| **After this change, with ignore file** | 1, 2 | 0, 0 | **0** | 0 | 1 |

Hashes (timing line removed): without the ignore file
`09e1252707ba9ac75edc96da1eef2333b50a84fd9d6ae3eac967e35c07bbfa26` (both runs); with it
`0db1048294032d4c55d1a536b42e1335da350c12b11a373b3bd6cf45ebf23d2a` (both runs).

Without the ignore file (`npx --yes @redocly/cli@2.91.0 lint openapi.yaml`, exit 1):

```
[1] openapi.yaml:1080:7 at #/paths/~1social~1oauth~1callback/get/responses
Operation must have at least one `2XX` response.
Error was generated by the operation-2xx-response rule.
❌ Validation failed with 1 error.
```

So the exception is **necessary**: it is the only finding under the strict set, and it fails lint without the file.

**Narrow:** a scratch copy of the contract with the callback operation cloned to `/social/oauth/callback-probe`
(identical 302/400 responses) fails strict lint with exit 1 on
`#/paths/~1social~1oauth~1callback-probe/get/responses` while the original stays ignored ("1 problem is explicitly
ignored"). The exception covers one rule at one JSON pointer and nothing else.

## 5. Generation (`openapi-typescript@7.13.0`)

Command, run twice:

```
npx --yes openapi-typescript@7.13.0 openapi.yaml -o schema-<run>.d.ts
```

| Input | Run | Exit | Output sha256 |
|---|---|---|---|
| `main` | 1, 2 | 0, 0 | `b63193c57ba66fca204de52168a9334a91beef0d83e04932f37c380e9d9743fb` (both) |
| **After this change** | 1, 2 | 0, 0 | **`b4f4e6662aaade68e03ca86a542d68b8f4a3f288a689bc2d61e4f34836fbc936`** (both; 7,004 lines) |
| After this change, ignore file removed | 1, 2 | 0, 0 | `b4f4e666…fbc936` (same) |

The two runs are byte-identical. In the generated types the 302 header is now `Location: string` (was
`Location?: string`); the rest of the diff from `main` is description comments.

With the strict `redocly.yaml` passed explicitly (`--redocly redocly.yaml`), generation **fails on every input,
including with the ignore file present** (exit 1, both runs, no file written):

```
✘  Operation must have at least one `2XX` response. at #/paths/~1social~1oauth~1callback/get/responses
```

Two findings that differ from what the ARC-001 spec currently says:

1. With no `redocly.yaml`, `openapi-typescript@7.13.0` uses Redocly's `minimal` rules
   (`createConfig({}, { extends: ["minimal"] })` in its CLI), so it generates from `main` without any exception. The
   spec's statement (§1.3) that it "refuses to generate from the contract as it stands" holds only when a
   `redocly.yaml` that makes `operation-2xx-response` an error is in effect.
2. `openapi-typescript@7.13.0` calls `lintDocument` from its bundled `@redocly/openapi-core` 1.34.25, which does not
   apply `.redocly.lint-ignore.yaml`. The ignore file therefore works for `@redocly/cli lint` only. If the B1
   pipeline passes the strict `redocly.yaml` to `openapi-typescript` (spec §2.3.1, `--redocly`), generation will
   fail on this operation. The pipeline needs a decision on how the generator sees the exception (for example: lint
   with Redocly CLI first, then generate without `--redocly`, or give the generator a config without this rule).
   That is B1 design work and is not decided here; this PR does not widen the exception to work around it.

## 6. Reproduce

```
mkdir -p <scratch>/after && cp docs/03-build-pack/contracts/{openapi.yaml,.redocly.lint-ignore.yaml} <scratch>/after/
cd <scratch>/after
npx --yes @redocly/cli@2.91.0 lint openapi.yaml --format=summary --max-problems 1000   # exit 0, 134 warnings, 1 ignored
npx --yes openapi-typescript@7.13.0 openapi.yaml -o schema.d.ts && shasum -a 256 schema.d.ts
```
