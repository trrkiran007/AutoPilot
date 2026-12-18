# Delivery status

The delivery lead (the main Claude Code session) keeps this file current. It shows one sprint at
a time and records every story's state. States are defined under "Current state".

## Current state (verified 2026-12-18, `main` = `5bc920b`)

ARC-001 B1 to B4 are merged (history below). The owner merged the I-3 plan, register and weekly report on 2026-12-17
(PRs #29–#31) and the I3-D11 bookkeeping (PR #32). **Wave 0 has merged:** OPS-DBSKIP (#34), BE-004 with its QA part
(#38 and #35), C-I3p with its QA part (#39 and #37), UX-I3 (#36) and the dispatch record (#33), all on 2026-12-18.
`main`'s post-merge run on `5bc920b` passed all seven checks. Branch protection is active with the six Q13 checks.
The repository is **public for the time being**, by the owner's choice; D-012 records it as private. The owner adopted
eleven Wave 0 follow-on rulings on 2026-12-18 (I3-W0-1 to I3-W0-11). They are recorded in PR #40, which is awaiting
the owner's merge.

**Orchestration (I3-D11).** Exactly one delivery-lead session plans and dispatches I-3 and keeps this file: the main
Claude Code session that wrote the plan. No other lead session plans or dispatches I-3 work. Up to three
implementation writers run at once in their own worktrees, with `bp-qa` and read-only reviewers beside them; a fourth
only under plan §5.2's conditions. Agents never merge, deploy or make owner decisions; the owner merges.

**States:** Ready → TestsFirst (QA part written, reviewed and frozen; `SPRINT-PLAYBOOK.md` §2.1) → Building →
AgentReview → HumanReview → **Locally complete (staging pending)** → Done, or Blocked. Under I3-D5, "Locally complete
(staging pending)" means merged with the required CI checks and the Docker-backed local integration and acceptance
tests passing. It is **not** Done: D7 (staging deployment and demonstration) is outstanding until OPS-002a provides
staging and the staging checks actually pass.

## I-3 first product journey

Plan: `plans/I-3-FIRST-JOURNEY-PROPOSAL.md`. Stories, sizes, dependencies, milestones and traceability:
`docs/03-build-pack/BACKLOG.md`, "I-3 first product journey". Rulings: `docs/DECISIONS.md`, "I-3 first journey: owner
decision register".

| Milestone | Stories | Estimated size (ideal days) | State | Owner decisions still pending for it |
|---|---:|---:|---|---|
| Shared foundations | 3 | 10 | In progress (BE-004 locally complete) | — |
| M1: governed loop, no AI generation | 21 | 68 | In progress (C-I3p, UX-I3 merged) | I3-D2 (W1); I3-D3, I3-D4, I3-D17 (W2) |
| M2: AI drafts, quota, pause | 13 | 42 | Not started | I3-D6, I3-D15 (W1); I3-D7, I3-D16 (W2); I3-D8, I3-D10, I3-D13 (W3) |
| M3: URL knowledge, extraction (I-3 complete) | 7 | 26 | Not started | I3-D12b, I3-D13 (W3) |

Sizes are estimates, recalibrated at G-CAL (I3-D1). An M1 or M2 demonstration is not completion of I-3.

### Wave 0 readiness (checked 2026-12-17)

Wave 0 lanes (plan §5.2): backend BE-004 (with QA-002a's first part) → BE-007; design UX-I3; contract C-I3p → S-I3n.
Each story's QA part is written and frozen before its implementer starts (§2.1).

| Check (plan §10.1) | BE-004 | BE-007 | UX-I3 | C-I3p | S-I3n |
|---|---|---|---|---|---|
| DR1 plan approved; story's decisions decided on `main` | Met (I3-D1, I3-D5, I3-D14) | Met | Met | Met (I3-D12a, I3-D18) | Met (I3-D9) |
| DR2 branch protection active | Met | Met | Met | Met | Met |
| DR3 backlog ID, seat, size, acceptance, §4.5 row | When this PR merges | When this PR merges | When this PR merges | When this PR merges | When this PR merges |
| DR4 dependencies merged | Met (B3) | Waits for BE-004 to merge | Met | Met | Met when C-I3p merges (it follows C-I3p in the contract lane) |
| DR5 QA part frozen and reviewed | Not yet (Q-I3-1 and QA-002a part) | Not yet | No QA part (design files) | Not yet (Q-I3-3 contract tests) | No QA part (spec text); reviewed by `bp-reviewer` |
| DR6 one writer, own worktree, no other session on the branch | At dispatch | At dispatch | At dispatch | At dispatch | At dispatch |
| DR7 fewer than 5 PRs awaiting review; at most 3 writers | Checked at each dispatch against the open-PR count (see the dispatch record) | — | — | — | — |
| DR9 `main` green on the six required checks | Met: post-merge run 49964897897 on `8650e19` succeeded; rechecked at dispatch | Met | Met | Met | Met |

### Wave 0 dispatch record

**2026-12-17**, after the owner merged PR #32 (`b09fa6c`) and said "go ahead with Wave 0". At dispatch: open PRs 0
(below 5); `main`'s last completed run green (`8650e19`), the post-merge run on `b09fa6c` in progress; one
orchestrating session (this one); no other branch or worktree for these stories.

| Story | Agent (model, D-017) | Branch and worktree | State | Writer slot |
|---|---|---|---|---|
| BE-004 QA part (Q-I3-1, with QA-002a's first part) | `bp-qa` (Sonnet) | `bp/BE-004-qa`, `AutoPilot-wt-be004qa` | TestsFirst. Phase 1 first: bp-qa proposes the test seam (how a request carries the caller's tenant before sign-in, BE-002a, exists) and how the DB-backed tests run inside the required checks, for the delivery lead's go-ahead before the suite is written | QA, not counted |
| C-I3p QA part (Q-I3-3 contract tests) | `bp-qa` (Sonnet) | `bp/C-I3p-qa`, `AutoPilot-wt-ci3pqa` | TestsFirst | QA, not counted |
| UX-I3 | `bp-ux` (Sonnet) | `bp/UX-I3-journey-screens`, `AutoPilot-wt-uxi3` | Building (design files; the delivery lead commits for bp-ux, which has no shell) | Slot 2 |
| OPS-DBSKIP **NEW** (S): `scripts/fresh-checkout.sh` passes `BP_DB_TESTS=skip` into its Docker-less container | `bp-devops` (Sonnet) | `bp/OPS-DBSKIP-fresh-checkout`, `AutoPilot-wt-opsdbskip` | Building. Must merge before BE-004's joint PR | Slot 1 (short) |
| BE-004 | `bp-backend` | — | Waits for DR5 (its QA part frozen and reviewed) and OPS-DBSKIP | Slot 1 when dispatched |
| C-I3p | `bp-architect` (Opus) | — | Waits for DR5 | Slot 3 when dispatched |

Active writers: 2 of 3 (UX-I3, OPS-DBSKIP). BE-004 and C-I3p start from their QA freeze SHAs after `bp-reviewer` has reviewed those
parts, and only if `main` is green then (DR9).

**Risk found at dispatch.** BE-004's tests need a running Postgres inside a required check, and the plan put that
harness in QA-001a, which BE-004 does not depend on. bp-qa's phase 1 says whether it fits in QA's own paths (a Vitest
setup that starts the pinned Postgres image) or needs a `bp-devops` change; if the latter, it becomes a small
prerequisite story before BE-004 merges.

**Resolved the same day (delivery lead, from bp-qa's phase 1).**
- **CI path:** the DB-backed API tests run as a separate Vitest project `db` in `apps/api` (QA's paths). It starts the
  digest-pinned Postgres image through Docker inside the required `lint, typecheck, test, build, audit` job, with no
  workflow change; `db/tests` and its count of 119 are untouched. The project fails if Docker is missing unless
  `BP_DB_TESTS=skip` is set, and only the `fresh checkout` container (no Docker) sets it: story **OPS-DBSKIP** above.
- **Seam:** no test-only bypass. Tests seed SYNTHETIC sessions in `auth_sessions` and send the contract's `bp_session`
  cookie; `resolve_session` in the schema resolves it. Assumption for review: the stored hash is sha256 of the
  random token (BE-002a must create tokens the same way; `bp-security` reviews it).
- **BE-004 scope, clarified:** BE-004 also resolves the session cookie into the per-request tenant transaction and
  serves the read-only `getTenant`, `listWorkspaces` and `getWorkspace`, which no other I-3 story had. BE-002a keeps
  creating and revoking sessions. Size stays M; re-checked when the QA part is reviewed.

### Wave 0 results (2026-12-18)

| Story | PR (merge) | State | Notes |
|---|---|---|---|
| OPS-DBSKIP | #34 (`4d3bf67`) | Locally complete (staging pending) | `fresh checkout` skips the DB-backed API tests only inside its Docker-less container |
| BE-004 | #38 (`b365949`), QA part #35 | Locally complete (staging pending) | QA freeze `ea0c267`, after four freezes: the AC-4 route set, AC-48, and the security review's additions. 71 DB-backed tests. bp-reviewer and bp-security approved. The security review required a closed flag so that a request's database connection cannot be used after release |
| C-I3p | #39 (`7aa09bc`), QA part #37 | Locally complete (contract; no staging step) | QA freeze `d8e6b76`. `openapi.yaml` sha256 `fd56d4e8…b6a2`. D-4 structural review passed twice. New evidence in `evidence/i3-c-i3p/`. Field table and languages ruled by I3-W0-1 and I3-W0-2 |
| UX-I3 | #36 (`17490f2`) | Merged (design files) | T1 and T5 ruled by I3-W0-10 and I3-W0-11 |

The review follow-ups are backlog stories C-I3s, C-I3r, C-I3f, SEC-DB1, SEC-SES2, SEC-POOL and QA-I3o, in
`BACKLOG.md`, "Follow-ups from the Wave 0 reviews". **C-I3s must merge before BE-016-I3.**

**What Wave 0 taught us.** Each QA part was reviewed on its own, and none was run against a working implementation
before it was frozen. Older ARC-001 tests still assumed the scaffold-era repository, so freezes were renewed three
times for BE-004 and once for C-I3p. `SPRINT-PLAYBOOK.md` §2.1 step 1 now requires a full-suite run, and a run
against a throwaway stand-in implementation, before review.

### Wave 0 remainder: dispatch record (2026-12-18)

At dispatch: one open PR (#40, docs); `main` green (`5bc920b`); one orchestrating session.

| Story | Agent (model) | Branch and worktree | State | Writer slot |
|---|---|---|---|---|
| S-I3n (I3-D9 typed offline error; the AC-48 §3.8 amendment, I3-W0-8) | `bp-architect` (Opus) | `bp/S-I3n-spec-amendment`, `AutoPilot-wt-si3n` | Building (spec text; no QA part) | Slot 1 |
| BE-007 QA part | `bp-qa` (Sonnet) | `bp/BE-007-qa`, `AutoPilot-wt-be007qa` | TestsFirst, under the new full-suite and stand-in rule | QA, not counted |
| DEL-008 (this status update) | delivery lead | `bp/DEL-008-wave0-close`, `AutoPilot-wt-w0close` | AgentReview | Slot 2 (docs) |

BE-007's implementer (`bp-backend`) starts from the reviewed QA freeze. Wave 1 waits for the owner rulings its stories
need: I3-D2 (BE-002a, P-03a), and I3-D6 and I3-D15 (C-I3a, M-I3a). BE-002a also needs PR #40 merged (I3-W0-9).

### Sprint 0 authorisation (history)

The owner gave the business Go on 2026-12-14: Governed v1 (B-01 → D-018), delivery option D (B-04 → D-019) and the
human tech lead at 0.5 FTE, 20 hours a week (D-01 → D-020). Human review at 0.5 FTE is about 3–5 PRs a day and sets
the schedule; week numbers are re-forecast at G-CAL. B-02 still blocks the Meta business verification filing, not
scaffolding.

| Blocker | Decision | Owner |
|---|---|---|
| ~~Go on Governed v1 and delivery option D~~ **Decided** 2026-12-14 | B-01, B-04 → D-018, D-019 | — |
| ~~Human tech lead named, with time committed~~ **Decided:** founder and product owner, 0.5 FTE | D-01 → D-020 | — |
| Product name, before Meta verification is filed | B-02 | Product owner + counsel |
| ~~Private GitHub repo~~ **Done:** `trrkiran007/AutoPilot` (private). **2026-12-16:** public for the time being, by the owner's choice; to be made private again later | D-03 → D-012 | — |
| ~~Backend language~~ **Decided:** TypeScript / NestJS | B-12 → D-013 | — |
| ~~Runtime validation, test runner, job payloads~~ **Decided:** zod, Vitest, ID-only job payloads (does not unblock scaffolding) | B-13, B-14, B-15 → D-014, D-015, D-016 | — |
| ~~Agent model assignments~~ **Decided:** Opus for architect, security, reviewer; Sonnet for the rest | D-017 | — |

## Follow-up stories

| Story | Owner | Risk | Reviews | State | Scope |
|---|---|---|---|---|---|
| BP-SCHEMA-B15 | bp-architect | risk:high | `bp-security` and line-by-line human review | **Done: merged 2026-12-14 (PR #3, `7503e4e`); suite 119/119 re-run on `main`.** At review: `bp-security` (D-5, D-6 and D-7 met at `4c53b1a`) and `bp-reviewer` approve; suite 119/119. Accepted residuals: B15-F7 (superuser and database owner can remove the audit; migrator can add spurious records), N2 nonce exposure (B15-R9, worker-story requirement), F5 `WITH HOLD` cursors, F-4 dual logins forbidden. Open follow-ups: B15-F4L, B15-F5, B15-F6a to F6e, B15-F8, B15-F9 (self-check schemas), B15-F10 (item 13 tripwire), P-010 (`openapi.yaml`). Merges before any worker story | Closes every schema and API contract Gap from PR #2 (BP-B13-15), listed in `docs/DECISIONS.md` "Gaps raised by D-016": **G-B15-1** by-ID `SECURITY DEFINER` claim functions (`claim_publish_job`, `claim_job`, reconciler claim; Proposed design in `docs/DECISIONS.md`) and the `workflow_runs` decision; **G-B15-2** `escalation_events.reason_code` gains `tenant_mismatch`; **G-B15-3** `publish.video` capability key or drop `video`; **G-B15-4** `quarantined` state in `publish_jobs.state` and `PublishJobState` (operator-only exits); **G-B15-5** `scheduled_for` check in `lease_due_publish_jobs`; **G-B15-6** `search_path` ending in `pg_temp` on every `SECURITY DEFINER` function, enforced by the RLS self-check; **G-B15-7** lookup role `UPDATE` narrowed to the claim columns and `TEMP` revoked from app and worker; **G-B15-8** `openapi.yaml` pause description says 5 s, not 60; **G-B15-9** lease columns (`lease_owner`, `lease_until`, `next_attempt_at`, `scheduled_for`) on `jobs` for `claim_job`; **G-B15-10** `reconciliation_events` insert-only with restricted writers of `missing_on_platform`, and `publish_attempts.started_at` immutable; **G-B15-11** `publish_attempts.call_deadline_at` column; **G-B15-12** transition trigger blocking exits from `failed_terminal`/`quarantined` except the operator path and late `Published`, and `409` documented on `:resolve-unknown`; **G-B15-13** `openapi.yaml` `:cancel` accepts `unknown_needs_review` (operators and tenant admins) and `:retry`/`:resolve-unknown` describe the v1 human-gated retry; **G-B15-14** trigger that audits and alerts on any change to a `tenant_mismatch` job. New columns are needed (G-B15-9, G-B15-11). G-B15-10 does **not** activate automatic re-send: it is the precondition for the clean-reconcile re-send (connector-interface §5.8), and activating that is a separate owner decision and contract change. Automatic re-send stays off in v1. **Phase A** spec `docs/03-build-pack/SCHEMA-B15-SPEC.md`; **phase B** migrations in `db/migrations/` (0001 baseline, 0002 up/validate/down), `schema.sql` updated, decisions B15-D-1 to D-12 Decided 2026-12-14 (D-5 and D-7 conditions verified at `4c53b1a`), `openapi.yaml` changes in a separate contract PR (P-010). QA tests in `db/tests/`, merged into `bp/SCHEMA-B15`. Deferred items are tracked as follow-ups B15-F5, B15-F6a to F6e, B15-F2w and B15-F4L in `docs/DECISIONS.md`. |

## Sprint 0: set-up (verified 2026-12-15)

| Story | Agent | State | Evidence / depends on |
|---|---|---|---|
| OPS-001a monorepo scaffold, tooling, CI skeleton | bp-devops | **Done** | PR #5, merged 2026-12-14 (`4b6a9a7`) |
| BP-SCHEMA-B15 migrations from schema.sql, plus RLS self-check (DB suite in CI) | bp-architect, bp-qa | **Done** | PR #3, merged 2026-12-14 (`7503e4e`); the CI `database suite` job runs it |
| ARC-001 phase A spec, C0, C1, B0 round 2, C2, D-3 pack | bp-architect | **Done** | PRs #6, #7, #8, #9, #10, #11 merged 2026-12-14 to 2026-12-15; D-3 closed by the owner 2026-12-15 |
| ARC-001 spec corrections (F2–F4, V1–V5 wording, AC-6 amendment, timing ruling) | bp-architect | **Done** | PR #14, merged 2026-12-15 (`5cb67da`) |
| ARC-001-QA-1 independent contract tests | bp-qa | **Done** | Landed through PR #15's squash merge (`tests/contracts` on `main` is byte-identical to QA's `dcb14d3`); PR #12 closed 2026-12-15. HTTP tests are in PR #16 |
| ARC-001-B1 contract pipeline | bp-architect | **Done** | PR #15, squash-merged 2026-12-15 (`c4ab7c7`). E-2 option (a) and transitive `$ref` fingerprints recorded (`DECISIONS.md` B1-E2a, B1-REF); L-1/L-2 test obligations tracked in `BACKLOG.md`. Re-run on `8c68b31`: every gate exits 0; `qa:test` 13 failed, 226 passed (239), all 13 owed by B2 |
| CLAUDE.md §3 ownership rows (all tracked paths) | delivery lead, owner ruling | **Done** | PR #23 merged 2026-12-15 (`ee36bc2`); ruling recorded in `DECISIONS.md` by PR #24 (`4301ae6`). Test files and test configs to bp-qa; history docs to delivery-lead, read-only (not enforced by a checker); agent definitions, `CLAUDE.md`, `README.md`, `DECISIONS.md` to the owner |
| ARC-001-B2 CI and toolchain gates | bp-devops | **Done** | PR #19 merged 2026-12-15 (`8d21d5b`, merge commit). CI now has `toolchain`, `contracts`, `ownership`, `verify`, `database suite`, `secret scan`, `fresh checkout`; root `pnpm test` runs QA's suite; `.nvmrc` = `24.18.0`. Branch protection still to be applied by a human (Q13) |
| ARC-001-B3 API runtime contract boundary | bp-backend | **Done** | PR #20 merged 2026-12-16 (`4c467f0`). Counter ruling A-13a–c and Q13 recorded by PR #26 (`e7a9317`); boundary faults have their own counter `contract_boundary_faults_total`. AC-49 now checks real imports and `dependencies`, with planted-file negatives |
| ARC-001-B4 web API client | bp-frontend-platform; bp-qa tests first | **Done** | QA tests PR #27 (blind), implementation PR #28 merged 2026-12-16 (`4da624b`) |
| Isolation suite skeleton (tests first) | bp-qa | Not started | The `db/tests` RLS cases exist (PR #3); the API-level suite waits for B3 |
| Delivery operating model (docs) | delivery lead | **Done** | PR #17 merged (`95a62a0`) |
| Meta business verification, app, test accounts | **Human** | Not started | B-02 |

## G-CAL measurements (filled in at the end of week 2)

| Metric | Value |
|---|---|
| PRs merged per human-review hour | — |
| Rework rate | — |
| Escaped defects | — |
| Cost per merged story | — |
| Stories merged and accepted | — |
| Median time from PR ready to human review / to merge | — |
| PRs needing more than one revision round, and rework causes | — |
| Parallel-agent or parallel-session collisions | 1 observed 2026-12-15 (two lead sessions targeting the B1/QA branches; caught before any write) |
| Claude usage and rate-limit observations | — |
