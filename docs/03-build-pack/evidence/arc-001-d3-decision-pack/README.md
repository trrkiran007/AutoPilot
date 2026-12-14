# ARC-001 D-3 decision pack (for the owner's review)

**Status: submitted for the product owner's review. D-3 is OPEN. This pack does not close it.**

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
| V3 | uuid | `"00000000-0000-0000-0000-000000000001"` | RFC 4122 §3 ABNF: `UUID = time-low "-" time-mid "-" time-high-and-version "-" clock-seq-and-reserved clock-seq-low "-" node`, all `hexOctet` | accept | reject | accept | 601 (128) | **Accept as explicit exception** (zod stricter) |
| V4 | uuid | `"6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f"` | RFC 4122 §3 ABNF (version nibble `9` is still a hex digit) | accept | reject | accept | 601 (128) | **Accept as explicit exception** |
| V5 | uuid | `"6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f"` | RFC 4122 §3 ABNF (variant nibble `0` is still a hex digit) | accept | reject | accept | 601 (128) | **Accept as explicit exception** |
| V6 | email | `"synthetic@localhost"` | RFC 5321 §4.1.2, `Domain = sub-domain *("." sub-domain)` (one label is allowed) | accept | reject | reject | 6 (3) | **Accept as explicit exception** (both stricter; documented policy) |
| V7 | email | `"\"quoted local\"@example.test"` | RFC 5321 §4.1.2, `Local-part = Dot-string / Quoted-string` | accept | reject | reject | 6 (3) | **Accept as explicit exception** |
| V8 | email | `"synthetic@[192.0.2.1]"` | RFC 5321 §4.1.2, `Mailbox = Local-part "@" ( Domain / address-literal )`; §4.1.3 | accept | reject | reject | 6 (3) | **Accept as explicit exception** |
| V9 | date-time | `"2026-12-14 10:00:00Z"` | RFC 3339 §5.6, `date-time = full-date "T" full-time` (the space is only a NOTE "for readability"; JSON Schema 2020-12 §7.3.1 uses the ABNF) | reject | reject | accept | 327 (14) | **Tighten the Ajv oracle** |
| V10 | date-time | `"2026-12-14T10:00:00+0530"` | RFC 3339 §5.6, `time-numoffset = ("+" / "-") time-hour ":" time-minute` | reject | reject | accept | 327 (14) | **Tighten the Ajv oracle** |
| V11 | date-time | `"2026-12-14T10:00:00+05"` | RFC 3339 §5.6, `time-numoffset` needs `":" time-minute` | reject | reject | accept | 327 (14) | **Tighten the Ajv oracle** |
| V12 | uuid | `"urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f"` | RFC 4122 §3: the string representation is the ABNF `UUID`; `urn:uuid:` is the URN namespace form. JSON Schema 2020-12 §7.3.5 asks for the string representation | reject | reject | accept | 601 (128) | **Tighten the Ajv oracle** |

**Note on uuid, V3–V5.** RFC 9562 (May 2024) obsoletes RFC 4122. It keeps the same string format but defines the
version (1–8) and variant (`10xx`) fields, and zod 4's `uuid()` enforces those, allowing only nil and max as
exceptions. JSON Schema 2020-12 §7.3.5 still cites RFC 4122. The "RFC says accept" column follows the RFC that JSON
Schema cites.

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
| V6–V8 | An OTP sign-in or invitation to a single-label domain, quoted local part or IP-literal address gets `422`. These addresses are not deliverable for a hosted product. zod and Ajv agree, so AC-30's differential test sees no difference. | low; arguably the desired policy |
| V9–V11 | **No API effect.** zod rejects these, as the RFC says. Only the Ajv oracle accepts them, so AC-30's differential test would report three disagreements per site. | test-only |
| V12 | **No API effect,** for the same reason: only the oracle accepts it. | test-only |

### 1.4 What each recommendation would change (nothing is changed by this pack)

- **"Accept as explicit exception"** (V1–V8):
  - **What:** B1's `conformance-exceptions.yaml` (spec §2.7) gets one entry per value: the format, the value class,
    the reason (the text in §1.3) and the PR.
  - **V6–V8 need no AC-30 entry,** because zod and Ajv agree. The proposal is to record them as a written policy, a
    "narrower than RFC 5321" note in the exception register's policy section, so the difference from the RFC is not
    silent.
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

> **Proposed (not approved):** For ARC-001 and the release it serves, the supported build environments for contract
> generation and verification are **macOS on arm64** and **Linux on arm64 and x86-64 (glibc)**, with **Node 24.18.0**
> and **pnpm 11.20.0**, and the exact tool pins in the committed lockfile (orval 8.53.0, openapi-typescript 7.13.0,
> zod 4.6.7, TypeScript 6.0.3, @redocly/cli 2.91.0). "Supported" means: generated output, inventory and types are
> byte-identical across these environments from the same lockfile, and the round-2 gates and the C-2 regression pass
> on each. **Windows is deferred:** no Windows reproducibility run has been made, and the Windows platform-binary
> packages (`@esbuild/win32-*`, `@oxc-parser/binding-win32-*`) have not been licence-checked. Until a Windows run
> passes, a Windows machine is not a supported environment for contract generation or verification.

**What this rests on:**
- **Hashes:** byte-identical output on macOS arm64, Linux arm64 and Linux amd64 (emulated) in round 2, in C-2, and
  again in this pack's fresh-clone run (§3).
- **Licences:** checked for darwin-arm64, linux-arm64-gnu and linux-x64-gnu binaries (round-2 README §5.4). Linux on
  musl (Alpine) and Intel macOS were not run and are not in the proposed statement.

**Deferred (follow-ups, as the owner's ruling allows):**
- (a) a Windows reproducibility run (same commands as §3 on a Windows host);
- (b) licence and install-script checks for the Windows platform binaries.

**Where it would be recorded once approved:**
- **`docs/DECISIONS.md`:** a new row in the ARC-001 B0 round-2 section, owner's words verbatim.
- **Spec:** `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` §2.13 (toolchain), next to the pinned-version table, and
  the D-3 row in §7.

Neither is recorded by this PR.

## 3. Independent verification (for the owner to run)

### 3.1 Commands

Run on a Mac with Docker, from an empty folder. The commands are also committed as
`VERIFY-COMMANDS.sh` (same text). Prerequisites:
- Node 24.18.0, pnpm 11.20.0, git and Docker;
- network access to GitHub, the npm registry and Docker Hub.

The only things written outside the folder are Docker's image cache and the pnpm store.

```sh
node --version; pnpm --version; docker --version
git clone https://github.com/trrkiran007/AutoPilot.git d3-verify
cd d3-verify
git checkout bp/ARC-001-D3-decision-pack
git rev-parse HEAD
P=docs/03-build-pack/evidence/arc-001-d3-decision-pack
R2=docs/03-build-pack/evidence/arc-001-b0-round2
mkdir -p ../d3-trial
cp $R2/trial-package.json ../d3-trial/package.json
cp $R2/trial-pnpm-workspace.yaml ../d3-trial/pnpm-workspace.yaml
cp $R2/trial-pnpm-lock.yaml ../d3-trial/pnpm-lock.yaml
(cd ../d3-trial && pnpm install --frozen-lockfile > install.log 2>&1); echo "trial install exit $?"
bash $P/verify-hashes.sh . ../d3-trial | tee ../hashes-macos.txt
docker run --name bp-d3-verify-linux-arm64 --platform linux/arm64 -v "$PWD":/repo:ro node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d bash /repo/$P/in-container.sh | tee ../hashes-linux-arm64.txt
docker rm bp-d3-verify-linux-arm64
docker run --name bp-d3-verify-linux-amd64 --platform linux/amd64 -v "$PWD":/repo:ro node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d bash /repo/$P/in-container.sh | tee ../hashes-linux-amd64.txt
docker rm bp-d3-verify-linux-amd64
diff <(grep -v '^#' ../hashes-macos.txt) <(grep -v '^#' ../hashes-linux-arm64.txt) && echo "macOS = Linux arm64: IDENTICAL"
diff <(grep -v '^#' ../hashes-macos.txt) <(grep -v '^#' ../hashes-linux-amd64.txt) && echo "macOS = Linux amd64: IDENTICAL"
grep -h '^#' ../hashes-macos.txt ../hashes-linux-arm64.txt ../hashes-linux-amd64.txt
(cd ../d3-trial && node ../d3-verify/$P/sample.mjs ../d3-verify verify/orval/zod.gen.ts)
(cd ../d3-trial && node ../d3-verify/$P/format-values.mjs --contract ../d3-verify/docs/03-build-pack/contracts/openapi.yaml --zod verify/orval/zod.gen.ts --out verify/format-values.json)
```

**What the commands do:**
- **`verify-hashes.sh`** runs `inventory.mjs`, orval (candidate configuration) and openapi-typescript on the
  contract. It prints two `#` lines (host and tool versions) and seven `sha256  file` lines.
- **`in-container.sh`** does the same inside the container, after installing pnpm 11.20.0 and the trial project from
  the committed lockfile there.
- **The containers** are named explicitly and removed by exact name.
- **The linux/amd64 run is emulated** on Apple silicon (Rosetta), so it is slower than the arm64 run.
- **After the PR merges,** use `git checkout main`; the hashes stay the same as long as the contract and lockfile are
  unchanged.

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

The last line expected is `9/9 as expected`, with exit 0. `format-values.mjs` should print the 12 rows of §1.2.

### 3.3 Recorded output

The commands above were run exactly as written, by the author:
- on 2026-12-14;
- from a fresh clone in a scratch folder;
- at `6b441a10babb2a194152f459e0c765ec5883f934`, the branch head when the run started. The only later commit adds
  this README and the pointers.

The script exited 0. The full output, minus git's clone-progress lines, is `results/verify-output.txt`. The key
lines:

```
v24.18.0
11.20.0
Docker version 29.6.1, build 8900f1d
6b441a10babb2a194152f459e0c765ec5883f934
trial install exit 0
# host darwin/arm64 node v24.18.0 pnpm 11.20.0
# tools orval 8.53.0 openapi-typescript 7.13.0 zod 4.6.7 ajv 8.20.0 ajv-formats 3.0.1 typescript 6.0.3 yaml 2.9.1 @redocly/cli 2.91.0
749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d  contracts/openapi.yaml
225abd613dc6e5a1fe398008c91d3b5143e0d26dbe3673f8243db3b32d5dc2e0  trial-pnpm-lock.yaml
3ebd0a86cea345a232eb007a62941c7b0a4cb756226734be8952c1de1c079c1f  inventory/d4-inventory.csv
492f71a7dc3c7b9e365858bc8ec7c7bb3949b339b858ed99bddd2ea14b1a8d3e  inventory/d4-inventory.json
ac46ac1795cdf6efb4d3f425e9fe772f1c5be020a214d0d8eef31b360a51c225  inventory/d4-summary.json
c8f39bcc6d46a87c27b1da91b61abc5fc13fd5d6af9d920b1fe237bc6c26626f  orval-candidate/zod.gen.ts
7722ce8ffabdeb27e9a8e199e42f3d35d494a9ebf0598c5463b6e5b073ee9db6  openapi-typescript.ts
(the linux/arm64 and linux/x64 blocks print the same seven hash lines)
bp-d3-verify-linux-arm64
bp-d3-verify-linux-amd64
macOS = Linux arm64: IDENTICAL
macOS = Linux amd64: IDENTICAL
S1 PASS ... S9 PASS
9/9 as expected
V1 ... V12 as in §1.2
```

Every result matched its expectation. After the run, `docker ps -a --filter name=bp-d3` lists nothing.

`format-values.json` from this run is byte-identical to `results/format-values-c2.json`.

**Disclosure.** `sample.mjs` ran once on my scratch copy of the C-2 candidate output before it was committed. That
was to check the cases build valid base instances. Its expected values were written before that run and were not
changed.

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
| `VERIFY-COMMANDS.sh` | §3.1's commands as one file |
| `results/format-values-c2.json` | the 12 values on C-2, with the field lists |
| `results/verify-output.txt` | the recorded output of §3.1 |

The pack's scripts use the round-2 tooling on `main`:
- `evidence/arc-001-b0-round2/corpus.mjs`, `orval.config.candidate.mjs` and the `trial-*` files;
- `evidence/arc-001-b0/inventory.mjs`.

## 6. Not covered

- **No decision is recorded:** D-3, the format policy and the platform scope are the owner's.
- **No Windows run.**
- **The proposed Ajv oracle overrides (§1.4) were not implemented or tried.** They belong to QA-1/B1.
