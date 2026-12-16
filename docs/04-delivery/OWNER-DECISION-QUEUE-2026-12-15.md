# Owner decision queue: ARC-001 B1 / QA-1 (2026-12-15)

**Status:** For the product owner. This file records the delivery lead's recommendations; only the owner's explicit
ruling, recorded in `docs/DECISIONS.md`, changes anything. No contract, spec, exception or register entry has been
edited because of this file. The questions were first raised on 2026-12-15 with nothing decided; the table below is
their **current** status. The sections after it are the original analysis, kept as history.

### Current status (2026-12-16, `main` = `4da624b`)

| Q | Status | Where it was settled |
|---|---|---|
| Q1 | **Decided** (L-1, L-2 approved with scope limits) | `DECISIONS.md` B1-L1, B1-L2; merged in #15 (`c4ab7c7`) |
| Q2 | **Settled** | #14 merged (`5cb67da`) |
| Q3 | **Decided** (option (a)) | `DECISIONS.md` B1-E2a; merged in #15 (`c4ab7c7`) |
| Q4–Q7 | **Settled** | #14 merged (`5cb67da`) |
| Q8 | **Decided** by merging #19 (root `pnpm test` runs the QA suite) | #19 (`8d21d5b`) |
| Q9 | **Done** | HTTP tests split to #16, merged (`50e7896`) |
| Q10 | **Settled** | #18 (`8c68b31`), extended by #23 (`ee36bc2`), recorded by #24 (`4301ae6`) |
| Q11 | **Decided** by merging #19 (`.nvmrc` = `24.18.0`) | #19 (`8d21d5b`) |
| Q12 | **Decided** by merging #19 (fresh checkout nightly plus trigger paths) | #19 (`8d21d5b`) |
| Q13 | **Decided** (six required checks; `fresh checkout` not required; PR and conversation resolution required; merge commits allowed). **Not yet in effect:** on 2026-12-16 the GitHub API (admin token) reports `main` as not protected and finds no rulesets. The owner to confirm in GitHub settings | `DECISIONS.md` Q13 via #26 (`e7a9317`) |

Evidence for the original analysis was read at these SHAs. `main` was `f9defd2`. PR #15 (`bp/ARC-001-B1-r2`) was at `49928f4`. PR #14
(`bp/ARC-001-spec-corrections`) was at `9ff5651`. PR #12 (`bp/ARC-001-qa`) was at `1c96c6d` on GitHub, and had
unpushed local commits up to `34f8b15` in another live session.

**Naming collision, for the record:** "L-1" and "L-2" also name BP-SCHEMA-B15 items in `docs/DECISIONS.md` (B15-D-8,
line 193) and in `schema.sql`. In this file, L-1 and L-2 always mean the B1 register entries in
`packages/contracts/unsupported-constructs.yaml`. A later rename (for example `NV-1` and `NV-2`) would avoid
confusion. That is the owner's call, not this PR's.

---

## Q1. L-1 response headers and L-2 non-JSON 2xx bodies: **DECIDED by the owner, 2026-12-15**

> Recorded on PR #15 (`7160fe2`) as `DECISIONS.md` rows B1-L1 and B1-L2, with scope limits. L-1 covers the
> response-header boundary only. L-2 covers only `GET /events` and `GET /webhooks/{provider}`. Each names the
> conformance tests later stories owe. `contracts:lint` exits 0 at `7160fe2` (delivery lead's re-run). The analysis
> below is kept for the record.

**References.** PR #15 `packages/contracts/unsupported-constructs.yaml` lines 79–95, and the PR #15 body section
"L-1 and L-2". Spec §2.5.2 and §2.5.3.

**Observed.**
- L-1 covers response-header schemas: CorrelationId, ETag, Location, RateLimit-*, Retry-After, Set-Cookie and
  Cache-Control.
- L-2 covers two non-JSON success bodies: `GET /events` (`text/event-stream`) and `GET /webhooks/{provider}`
  (`text/plain`, the verification challenge).
- orval generates no zod for either, and the spec validates JSON bodies only.
- Both entries say `approved_on: pending owner merge of ARC-001-B1`. A pending entry covers nothing, so:
  - `contracts:lint` fails with 13 findings (11 headers and 2 bodies);
  - `contracts:generate` and `contracts:drift` fail with it.
- Reproduced independently at `49928f4`: `contracts:lint` exit 1, "FAILED (13 findings)".

**Impact.**
- B1's pipeline gate cannot be green until you rule.
- "Approves by merging" does not work as written. If #15 were merged unchanged, the gate on `main` would stay red,
  because the entries would still read `pending`.

**Options.**
- **(a) Approve both.** The PR then sets `approved_on` to the ruling date, and the decision is recorded in
  `DECISIONS.md`.
- **(b) Approve L-2 only.** Response headers then need validation, which is a B1/B3 design change: generate or
  hand-write header schemas and validate them at the boundary.
- **(c) Reject both.** Every location needs a validator. That is new scope for B1, and probably a spec change.

**Recommendation: (a), with two conditions.**
1. `bp-security` confirms that server-set `Set-Cookie` is outside response validation, and that the webhook
   challenge is excluded only until its own story, which must then validate it.
2. B3's tests assert that the server sets these headers correctly. Being unvalidated must not mean untested.

> **Update 2026-12-15:** Q2 and Q4–Q7 were settled by PR #14 (merged `5cb67da`). Q10 by PR #18 (`8c68b31`). Q9 done. Open: Q8, Q11, Q12, Q13.

## Q2. `conformance-exceptions.yaml` starting state versus V1–V5

**References.**
- PR #14, which changes spec wording from "starts empty" to "exactly V1–V5, the differences accepted at D-3 closure".
- PR #15 `packages/contracts/conformance-exceptions.yaml`, which holds exactly V1–V5 (lines 12–54), each with
  `approved_on: '2026-12-15'`.
- D-3 closure row in `docs/DECISIONS.md`.

**Observed.** The file and the D-3 closure agree. Only the spec's "starts empty" sentence contradicts them, and PR
#14 corrects it. V6–V12 are not entries, which matches the rulings.

**Recommendation.** Approve PR #14's wording, which is consistent with your D-3 ruling. Nothing else is needed.

## Q3. AC-6 versus the E-2 review trigger: **DECIDED, option (a); recorded as `DECISIONS.md` B1-E2a, merged in #15 (`c4ab7c7`)**

> **Earlier state, kept as history (2026-12-15, at #15 heads `db5c037` to `4cfb7da`, before the ruling was recorded as
> B1-E2a):** Commit `db5c037` says "E-2 option (a)". The `DECISIONS.md` diff on #15 adds only B1-L1 and B1-L2. If the owner
> chose (a), record it there. Still unrecorded at `4cfb7da` (2026-12-15): the ruling is quoted only in the PR body and
> a `lint-exceptions.yaml` comment. QA's AC-6 test still fails at `7160fe2` and `4cfb7da`, now on "only description-bearing files and the
> manifest contract hash change", so (a) alone does not close AC-6. This is a review item for `bp-reviewer`.

**References.** PR #15 body, section "E-2 review trigger vs AC-6". Spec AC-6. `DECISIONS.md` C1-E2 ("review trigger:
getHealth changes").

**Observed.**
- In round 1, B1 added `review_scope` and `reviewed_sha256` to E-1, E-2 and E-3. These fields fingerprint the whole
  `getHealth` operation, so a description-only edit, which AC-6 requires to generate, fails lint.
- The fields are B1's own addition and are not approved.
- The other session's B1-r2 worktree has uncommitted edits to `lint-exceptions.yaml` and
  `scripts/lib/unsupported.ts` (seen 2026-12-15). If those implement an option, they need your ruling before they
  are pushed as final.

**Options** (from PR #15).
- **(a)** Fingerprint without annotation-only keywords (`description`, `summary`, `example`, `examples`,
  `externalDocs`).
- **(b)** Keep the full fingerprint, and amend AC-6 to mutate an operation outside every exception.
- **(c)** Remove the fingerprint fields, and go back to text-only triggers.

**Recommendation: (a).**
- It keeps a machine-enforced trigger, which is stronger than your C1-E2 text required.
- It fires on behavioural change, and it satisfies AC-6 without amending it.
- Condition: `bp-reviewer` checks the keyword list, so no behavioural keyword (`schema`, `enum`, `pattern`,
  `required`, `content`, `responses`) is ever stripped.

## Q4. Redocly Appendix C operationId rules (F1)

**References.** Spec Appendix C lines 1732–1734. PR #15 commit `1b85a01`. The PR #15 body says "F1, outside B1's
original scope (owner-authorised)".

**Observed.**
- `redocly.yaml` on `main` has none of the three rules (`grep -c operationId` is 0), so `operation-operationId`
  stays a warning.
- PR #15 sets all three to `error`, and adds a `redocly-config-severity` check, so the configuration and the gate
  cannot disagree again.
- The authorisation is quoted only in the PR body, not in `docs/DECISIONS.md`.

**Recommendation.** Record F1 (and F2–F4 below) in `docs/DECISIONS.md` under the ARC-001 section, in whichever PR
merges first, before or with #15. Decision needed: **confirm** F1 as the PR states it.

## Q5. `CorrelationId` uuid versus `synth-corr-0001` (F2)

**References.** `openapi.yaml` `components.headers.CorrelationId` (`format: uuid`). Spec §2.5.4 and AC-28. PR #14
(F2).

**Observed.** PR #14 cites your ruling that the uuid is normative. It makes the spec example a synthetic UUID and
says non-UUID input is never echoed. QA's AC-28 test already uses a UUID.

**Recommendation.** Approve PR #14, and record F2 in `DECISIONS.md`.

## Q6. 14 versus 16 regex pattern sites (F3)

**References.** Spec AC-55 and §2.10 item 4. PR #14 (F3). PR #12 body (the table of 16 pointers).

**Observed.**
- 14 sites existed at C0 (`1baccb5`). C-1 (`59fc319`) added two copies, `AutonomySettingsWrite.quiet_hours.start`
  and `.end`, giving 16 sites with 9 distinct patterns.
- The architect's walker and QA's count agree.

**Recommendation.** Approve PR #14, and record F3. No contract change.

## Q7. AC-55(c) oversized head versus Node's pre-handler limits (F4)

**References.** Spec AC-55(c). PR #14 (F4), with a runtime probe on Node v24.18.0. QA's `node-limits.test.ts`
(`1c96c6d`).

**Observed.**
- Request heads of 16,384 bytes or more get `431` with an empty body. 64 KiB or more gets `ECONNRESET`.
- None of these reach Nest, so the contract envelope is impossible for in-head values over the limit.
- PR #14 discloses this as a weakened AC: transport-level rejection within 200 ms, with no envelope.

**Options.**
- **(a)** Accept PR #14's wording.
- **(b)** Raise `--max-http-header-size`. This widens a DoS surface; not recommended.
- **(c)** Put a proxy in front that returns an envelope. That is out of scope for v1.

**Recommendation: (a).** Have `bp-security` confirm that 16 KiB is acceptable as the documented limit.

---

## Further decisions found while reconciling (not in the kickoff list)

| # | Question | Evidence | Recommendation |
|---|---|---|---|
| Q8 | Spec §4's pass signal is "`pnpm test` exits 0". QA's suite deliberately runs only under `pnpm --filter @brandpilot/contract-tests run qa:test`, not under root `pnpm test` | PR #15 body, "Decision: QA wiring". `tests/contracts/package.json` on #12 | Accept `qa:test` as the B1 pass signal now. B2 adds it to required CI as its own job (B2 plan §1). Amend spec §4 in B2's PR |
| Q9 | Split QA-1's HTTP tests (B3's dependency) out of #12 | **Done by the other session:** `34f8b15` moved them to PR #16 (`bp/ARC-001-B3-tests`, draft), and #15 merged it (`7160fe2`). Root `pnpm test` now passes on #15 (re-run) | Confirm the merge order **#14 → #12 (pipeline tests only) → #15 (merges #12's round 3, no rebase) → B2 → B3-tests + B3**. The PRs must disclose the move as a move, not a removal |
| Q10 | AC-37's restricted-import rule lives in the root `eslint.config.mjs`. `CLAUDE.md` §3 gives no agent the root configuration, `scripts/` or `.github/ownership.yaml` | PR #15 body (AC-37 "owner to assign"). B2 recon §3. Spec §2.14 | Add the spec §2.14 ownership rows to `CLAUDE.md` §3 (bp-devops owns root config, `scripts/` and `.github/`). Without them, B2's AC-62 check fails on its own PR |
| Q11 | Exact Node 24 patch for `.nvmrc` (today the floating `24`) | `.nvmrc` on `main`. Spec §2.13 example 24.18.0. Local and PR #14 runs used v24.18.0 | Pin `24.18.0`, the version every recorded run used |
| Q12 | Should the Docker fresh-checkout tests (AC-44–46) be required on PRs, or run nightly? | B2 recon §5 | Nightly plus a required run on PRs that touch `packages/contracts/**` or the lockfile |
| Q13 | Branch protection on `main` (applied by a human) | B2 recon §6 | Apply after B2 lands, with the B2 job names. List in `plans/ARC-001-B2-READINESS.md` |
