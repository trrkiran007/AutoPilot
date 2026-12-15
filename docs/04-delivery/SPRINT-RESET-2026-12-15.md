# Sprint reset, 2026-12-15: ARC-001 hardening, then the first product journey

**Status:** Proposed plan. **Dates are provisional until G-CAL.** It reconciles the ramp package's
`SPRINT-RESET-2026-12-15.md` (kept verbatim in `ai-team-ramp-input/`) with the repository as checked on 2026-12-15.
The operating rules are in `AI-TEAM-OPERATING-MODEL.md`, and the decisions needed are in
`OWNER-DECISION-QUEUE-2026-12-15.md`.

## 1. Verified state (2026-12-15)

> **Update, later on 2026-12-15 (after the first draft of this file):** the other session pushed QA round 3
> (`bp/ARC-001-qa` → `34f8b15`), opened **PR #16** (`bp/ARC-001-B3-tests`, draft, `2e0c3bc`) with the HTTP tests, and
> moved PR #15 to **`7160fe2`**. That head applies the owner's L-1/L-2 approval (recorded in `DECISIONS.md` rows B1-L1
> and B1-L2 on that branch) and E-2 option (a), and merges QA round 3. The re-run at `7160fe2` is §1.1. The tables
> below it are the state as first found.

### 1.0c Update, 2026-12-16 (`main` = `ee36bc2`)

The owner ruled on the ownership rows by merging PR #23 (merge commit `ee36bc2`, head `981dfea`), after holding it once
for three corrections: test files to bp-qa, history docs back to delivery-lead read-only, and AC-62 extended to every
row in both directions. The kickoff session's reference table had caused the first two; recorded here as a lesson:
a recommendation table sent between sessions must be checked against the owner's earlier rulings before it is sent.
#23's PR body summary table still shows the superseded owner assignment for `00-inputs` and `02-report`; the merged
`CLAUDE.md` is authoritative. Next: B2 (#19) merges `main`, gets one full green run and a second review; then B3 (#20).

### 1.0b Update, later on 2026-12-15 (`main` = `50e7896`)

PR #16 (B3's test-first HTTP tests) merged with a merge commit (`50e7896`, parents `8c68b31` and `033b7e8`); `main`
CI succeeded. The other session leads B1 to B4: B2 is draft PR #19 (`bp/ARC-001-B2-ci-toolchain`, `f34592f`) and B3
implementation was dispatched to `bp-backend` (no branch pushed at the time of checking). This session dispatches no
writer to either. B4 (the web API client) follows, then the first product journey. Writers in flight: B2, B3, and this
docs PR, within the cap of 3–4.

Watch: B2 moves the QA suite into the root `pnpm test` and B3 must fold the HTTP tests in too, so both may touch
`package.json` or test configuration. Merge B2 first and have B3 merge `main` before review. B2 has a commit whose
message is just `x` (`ae276e7`); the squash or PR description should say what it did.

### 1.0 Update after the merges of 2026-12-15 (`main` = `8c68b31`)

Merged: **#14** (`5cb67da`, spec corrections, the owner's AC-6 amendment and timing ruling), **#15** (squash, `c4ab7c7`,
B1 at final head `7c8d451`, with QA's suite; PR #12 closed) and **#18** (`8c68b31`, spec §2.14 ownership rows and the
four contract commands in `CLAUDE.md`). All four items still open at `4cfb7da` (§1.1a) were closed before merge:
E-2 option (a) is `DECISIONS.md` B1-E2a; fingerprints follow `$ref`s transitively and include an operation's implicit
inputs (B1-REF); the L-1/L-2 conformance obligations have backlog IDs in `BACKLOG.md`; AC-6 was amended by the owner.

Delivery lead's re-run on `8c68b31`: install, lint, typecheck, `pnpm test`, build, and `contracts:lint`, `check`,
`generate`, `drift` all exit 0, tree clean. `qa:test`: **13 failed, 226 passed (239)**, every failure owed by B2
(AC-37 ×2, AC-38, AC-51, AC-58 static, control and 5 mutations, AC-62, `.nvmrc` exact version). CI on #16 and #17
passes. **B2 is the next story.**

### 1.1 Independent re-run of PR #15 at `7160fe24d9c740f4a86d98f5940e292f1546ac8e`

The same clean worktree and toolchain, by the delivery lead, 2026-12-15:

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | — |
| `pnpm test` | 0 | the HTTP tests moved to #16 |
| `contracts:lint`, `contracts:check`, `contracts:generate`, `contracts:drift` | 0, 0, 0, 0 | `git status --porcelain` clean after generate |
| `pnpm --filter @brandpilot/contract-tests run qa:test` | **1** | **17 failed, 200 passed (217)** |

The 17 remaining failures, by owner:

| Owner | Tests |
|---|---|
| B2 (bp-devops) | AC-38; AC-51; AC-58 static, control and 5 mutations; `.nvmrc` exact version; AC-62; AC-37 ×2 (root eslint, Q10) |
| Delivery lead | AC-47 (`CLAUDE.md` §6 lists the four commands; the PR proposes the lines) |
| **B1, for review** | **AC-6** (a description-only change must alter only description-bearing files and the manifest hash), **AC-61 (mut)** (an `oauthCallback` change without re-confirming E-1 must fail), **AC-59** (the three §2.12 proofs exist) |

GitHub CI at the new heads, at the time of checking:
- #15 `7160fe2`: `verify` pass, `secret scan` pass, `database suite` pending;
- #12 `34f8b15`: all three checks pass;
- #16 `2e0c3bc`: `verify` **fail**, which is expected for B3 tests written first.

### 1.1a Re-run of PR #15 at `4cfb7da` (round 5), 2026-12-15

#15 gained `da43bb2` (AC-59 comment), `1aedb73` (merges QA round 4, `4f05512`: AC-61 option (a)), `1e0a17e` (round 4:
anchored response-header classifier, `default`/`const`/`enum`/`x-*` kept in fingerprints, Appendix C config check,
AC-69 added to the spec) and `4cfb7da` (round 5: the L-1/L-2 gate fails closed on `$ref`s and unsupported structures).

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile`, `pnpm test` | 0, 0 | — |
| `contracts:lint`, `contracts:check`, `contracts:generate`, `contracts:drift` | 0, 0, 0, 0 | tree clean after generate |
| `pnpm --filter @brandpilot/contract-tests run qa:test` | **1** | **15 failed, 205 passed (220)**, matching the PR body |

Failures: B2 13 (AC-37 ×2, AC-38, AC-51, AC-58 static, control and 5 mutations, `.nvmrc`, AC-62); delivery lead 1
(AC-47); spec mismatch 1 (AC-6: spec §2.6 puts the contract sha256 in every banner, so a description edit changes
every file's first line). AC-59 and AC-61 now pass. GitHub CI on #12, #14, #15 and #17: all checks pass; #16 `verify`
fails, as expected.

Of the T4 findings: **fixed** the unanchored classifier and the stale PR body (B1's own test changes are now
listed). **Still open:** (1) the E-2 option (a) ruling is in the PR body and a `lint-exceptions.yaml` comment, not in
`DECISIONS.md`, and spec §2.3.4/AC-61 is unchanged; (2) review-trigger fingerprints keep `$ref`s as strings, so a change
to a referenced component (for example `CorrelationId` under `getHealth`) does not fire E-1, E-2 or E-3; (3) the
response-conformance, SSE and webhook tests the L-1/L-2 ruling requires are not tracked as backlog items; (4) AC-6
needs a spec or test correction. QA's 200 ms change is disclosed on #12 as "adjusted" (median of 9 after a warm-up,
plus a handler-never-ran assertion); whether that counts as weakened is the owner's call.

### 1.2 State as first found

`main` = `origin/main` = `f9defd2a408964bc33f1223ee23bd828b73acbd7` (PR #11 merge).

| PR | Branch | Head | State | CI at head |
|---|---|---|---|---|
| #15 | `bp/ARC-001-B1-r2` | `49928f4` | Open, ready, **supersedes #13** | `verify` **fail** (root `pnpm test`: 8 failed B3 HTTP tests in `apps/api`); `database suite` pass; `secret scan` pass |
| #14 | `bp/ARC-001-spec-corrections` | `9ff5651` | Open, ready, docs only (F2–F4 and V1–V5 wording) | `verify` pass; `secret scan` pass; `database suite` pending at check time |
| #13 | `bp/ARC-001-B1` | `d936d7d` | **Closed 2026-12-15 by the owner, superseded by #15.** Branch kept | Was green |
| #12 | `bp/ARC-001-qa` | `1c96c6d` on GitHub | Open draft | `verify` **fail** (the same B3 HTTP tests); others pass |

Merged history:
- #1 `b8c8b26`
- #2 `e1030a6`
- #3 BP-SCHEMA-B15 `7503e4e`
- #4 gates `484859f`
- #5 OPS-001a scaffold `4b6a9a7`
- #6 ARC-001 phase A `e567f92`
- #7 C0 `e94194b`
- #8 C1 `59fc319`
- #9 B0 round 2 `5621d4a`
- #10 C2 `33be618`
- #11 D-3 pack `f9defd2`

### Independent re-run of PR #15 at `49928f4`

A clean detached worktree, Node v24.18.0, pnpm 11.20.0, by the delivery lead on 2026-12-15:

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | — |
| `pnpm lint` | 0 | — |
| `pnpm typecheck` | 0 | — |
| `pnpm build` | 0 | — |
| `pnpm test` | **1** | api: 8 failed, 4 passed, 49 skipped (61); web 1/1; worker 1/1 |
| `pnpm audit --prod --audit-level high` | 0 | — |
| `pnpm --filter @brandpilot/contracts test` | 0 | 8 files, 103/103, no type errors |
| `contracts:check` | 0 | OK |
| `contracts:lint` | **1** | "FAILED (13 findings)": L-1 and L-2 pending (Q1) |
| `pnpm --filter @brandpilot/contract-tests run qa:test` | **1** | 32 failed, 166 passed, 18 skipped (216), no type errors |

These match the PR #15 body's figures exactly.

### Discrepancies with the ramp package and the 15-Dec handoff

| # | Package or handoff says | Actually | Evidence |
|---|---|---|---|
| 1 | PR #13 is the open B1 PR at `7d15ab8` | #13 was closed by the owner as superseded. B1 continues in **#15** at `49928f4`, rebuilt on QA's head for AC-63 | #13 closing comment, 2026-12-15T05:57Z; #15 body |
| 2 | PR #12 head `a8a8fe1` | GitHub head is `1c96c6d` (QA round 2). Another session holds **unpushed** commits `c11cfb3`, `96f4cda` and `34f8b15` (QA round 3) | `git log 1c96c6d..34f8b15`; the other session's worktree `…/985362246484/scratchpad/wt-qa1` |
| 3 | Stream A must fix AC-43, AC-42, AC-64(5), AC-14/15/17, AC-52 and the Redocly rules | Done or diagnosed in #15: AC-42 (`80662e1`), AC-43 (`80662e1`, `49928f4`), AC-10, AC-14/17 typing, F1 (`1b85a01`). AC-64(5) and AC-52 were diagnosed as QA-harness issues and routed to QA | #15 body, "Root cause and fix" |
| 4 | QA must make `recheck` and `openapi-typescript` self-contained | Done in QA round 2 (`aa662a2`: workspace member, exact pins, one lockfile; clean-clone proof) | #12 body, "Round 2" |
| 5 | QA must split the B1 tests from the B3 HTTP tests | In progress, unpushed: `34f8b15` moves the HTTP tests to `bp/ARC-001-B3-tests` | the other session's worktree |
| 6 | PR #14 not mentioned | PR #14 carries the spec corrections for F2–F4 and the V1–V5 wording | #14 body |
| 7 | Ramp input folder `docs/04-delivery/ai-team-ramp-input/` | Arrived as the untracked `docs/04-delivery/brandpilot-ai-team-ramp/`. This PR records it verbatim at the named path | `git status` on `main` |
| 8 | Owner rulings F1–F4 | Quoted only in PR bodies, not in `docs/DECISIONS.md` | `grep` of `DECISIONS.md` at `f9defd2` |
| 9 | `STATUS.md` Sprint 0 table | Stale: shows the scaffold and pipeline as "Ready" after they merged or progressed | This PR corrects it |

**Consequence:** a second live Claude Code session ("AutoPilot discovery and requirements") is actively running
Streams A and B on these branches. B1-r2 also has uncommitted edits in that session's worktree, to
`lint-exceptions.yaml`, `DECISIONS.md`, `packages/contracts/README.md` and `scripts/lib/unsupported.ts`. This session
therefore **did not dispatch any writer** to #12, #14 or #15 (`AI-TEAM-OPERATING-MODEL.md` §3.1).

## 2. Task and dependency board (current at 2026-12-16, `main` = `ee36bc2`)

| ID | Work | Owner | Mode | Branch / PR | State | Depends on |
|---|---|---|---|---|---|---|
| T0 | Operating model, status and README reconciliation | delivery lead | writer (docs only) | `bp/DEL-001-ai-team-operating-model` | HumanReview (this PR) | — |
| T1 | Spec corrections F2–F4, V1–V5 wording | bp-architect (other session) | writer | #14 | **Done**, merged `5cb67da` | — |
| T2 | QA-1 rounds 3–5 | bp-qa (other session) | writer | via #15; #12 closed | **Done** (in `c4ab7c7`) | — |
| T3 | B1 | bp-architect (other session) | writer | #15 | **Done**, squash-merged `c4ab7c7` | — |
| T4 | Independent review of #15 at `7160fe2` | bp-reviewer + bp-security | **read-only** | #15 | **Done 2026-12-15: reviewer "request changes", security "no blocking issues"**. The findings went to the owner for routing to #15's author. Re-checked at `4cfb7da`: see §1.1a | — |
| T5 | B2 readiness | bp-devops | **read-only** | `plans/ARC-001-B2-READINESS.md` | **Done** (plan) | — |
| T6 | B2 implementation | bp-devops (other session) | writer | draft PR #19 | Building: mirrors the #23 rows; AC-62 extended by bp-qa; needs `main` merged in, one full green run on its final head, and a second review | #23 merged (done) |
| T7 | B3 API runtime contract boundary | bp-backend (other session); tests merged in #16 | writer | draft PR #20 at `c4be089`, CI green | Building: bp-security findings answered; final code review after B2 | B2 merged, then `main` merged into #20 |
| T8 | B4: web API client (last ARC-001 piece) | bp-frontend-platform; bp-qa tests first | writer | not started | Prepared on paper only | B3 merged |
| T9 | Ownership rows for `CLAUDE.md` §3 | delivery lead (other session); owner ruling | writer (docs) | #23 | **Done**, merged `ee36bc2` (merge commit) | — |
| T10 | Record the #23 ruling in `DECISIONS.md` | delivery lead (other session) | writer (docs) | #24 | HumanReview | — |
| T11 | First product journey (I-3) | see §4 | writers ≤ 3–4 | new | Proposal to the owner first; no code | B2, B3, B4 merged |

**Merge order, current:** #19 (B2) → #20 (B3, after merging `main`) → B4. #17 and #24 are docs only and do not block
it. (History: #16 and #23 merged with merge commits; #14 and #15 were squash-merged; #12 and #13 were closed.)

**Writer count today:** 0 from this session (docs only). The other session leads B2 and B3: 2 implementers, within
D-019's 3–4.

## 3. Gates

| Gate | Exit evidence |
|---|---|
| B1 | `contracts:lint`, `generate`, `check` and `drift` exit 0 on the committed contract, after the Q1 ruling. `qa:test` has only the documented B2- or B3-dependent failures, each named. `bp-reviewer` and `bp-security` clear. Human line-by-line review |
| QA-1 | Clean-clone install and run, with results at a stated SHA. Provenance kept (blind commits `4e9ef70`, `b01a7be` first). The move of the HTTP tests disclosed as a move, with no weakened assertion |
| B2 | Each gate shown red by a planted violation in a throwaway checkout. `main` green. Branch protection applied by a human |
| B3 | Real NestJS boundary; the HTTP suite passes against it, not against a stand-in. D-6 conditions (AC-26, AC-56, AC-57) reviewed. Security review |

## 4. Next increments (provisional until G-CAL)

| Increment | Goal | Writers (≤ 3–4) | Entry condition |
|---|---|---|---|
| I-1 | Close B1 and QA-1 | other session (architect, QA); reviewers read-only | **Done** 2026-12-15 (#14, #15, #16 merged; Q1–Q7, Q9, Q10 settled) |
| I-2 | B2 CI/toolchain, then B3 runtime boundary, then B4 web client | bp-devops (B2), bp-backend (B3), bp-frontend-platform (B4), bp-qa | Entry met (I-1 done, #23 merged). Open inside #19: Q8, Q11, Q12 (merging #19 decides them); after B2: Q13 branch protection |
| I-3 | First customer journey: sign in → one workspace → brand profile → campaign brief → AI draft (Instagram/Facebook) → edit → submit for human approval | bp-backend, bp-ai-engineer, bp-frontend-platform or -content (by slice), bp-qa; bp-ux specifies first | B1–B4 merged; journey proposal approved by the owner; API contract slices agreed; no overlapping paths |

I-3 is "done" only when a SYNTHETIC user can complete the journey end to end through the governed model gateway,
with audit and usage records, all five screen states, and tenant isolation, quota, pause and approval enforced. No
Meta publishing in I-3. The publish-kit path and connector publishing stay behind their later gates. Autonomy,
inbox, video and WhatsApp stay out of Governed v1.

## 5. Capacity

- Human review is 0.5 FTE (D-020). Throttle at more than 5 PRs awaiting review (operating model §8). On 2026-12-16,
  4 PRs are open: #17 (this PR) and #24 awaiting the owner, and drafts #19 (B2) and #20 (B3) still in agent review.
  Below the throttle.
- More agents do not raise review throughput. G-CAL records the metrics in operating model §9.
