# Sprint playbook: running the BrandPilot team in Claude Code

This is how a sprint actually runs. It goes with `CLAUDE-CODE-DELIVERY-PLAN.md`.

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
`subagent_type` is `bp-<seat>` and `isolation` is `worktree`. The prompt names:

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

## 7. When something goes wrong

| Situation | What the delivery lead does |
|---|---|
| An agent says it's blocked on a product decision | Stop the story. Add the question to `DECISIONS.md`. Ask you. |
| CI is red on `main` | Stop all dispatch. `bp-devops` or the owning agent fixes it first. |
| Two agents need the same file | Serialise the stories. Never let both write it. |
| An isolation, pause or duplicate-publish test fails anywhere | **Stop and tell you.** These follow the report's stop conditions. |
| An agent proposes changing a test to make code pass | Refuse unless `bp-qa` agrees and the PR explains why |
