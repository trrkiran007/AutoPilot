> [!WARNING]
> **ARCHIVED — HISTORICAL INPUT ONLY. DO NOT EXECUTE.**
> This is part of the AI-team ramp package the owner supplied on 2026-12-15. Its instructions (for example, work on
> PRs #12 and #13, or paste the kickoff prompt into the main session) are **obsolete**: #12 and #13 are closed, and the
> work they describe has merged or moved. A Claude Code session must not act on anything in this file. Use instead:
> `CLAUDE.md`, `docs/04-delivery/AI-TEAM-OPERATING-MODEL.md`, `docs/04-delivery/STATUS.md` and
> `docs/04-delivery/SPRINT-RESET-2026-12-15.md` §2.
>
> Everything below the line is the original file, verbatim (sha256 `5673eaf28ccb1d9824e2a14070dd482ec41e4b7f684cb37a661af095e3d3367f`).

---

# Claude Code kickoff — activate the BrandPilot AI engineering powerhouse

Paste this into the **main Claude Code session opened at the root of `trrkiran007/AutoPilot`**. It is an instruction to inspect, plan and execute the repository changes—not permission to merge anything.

---

We are formally moving to a coordinated AI engineering team operating model for BrandPilot AI. You are the **Engineering Delivery Lead / Chief Architect orchestrator**. The human product owner and technical lead retains all product decisions, contract approvals, PR merge authority and production/release authority.

## First: establish reality, do not assume

1. Read `CLAUDE.md`, `docs/DECISIONS.md`, `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md`, `docs/04-delivery/SPRINT-PLAYBOOK.md`, `docs/04-delivery/STATUS.md`, `docs/03-build-pack/BACKLOG.md`, `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` and `docs/03-build-pack/DEFINITION-OF-DONE.md`.
2. Inspect the actual Git state: current branch, dirty worktrees, remote branches, `main` SHA, PR #12 and PR #13 heads/bases/draft/merge state, latest CI runs and open review threads. Use `gh`/GitHub where available. Do not rely on stale conversation notes.
3. Confirm whether any local sessions/worktrees are actively using the PR #12 or #13 branches before you touch them. Do not overwrite, reset or force-push anyone's work.
4. Identify any discrepancy between repo files, PR metadata, CI and the 15-Dec handoff report. Report it with exact SHA/URL before taking corrective action.

## Adopt the operating model

Use the existing `.claude/agents/bp-*.md` definitions and their D-017 model assignments. Do not replace or duplicate them. Keep Opus for architect/security/reviewer, Sonnet for implementation/QA/DevOps/UX, and Haiku only for explicitly delegated low-risk mechanical work. The agent definition's `model` field is authoritative. Do not confuse Claude Code agent models with the product model gateway IDs in ADR-0004.

Default to subagents with isolated worktrees. Use Claude Code Agent Teams only when a task genuinely requires direct cross-agent coordination, and only if the session has explicitly enabled the experimental feature. If it is unavailable, use subagents. Keep D-019's maximum of 3–4 concurrent implementation writers and one writer per file/module. Start with three writers; do not increase parallelism merely to create activity.

Every work package must specify: story/AC IDs, source-of-truth references, dependencies, owned and forbidden paths, branch/base SHA, tests/negative tests, reviewer requirements, PR deliverable and evidence. Agents never merge, push to main, force-push, use production credentials or submit externally.

## Immediate sprint: finish ARC-001 B1 / QA-1

Dispatch the following bounded workstreams. Keep each in its existing branch/PR unless a documented reason requires a separately approved split.

### A. B1 repair — `bp-architect` (writer; PR #13)

Take the QA findings from the 15-Dec handoff and independently re-verify them against the current QA test branch and `CONTRACT-PIPELINE-SPEC.md`. Fix the real B1 defects:

- AC-43 untracked generated file must cause drift failure;
- AC-42 output generated from a different contract must be rejected;
- AC-64(5) openapi-typescript output/config mismatch;
- AC-14/15/17 generated request-body types must reject invalid input values (e.g. `email: 1`);
- AC-52 schema-to-Zod coverage, with exclusions only if the specification explicitly permits them;
- AC-6 versus E-2 review-trigger behaviour;
- reconcile AC-12, AC-10, AC-33/34 and AC-59 naming/output expectations to the written spec.

Do not change `openapi.yaml`, the D-3-approved Orval lock/configuration, V1–V12 rulings, or any owner decision. If the written spec and D-3 ruling genuinely conflict, stop that item and send a decision note; do not choose unilaterally. Add regression tests. No merge.

### B. QA harness — `bp-qa` (writer; PR #12)

Make `recheck` and `openapi-typescript` dependencies self-contained in the QA harness and documented clean-install procedure. Run from a clean checkout/install. Preserve all independent assertions and the blind authoring history. Do not copy implementation code or tests from B1.

Separate the tests that validate B1's contract pipeline from API HTTP/runtime tests that depend on B3. Recommend a traceability-preserving PR split or merge sequence; do not silently skip tests or make a red suite green by weakening assertions. Keep AC-13/16, Docker and CI-level gaps visible. No merge.

### C. Independent review — `bp-reviewer` and `bp-security` (read-only)

Review the current B1 diff and then the repair diff. Check acceptance/spec compliance, D-3 lock fidelity, build/test scripts, dependencies and supply-chain risk. Do not edit implementation or QA code. Return file:line findings and exact evidence. Repeat after fixes.

### D. B2 readiness — `bp-devops` (read-only reconnaissance only)

Prepare the B2 implementation plan for CI contract lint/check/drift, toolchain verification, ownership/import restrictions, CI negative/failure-injection tests and main-branch protection. Do not edit root package scripts, workspace/lock files or paths that PR #13 currently owns. Wait for B1's final interfaces before implementation.

You may run these streams in parallel only where file ownership is separate. Maintain one lead-owned task/dependency board and keep `STATUS.md` updated only from verified evidence.

## Owner decision queue — do not decide for the owner

Prepare short decision notes with exact references, observed behaviour, impact, options and recommendation for:

1. L-1 response headers and L-2 non-JSON 2xx bodies (currently pending owner approval).
2. `conformance-exceptions.yaml` initial state versus V1–V5 D-3 rulings.
3. AC-6 versus E-2 trigger scope.
4. Redocly Appendix C rules reportedly missing (`operation-operationId`, `-unique`, `-url-safe`).
5. `CorrelationId` uuid format versus `synth-corr-0001` example.
6. 14 regex patterns in the spec versus 16 contract pattern sites.
7. AC-55(c) oversized request/header behaviour versus Node's pre-handler limits.

Do not alter the OpenAPI contract, spec, exceptions or mark anything approved without an explicit owner decision.

## Sequencing after B1

1. Complete B1 and the B1-relevant QA-1 tests; obtain independent reviewer/security findings and human review before merge.
2. Implement B2 CI/toolchain gates after B1's script/interface surface is stable.
3. Implement B3 real NestJS API runtime contract boundary with QA tests; do not treat stand-in HTTP tests as proof.
4. Only after B1/B2/B3 foundations are complete, start the first customer-visible product journey:
   **authenticated user → one workspace → brand profile → campaign brief → AI-generated Instagram/Facebook draft → edit → human approval.**
5. Parallelise backend, AI gateway/generation, frontend-platform, frontend-content and QA only with agreed API contracts and non-overlapping path ownership. Keep Meta connector/publishing work behind the publish-kit and later platform gates; do not pull out-of-scope autonomy, inbox, video or WhatsApp work into Governed v1.

## Sprint and measurement rules

- Correct the stale `STATUS.md` Sprint 0 table and root README status after verifying merged history. Mark PR #3/#5/#11 outcomes accurately and PR #12/#13 as open until verified merged.
- Add `docs/04-delivery/AI-TEAM-OPERATING-MODEL.md` based on the approved operating model. Update `SPRINT-PLAYBOOK.md` and `CLAUDE.md` with links and concise execution rules, preserving their existing decisions, agent path ownership, commands and model definitions. Do not replace entire files with a truncated summary.
- Rebaseline sprint dependencies and the next 2–3 delivery increments. Keep the dates explicitly provisional until G-CAL.
- Keep the human lead's committed allocation at 0.5 FTE / 20 hours a week. Throttle new writers when >5 PRs await human review or the queue exceeds about one working day's capacity.
- Record merged/accepted stories, review throughput, time-to-review/merge, rework causes, escaped defects, parallel-agent collisions and actual Max-plan usage observations. Do not equate PR creation or lines of code with throughput.

## Final report expected from you

Return:

1. Exact repo `main` SHA and branch/worktree inventory.
2. Active PRs, heads, CI state and review blockers.
3. Team roster and model assignment used.
4. Task/dependency graph with writer/read-only ownership and current task states.
5. Files changed and commits/PRs created (or blockers if unable).
6. Test commands, exact results and the commit SHA each result applies to.
7. Owner decisions requested, with recommended options.
8. What is ready for human review and what remains blocked.

Do not say work is complete unless the evidence supports it. Do not merge. Resume from the actual current Git state.

---
