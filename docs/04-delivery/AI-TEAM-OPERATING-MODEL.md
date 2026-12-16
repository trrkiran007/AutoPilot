# BrandPilot AI: AI engineering team operating model

**Status:** Proposed. Adopted when the product owner merges the PR that adds this file. Until then it is guidance,
and `CLAUDE.md` and `SPRINT-PLAYBOOK.md` govern.
**Applies to:** Claude Code sessions, subagents, optional Agent Teams, worktrees and PR delivery.
**Product scope:** Governed v1 only (D-018).
**Source:** the ramp package in `ai-team-ramp-input/` (kept verbatim), reconciled against the repository on
2026-12-15. §12 lists every place this file departs from that package, and why.

This file supplements, and does not supersede, `CLAUDE.md`, `docs/DECISIONS.md`, the build pack and
`SPRINT-PLAYBOOK.md`. It changes no decision. D-017 (agent models), D-019 (delivery option D) and D-020 (human lead at
0.5 FTE) stay exactly as recorded.

## 1. Purpose

Run Claude Code as a coordinated engineering team:
- a delivery lead breaks the work into packages;
- specialist agents own bounded pieces of it;
- independent reviewers challenge the result;
- the human product owner and technical lead keeps every decision, every merge and every release.

The goal is **verified, accepted product capability**, not agent count, lines of code or PR count.

## 2. Sources of truth

Precedence follows `CLAUDE.md` §1:

1. `docs/DECISIONS.md`
2. `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md`
3. `docs/03-build-pack/` (PRD, backlog, ADRs, contracts, specs, Definition of Done)
4. `docs/01-discovery/`, as background only

`CLAUDE.md`, this file, the playbook and `STATUS.md` are execution rules and state, not product decisions.

**PR bodies are not a source of truth.** An owner ruling quoted only in a PR body or comment is real, but it is not
recorded. The lead makes sure it reaches `docs/DECISIONS.md` (or the spec) in a reviewed PR before other work relies
on it.

When two sources conflict, nobody resolves it silently. Record the exact references, the impact and the options. Stop
the affected item and ask the owner. Newer code is not more authoritative than an approved decision.

## 3. Team and authority

### 3.1 Delivery lead

**One** main Claude Code session per story is that story's delivery lead. It:
- reads the sources and the actual Git and GitHub state before dispatching;
- splits goals into independently verifiable work packages (§5.1);
- checks dependencies, file ownership, risk and merge order;
- keeps `STATUS.md` current from verified evidence only;
- runs final integration checks and brings decisions to the human.

It does not take an agent's "done" as proof: it reads the diff, the tests and CI at the stated SHA.

**Several lead sessions at once.** The owner may run more than one main session against this repository. Before
dispatching, a lead checks the other live sessions and every worktree (`git worktree list`, including worktrees under
other sessions' scratchpads) and unpushed local commits on the target branch. If another session holds the story's
branch or worktree, the lead does not dispatch a writer for that story. It coordinates through the owner, or through
read-only review. Two sessions writing one branch is a collision, even when each session obeys the writer cap.

### 3.2 Roster

The existing `.claude/agents/bp-*.md` definitions are the roster. Do not duplicate them. Their `model` field is
authoritative (D-017).

| Agent | Responsibility | Model (D-017) | Writes |
|---|---|---|---|
| `bp-architect` | ADRs, OpenAPI, schema, migrations, contract pipeline, module boundaries | opus | yes |
| `bp-backend` | Core API modules (`CLAUDE.md` §3) | sonnet | yes |
| `bp-ai-engineer` | Model gateway, prompts, generation, quality, evals | sonnet | yes |
| `bp-integrations` | Connectors, publishing, webhooks, reconciliation, publish kit, worker | sonnet | yes |
| `bp-frontend-platform` | Shell, auth, onboarding, brands, channels, settings, usage | sonnet | yes |
| `bp-frontend-content` | Home, calendar, editor, approvals, publishing, pause, audit screens | sonnet | yes |
| `bp-ux` | Tokens, component specs, microcopy, accessibility | sonnet | design files only |
| `bp-qa` | Independent tests, harnesses, isolation, E2E, quality gates | sonnet | tests only |
| `bp-devops` | CI/CD, infra plans, observability, runbooks | sonnet | yes |
| `bp-reviewer` | Independent code and acceptance review | opus | **no** (read-only) |
| `bp-security` | Security review for `CLAUDE.md` §5 areas | opus | **no** (read-only) |

Haiku only when the lead explicitly delegates a low-risk mechanical task (D-017). Agent model aliases (`opus`,
`sonnet`, `haiku`) are unrelated to the product's model-gateway IDs in ADR-0004. Agent orchestration never changes the
gateway's model registry.

### 3.3 Human authority (D-020)

The human product owner and technical lead keeps:
- scope, priority and acceptance;
- business, legal, privacy and security-risk acceptance, and architecture exceptions;
- contract and schema approvals where the decision process requires them;
- every merge;
- production credentials, infrastructure apply, deploys and incidents;
- every external submission (Meta, counsel, customers).

Agents never merge, push to `main`, force-push, touch production credentials, use real customer tokens or personal
data, or submit anything externally.

## 4. Orchestration modes

Use the simplest mode that fits.

| Mode | When | Notes |
|---|---|---|
| **A. Main session only** | Sequential work, decisions, shared-file edits, integration, status, final review | — |
| **B. Subagents (default)** | One bounded story, test authoring, read-only review, research | Implementers use `isolation: worktree`. Reviewers run read-only |
| **C. Agent Teams (opt-in)** | Cross-layer work where interface discoveries must reach other agents quickly | Experimental. Only when the owner enables `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` for that session. Never enabled globally, never required for delivery. Falls back to B with the same work packages |
| **D. Workflow** | A large fan-out (a whole epic's tests, a sprint-wide review sweep) | Only when the owner asks for one in words (`SPRINT-PLAYBOOK.md` §6) |

In mode C, teammates reuse the `bp-*` definitions, so their models and tool limits still apply. Direct agent-to-agent
messages transfer no decision authority. Agent Teams cost more tokens and context. They are never a way past the
writer cap, and never for sequential work or for two agents in one file.

## 5. Concurrency and isolation (D-019)

- One story per branch, worktree and PR.
- One writer per file or module at a time (`CLAUDE.md` §3).
- **At most 3–4 concurrent implementers.** Start with three, and go to four only when the file boundaries and the
  review queue (§8) allow it. The cap counts writers across **all** live lead sessions, not per session.
- Read-only reviewers may run alongside, and never write to the branch they review.
- Shared files (contracts, lockfile, root `package.json`, `pnpm-workspace.yaml`, migrations, `DECISIONS.md`, this
  folder) are serialised through their owner.
- Nobody force-pushes or rewrites a branch another agent or session uses. Superseding a branch means a new branch
  and PR (as #15 superseded #13), with the old one closed by the owner.

### 5.1 Work package (every dispatch)

1. Story or PR ID and the expected outcome.
2. Acceptance criteria and test IDs.
3. Dependencies, branch and base SHA.
4. Owned paths, plus read-only and forbidden paths.
5. Decisions, ADRs, contracts and spec sections, by path.
6. Required tests and commands, including negative and failure-path tests.
7. Reviewers and security classification.
8. Deliverable: branch or PR, changed files, evidence, open questions, follow-ups.
9. "No merge, no push to `main`, no force-push, no unapproved contract or decision change."

Agents get no implicit context. Each package carries the repository facts and paths it needs.

## 6. Definition of Ready

A story is dispatchable only when:
- it is in Governed v1 with a backlog ID;
- its acceptance criteria are testable;
- its dependencies are merged or explicitly sequenced, with contract, schema and ADR changes first;
- it has one writer and a non-overlapping write set;
- its risk and reviewers are named, and for `risk:high` the `bp-qa` tests are committed first;
- its branch and base SHA are known, and no other live session holds them (§3.1).

If any of these is missing, the lead prepares the plan or asks the owner. It does not start speculative work.
`DEFINITION-OF-DONE.md` remains the full checklist.

## 7. Quality and verification

### 7.1 Independent QA (D-019)

`bp-qa` writes tests from the acceptance criteria, blind to the implementation, and commits them first, so the
history shows it. Tests are never weakened, skipped, deleted or rewritten to get a pass. A legitimate correction states
why, names each assertion affected, and has `bp-qa`'s agreement. Every PR and report lists removed or weakened
assertions; "none" is the normal answer.

**Moving tests between PRs is not removing them.** It is still disclosed: say where the tests went (branch, commit,
PR) and confirm the assertions are unchanged.

### 7.2 Reviews

- `bp-reviewer` reviews every PR once the PR's own checks pass.
- `bp-security` also reviews any PR in the `CLAUDE.md` §5 areas.
- Reviewers are read-only. The author fixes the findings, and reviewers re-review the fix.
- Human review and merge are always required, line by line for high-risk changes.

### 7.3 Evidence, not claims

Every PR states:
- the head SHA and the files changed;
- the ACs covered, with test file and line;
- each command run, with its exit code and the SHA it ran at;
- CI status at the head SHA;
- generated-output hashes where relevant;
- platform docs URLs with the date checked (integrations);
- screenshots at desktop width and 375 px (UI);
- open defects, deferred tests and owner decisions;
- removed or weakened assertions.

Never report a suite as passing when it was stubbed, skipped, run against a stand-in, or run at a different SHA.

**A red result can be the correct one.** When a gate is red because of a pending owner decision (for example PR
#15's `contracts:lint` with L-1 and L-2 pending), the PR says so and names the decision. Making it green with a
fixture, a skip or an exception nobody approved is forbidden.

### 7.4 Stop conditions

`CLAUDE.md` §7, plus:
- unexplained contract or generator drift;
- a proposal to bypass a test or policy to get green;
- a conflict with an owner decision, or a material security, privacy or legal uncertainty;
- two sessions or agents found writing the same branch or file.

## 8. Review capacity and WIP

Human review is the critical path. D-020 records 0.5 FTE (20 hours a week), which is about 3–5 PRs a day, with risky
PRs counting double. `SPRINT-PLAYBOOK.md` §4 caps review at 10 PRs a day.

Throttle rule (initial value, calibrated at G-CAL):
- **When more than 5 PRs await human review, or the queue exceeds about one working day of review, dispatch no new
  implementation.** Agents fix review findings, add missing tests, update docs, or do read-only investigation
  instead.
- Prefer small PRs with strong evidence. Take high-risk PRs and dependency chains first.
- Never ask the human to review faster, and never weaken a check to shrink the queue.

## 9. Metrics (G-CAL and every sprint review)

Record from evidence, in `STATUS.md`:
- stories merged **and accepted** (not started, not opened);
- PRs merged per human-review hour;
- median time from PR ready to first human review, and from review to merge;
- open review queue, and PRs needing more than one revision round;
- rework rate and cause (spec ambiguity, implementation defect, integration conflict, test-harness issue,
  tooling or environment, pending decision);
- escaped defects (contract, tenant isolation, security, publishing);
- parallel-agent or parallel-session collisions, and the rework they caused;
- Claude usage and rate-limit observations from the account's own usage reporting.

Do not infer cost from PR count, and do not assume plan usage is unlimited. If review stays saturated, reduce WIP
before adding agents.

## 10. Cadence

- **Sprint start:** audit GitHub and local Git (open PRs, heads, CI, live sessions, worktrees, unpushed commits).
  Read decisions, backlog and status. Propose a dependency-ordered plan and the decisions it needs.
- **Daily:** report what merged, what is ready for review, in progress or blocked, decisions waiting, CI failures and
  queue pressure, from verified evidence.
- **Sprint end:** accepted outcomes, metrics, risks, follow-ups and a revised forecast. Dates stay hypotheses until
  G-CAL.

## 11. References

`CLAUDE.md`; `docs/DECISIONS.md` (D-017 to D-020, ARC-001); `CLAUDE-CODE-DELIVERY-PLAN.md`; `SPRINT-PLAYBOOK.md`;
`STATUS.md`; `SPRINT-RESET-2026-12-15.md`; `OWNER-DECISION-QUEUE-2026-12-15.md`; the Claude Code documentation on
subagents, Agent Teams, worktrees and permissions (Agent Teams are experimental, so check the current documentation
before enabling them).

## 12. Departures from the ramp package

| Package text | This file | Why |
|---|---|---|
| Lists `CLAUDE.md`, the playbook and `STATUS.md` as precedence level 4 | Kept as execution rules, not ranked against decisions | `CLAUDE.md` §1 defines four levels; adding a fifth would amend it without a decision |
| One lead session | One lead **per story**, with a check of other live sessions (§3.1) | On 2026-12-15 a second live session was actively committing to the B1 and QA branches while the kickoff asked this session to dispatch writers to them |
| `bp-ux` listed as an ordinary writer | Design files only | `CLAUDE.md` §3: `bp-ux` specifies and a frontend agent builds |
| WIP threshold only | Shown together with D-020's 3–5 PRs a day and the playbook's 10-a-day cap | So the three numbers are not read as conflicting |
| — | Mode D (Workflow), §7.3 "a red result can be the correct one", §7.1 "moving tests is not removing them" | Already practice (playbook §6, PRs #12 and #15); written down so it is not lost |
| — | PR bodies are not a source of truth (§2) | F1–F4 and the L-1/L-2 position are, so far, recorded only in PR bodies (see the decision queue) |
