> [!WARNING]
> **ARCHIVED — HISTORICAL INPUT ONLY. DO NOT EXECUTE.**
> This is part of the AI-team ramp package the owner supplied on 2026-12-15. Its instructions (for example, work on
> PRs #12 and #13, or paste the kickoff prompt into the main session) are **obsolete**: #12 and #13 are closed, and the
> work they describe has merged or moved. A Claude Code session must not act on anything in this file. Use instead:
> `CLAUDE.md`, `docs/04-delivery/AI-TEAM-OPERATING-MODEL.md`, `docs/04-delivery/STATUS.md` and
> `docs/04-delivery/SPRINT-RESET-2026-12-15.md` §2.
>
> Everything below the line is the original file, verbatim (sha256 `99ff7fd3db3ee71f8f52fb04e3544716b634c1e02fc6d0d42a5c1d1630dc79bd`).

---

# BrandPilot AI — AI Engineering Team Operating Model

**Status:** Proposed operating standard for adoption in the repository  
**Applies to:** Claude Code sessions, subagents, Agent Teams, worktrees and PR delivery  
**Product scope:** Governed v1 only

## 1. Purpose

Operate Claude Code as a coordinated AI engineering organisation: a technical delivery lead decomposes work, specialist agents own bounded work, independent reviewers challenge the result, and the human product owner/technical lead retains decision, merge and release authority.

The objective is not to maximise agent count, code volume or PR count. It is to maximise **verified, accepted product capability** while controlling integration risk, context drift, rework and human review load.

This document supplements (and does not supersede) `CLAUDE.md`, `docs/DECISIONS.md`, the build pack, and `docs/04-delivery/SPRINT-PLAYBOOK.md`.

## 2. Sources of truth

Use this precedence order from `CLAUDE.md`:

1. `docs/DECISIONS.md` — owner decisions and explicit open questions.
2. `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` — settled discovery conflicts.
3. `docs/03-build-pack/` — PRD, backlog, ADRs, contracts, acceptance criteria and Definition of Done.
4. `CLAUDE.md`, this operating model, sprint playbook and `STATUS.md` — execution rules and current state.
5. Discovery material — background only.

If two sources conflict, do not silently resolve the conflict. Record the exact references, impact and options; stop the affected work for an owner decision. A more recent implementation is not automatically more authoritative than an approved decision or contract.

## 3. Team structure and authority

### 3.1 Delivery lead

The main Claude Code session is the single delivery lead and orchestrator. It:

- reads the source-of-truth documents and actual Git state before dispatch;
- decomposes sprint goals into independently verifiable work packages;
- checks dependencies, file ownership, risk and merge order;
- assigns one accountable specialist to each work package;
- keeps the shared task board and `docs/04-delivery/STATUS.md` current;
- coordinates interface decisions and integration;
- collects evidence, runs the final integration checks and presents decisions to the human.

The lead does not treat an agent's completion message as proof. It inspects the diff, tests and CI evidence.

### 3.2 Existing specialist roster

Reuse the existing `.claude/agents/bp-*.md` definitions. Do not create duplicate roles unless a real capability gap is identified and approved.

| Agent | Primary responsibility | Expected model per D-017 |
|---|---|---|
| `bp-architect` | Architecture, ADRs, OpenAPI/schema, package boundaries and contract pipeline | Opus |
| `bp-backend` | Core API, tenancy, auth, workspace, brand, campaign, approvals, policy, audit, metering | Sonnet |
| `bp-ai-engineer` | Model gateway, prompt registry, generation, output quality and evals | Sonnet |
| `bp-integrations` | Connectors, publishing, webhooks, reconciliation, publish kit, worker | Sonnet |
| `bp-frontend-platform` | App shell, authentication, onboarding, brand, channel and settings experiences | Sonnet |
| `bp-frontend-content` | Campaigns, calendar, editor, approvals, publishing and audit experiences | Sonnet |
| `bp-ux` | UX specifications, design tokens, accessibility and microcopy | Sonnet |
| `bp-qa` | Independent tests, test harnesses, integration/E2E and regression gates | Sonnet |
| `bp-devops` | CI/CD, environments, infrastructure plans, observability and runbooks | Sonnet |
| `bp-reviewer` | Read-only independent code and acceptance review | Opus |
| `bp-security` | Read-only threat and security review | Opus |

The `model` field in each agent definition remains authoritative. D-017 is not changed by this document. Keep Claude Code model aliases (for example `opus`, `sonnet`, `haiku`) separate from the product's model-gateway IDs in ADR-0004. Do not hard-code a new product model or change the gateway model registry as part of agent orchestration.

### 3.3 Human authority

The human product owner / technical lead retains:

- product scope, prioritisation and acceptance decisions;
- all business, legal, privacy, security-risk acceptance and architecture exceptions;
- approval of contract/schema changes where required by the decision process;
- final PR merge authority;
- production credentials, infrastructure apply, deploy approval and incident accountability;
- external submissions to Meta, counsel, customers or other third parties.

Agents must never merge, push to `main`, force-push, access production credentials, use real customer tokens/personal data, or submit externally.

## 4. Choosing the right orchestration mode

Use the least complicated mode that fits the dependency structure.

### Mode A — Main session only

Use for sequential work, decisions, small changes, shared-file edits, integration, status reconciliation and final review.

### Mode B — Subagents (default)

Use existing `bp-*` subagents for bounded work that can be delegated independently: research, a single story, test authoring, security review or read-only PR review. Subagents have their own context and return findings to the lead. Use worktree isolation for implementation.

This remains the default because it is simpler to govern and creates clear ownership boundaries.

### Mode C — Claude Code Agent Teams (opt-in)

Use Agent Teams only where multiple agents need to coordinate directly during a genuinely cross-layer task—for example, a coordinated API/client/QA feature where interface discoveries in one workstream need to reach other teammates quickly.

- Agent Teams are an experimental Claude Code capability. They are not assumed to be enabled or available in every environment.
- Enable only deliberately for the relevant session/environment using the documented `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` opt-in. Do not silently enable it globally or make the project depend on it.
- If unavailable or unstable, fall back to the existing subagent + worktree process without changing the task requirements.
- Reuse the existing `bp-*` agent definitions so their model and tool restrictions remain in force.
- Give every teammate an explicit role, owned files, read/write boundaries, task, acceptance criteria and report format.
- The lead remains responsible for task assignment, dependency management, integration, verification and human handoff. Direct agent-to-agent communication does not transfer decision authority.

Agent Teams increase coordination and token/context use. Do not use them for sequential work, multiple agents editing the same file, or work that can be expressed as independent subagent tasks.

## 5. Concurrency and work isolation

The existing D-019 constraint remains in force:

- one story per branch, worktree and PR;
- one writer per file/module at a time;
- maximum **3–4 concurrent implementer agents**; start with three and move to four only when file boundaries and review capacity support it;
- read-only reviewer/security agents may run alongside implementation, but must not modify the implementation branch;
- shared files, contracts, lockfiles and migrations are serialised through their designated owner;
- no agent force-pushes or rewrites a branch another agent is using;
- the lead maintains a dependency graph and reports blocked work rather than allowing agents to guess.

Use Agent Teams for coordination, not as a reason to exceed the writer cap. The number of agents is not a sprint capacity measure.

### Work package contract

Every dispatched task must include:

1. Story/PR ID and outcome expected.
2. Acceptance criteria and test IDs.
3. Dependencies and branch/base SHA.
4. Exact write ownership and files/modules that are read-only or prohibited.
5. Relevant decisions, ADRs, contracts and source references.
6. Required tests, commands and negative/failure-path tests.
7. Required reviewers and security classification.
8. Expected deliverable: branch/PR, changed files, test evidence, unresolved questions and follow-ups.
9. Explicit instruction: no merge, no main push, no unapproved contract/decision changes.

Agents must not rely on implicit context from the lead's previous conversations. Provide the specific repository facts and source paths in each dispatch.

## 6. Definition of Ready before dispatch

A story is dispatchable only when:

- it is in Governed v1 and has a backlog ID;
- acceptance criteria are testable and dependencies are identified;
- contract/schema/ADR changes are identified and sequenced first;
- a single implementation owner and non-overlapping write set are assigned;
- risk and required reviewers are identified;
- QA test-first requirements are satisfied for high-risk work;
- the branch/worktree and base commit are known.

If one of these is missing, the lead should prepare the plan or ask for an owner decision—not start speculative implementation.

## 7. Quality and verification gates

### 7.1 Independent QA

`bp-qa` authors tests from acceptance criteria without copying implementation assumptions. For high-risk stories, tests are written first. Keep the commit history and PR record showing the independent-test provenance.

Tests are not weakened, skipped, deleted or rewritten merely to make implementation pass. Any legitimate test correction must state why, identify affected assertions and be agreed by QA. Report all removed or weakened assertions explicitly; “none” is the normal expected answer.

### 7.2 Reviews

- `bp-reviewer` reviews every PR after the implementation's own checks pass.
- `bp-security` additionally reviews PRs in the sensitive areas enumerated in `CLAUDE.md` §5.
- The author fixes findings; review agents remain read-only.
- Human review and merge remain mandatory. High-risk changes receive line-by-line human review.

### 7.3 Evidence, not claims

Every PR must identify:

- exact commit SHA and changed files;
- acceptance criteria covered, with test file/line references;
- exact commands run and exit results;
- CI run links/status at the PR head SHA;
- generated-output hashes or reproducibility evidence where relevant;
- platform/API documentation links and checked dates for integrations;
- screenshots for UI work (desktop and 375px viewport);
- open defects, limitations, deferred tests and owner decisions;
- whether any assertion was removed or weakened (normally “none”).

Do not report a suite as passing if it was only stubbed, skipped, run on an unrelated reference implementation or not run at the stated commit.

### 7.4 Stop conditions

Stop dispatch and inform the human immediately on:

- cross-tenant data access or isolation failure;
- duplicate/wrong-account publish or unapproved publishing;
- pause not stopping dispatch within the required five seconds;
- secret/credential committed or printed;
- unexplained contract/generator drift;
- a test or policy bypass proposed to obtain a green build;
- conflict with an owner decision or a material security/privacy/legal uncertainty.

## 8. Human review capacity and WIP controls

AI implementation throughput does not remove the human review bottleneck. The committed human technical-lead allocation remains 0.5 FTE (20 hours/week) until the owner changes it.

Operating rules:

- optimise for merge-ready, small, well-evidenced PRs;
- prioritise high-risk PRs and time-sensitive dependency chains;
- avoid creating a backlog of agent-complete but unreviewed PRs;
- when more than five PRs are awaiting human review, or the review queue exceeds roughly one working day's capacity, throttle new implementation dispatch and focus agents on fixing review feedback, test coverage, documentation or read-only investigation;
- never compensate for queue growth by asking the human to approve faster or by weakening checks.

The five-PR threshold is an initial WIP control, to be calibrated at G-CAL; it is not a permanent throughput commitment.

## 9. Metrics and calibration

At G-CAL and every sprint review, record from actual evidence:

- PRs merged per human-review hour;
- median time from PR ready to human review and from review to merge;
- open review queue and number of PRs requiring more than one revision round;
- rework rate and reasons (spec ambiguity, implementation defect, integration conflict, test-harness issue, environment/tooling);
- acceptance defects found after merge;
- escaped contract, tenant-isolation, security or publishing defects;
- parallel-agent collisions/rework caused by overlapping files or stale branch bases;
- stories completed and accepted, not just started or PRs opened;
- Claude usage consumption / rate-limit observations and cost where available in the account's usage reporting.

Do not infer cost from PR count or assume Max usage is unlimited. Use the plan's actual usage/limits and measured accepted output. If the human review bottleneck remains saturated, reduce WIP before adding more agents.

## 10. Operating cadence

**Sprint start:** lead audits GitHub and local Git state, reads decisions/backlog/status, checks merge-base and open PRs, then proposes a dependency-ordered plan. No stale status is treated as reality without verification.

**Daily:** lead reports merged, ready-for-review, in-progress, blocked, decisions required, CI failures and review-queue pressure. Status updates must be based on verified branch/PR/test evidence.

**Sprint end:** lead records accepted outcomes, metrics, unresolved risks, follow-up stories and revised forecast. Calendar estimates remain hypotheses until measured.

## 11. References

- `CLAUDE.md`
- `docs/DECISIONS.md` (especially D-017, D-019 and D-020)
- `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md`
- `docs/04-delivery/SPRINT-PLAYBOOK.md`
- `docs/04-delivery/STATUS.md`
- Official Claude Code documentation: subagents, Agent Teams, worktrees and permissions. Agent Teams capability is experimental; check current product documentation before enabling it.
