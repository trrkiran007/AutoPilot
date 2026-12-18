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
   - then the `bp-qa` tests for `risk:high` stories, written and frozen on their own branch (§2.1)
   - then the implementations, each started from its tests' freeze SHA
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
  TestsFirst --> Building: bp-qa tests frozen and reviewed (QA freeze SHA), not merged
  Building --> AgentReview: PR opened from the freeze SHA, CI green
  AgentReview --> Building: bp-reviewer / bp-security request changes
  AgentReview --> HumanReview: approved by agents
  HumanReview --> Building: human requests changes
  HumanReview --> Done: human merges, staging deploy green
  Building --> Blocked: agent needs a product or design decision
  Blocked --> Ready: decision recorded in DECISIONS.md
```

### 2.1 Tests first, `main` green

`bp-qa`'s tests for a `risk:high` story are written and reviewed **before** the implementation starts, but they
never merge to `main` on their own while they fail: a red `main` stops all dispatch (§7). The procedure (adopted
with the I-3 plan, PR #29, decision I3-D14; it replaces the earlier "bp-qa tests merged (failing)" transition):

1. `bp-qa` writes the story's tests from the acceptance criteria and the contract, blind to the implementation, in
   its own worktree on `bp/<story>-qa`, branched from `main`. It opens a **draft** PR that says it does not merge on
   its own.
   Before asking for review, `bp-qa` runs the **full** root `pnpm test` to completion on its branch, covering every
   workspace project, `test:scripts` and `test:contracts`. It also writes a minimal throwaway stand-in implementation
   in a separate worktree, never committed, and runs the full suite against it. Any red outside the new tests means a
   test conflicts with a legitimate implementation, and is fixed before the freeze. The draft PR reports both runs.
   (Added after Wave 0, where three freezes had to be renewed: older ARC-001 tests hard-coded the scaffold-era state,
   and only an implementer's full run found it.)
2. `bp-reviewer` reviews the tests: each assertion traces to an acceptance ID, and each test fails for the right
   reason on `main` (correctly red, red because of a test defect, or unexpectedly green). The delivery lead records
   the reviewed head as the story's **QA freeze SHA** in the dispatch.
3. The implementer's branch starts from the QA freeze SHA. The implementer never edits QA paths.
4. A wrong test is changed only by `bp-qa`, on its QA branch, with the reason and each affected assertion. The
   implementer merges the new QA head, and the implementation PR lists the change.
5. The implementation PR carries the QA commits unchanged, is green on every required check, and is the only merge
   to `main`. The QA draft PR then shows as merged.
6. The implementation PR states the QA freeze SHA and shows that `git diff <freeze SHA> <head> -- <QA paths>` is
   empty, or contains only `bp-qa` commits listed by SHA.

A test suite that spans several stories (for example an end-to-end journey extended milestone by milestone) may
instead merge to `main` outside the required checks and be switched on by the PR that makes it pass. That PR says so,
and switching it on is reviewed as a test change.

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

**Daily snapshots.** Some values cannot be reconstructed on Monday (metric 7). At each daily status check the delivery
lead appends one line to the current week's report file, under "Daily snapshots" (§8.3): the date and time, the PRs
awaiting human review (numbers and age), the oldest waiting PR's age, and whether the throttle (§4) is on. The file is
started on the week's first check and committed with the Monday report; a day with no line is "not sampled".

**Every value carries its class:**
- **M, measured:** read from GitHub, CI or Git, with the command or link that produced it.
- **I, manual input:** supplied by the owner (review hours, Claude usage). Quoted as given, with the date.
- **E, estimate:** the delivery lead's judgement, with its basis in one line.
- A value that was not collected is written "not measured", never filled in.

### 8.1 What it reports

| # | Metric | Definition | Class | Source |
|---|---|---|---|---|
| 1 | Accepted output | Stories merged to `main` this week whose story Definition of Done is met; milestones the owner accepted. Count, and the **estimated story size** of those stories (the sum of their backlog sizes in ideal days: a forecast size, not engineering days actually spent) | M (merged count); E (estimated story size, from the backlog); I (milestone acceptance) | `gh pr list --state merged --search "merged:<from>..<to>"`; `BACKLOG.md` sizes |
| 2 | Delivery cycle time | Per merged PR: dispatch to merge, and PR ready to first human review, and first human review to merge. Median and slowest | M; dispatch time is I if the dispatch record lacks it | `gh pr view <n> --json createdAt,mergedAt,isDraft,reviews` (first human review = earliest `reviews[].submittedAt` by the owner); ready-for-review time from `gh api repos/<repo>/issues/<n>/timeline --paginate --jq '.[] \| select(.event=="ready_for_review") \| .created_at'` (a PR never in draft: `createdAt`); dispatch record in `STATUS.md` |
| 3 | First-pass CI | Share of merged PRs whose **first pushed head** passed all six required checks | M | `gh api repos/<repo>/commits/<first head SHA>/check-runs` |
| 4 | QA rework | Per story: `bp-qa` changes after the QA freeze SHA (§2.1), each with its cause (test defect, spec ambiguity, contract change); and removed or weakened assertions (expected: none) | M (count, from `git log <freeze SHA>..<merge> -- <QA paths>`); E (cause) | Git; the PR's disclosure |
| 5 | Escaped defects | Defects found after merge in work merged in any week, by class: contract, tenant isolation, security, publishing, other | M when an issue or fix PR records it; otherwise "not measured" | GitHub issues and fix PRs that name the merge they correct |
| 6 | Human review hours | Hours the owner spent reviewing and merging | **I only.** Never inferred from PR timestamps | The owner |
| 7 | Review-queue health | PRs awaiting human review at each daily check (most and median); days the throttle (§4) was on; age of the oldest waiting PR; PRs needing more than one revision round | M (from the daily snapshots above; a day with no snapshot is "not sampled") | `gh pr list --state open` at each daily check, recorded in the week's "Daily snapshots" |
| 8 | Parallel-work collisions | Two writers on one file or branch; merge conflicts between concurrent PRs; ownership-check failures; and the rework each caused | M (events); E (rework) | Ownership check runs; merge-conflict records; the dispatch record |
| 9 | Claude Max usage | Two separate figures, never merged. **(a) Account-wide, as context:** share of the current-session and weekly limits used and the limit-reached or rate-limit events, as Settings → Usage shows them. Claude and Claude Code share these limits, so this is the whole account's use (all projects, chat included), and the weekly reset is at the account's own assigned time, which may not match the report's Monday-to-Sunday week. **(b) BrandPilot-specific:** only where Claude's reporting actually attributes usage to BrandPilot sessions; otherwise "not measured" | (a) I: the owner reads Settings → Usage and pastes it with the date and the reset time shown. (b) M only for figures Claude Code itself reports per session for this repository; otherwise "not measured" | The account's usage reporting; Claude Code's per-session usage, where it exists |

**Derived ratios** (each labelled with the classes it combines):
- accepted stories per human review hour (M ÷ I);
- estimated story size accepted per week (E: backlog sizes, not effort spent);
- BrandPilot Claude usage per accepted story (M ÷ M), **only when metric 9(b) is measured**; otherwise "not
  measured". Account-wide usage (9a) is never divided by accepted stories, because it is not attributable to this
  project. This is a usage ratio, not a cost.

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
| 9a | Claude usage, account-wide, context only (session / weekly limit used; limit events; reset time) | | | I | owner, <date> |
| 9b | Claude usage, BrandPilot-specific | not measured | | M or "not measured" | |

Derived: accepted stories per review hour · estimated story size accepted (E) · BrandPilot usage per accepted story (only if 9b is measured).

**What changed and why (three lines at most).**
**One proposal for next week**, if any (WIP, scope or process), for the owner to decide.

## Daily snapshots

| Date, time | Awaiting human review (PR, age) | Oldest waiting | Throttle on? |
|---|---|---|---|
```
