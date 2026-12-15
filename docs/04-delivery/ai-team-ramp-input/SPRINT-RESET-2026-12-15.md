> [!WARNING]
> **ARCHIVED — HISTORICAL INPUT ONLY. DO NOT EXECUTE.**
> This is part of the AI-team ramp package the owner supplied on 2026-12-15. Its instructions (for example, work on
> PRs #12 and #13, or paste the kickoff prompt into the main session) are **obsolete**: #12 and #13 are closed, and the
> work they describe has merged or moved. A Claude Code session must not act on anything in this file. Use instead:
> `CLAUDE.md`, `docs/04-delivery/AI-TEAM-OPERATING-MODEL.md`, `docs/04-delivery/STATUS.md` and
> `docs/04-delivery/SPRINT-RESET-2026-12-15.md` §2.
>
> Everything below the line is the original file, verbatim (sha256 `2f0327d3e739786c0c05076471f924f04c4b104cef3e2074eaa15548647ef149`).

---

# BrandPilot AI — Sprint Reset and Ramped Delivery Plan

**As of:** 15 December 2026  
**Scope:** Governed v1  
**Status:** Execution plan proposal; sprint timing remains subject to G-CAL and human review capacity.

## 1. Current verified state

### Merged foundations

- PR #3 — BP-SCHEMA-B15 database schema foundation merged; the documented database suite result was 119/119.
- PR #5 — monorepo scaffold, tooling and CI skeleton merged.
- PR #11 — ARC-001 D-3 decision pack merged to `main` at `f9defd2a408964bc33f1223ee23bd828b73acbd7`; D-3 is owner-closed.

### Active work (not merged)

| PR | Work | Branch / head | State at last repository check |
|---|---|---|---|
| [#13](https://github.com/trrkiran007/AutoPilot/pull/13) | ARC-001 B1 contract pipeline | `bp/ARC-001-B1` / `7d15ab8eb05da0f6ce7b857baa15cbf90e65a32b` | Open, non-draft; not approved for merge |
| [#12](https://github.com/trrkiran007/AutoPilot/pull/12) | ARC-001 QA-1 independent conformance tests | `bp/ARC-001-qa` / `a8a8fe1c90baa4f7d65ce25af7f3ad865b5323c9` | Open draft; not approved for merge |

The PR statuses above were checked through GitHub metadata. The detailed failure categorisation below comes from the delivery report supplied on 15 December; re-run it at the current heads before treating it as current test evidence.

## 2. Immediate execution: ARC-001 hardening

Do not start a new product feature while B1/QA-1 has unresolved conformance failures. Run two write streams and two read-only streams, with the existing ownership boundaries.

### Stream A — B1 implementation repair

**Owner:** `bp-architect` (Opus)  
**Branch:** continue the PR #13 branch; do not create a competing implementation branch unless the lead explicitly splits a separately reviewable story.

Work through the QA findings in the written spec, one by one:

- AC-43: prove drift fails for an untracked generated file.
- AC-42: prove output generated from another contract is rejected.
- AC-64(5): reconcile openapi-typescript output with/without generation config.
- AC-14/15/17: correct generated request-body typing; negative type assertions must reject invalid body values such as `email: 1`.
- AC-52: establish complete component-schema/Zod coverage or prove any exclusions are explicitly permitted by the spec.
- AC-6 vs E-2: description-only `getHealth` change should not be rejected unless the review trigger's approved scope requires it. Resolve only by interpreting the approved spec/decision; stop for owner ruling if they truly conflict.
- AC-12, AC-10, AC-33/34 and AC-59: reconcile export name, manifest format, generated output expectations and proof-script location against the written acceptance criteria.

Preserve `openapi.yaml`, the D-3-locked Orval version/configuration and all owner rulings. Keep negative tests and add regression tests for every repaired defect.

### Stream B — QA harness repair and independent evidence

**Owner:** `bp-qa` (Sonnet)  
**Branch:** continue PR #12 or split into separate PRs only with an explicit traceability-preserving plan.

- Make `recheck` and `openapi-typescript` available through the QA harness's declared dependencies and documented clean-install procedure. Do not rely on global installs, temporary shims or accidental transitive dependencies.
- Re-run from a clean checkout/install and capture exact commands, versions, commit SHA and output.
- Keep test assertions intact. Preserve the independent authoring provenance.
- Separate B1 pipeline tests from HTTP/runtime boundary tests if their dependencies differ: the API contract HTTP suite depends on the later B3 runtime boundary. Do not make B1 appear complete by skipping or weakening tests; document a clear merge/dependency order.
- Keep the unimplemented CI/Docker tests and AC-13/AC-16 gaps visible.

### Stream C — independent review (read-only)

**Owners:** `bp-reviewer` and `bp-security` (Opus)  

- Review PR #13's implementation and its repair diff independently; check spec compliance, dependency additions, build-script safety, generated output integrity and supply-chain implications.
- Do not edit the implementation or the QA tests.
- Report file/line findings and exact tests or evidence inspected. Re-review after fixes.

### Stream D — B2 readiness investigation (read-only until B1 interfaces settle)

**Owner:** `bp-devops` (Sonnet)

Prepare the B2 implementation plan without editing files touched by PR #13. Identify CI workflow jobs, toolchain verification, contract lint/check/drift gates, path ownership and restricted-import checks, required failure-injection tests and branch-protection requirements. Confirm the exact commands/exit codes from the final B1 package before implementing CI. Do not duplicate B1 root scripts or alter the lockfile while PR #13 is active.

## 3. Owner decision queue — not approved by this plan

Prepare decision notes; do not change the contract or mark entries approved without the owner's explicit ruling.

1. L-1 response headers and L-2 non-JSON 2xx bodies: approval currently pending.
2. `conformance-exceptions.yaml` starting state versus V1–V5 recorded exceptions: reconcile the spec wording with D-3 closure; do not delete or add exceptions by assumption.
3. E-2 trigger scope versus AC-6 description-only change.
4. Redocly Appendix C rules reportedly missing (`operation-operationId`, `-unique`, `-url-safe`).
5. `CorrelationId` `format: uuid` versus the `synth-corr-0001` example.
6. Spec regex pattern count 14 versus contract count 16.
7. AC-55(c) large header/request-line behaviour versus Node's pre-handler limits; provide a feasibility analysis and contract-compatible proposal.

Each decision note must contain: exact source references, observed behaviour, impact, options, recommended option and consequences. No decision is inferred from silence.

## 4. B1 → B2 → B3 gates

| Gate | Owner | Required outcome | Exit evidence |
|---|---|---|---|
| B1 — contract pipeline | `bp-architect` | Contract package and generation/lint/check/drift/unsupported-construct/copy-drift gates conform to the spec and D-3 lock | B1 acceptance suite green; generated outputs reproducible; independent review clear; no unresolved implementation defects |
| QA-1 — independent tests | `bp-qa` | Blind contract/conformance tests are self-contained and independently validate B1; HTTP tests are clearly separated by B3 dependency | Clean install + exact test results; test provenance retained; no weakened assertions |
| B2 — CI/toolchain wiring | `bp-devops` | CI runs contract lint/check/drift and toolchain verification, enforces ownership/import constraints and failure behaviour | Negative CI tests demonstrate each required gate fails when the violation is planted; main stays green |
| B3 — API runtime contract boundary | `bp-backend` with `bp-architect` interface support; `bp-qa` tests first | NestJS runtime boundary implements request/response validation and error behaviour required by contract; no stand-in-only evidence | Real implementation HTTP tests pass; error envelope/correlation behaviour checked; security/tenant boundary review as applicable |

Do not start B2 implementation until B1's final command/interface surface is stable. B2 reconnaissance can run in parallel. Do not treat QA HTTP tests against a stand-in as evidence for B3. If PR #12 combines B1 tests with B3 HTTP tests, split or sequence them while preserving test history and traceability.

## 5. Next product sprint: first usable customer journey

Once B1/B2/B3 contract gates are closed, shift the majority of effort from architecture/tooling to a demonstrated product outcome.

**Target journey:** authenticated user → workspace → brand profile → campaign brief → AI-generated Instagram/Facebook draft → edit → submit for human approval.

| Workstream | Owner | Bounded outcome | Dependency |
|---|---|---|---|
| Auth, tenancy and workspace APIs | `bp-backend` | Login/session and one-workspace tenant-safe app context | B3 runtime contract and DB foundation |
| Brand profile API | `bp-backend` | Create/edit/version a brand profile with provenance | Auth/tenancy; approved contract |
| Model gateway and generation | `bp-ai-engineer` | Gateway usage, prompt/version registry and one reliable draft-generation flow | Brand profile contract; gateway ADR |
| Campaign/brief/content APIs | `bp-backend` | Brief resource, draft persistence and edit/version operations | Workspace and brand profile |
| Frontend platform | `bp-frontend-platform` | Sign-in/onboarding and brand profile setup | API contract and UX states |
| Frontend content | `bp-frontend-content` | Campaign brief, draft editor and approval submission | Brief/content APIs |
| UX | `bp-ux` | Simple connected journey, state design, microcopy and mobile-responsive screens | Can work from agreed flow/API contract |
| QA | `bp-qa` | Independent acceptance tests and one end-to-end happy path plus failure states | Tests written from acceptance scenarios |
| DevOps | `bp-devops` | Reliable staging deployment, preview/test data and observability needed for pilot | CI foundation |

### Product-sprint acceptance

The journey is not “done” when screens exist. It is done when a synthetic test user can sign in, create a brand profile, submit a brief, generate a draft through the governed model gateway, edit/save it, and submit it for approval with audit and usage records where required. Loading, Success, Empty, Error and Offline/disconnected states must exist. Tenant isolation, quotas, pause/approval policy and prompt-injection safeguards remain enforced where the relevant operations apply.

No Meta publishing is required for this first demo. Continue the planned assisted publish-kit path for the pilot; connector publishing remains gated by the later Meta and publishing-correctness milestones.

## 6. Revised agent capacity policy

- Start the sprint with **three implementation writers**: B1 architect, QA harness author and (read-only) reviewers; B2 DevOps performs reconnaissance only. When B1 is close to stable, free the architect to help with interface review while QA continues independently.
- For the product journey, plan three or four writers at most across non-overlapping backend, AI, frontend and QA/test work. One writer per path remains mandatory.
- Use Agent Teams only for cross-layer tasks where live coordination adds value; otherwise use the existing subagents and worktrees. Agent Teams are opt-in/experimental and must not be required for delivery.
- Keep the human review queue below five PRs; if it exceeds five or more than one working day's review capacity, throttle new implementation work.
- Max plan usage is a constraint to observe, not a source of unlimited parallel capacity. Track actual account usage and accepted outcomes.

## 7. Reforecast and calendar

Do not carry forward the old week numbers as a promise. After two weeks of measured execution (or earlier if sufficient clean data exists), run G-CAL and replace the plan's hypothetical dates with an evidence-based forecast. Preserve external dependencies: Meta business verification/App Review, product-name decision, counsel, CA, independent pen test, and ZenStudios pilot materials/availability.

G-CAL must record review throughput, PR queue, rework, escaped defects, agent-collision rework, time from PR-ready to merge and usage consumed per accepted story. More agents do not automatically increase human review throughput.
