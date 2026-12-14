# BrandPilot AI: delivery plan with Claude Code (option D)

**Date:** 2026-12-13 · **Status:** Proposed. This is a planning hypothesis until calibration gate
G-CAL at the end of week 2.
**Scope:** Governed v1, exactly as in `docs/02-report/DISCOVERY-REPORT.md` §4. The build pack
(`docs/03-build-pack/`) is unchanged. Only *who builds it and how* changes.
**How to run it day to day:** `SPRINT-PLAYBOOK.md`.

---

## 1. What changes when Claude Code builds it

Options A–C in the report assumed human engineers writing every line, at **680 person-days**. With
Claude Code agents writing the code, the work doesn't disappear, but different things limit it.

| Was the limit | Is now the limit | What the plan does about it |
|---|---|---|
| Engineers' typing and implementation time | **Human review and merge**: every PR is read by a person before it lands | Smaller PRs (one story each). Agent review before human review. Human review is concentrated on the risky areas (§6). |
| Hiring and onboarding (option A: 5 hires) | **None**. Agents are available on day 1. | Parallelism is limited by **file ownership**, not headcount (§4) |
| — | **Context and drift**: agents forget between sessions, and can drift from the architecture | The contracts, ADRs, `CLAUDE.md` and the backlog status are the team's memory. CI fails on any drift from the contracts. |
| — | **Self-grading**: an agent judging its own work | Tests are written by a *different* agent (QA) from the acceptance criteria. Review is by a fresh-context agent and then a human. Security testing is done by an **external human** pen tester. |
| — | **Things agents must not or cannot do** (§3) | These stay human, and they are the real critical path |
| Meta verification and App Review (weeks 9–13) | **Unchanged** | Start in week 0. The pilot runs on the publish kit. |

**What Claude Code does not change:** the external calendar (Meta, LinkedIn, counsel, CA, pen test),
the pilot's 30 days, the need for real brand material from ZenStudios, and the need for a person
to be accountable for production.

---

## 2. The virtual team

Each discovery seat becomes a Claude Code subagent defined in `.claude/agents/`. The **main Claude
Code session** acts as the delivery lead and orchestrator: it picks stories, dispatches agents,
collects results and reports to you. Agents never merge to `main`, and they never touch
production.
Each agent runs on the model named in its definition's `model` field (D-017): Opus for `bp-architect`,
`bp-security` and `bp-reviewer`; Sonnet for the others; Haiku only as `CLAUDE.md` §2 "Models" allows.

| Agent | Seat it replaces | Owns (writes) | Never writes |
|---|---|---|---|
| `bp-architect` | Product / Technical Architect | ADRs, `packages/contracts` (OpenAPI), `packages/db` migrations review, module boundaries | Feature code |
| `bp-backend` | Backend Engineer (core) | `apps/api` modules: tenancy, auth, brand, campaigns, approvals, policy, audit, metering | Connector code, UI |
| `bp-ai-engineer` | Backend/AI Engineer #1 | Model gateway, prompt registry, generation and quality roles, the eval harness, `evals/` | Publishing code |
| `bp-integrations` | Backend/AI Engineer #2 | Meta adapter, publish queue and state machine, reconciliation, webhooks, publish kit, outbox relay | Policy engine |
| `bp-frontend-content` | Frontend Engineer #1 | `apps/web` content ops: Command Centre, calendar, editor, approvals, publish queue, pause, audit | Platform screens |
| `bp-frontend-platform` | Frontend Engineer #2 | `apps/web` platform: shell, auth, onboarding, brand profile, channels, settings, usage | Content screens |
| `bp-ux` | UI/UX Designer | Design tokens, component specs, microcopy, accessibility review, wireframe updates | App logic |
| `bp-qa` | QA / Automation | Tests from the acceptance criteria (written before or alongside the feature), the isolation suite, the duplicate-publish kill-point matrix, Playwright E2E | Feature code. Never edits a test to make a feature pass. |
| `bp-devops` | DevOps | `infra/` (OpenTofu), CI workflows, observability config, runbooks | Production apply. It plans; a human applies. |
| `bp-reviewer` | *(new)* | Nothing. Read-only. Reviews each PR against the Definition of Done, contracts and ADRs. | Anything |
| `bp-security` | *(new)* | Nothing. Read-only. Reviews any PR touching auth, RLS, tokens, webhooks, policy, ingestion or prompts. | Anything |

Agent definitions: `.claude/agents/bp-*.md`. Shared rules: `CLAUDE.md`.

---

## 3. People still needed

These roles stay human. The work is either prohibited for an agent, needs a legal person, or is
the accountability that makes the product trustworthy.

| Role | Who | Time | Does |
|---|---|---|---|
| **Product owner** | You | About 1 day a week, plus the gates | Business decisions B-01 to B-12. Accepts each phase gate. Runs the ZenStudios relationship. |
| **Human tech lead and merger** | You, or a BlueMount engineer you name | **0.5–1 FTE**. This is the throughput limit (§5). | Reads and merges every PR. Owns production access, secrets and deploy approvals. Is on call. |
| **Meta / LinkedIn / Google account owner** | You (BlueMount's business admin) | Bursts in weeks 0–2 and 8–12 | Business verification, app creation, App Review submissions and screencasts. Agents prepare the material; a person submits it. Agents never enter credentials. |
| **Counsel** | External | Weeks 0–6 | Trademark search, DPDP roles, privacy notice, terms, DPA, platform deletion terms |
| **Chartered accountant** | External | Weeks 2–6 | GST invoice format, whether prices include GST |
| **Penetration tester** | External, independent | About week 11–13 | **Claude must not be the only security review of code Claude wrote** |
| **ZenStudios pilot team** | ZenStudios | From about week 4 | Real brand material, approvals during the pilot, the baseline metrics |
| Visual design taste-check | You, or a freelance designer | A few hours per screen group | Approves the look that `bp-ux` and the frontend agents produce. Optional, but recommended before the pilot. |

**Compared with the blueprint:** 7.5–8 engineers become **1 accountable human engineer (0.5–1
FTE) plus you**, with external specialists for law, tax and security.

---

## 4. How agents work in parallel without colliding

- **One story = one branch = one git worktree = one PR.** Each implementer agent runs in its own
  worktree.
- **Concurrency is limited by file ownership, not by agent count.** At most one writer per module
  at a time. Planned concurrency is **3–4 implementer agents**:
  - backend
  - integrations
  - one frontend
  - QA writing the next story's tests

  More than that floods human review (§5).
- **Contracts first.** Any change to `openapi.yaml` or `schema.sql` is its own PR, made by
  `bp-architect` and merged before the dependent stories start. Generated clients and types come
  from the contract. CI fails on drift.
- **Tests first for risky stories.** For every story tagged `risk:high` in the backlog, `bp-qa`
  writes the failing tests from the acceptance scenario, and they merge before the implementer
  starts. Risky stories cover tenancy, publishing, policy, pause, metering and webhooks.

---

## 5. Capacity model (hypothesis to calibrate)

| Quantity | Planning assumption | Measured at G-CAL |
|---|---|---|
| Stories in Governed v1 | 206 (backlog), about 180 after the cut lists | — |
| PRs per story | About 1.3 (including fix-ups) | Yes |
| **Human review throughput** | **6–10 PRs a day at 1 FTE**, 3–5 at 0.5 FTE. Risky PRs count double. | **Yes: this is the number that sets the schedule** |
| Agent implementation time per story | Hours, not days. Not the constraint. | Yes |
| Rework rate (PRs bounced by review or CI) | 25–40% | Yes |
| Claude usage cost | **Gap.** It depends on plan and usage tier. Measure it in sprints 1–2 and set a monthly budget. | Yes |

**Implied engineering duration:** about 230 PRs ÷ 6–10 a day ≈ **23–38 review days**, plus rework,
plus the external waits. With a full-time human lead, engineering stops being the critical path.
**Meta and the pen test become it.** At 0.5 FTE, review is the critical path, and the plan below
stretches by about 50%.

**G-CAL at the end of week 2 is mandatory.** It measures review throughput, rework, escaped
defects and cost per merged story on the sprint 1 foundation stories. It then re-forecasts the
plan. Until then, the weeks below are a hypothesis, not a commitment. (Lesson from discovery,
review X-21: no schedule verdict before the work and the throughput are both measured.)

---

## 6. What a person must review, and what can be lighter

| Area | Agent review | Security agent | Human review | Extra |
|---|---|---|---|---|
| Tenancy, RLS, auth, sessions, invitations | ✅ | ✅ | **Line by line** | The isolation suite must pass. Pen test scope. |
| Token vault, OAuth, Meta adapter, webhooks | ✅ | ✅ | **Line by line** | Record/replay against real sandbox responses, never against the agent's memory of the API |
| Publish state machine, reconciliation, outbox | ✅ | — | **Line by line** | The kill-point matrix K1–K6 must pass |
| Policy engine, pause, approvals, audit | ✅ | ✅ | **Line by line** | Pause within 5 seconds (A-11) |
| Model gateway, prompts, ingestion (SSRF), metering | ✅ | ✅ | Careful | The eval gate and the red-team suite must pass |
| UI screens, copy, styling | ✅ | — | **Skim plus screenshot.** The PR includes screenshots for desktop and a 375px phone. | Accessibility checks |
| Docs, tests-only PRs, infra plans | ✅ | — | Skim | A human applies infra |

---

## 7. Phased plan (hypothesis, re-forecast at G-CAL)

The phases and gates come from the report and `DEFINITION-OF-DONE.md`. Week numbers assume a
human lead at about 1 FTE.

| Sprint | Weeks | Agents' work (backlog epics) | Human-only work in parallel | Exit gate |
|---|---|---|---|---|
| **0. Set-up** | 0–1 | `bp-devops`: monorepo scaffold, CI, environments plan. `bp-architect`: contract and codegen pipeline. Agent definitions in use. | **Meta business verification and app created.** Name decision (B-02). Counsel engaged. The human lead is named (D-01). Language decided (B-12, D-013). Test Meta accounts are created by a person. | CI green on an empty app. Agents can open PRs. |
| **1. Foundation** (E1) | 1–2 | Auth, tenancy, forced RLS, migrations from `schema.sql`, audit events, app shell, design tokens. `bp-qa` writes the isolation suite first. | Review. Privacy, terms and data-deletion pages drafted by an agent, signed off by counsel. | **G1** (isolation suite green) **and G-CAL** (measure and re-forecast) |
| **2. Brand and AI core** (E2) | 3–4 | Brand profile (versioned), URL ingestion with an SSRF guard, model gateway (ADR-0004), prompt registry, usage ledger, eval harness and baseline | ZenStudios sends real brand material. You label the first golden set (about 40 examples). | ZenStudios profile approved by ZenStudios |
| **3. Pilot slice** (E3 + caps) | 5–6 | 30-day plan, drafts and variants, approvals, external approval link, **pause, audit export, caps**, **publish kit** | ZenStudios baseline agreed | **G2.** The pilot slice works end to end without Meta. |
| **4. Pilot start, connector in sandbox** (E4 begins) | 7–8 | Meta adapter against test accounts, capability snapshot, publish queue and state machine. `bp-qa`: kill-point matrix. | **The ZenStudios pilot starts on the publish kit (about week 7–8).** A person records the App Review screencasts and submits. | Pilot running and weekly metrics captured |
| **5. Publishing correctness** (E4–E5) | 9–10 | Reconciliation, retries, token expiry handling, metering UI, insights where granted, load soak #1 | Respond to Meta review | **G3:** 200 sandbox publishes, zero duplicates |
| **6. Hardening** (E6) | 11–12 | Restore drill scripts, load soak #2, runbooks, accessibility fixes, pen-test fixes | **External pen test.** Counsel reviews the DPA and privacy notice. | **G4:** pilot readiness for connector publishing |
| **7. Release readiness** | 13–14 | Fixes only | Go/no-go. If Advanced Access is granted, the pilot switches to connector publishing. | **G5.** Business gates B1–B6 as in the report. |

**Hypothesis outcome:**
- The pilot starts around **week 7–8**, compared with weeks 12–14 in option B.
- Governed v1 is code-complete around **week 12**.
- Release is around **week 14**, but only if the **pen test and Meta Advanced Access** both land
  by then.

---

## 8. Backend language under option D (B-12): decided

**Decided by the product owner 2026-12-13 (D-013): TypeScript end to end, with NestJS for the API and BullMQ for the
workers.** ADR-0001's *human skills check* no longer applies under option D. The decision rests on
**what the human reviewer reads fluently**, because review is the limit, and on reuse of BlueMount code.

- **Why:**
  - The reviewer already reviews NestJS daily (Chintu, GetIt, mate).
  - One language across web, API, workers and contracts.
  - Shared generated types.
  - The Anthropic TypeScript SDK is first-class.
- **Consequences (recorded in `docs/03-build-pack/RECONCILIATION-B12.md`):**
  - ADR-0002's queue is **BullMQ**, not Celery. Postgres stays the source of truth; only the executor changes.
  - The eval harness is written in TypeScript.
  - The Python `Protocol` in `contracts/connector-interface.md` is removed. The TypeScript interface is normative.
- **Sprint 0 scaffolding gate: closed 2026-12-14.** B-01 (D-018), B-04 (D-019) and D-01 (D-020, the founder
  at 0.5 FTE) are Decided in `docs/DECISIONS.md`.
- **B-02 (product name)** blocks the Meta business verification filing, not scaffolding.

---

## 9. Guardrails for agent-built software

1. **Agents never get production credentials, real customer tokens or real personal data.** Dev
   and staging use test accounts and synthetic data. ZenStudios material is labelled and used
   with their consent.
2. **Agents never submit anything to Meta, Google, LinkedIn, counsel or customers.** They prepare
   drafts, and a person sends them.
3. **Platform behaviour is never coded from memory.** Integration code is tested against recorded
   real sandbox responses, and every API assumption cites a docs URL and a check date in the PR.
4. **Tests are not edited to pass.** Changing a test needs a reason in the PR and `bp-qa` sign-off.
5. **Every PR states** the story ID, its acceptance scenarios, the contracts touched, a test
   summary, and screenshots for UI work.
6. **`main` is protected.** Merging needs green CI, `bp-reviewer` approval in the PR (plus
   `bp-security` where §6 says so) and a human merge.
7. **Cost guard:** a monthly Claude usage budget, measured at G-CAL, and alerts at 80%.
8. **When an agent is unsure, it stops and asks.** A blocked story goes back to the orchestrator
   with a question. The agent doesn't guess a product decision.

---

## 10. Risks specific to this approach

| Risk | Mitigation |
|---|---|
| Plausible but wrong code passes review | Tests written by a separate agent from the acceptance criteria. Human line-by-line review on risky areas. External pen test. |
| Review fatigue: the human waves PRs through | Cap at 10 PRs a day. Risky PRs reviewed in the morning. Weekly spot audit of 3 merged PRs. |
| Architecture drift across sessions | Contract-first, ADRs, `CLAUDE.md`, contract and isolation checks in CI. `bp-architect` reviews any cross-module PR. |
| The whole team's knowledge is in one person's head | Everything lives in the repo: backlog status, ADRs, runbooks. A second BlueMount engineer shadows reviews from sprint 3. |
| Meta API behaviour differs from the docs | Record and replay sandbox runs. Reconcile before every retry. A feature flag per capability. |
| Usage cost overruns | Budget and alerts. Cheaper models for routine agents if measured quality holds. |

---

## 11. Decisions this plan needs from you

| # | Decision | Proposal |
|---|---|---|
| B-04 | Staffing option: **D (Claude Code)** instead of A, B or C | **Decided: D (D-019, 2026-12-14)** |
| B-12 | Backend language | **Decided: TypeScript / NestJS (D-013, §8)** |
| D-01 | Who is the human tech lead and merger, and for how much time | **Decided: the founder, 0.5 FTE / 20 hours a week (D-020, 2026-12-14)** |
| D-02 | Monthly Claude usage budget | Set at G-CAL from measured cost |
| D-03 | Git hosting: a private GitHub repo under BlueMount (needed for CI and PRs) | Yes |
