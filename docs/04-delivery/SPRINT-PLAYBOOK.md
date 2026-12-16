# Sprint playbook: running the BrandPilot team in Claude Code

This is how a sprint actually runs. It goes with `CLAUDE-CODE-DELIVERY-PLAN.md` and
`AI-TEAM-OPERATING-MODEL.md`. The operating model is proposed, and adopted when its PR merges. It adds:
- the work-package contract;
- the Definition of Ready;
- orchestration modes (subagents by default; Agent Teams opt-in and experimental);
- the review-queue throttle;
- metrics.

Where the two differ, this playbook and `CLAUDE.md` govern until the owner says otherwise.

## Roles in a session

- **You or the human lead**: start a Claude Code session in the AutoPilot repo and give it the
  sprint goal. You review and merge PRs.
- **The main session (delivery lead)**: reads the backlog, plans the sprint, dispatches the
  `bp-*` agents, collects their results, keeps `docs/04-delivery/STATUS.md` current, and reports
  to you.
- **`bp-*` agents**: each does one story in its own worktree and returns a PR link and a short
  report.

## 1. Starting a sprint (once every two weeks)

Ask in the main session, for example:

> Plan sprint 2 from BACKLOG.md (epic E2). Follow docs/04-delivery/SPRINT-PLAYBOOK.md.

The delivery lead first establishes reality: `main` SHA, open PRs with their heads and CI, worktrees (including
other sessions'), unpushed commits on target branches, and other live Claude Code sessions on this repo. It does not
plan from stale notes (operating model §3.1, §10).

The delivery lead then does four things:

1. Selects the stories whose dependencies are merged and puts them in order:
   - contract changes first
   - then the `bp-qa` tests for `risk:high` stories
   - then the implementations
2. Checks file ownership (`CLAUDE.md` §3) so that no two concurrent agents write the same module.
3. Writes the sprint section in `docs/04-delivery/STATUS.md`: each story, its agent, its state and
   its dependencies.
4. Shows you the plan and the decisions it needs from you before dispatching anything.

## 2. The life of a story

```mermaid
stateDiagram-v2
  [*] --> Ready: DoR met (DEFINITION-OF-DONE.md)
  Ready --> TestsFirst: risk:high
  Ready --> Building: other
  TestsFirst --> Building: bp-qa tests merged (failing)
  Building --> AgentReview: PR opened, CI green
  AgentReview --> Building: bp-reviewer / bp-security request changes
  AgentReview --> HumanReview: approved by agents
  HumanReview --> Building: human requests changes
  HumanReview --> Done: human merges, staging deploy green
  Building --> Blocked: agent needs a product or design decision
  Blocked --> Ready: decision recorded in DECISIONS.md
```

**Dispatch.** The delivery lead starts each implementer with the Agent tool. The
`subagent_type` is `bp-<seat>` and `isolation` is `worktree`. The prompt is a full work package
(`AI-TEAM-OPERATING-MODEL.md` §5.1) and names at least:

- the story ID and its acceptance scenario IDs
- the files the agent owns for this story
- the contracts it must follow
- "open a PR and return its link; do not merge"

The agent runs on the model its definition's `model` field names (Opus for architect, security and reviewer;
Sonnet for the rest). Don't override it, and use Haiku only as `CLAUDE.md` §2 "Models" allows (D-017).

**Agent review.** When CI is green, the delivery lead runs `bp-reviewer` on the PR, and runs
`bp-security` as well when `CLAUDE.md` §5 says so. The reviewers post their findings as PR
comments, and the implementer fixes them in the same branch.

**Human review.** You read the PR. Use `/code-review` for a second machine pass if you want one.
Run `/security-review` on any PR that touches auth, tenancy, tokens, webhooks or policy. You merge.

## 3. PR template (every PR)

```markdown
## Story
BP-<id> — <title> · Owner agent: bp-<seat> · Risk: low | high

## Acceptance
- [ ] S-xx / A-xx scenario(s) covered by tests: <test file:line>

## Contracts touched
openapi.yaml: none | <paths> · schema.sql: none | <tables> · ADRs: <ids>

## Platform assumptions (integrations only)
<claim> — <docs URL>, checked <date>; recorded fixture: <path>

## Evidence
Test summary · screenshots (desktop + 375px) for UI · eval delta for AI changes

## Not done / follow-ups
```

## 4. A day for the human lead (target: about 2–4 hours of review at 0.5–1 FTE)

| When | What |
|---|---|
| Morning | Review the `risk:high` PRs first, line by line, while fresh |
| Midday | Review the UI PRs: skim the code, check the screenshots, try the staging link |
| End of day | Ask the delivery lead for a status: what merged, what's blocked, what decisions are waiting |
| Rule | **No more than 10 PRs a day.** If the queue grows, the delivery lead dispatches fewer agents. It doesn't ask you to review faster. |
| Throttle | At 0.5 FTE (D-020), expect about 3–5 PRs a day. When **more than 5 PRs await review**, or the queue is over about a day of review, the lead dispatches no new implementation: agents fix findings, add tests or do read-only work (operating model §8; calibrate at G-CAL). |

## 5. Gate G-CAL (end of week 2): calibrate before committing dates

The delivery lead fills in this table from the PRs in sprint 1 and re-forecasts plan §7:

| Metric | How it's measured | Value |
|---|---|---|
| PRs merged per human-review hour | Merged PRs ÷ the hours you report | |
| Rework rate | PRs needing more than one round of changes ÷ PRs | |
| Escaped defects | Bugs found after merge ÷ merged stories | |
| Cost per merged story | Claude usage for the sprint ÷ stories merged | |
| Contract drift caught by CI | Count | |

The new forecast goes in `STATUS.md` and `docs/DECISIONS.md` and replaces the hypothesis.

## 6. Running several agents at once

- **Default:** the delivery lead dispatches 3–4 agents in parallel with the Agent tool, each in a
  worktree.
- **Bigger fan-outs:** a whole epic's tests, or a review sweep across a sprint, can run as a
  Claude Code **Workflow**. A Workflow can start many agents, so it only runs when you ask for one
  in so many words (for example "use a workflow for sprint 3").

Claude Code **Agent Teams** are opt-in and experimental. They are used only for cross-layer work that needs live
coordination, only in a session where the owner enabled them, and never to exceed the writer cap
(operating model §4).

## 7. When something goes wrong

| Situation | What the delivery lead does |
|---|---|
| An agent says it's blocked on a product decision | Stop the story. Add the question to `DECISIONS.md`. Ask you. |
| CI is red on `main` | Stop all dispatch. `bp-devops` or the owning agent fixes it first. |
| Two agents need the same file | Serialise the stories. Never let both write it. |
| An isolation, pause or duplicate-publish test fails anywhere | **Stop and tell you.** These follow the report's stop conditions. |
| An agent proposes changing a test to make code pass | Refuse unless `bp-qa` agrees and the PR explains why |
| Another live session or worktree already holds the story's branch | Don't dispatch a writer. Coordinate through the owner, or do read-only review only |
| A gate is red because an owner decision is pending | Leave it red and name the decision. Never green it with a fixture, skip or unapproved exception |

## 8. Weekly engineering report (velocity and Claude usage)

**Why.** The objective is the most **accepted, reliable** engineering output per hour of the owner's review time and
per unit of Claude usage. It is not the number of agents running or PRs opened. This report shows whether that is
improving, from evidence. It feeds the sprint metrics (operating model §9) and the G-CAL table (§5); it does not
replace them.

**When and where.** Every Monday, covering the previous Monday to Sunday. The delivery lead writes it as
`docs/04-delivery/reports/weekly/<YYYY>-W<ww>.md` in a docs PR, and adds a one-line summary to `STATUS.md`. One page.

**Every value carries its class:**
- **M, measured:** read from GitHub, CI or Git, with the command or link that produced it.
- **I, manual input:** supplied by the owner (review hours, Claude usage). Quoted as given, with the date.
- **E, estimate:** the delivery lead's judgement, with its basis in one line.
- A value that was not collected is written "not measured", never filled in.

### 8.1 What it reports

| # | Metric | Definition | Class | Source |
|---|---|---|---|---|
| 1 | Accepted output | Stories merged to `main` this week whose story Definition of Done is met; milestones the owner accepted. Count, and the sum of their backlog sizes in ideal days | M (merged, sizes); I (milestone acceptance) | `gh pr list --state merged --search "merged:<from>..<to>"`; `BACKLOG.md` sizes |
| 2 | Delivery cycle time | Per merged PR: dispatch to merge, and PR ready to first human review, and first human review to merge. Median and slowest | M; dispatch time is I if the dispatch record lacks it | `gh pr view <n> --json createdAt,mergedAt,reviews,timelineItems`; dispatch record in `STATUS.md` |
| 3 | First-pass CI | Share of merged PRs whose **first pushed head** passed all six required checks | M | `gh api repos/<repo>/commits/<first head SHA>/check-runs` |
| 4 | QA rework | Per story: `bp-qa` changes after the QA freeze SHA (§2.1), each with its cause (test defect, spec ambiguity, contract change); and removed or weakened assertions (expected: none) | M (count, from `git log <freeze SHA>..<merge> -- <QA paths>`); E (cause) | Git; the PR's disclosure |
| 5 | Escaped defects | Defects found after merge in work merged in any week, by class: contract, tenant isolation, security, publishing, other | M when an issue or fix PR records it; otherwise "not measured" | GitHub issues and fix PRs that name the merge they correct |
| 6 | Human review hours | Hours the owner spent reviewing and merging | **I only.** Never inferred from PR timestamps | The owner |
| 7 | Review-queue health | PRs awaiting human review at each daily check (most and median); days the throttle (§4) was on; age of the oldest waiting PR; PRs needing more than one revision round | M (from the daily checks; a day not checked is "not sampled") | `gh pr list --state open` at each daily status |
| 8 | Parallel-work collisions | Two writers on one file or branch; merge conflicts between concurrent PRs; ownership-check failures; and the rework each caused | M (events); E (rework) | Ownership check runs; merge-conflict records; the dispatch record |
| 9 | Claude Max usage | Usage as Claude's own usage reporting shows it: share of the session and weekly limits used, rate-limit or limit-reached events, and which sessions used most | I (the owner reads the account's usage page or `/usage` and pastes it); M only for figures Claude Code itself reports in this repository's sessions | The account's usage reporting |

**Derived ratios** (each labelled with the classes it combines):
- accepted stories per human review hour (M ÷ I);
- accepted ideal days per week (M);
- share of the weekly Claude limit used per accepted story (I ÷ M). This is a usage ratio, not a cost.

### 8.2 Rules

- **No invented costs.** Do not convert tokens to money, and do not infer spend from the share of a plan allowance
  used: the plan is a flat subscription. If a money figure is ever needed, the owner supplies it as I.
- **No targets for agents.** These numbers are for the owner's decisions about WIP, scope and process. They are
  never given to agents as goals, and never improved by splitting PRs, skipping checks or weakening tests.
- **Evidence or nothing.** Each M value links to its query, run or commit. Each E value says what it is based on.
- **Compare like with like.** Report the trend against the previous weeks; note anything that changes the comparison
  (a holiday, a gate closed, a milestone demo).
- **Cost of the report:** under about 30 minutes of the delivery lead's time and no extra agent runs. If it costs more,
  drop metrics rather than estimate them.

### 8.3 Template

```markdown
# Weekly engineering report, <YYYY>-W<ww> (<from> to <to>)

Classes: M measured · I manual input · E estimate · "not measured" where not collected.

| # | Metric | This week | Previous week | Class | Evidence |
|---|---|---|---|---|---|
| 1 | Accepted output | | | | |
| 2 | Cycle time (median / slowest) | | | | |
| 3 | First-pass CI | | | | |
| 4 | QA rework (changes after freeze; weakened assertions) | | | | |
| 5 | Escaped defects (by class) | | | | |
| 6 | Human review hours | | | I | owner, <date> |
| 7 | Review queue (max / median waiting; throttle days) | | | | |
| 8 | Parallel-work collisions | | | | |
| 9 | Claude Max usage (session / weekly limit used; limit events) | | | I | owner, <date> |

Derived: accepted stories per review hour · accepted ideal days · weekly-limit share per accepted story.

**What changed and why (three lines at most).**
**One proposal for next week**, if any (WIP, scope or process), for the owner to decide.
```
