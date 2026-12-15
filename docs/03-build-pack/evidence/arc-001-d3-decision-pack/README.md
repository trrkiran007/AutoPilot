# ARC-001 D-3 decision pack (for the owner's review)

**Status: reviewed by the product owner. D-3 was CLOSED by the owner on 2026-12-15** (`docs/DECISIONS.md` D-3). The
owner's rulings on §1 and §2 and the owner's own verification run (§3.6) are recorded in §0. The rest of this pack is
kept as submitted: its recommendations were proposals when written, and §0 records what the owner decided.

## 0. Owner's decisions (2026-12-15)

Recorded verbatim. The owner's answer to "Do you formally approve closing D-3?": "Close D-3".

| Item | Owner decision (verbatim) |
|---|---|
| V1–V5 | "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior." |
| V6–V8 | "Reject these three listed email forms as product policy. QA must establish the wider validation boundary." |
| V9–V12 | "Tighten Ajv in the QA differential harness. No Zod or generator change." |
| Platform scope | "Approve the precisely tested macOS 26.6.2 Apple silicon and pinned Debian 12 Docker environments, with the documented architecture limitations." |
| Independent verification | "Passed on the owner's Mac." |

The owner's review also noted, on V6–V8, that approving the three listed rejections does not approve a claim that zod and
Ajv implement an identical email grammar; QA establishes their shared boundary. On the platform scope, the approval
applies to contract generation and verification, not to the application's production runtime.

**Original status line (2026-12-14):** submitted for the product owner's review. D-3 was OPEN. This pack did not close it.

The pack prepares evidence and recommendations for the three things the owner's round-2 ruling (2026-12-14, recorded
in `docs/DECISIONS.md` D-3) asks to settle before closure. Every recommendation below is a proposal. None is
decided, and nothing here changes the contract, the generator configuration, a lockfile or the pipeline. B1 stays
blocked until the owner formally closes D-3.

The three items:
- the format policy (§1);
- the platform scope (§2);
- the owner's independent verification (§3).

**Inputs, all on `main` at `33be61842280268dcdfadf4aa2d66c27131d40f8`:**
- **Contract:** C-2 `openapi.yaml`, sha256 `749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d`.
- **Generator:** orval 8.53.0 with the round-2 candidate configuration
  (`evidence/arc-001-b0-round2/orval.config.candidate.mjs`, sha256 `f81ff1fc…4b2`). Generated `zod.gen.ts` sha256
  `c8f39bcc6d46a87c27b1da91b61abc5fc13fd5d6af9d920b1fe237bc6c26626f`.
- **Oracle:** Ajv 8.20.0 (2020-12) with ajv-formats 3.0.1 (full mode).

All test values are SYNTHETIC.

## 1. Format policy: the 12 values, one by one

### 1.1 Why 12, reconciled against `results/t6-cand.json`

Round 2's T6 reported "8 zod-stricter" and "7 Ajv deviations". In `arc-001-c2/results/t6-cand.json` (C-2,
candidate configuration):
- `zod_differs` has **8** entries;
- `ajv_differs` has **7** entries.

Three of the 7 are the same email values as in `zod_differs`: there, zod and Ajv both reject an address that RFC 5321
allows. So the distinct values number 8 + 7 − 3 = **12**:
- **V1–V8:** zod differs from the RFC reading; for V6–V8 Ajv differs too.
- **V9–V12:** only the Ajv oracle differs; zod matches the RFC.

The owner's "8 + 4" is the same set, counted that way.

**Re-run on C-2.** `format-values.mjs` puts each value at every contract site with that format and records the
generated zod's and Ajv's actual results. That is 82 date-time sites, 170 uuid sites and 3 email sites, reached from
437 roots. Two runs give byte-identical results:
- my run (`results/format-values-c2.json`);
- the fresh-clone verification run in §3.

These are new runs, not copies of the round-2 figures.

### 1.2 The table

"Instances" counts every root-and-path where the value was placed. "Request" is how many of those are request parts:
bodies, path, query or header parameters.

| # | Format | Exact test input (JSON string) | RFC rule and section | RFC says | zod (C-2) | Ajv (C-2) | Instances (request) | Recommendation (proposed) |
|---|---|---|---|---|---|---|---|---|
| V1 | date-time | `"2016-12-31T23:59:60Z"` | RFC 3339 §5.6, `time-second = 2DIGIT ; 00-58, 00-59, 00-60 based on leap second rules` | accept | reject | accept | 327 (14) | **Accept as explicit exception** (zod stricter) |
| V2 | date-time | `"2026-12-14t10:00:00z"` | RFC 3339 §5.6 NOTE: "T" and "Z" may alternatively be lower case | accept | reject | accept | 327 (14) | **Accept as explicit exception** (zod stricter) |
| V3 | uuid | `"00000000-0000-0000-0000-000000000001"` | String syntax: RFC 4122 §3 ABNF (cited by JSON Schema 2020-12 §7.3.5), any hex digit in every position. Field semantics: RFC 9562 §4.2 version `0` = unused; not Nil (§5.9) | accept (syntax) | reject | accept | 601 (128) | **Accept as explicit exception**: see §1.2.1 |
| V4 | uuid | `"6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f"` | RFC 4122 §3 ABNF (syntax); RFC 9562 §4.2 version `9` = reserved for future definition | accept (syntax) | reject | accept | 601 (128) | **Accept as explicit exception**: see §1.2.1 |
| V5 | uuid | `"6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f"` | RFC 4122 §3 ABNF (syntax); RFC 9562 §4.1 variant bits `0xxx` = reserved, NCS backward compatibility | accept (syntax) | reject | accept | 601 (128) | **Accept as explicit exception**: see §1.2.1 |
| V6 | email | `"synthetic@localhost"` | RFC 5321 §4.1.2, `Domain = sub-domain *("." sub-domain)` (one label is allowed) | accept | reject | reject | 6 (3) | **Product email-validation policy, narrower than RFC 5321/5322**: see §1.2.2 |
| V7 | email | `"\"quoted local\"@example.test"` | RFC 5321 §4.1.2, `Local-part = Dot-string / Quoted-string` | accept | reject | reject | 6 (3) | **Product email-validation policy**: see §1.2.2 |
| V8 | email | `"synthetic@[192.0.2.1]"` | RFC 5321 §4.1.2, `Mailbox = Local-part "@" ( Domain / address-literal )`; §4.1.3 | accept | reject | reject | 6 (3) | **Product email-validation policy**: see §1.2.2 |
| V9 | date-time | `"2026-12-14 10:00:00Z"` | RFC 3339 §5.6 ABNF `date-time = full-date "T" full-time`, as referenced by JSON Schema 2020-12 §7.3.1. RFC 3339 §5.6 also has a NOTE allowing a space by agreement: see §1.2.3 | reject (ABNF) | reject | accept | 327 (14) | **Retain rejection; tighten the Ajv oracle**: see §1.2.3 |
| V10 | date-time | `"2026-12-14T10:00:00+0530"` | RFC 3339 §5.6, `time-numoffset = ("+" / "-") time-hour ":" time-minute` | reject | reject | accept | 327 (14) | **Tighten the Ajv oracle** |
| V11 | date-time | `"2026-12-14T10:00:00+05"` | RFC 3339 §5.6, `time-numoffset` needs `":" time-minute` | reject | reject | accept | 327 (14) | **Tighten the Ajv oracle** |
| V12 | uuid | `"urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f"` | RFC 4122 §3: the string representation is the ABNF `UUID`; `urn:uuid:` is the URN namespace form. JSON Schema 2020-12 §7.3.5 asks for the string representation | reject | reject | accept | 601 (128) | **Tighten the Ajv oracle** |

#### 1.2.1 V3–V5: what the uuid exception covers

**Two different rules are in play.**
- **The string format that JSON Schema asks for.** JSON Schema 2020-12 Validation §7.3.5 defines `uuid` as a valid
  string representation of a UUID according to RFC 4122. RFC 4122 §3's ABNF is 8-4-4-4-12 hexadecimal digits, and
  any hex digit is allowed in every position. Under that rule, V3–V5 are valid. Ajv (ajv-formats 3.0.1) applies this
  rule: `/^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i`. The optional `urn:uuid:` prefix is V12.
- **The field semantics in the current UUID RFC.** RFC 9562 (May 2024) obsoletes RFC 4122. It keeps the same string
  layout, and it defines what two of the digits mean:
  - **§4.1 Variant:** the top bits of the 17th hex digit. `10xx` (digit `8`, `9`, `a` or `b`) is the variant RFC 9562
    specifies. `0xxx` is reserved for NCS backward compatibility, `110x` for Microsoft, and `111x` for the future.
  - **§4.2 Version:** the 13th hex digit, only meaningful for the `10xx` variant. Versions 1–8 are defined, `0` is
    unused, and 9–15 are reserved for future definition.
  - **§5.9 Nil UUID** (all zeros) and **§5.10 Max UUID** (all `F`) are special forms outside those rules.

**What zod 4.6.7 implements, checked from source and behaviour.**
- Source: `zod.uuid()` with no version uses `regexes.uuid()` in `zod/v4/core/regexes.js`:
  `/^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/`.
  The generated contract code uses plain `zod.uuid()` (241 uses, no version argument).
- So zod accepts exactly:
  - RFC 9562 variant `10xx` with version 1–8, hex in either case;
  - the Nil UUID;
  - the Max UUID, **in lower case only**.
- Behaviour (`uuid-rule-probe.mjs`, output in `results/uuid-rule-probe.txt`) confirms this:
  - accepted: Nil; lower-case Max; v4; upper-case v4; v7; v8;
  - rejected: version 0, 9 and `f`; variants `0` and `7` (NCS), `c` (Microsoft) and `e` (future); and the upper-case
    Max `FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF`.

**What is being excepted (proposed).** zod's rule is narrower than the string format JSON Schema 2020-12 §7.3.5 asks
for. The exception would cover exactly the strings that match the RFC 4122 §3 8-4-4-4-12 hex syntax and that zod still
rejects:
1. 13th hex digit (version) `0` or `9`–`f`, unless the string is Nil or lower-case Max (V3, V4);
2. 17th hex digit (variant) not `8`, `9`, `a` or `b` in either case, unless the string is Nil or Max: that is,
   variants `0xxx` (NCS), `110x` (Microsoft) and `111x` (reserved) (V5);
3. the Max UUID written with any upper-case letter. RFC 9562 §4 says hex digits are case-insensitive on input, so this
   one also differs from RFC 9562. It was found by the probe, not in T6.

Everything else agrees with both rules. In plain terms, the proposed exception is: "the API accepts only Nil, Max
(lower case) and RFC 9562 variant-`10xx` UUIDs of versions 1–8; other syntactically valid UUID strings get `422`."
No current id source produces an excepted value: `gen_random_uuid()` gives v4, and UUIDv7 is the planned
alternative.

#### 1.2.2 V6–V8: the narrower product email-validation policy (proposed)

V6–V8 are not presented as a disagreement with RFC 5321 or as a defect. They are a proposed **product
email-validation policy that is deliberately narrower than RFC 5321/5322**. The email fields exist to reach a person:
an OTP code (`startOtp`, `verifyOtp`) or an invitation (`createInvitation`). The policy accepts only ordinary
internet-deliverable addresses:
- a dot-atom local part (no quoted strings, so not V7);
- `@`;
- a domain name of at least two labels (not a single label such as `localhost`, so not V6; not an address literal
  such as `[192.0.2.1]`, so not V8).

**How the validators implement it.**
- **zod 4.6.7** `zod.email()` (3 uses in the generated code), regex in `zod/v4/core/regexes.js`:
  `/^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/`.
  It also needs an alphabetic top-level label of two or more characters.
- **Ajv** (ajv-formats 3.0.1, full mode) uses its own regex. It also needs at least two domain labels and has no
  quoted-string or address-literal branch.
- Both reject V6–V8, so the server and the test oracle state the same policy.

**What would be recorded, if the owner approves:** the policy sentence above, in the spec next to the email fields
and in the exception register's policy section (§1.4). The two regexes are not identical. Their exact boundary (for
example, a numeric top-level label) is not part of the 12 values and was not compared here.

#### 1.2.3 V9: the space separator, and why the JSON Schema rule is used

**RFC 3339 does mention a space.** §5.6 has a NOTE after the ABNF. ISO 8601 separates date and time with "T", and
applications using this syntax may choose, for readability, to use (say) a space instead. That is an option for
applications that agree on it, not part of the `date-time` production. The ABNF itself is
`date-time = full-date "T" full-time`. A separate NOTE in the same section allows `T` and `Z` in lower case (that
is V2).

**Why the production is the chosen rule.** JSON Schema 2020-12 Validation §7.3.1 defines `date-time` as valid
according to the `date-time` ABNF rule of RFC 3339 §5.6. It references the production, not the NOTE. The contract
declares `format: date-time` under JSON Schema 2020-12 (OpenAPI 3.1), so the production is the contract's meaning.
A client cannot assume the server agreed to the space variant.

**What each validator does.**
- zod 4.6.7 `zod.iso.datetime({ offset: true })` requires `T`.
- ajv-formats 3.0.1 full mode splits date and time on `/t|\s/i`, so it also takes the space. That is the deviation.

**Proposal:** retain the rejection, which the API already does through zod, and tighten the Ajv oracle (§1.4) so the
differential test states the same rule.

### 1.3 Where each format is used, and the practical effect

All counts come from `results/format-values-c2.json` (`fields`, `field_summary`).

**date-time: 82 sites. 14 are reached by request parts; 68 are response or component only.**

Request fields:
- body properties:
  - `PolicyRuleWrite.effective_from`;
  - `PauseCreate.until`;
  - `ContentItemCreate.scheduled_for`;
  - `ContentItemUpdate.scheduled_for`;
  - `PublishRequestCreate.publish_at`;
  - `AssistedTaskComplete.completed_at`;
  - `exportAuditEvents` body `from` and `to`;
- query parameters: `listUsageLedger` (2), `getCalendar` (2) and `listAuditEvents` (2).

**uuid: 170 sites. 53 are reached by request parts; 117 are response or component only.**

The request uses (128 instances) are:
- 93 on path parameters, such as `workspaceId` and `itemId`;
- 22 on bodies, such as `ContentItemCreate.campaign_id`, `PublishRequestCreate.content_version_id` and
  `ApprovalRequestCreate.reviewers[]`;
- 13 on query parameters.

**email: 3 sites, all request bodies, no response use:**
- `OtpStartRequest.email` (`startOtp`);
- `OtpVerifyRequest.email` (`verifyOtp`);
- `InvitationCreate.email` (`createInvitation`).

The effect of each value on the API, at runtime, where zod is the validator (spec §2.5):

| # | Who is wrongly rejected or accepted | Severity |
|---|---|---|
| V1 | A client sending a leap-second timestamp in one of the 14 request date-time fields gets `422 validation_failed`. Responses are not affected: the server serialises JS `Date` (`toISOString` never emits `:60`) and PostgreSQL `timestamptz` (which normalises `:60` into the next minute), so no false `500`. | negligible |
| V2 | A client sending lower-case `t`/`z` gets `422`. Browsers and Node emit upper case. Responses are not affected. | low |
| V3–V5 | A client sending a UUID whose version nibble is not 1–8 or whose variant nibble is not 8–b (other than nil or max) gets `422` rather than `404` on 93 path-parameter uses, or `422` in a body or query. **Response risk:** a stored id of that shape would make response validation fail closed (`500`). Ids come from `gen_random_uuid()` (v4, `schema.sql`), or later UUIDv7, both valid. The UUIDs in `db/` fixtures are nil or v4-shaped (`00000000-0000-4000-8000-000000000001`, `11111111-1111-4111-8111-111111111111`). Only hand-written fixtures with "sequential" ids would hit this. | low; a fixture hazard |
| V6–V8 | An OTP sign-in or invitation to a single-label domain, quoted local part or IP-literal address gets `422`. This is the narrower product email-validation policy proposed in §1.2.2, not a defect. zod and Ajv agree, so AC-30's differential test sees no difference. | none beyond the policy |
| V9–V11 | **No API effect.** zod rejects these, as the RFC says. Only the Ajv oracle accepts them, so AC-30's differential test would report three disagreements per site. | test-only |
| V12 | **No API effect,** for the same reason: only the oracle accepts it. | test-only |

### 1.4 What each recommendation would change (nothing is changed by this pack)

- **"Accept as explicit exception"** (V1–V5):
  - **What:** B1's `conformance-exceptions.yaml` (spec §2.7) gets one entry per value: the format, the value class,
    the reason (the text in §1.3) and the PR.
  - **V6–V8 are not exceptions in that sense.** They are the product email-validation policy (§1.2.2). They need no
    AC-30 entry, because zod and Ajv agree. The proposal is to write the policy down: in the spec next to the email
    fields' description, and in the exception register's policy section. That way the narrower-than-RFC rule is
    stated, not silent.
  - **Neither zod nor Ajv settings change.**
- **"Tighten the Ajv oracle"** (V9–V12):
  - **Where:** in QA's differential harness, not in the generator. That is `tests/contracts/` (owned by `bp-qa`,
    QA-1/B1, spec §4 "Oracle").
  - **What:** register strict formats on the Ajv instance after `ajv-formats`:
    - `ajv.addFormat('date-time', …)`, with the RFC 3339 §5.6 ABNF as a regex: `T`/`t` separator only; offset `Z`,
      `z` or `±HH:MM`; seconds `00`–`60`; and the date checks `ajv-formats` already applies;
    - `ajv.addFormat('uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)`, with no `urn:uuid:`
      prefix.
  - Each override would carry its own unit tests (V9–V12 rejected; V1, V2 and the RFC-valid round-2 T6 values still
    accepted).
  - **zod and the orval configuration do not change.**
- **The alternative for V1–V5: "tighten" to make zod and Ajv agree on zod's stricter rule.** This means adding the
  same leap-second, lower-case and RFC 9562 version/variant rules to the Ajv oracle. That moves the oracle away from
  the RFC. It is **not recommended**, because the oracle's job is to state the contract's meaning.
- **Loosening zod for V1–V5 is also not recommended.** It would need custom format codecs in the orval configuration
  (`override.zod` `schemaExtension` or format-type codecs). That adds hand-written validation for no practical gain.

## 2. Platform scope: draft statement (PROPOSED, pending owner approval)

> **Proposed (not approved):** For ARC-001 and the release it serves, contract generation and verification are
> supported in exactly these tested build environments:
>
> 1. **macOS 26.6.2 (build 25G83) on arm64 (Apple silicon)**, run directly on the host;
> 2. **the Debian 12 "bookworm" container image `node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d`**
>    (glibc 2.36), run under Docker Desktop 29.6.1 on that Mac:
>    - **linux/arm64**, native (manifest `sha256:af01d58b748ec92b1d6e8e11429aad424fd1e68c848185399dca0596a1ab8f5c`);
>    - **linux/amd64**, emulated on the Apple-silicon host (manifest
>      `sha256:d45d78e7929b46875bbd4e29bea672d5bc48186c6c3588306521c815e78352d6`).
>
> In each environment: **Node 24.18.0**, **pnpm 11.20.0**, and the tool versions resolved by the committed trial
> lockfile (sha256 `225abd61…c2e0`): orval 8.53.0, openapi-typescript 7.13.0, zod 4.6.7, TypeScript 6.0.3,
> @redocly/cli 2.91.0, Ajv 8.20.0, ajv-formats 3.0.1.
>
> "Supported" means that in each of these environments, from the same lockfile, the generated zod, the
> openapi-typescript output and the D-4 inventory are byte-identical. The round-2 gates and the C-2 regression also
> pass in each.
>
> The statement does not extend to other macOS versions, Intel Macs, other Linux distributions or images, musl
> (Alpine), native (non-emulated) amd64 hardware, or other Node or pnpm versions. Each would need its own run of §3.
>
> **Windows is deferred:**
> - no Windows reproducibility run has been made;
> - the Windows platform-binary packages (`@esbuild/win32-*`, `@oxc-parser/binding-win32-*`) have not been
>   licence-checked.
>
> Until both are done, Windows is not a supported environment for contract generation or verification.

**What this rests on:**
- **Hashes:** byte-identical output in all three environments in round 2, in C-2, and again in this pack's
  fresh-clone run (§3.3).
- **Environment details:** checked for this pack:
  - the macOS version from `sw_vers` and `uname -m`;
  - the image's OS and glibc from `/etc/os-release` and `ldd --version` in a named container (`bp-d3-osrel`, removed
    by name);
  - the per-platform manifests from `docker buildx imagetools inspect`.
- **Licences:** checked for the darwin-arm64, linux-arm64-gnu and linux-x64-gnu binaries (round-2 README §5.4).

**Deferred (follow-ups, as the owner's ruling allows):**
- (a) a Windows reproducibility run (§3 on a Windows host);
- (b) licence and install-script checks for the Windows platform binaries.

**Where it would be recorded once approved:**
- **`docs/DECISIONS.md`:** a new row in the ARC-001 B0 round-2 section, with the owner's words verbatim.
- **Spec:** `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` §2.13 (toolchain), next to the pinned-version table, and
  the D-3 row in §7.

Neither is recorded by this PR.

## 3. Independent verification (for the owner to run)

### 3.1 Commands

The verification is the committed script `VERIFY-COMMANDS.sh` in this folder. **This README no longer carries a copy of
the commands; the script is the single source.** Run these three lines from an empty folder on a Mac with Docker:

```sh
git clone https://github.com/trrkiran007/AutoPilot.git d3-verify
git -C d3-verify checkout bp/ARC-001-D3-decision-pack
bash d3-verify/docs/03-build-pack/evidence/arc-001-d3-decision-pack/VERIFY-COMMANDS.sh
```

**Prerequisites:**
- Node 24.18.0 and pnpm 11.20.0 (the script checks both and stops if either differs);
- git and Docker;
- network access to GitHub, the npm registry and Docker Hub.

**What it writes:** only beside the clone (`d3-trial/`, `hashes-*.txt`), plus Docker's image cache and the pnpm
store. After the PR merges, check out `main` instead; the expected results stay the same as long as the contract and
lockfile are unchanged.

**What the script does, in order:**
1. Checks the Node and pnpm versions, and that neither of its container names already exists.
2. Prints the clone's HEAD and `git status --short`.
3. Installs the trial project from the committed lockfile with `pnpm install --frozen-lockfile`.
4. Runs `verify-hashes.sh` on macOS. This runs `inventory.mjs`, orval (candidate configuration) and
   openapi-typescript, then prints two `#` lines (host, tool versions) and seven `sha256  file` lines.
5. Runs `in-container.sh` in container `bp-d3-verify-linux-arm64`, then `bp-d3-verify-linux-amd64`, both from the
   image pinned by digest. Each run installs pnpm and the trial project inside the container, then runs
   `verify-hashes.sh`. Each container is removed by exact name after its run.
6. Compares the seven hash lines from each Linux run with macOS (`cmp`), and requires exactly seven lines.
7. Runs the nine-case `sample.mjs` (exits non-zero on any unexpected result).
8. Runs `format-values.mjs` and compares its output byte-for-byte (`cmp`) with the committed baseline
   `results/format-values-c2.json`. On any difference it prints a `diff` and stops with
   `FAIL: generated format values differ from the committed baseline …`.
9. Prints `VERIFY PASSED` and exits 0 only if every step passed.

**Hardening.**
- **Shell options:** all three shell scripts use `set -euo pipefail`. No step is piped without `pipefail`, and no
  check is written as `diff … && echo` (which `set -e` would not stop on).
- **Tool versions:** these are captured in variable assignments, so a failure stops the script rather than printing a
  blank.
- **Container cleanup (round 3):** the script removes only containers it created itself, by ID, never by name.
  - It creates each container with `docker create`, records the ID Docker returns, runs it with `docker start -a`,
    then removes it by that ID.
  - An `EXIT` trap removes any recorded ID that is still there, on every exit: success, failure or interrupt
    (INT/TERM trigger that exit). It then prints `VERIFY PASSED` or `VERIFY FAILED (exit N)`.
  - If a container named `bp-d3-verify-linux-arm64` or `bp-d3-verify-linux-amd64` already exists, the preflight
    check refuses to start and the trap has no IDs, so the existing container is left alone. If the preflight check
    were bypassed, `docker create` itself would fail on the name before any ID is recorded (§3.4, check (e)).
  - Round 2's trap ran `docker rm -f` on the two reserved names and was installed before the preflight check, so a
    run that refused to start would then have deleted the pre-existing container. The owner found this; round 3 fixes
    it.
  - **Small remaining window:** if the script is interrupted after `docker create` returns but before its ID is
    recorded, that container is left behind rather than removed. The failure is in the safe direction.
- **Failure messages:** `verify-hashes.sh` reports the failing line and the log folder. `in-container.sh` prints the
  last 30 lines of the failing install's log.

### 3.2 Expected results

| Line | Expected sha256 (every host) |
|---|---|
| `contracts/openapi.yaml` | `749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d` |
| `trial-pnpm-lock.yaml` | `225abd613dc6e5a1fe398008c91d3b5143e0d26dbe3673f8243db3b32d5dc2e0` |
| `inventory/d4-inventory.csv` | `3ebd0a86cea345a232eb007a62941c7b0a4cb756226734be8952c1de1c079c1f` |
| `inventory/d4-inventory.json` | `492f71a7dc3c7b9e365858bc8ec7c7bb3949b339b858ed99bddd2ea14b1a8d3e` |
| `inventory/d4-summary.json` | `ac46ac1795cdf6efb4d3f425e9fe772f1c5be020a214d0d8eef31b360a51c225` |
| `orval-candidate/zod.gen.ts` | `c8f39bcc6d46a87c27b1da91b61abc5fc13fd5d6af9d920b1fe237bc6c26626f` |
| `openapi-typescript.ts` | `7722ce8ffabdeb27e9a8e199e42f3d35d494a9ebf0598c5463b6e5b073ee9db6` |

**Tool versions:** the `# tools` line on every host reads:
`orval 8.53.0 openapi-typescript 7.13.0 zod 4.6.7 ajv 8.20.0 ajv-formats 3.0.1 typescript 6.0.3 yaml 2.9.1 @redocly/cli 2.91.0`.
The `# host` lines read `darwin/arm64`, `linux/arm64` and `linux/x64`, each with node v24.18.0 and pnpm 11.20.0.

**The sample (`sample.mjs`).** Each case starts from a valid instance (checked valid under both validators) and
changes one thing. Expected results are written in the script.

| Case | What | Expected zod | Expected Ajv |
|---|---|---|---|
| S1 | unknown key on a closed object (`getWorkspace` response) | reject | reject |
| S2 | unknown key on an extensible object (`BrandRule.body`), also **kept deep-equal** in zod's output | accept, kept | accept |
| S3 | typed map with a wrong-typed value (`PostMetricsRow.metrics` value `"fast"`) | reject | reject |
| S4 | F1: `{}` as the `updateTenant` body (`minProperties: 1`) | reject | reject |
| S5 | F2: `createKnowledgeSource` `url` = `https://example.test/a b` | reject | reject |
| S6 | C-2: `getWorkspace` response without `timezone` | reject | reject |
| S7 | format V3: uuid version nibble 0 as `getWorkspace` path `workspaceId` | reject | accept (documented difference) |
| S8 | format V9: `createPause.until` = `2026-12-14 10:00:00Z` | reject | accept (documented difference) |
| S9 | format V6: `startOtp.email` = `synthetic@localhost` | reject | reject |

Expected: `9/9 as expected`; the 12 rows of §1.2; `format values = committed baseline results/format-values-c2.json: IDENTICAL`;
and the last line `VERIFY PASSED`, with exit 0.

### 3.3 Recorded output

The three lines of §3.1 were run exactly as written by the author on 2026-12-14:
- from an empty scratch folder, with a fresh clone from GitHub;
- at `6d314e9388a3afd08a45deb36be90512aaa6a269`, the branch head at the time.

Round 2's later commits changed only this README, `results/verify-output.txt` and the PR text. Round 3 changes
`VERIFY-COMMANDS.sh` (container cleanup by ID, §3.1) and is re-verified in §3.5; no other script and no baseline
changed. Check with `git diff --stat 6d314e9 HEAD`.

The script exited 0. The full output is `results/verify-output.txt`. In summary:
- **Prerequisites:** `v24.18.0`, `11.20.0`, `Docker version 29.6.1, build 8900f1d`; HEAD `6d314e9…`; a clean
  `git status`; `trial install exit 0`.
- **Hashes:** the same seven hash lines as §3.2 on `darwin/arm64`, `linux/arm64` and `linux/x64`, with the `# tools`
  line identical on all three.
- **Comparison:** `macOS = linux-arm64: IDENTICAL` and `macOS = linux-amd64: IDENTICAL`.
- **Sample:** `S1 PASS` … `S9 PASS`, `9/9 as expected`.
- **Format values:** V1–V12 exactly as in §1.2, then
  `format values = committed baseline results/format-values-c2.json: IDENTICAL`.
- **Result:** `VERIFY PASSED`.
- **Containers:** afterwards, `docker ps -a --filter name=bp-d3` listed nothing.

**Disclosure.** In round 1 of this pack, `sample.mjs` ran once on my scratch copy of the C-2 candidate output before
it was committed. That was to check that the cases build valid base instances. Its expected values were written
before that run and have not changed.

### 3.4 Negative checks of the hardening (scratch only, not committed)

Each check below used its own scratch folder:
1. a clone of the verified clone, checked out at `6d314e9`;
2. one deliberate edit to the scratch copy only;
3. the script run as in §3.1.

The edits were never committed. Docker's own event log was read afterwards for the `bp-d3*` names.

| Check | Deliberate edit (scratch only) | Result recorded | Containers after |
|---|---|---|---|
| (a) altered baseline | In `results/format-values-c2.json`, V1's `"zod": "reject"` changed to `"accept"` (one line) | All earlier steps passed. Then `diff` printed `<    "zod": "accept",` / `>    "zod": "reject",`, `FAIL: generated format values differ from the committed baseline docs/03-build-pack/evidence/arc-001-d3-decision-pack/results/format-values-c2.json`, `VERIFY FAILED (exit 1)`. **Exit 1.** | none |
| (b) forced failure mid-run | `in-container.sh` made to `exit 9` only on x86_64, so the arm64 container passes and the amd64 container fails part-way | The macOS and arm64 steps passed. The amd64 container printed `NEGATIVE CHECK (b): forced failure in the amd64 container`, then `VERIFY FAILED (exit 9)`. **Exit 9.** Docker events: `create`/`die`/`destroy` for `bp-d3-verify-linux-arm64` (its normal `docker rm`), then `create`/`die`/`destroy` for `bp-d3-verify-linux-amd64`. The amd64 `destroy` came from the `EXIT` trap, because the script never reached its own `docker rm` for it. | none |
| (c) failing command inside a pipeline | `false` inserted in `verify-hashes.sh` before the inventory step. That script is the left side of `verify-hashes.sh … \| tee hashes-macos.txt` | `verify-hashes.sh: failed at line 20 (logs in …/d3-trial/verify)`, `VERIFY FAILED (exit 1)`. **Exit 1**, at the macOS hash step. Without `pipefail`, `tee`'s exit 0 would have hidden it. No container was created. | none |

**Not tested:** an interrupt (Ctrl-C or `kill`) while a container is still running. The trap handles INT and TERM,
but bash runs it only after the foreground `docker run` returns.

### 3.5 Round 3: container cleanup by ID (owner's finding on round 2)

**The defect.** Round 2's `EXIT` trap ran `docker rm -f` on the two reserved names, and the trap was installed before
the preflight check for existing containers. A run that found an existing container with a reserved name refused to
start, and the trap then deleted that container on exit. Round 3 changes only `VERIFY-COMMANDS.sh` (§3.1): it now
records the ID that `docker create` returns and removes only those IDs.

**Runs (2026-12-15, by the delivery lead, not by the owner).** Each run below used a local clone of the branch at the
round-3 commit, in its own empty scratch folder, run as in §3.1. A local clone, not a fresh clone from GitHub, was
used because the commit was not yet pushed.

| Check | Set-up (scratch only) | Result | Containers after |
|---|---|---|---|
| (d) reserved names already taken | Two dummy containers created first, with `docker create --name bp-d3-verify-linux-arm64` and `--name bp-d3-verify-linux-amd64` (IDs `e324e478a786` and `f215f8ef0f68`) | `FAIL: a container named bp-d3-verify-linux-arm64 already exists; remove it first …`, `VERIFY FAILED (exit 1)`. **Exit 1**, at the prerequisites step. | Both dummies still present with the same IDs. They were then removed by ID by the person who created them. |
| (e) collision with the preflight check bypassed | Same two dummies; the preflight loop deleted from the scratch copy, so `docker create` meets the name collision itself | macOS hashes ran, then `Error response from daemon: Conflict. The container name "/bp-d3-verify-linux-arm64" is already in use by container "e324e478a786…"`, `VERIFY FAILED (exit 1)`. **Exit 1.** | Both dummies still present with the same IDs. |
| (f) forced failure mid-run | `in-container.sh` made to `exit 9` only on x86_64, as round 2's check (b) | `created bp-d3-verify-linux-arm64 (id cd9177806c10)`, `created bp-d3-verify-linux-amd64 (id 6cdc19b2ba4d)`, `NEGATIVE CHECK C: forced failure in the amd64 container`, `VERIFY FAILED (exit 9)`. **Exit 9.** The amd64 container was removed by its ID by the trap. | none |
| positive run | Unmodified script | `macOS = linux-arm64: IDENTICAL`, `macOS = linux-amd64: IDENTICAL`, `9/9 as expected`, `format values = committed baseline results/format-values-c2.json: IDENTICAL`, `VERIFY PASSED`. **Exit 0.** Full output: `results/verify-output-r3.txt` (scratch path replaced by `<scratch>`). | none |

**Not tested:** an interrupt while a container is running, as in round 2. The small window described in §3.1 (an
interrupt between `docker create` returning and its ID being recorded) leaves a container behind rather than
removing one.

**Still outstanding:** the owner's own run of §3.1. Nothing in this section stands in for it.

### 3.6 The owner's independent run (2026-12-15)

Run by the product owner on the owner's Mac, as §3.1, from a fresh clone of GitHub at the PR head
`4d4cd330835ef673b1be419acb8c599afe6cf70a`. The output, as the owner ran it:
- **Prerequisites:** `v24.18.0`, `11.20.0`, `Docker version 29.6.1, build 8900f1d`; `== clone` printed
  `4d4cd330835ef673b1be419acb8c599afe6cf70a`; `trial install exit 0`.
- **Hashes:** the seven hash lines of §3.2 on `darwin/arm64`, `linux/arm64` (container ID `737509730b4e`) and
  `linux/x64` (container ID `82b38e7e12a7`), with the same `# tools` line on all three.
  `macOS = linux-arm64: IDENTICAL`, `macOS = linux-amd64: IDENTICAL`.
- **Sample:** S1–S9 PASS, `9/9 as expected`.
- **Format values:** V1–V12 as §1.2; `format values = committed baseline results/format-values-c2.json: IDENTICAL`.
- **End:** `VERIFY PASSED`. The script prints that line only when its exit status is 0, and exits with that status.
- **Containers afterwards:** `docker ps -a --filter name=bp-d3` printed the header line only.

**Note:** the shell printed `[WARN] The "workspaces" field in package.json is not supported by pnpm` at the start,
because the run started in a folder whose own `package.json` has a `workspaces` field (an unrelated repository). The
trial install uses its own `pnpm-workspace.yaml` and completed with exit 0. The run's files were moved out of that
folder afterwards.

## 4. Status of the other round-2 items (for context; not decisions)

- **Response-side default mismatches (T5):** removed from the contract by C-2 (PR #10, `33be618`). T5 on C-2 shows 0
  disagreements (`ARC-001-C2.md` §5). Whether that disposes of the item is for the owner.
- **The B1 unsupported-construct check and AC-68:** mandatory B1 work under the owner's ruling. Not touched here.

## 5. Files

| File | Purpose |
|---|---|
| `README.md` | this pack |
| `format-values.mjs` | runs the 12 values at every contract site; lists fields and request/response use |
| `sample.mjs` | the nine-case verification sample, with expected results in the script |
| `verify-hashes.sh` | regenerates and prints host, tool versions and seven hashes |
| `in-container.sh` | the Linux side: installs the trial project inside the container, then runs `verify-hashes.sh` |
| `VERIFY-COMMANDS.sh` | the verification script (§3.1): hardened, with the baseline comparison |
| `uuid-rule-probe.mjs` | records which UUID and date-time rules zod 4.6.7 applies, by behaviour (§1.2.1) |
| `results/format-values-c2.json` | the 12 values on C-2, with the field lists; the baseline `VERIFY-COMMANDS.sh` compares against |
| `results/verify-output.txt` | the recorded output of §3.3 |
| `results/verify-output-r3.txt` | the recorded output of the round-3 positive run (§3.5) |
| `results/uuid-rule-probe.txt` | the output of `uuid-rule-probe.mjs` |

The pack's scripts use the round-2 tooling on `main`:
- `evidence/arc-001-b0-round2/corpus.mjs`, `orval.config.candidate.mjs` and the `trial-*` files;
- `evidence/arc-001-b0/inventory.mjs`.

## 6. Not covered

- **No decision is recorded:** D-3, the format policy and the platform scope are the owner's.
- **No Windows run.**
- **No interrupt test while a container is running** (§3.4).
- **The zod and Ajv email regexes were not compared beyond V6–V8** (§1.2.2).
- **The proposed Ajv oracle overrides (§1.4) were not implemented or tried.** They belong to QA-1/B1.
