# BrandPilot AI — Test Strategy

Owner: QA / Automation seat. Date: 2026-12-13. Status of this document: **Proposed** unless marked otherwise.

Legend: **Decided** = blueprint or DECISIONS.md already settled it. **Proposed** = QA recommendation. **Gap** = unknown; owner named and a closing action given.

Blueprint references are `§n` (see `docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf`). Decision references are `D-nnn` and `Q-nnn` from `docs/DECISIONS.md`.

Platform facts (Meta, LinkedIn, YouTube, LLM vendors) are written from working knowledge, **not re-verified on 2026-12-13**. Every platform fact below is a Gap until someone checks the current developer documentation and records the URL and date. See G-T13.

---

## 1. Scope and starting point

**Decided**
- Modular monolith (FastAPI) + async workers, React/TS frontend, PostgreSQL + pgvector, Redis, object storage, all AI calls via a model gateway (§5). Backend language is still open (Q-007); test tooling in this document assumes Python. If Q-007 lands on NestJS, the pyramid and gates stay the same; only the tool names change.
- Meta (Instagram, Facebook) is the only connector in V1 publishing scope, weeks 7–9 (§10, §11). LinkedIn, YouTube and WhatsApp get capability-matrix tests only, no publish tests, until a later phase.
- Nothing is published to real audiences during testing (§11 "never promise", D-011).

**Proposed**
- Test every §18 V1 criterion and every §14 control with at least one automated test that runs in CI or in a scheduled staging job. A criterion with only a manual test is not "tested".

**Gap**
- G-T01: There is no code yet. Repo contains docs only. Owner: Architect. Close: skeleton repo with CI, so the test pyramid can be wired at week 1.

---

## 2. Test pyramid for this system

```mermaid
flowchart TB
  subgraph Pyramid
    E2E["E2E (Playwright) ~5%<br/>golden paths, pilot journey"]
    CT["Contract: OpenAPI FE-BE, connector adapters vs recorded platform responses ~15%"]
    INT["Integration: real Postgres+pgvector, Redis, worker, mock platform, mock LLM ~25%"]
    UNIT["Unit: policy rules, schedulers, state machines, prompt builders, validators ~55%"]
    AIE["AI eval harness (separate track, gated in CI) — see ai-quality-gates.md"]
    SEC["Security & isolation suites (cross-cutting, every PR touching data or auth)"]
    LOAD["Load/failure (nightly staging, pre-release)"]
  end
```

Ratios are targets for test count and run time, not coverage percentages. **Proposed.**

| Layer | What it covers here | Runs | Blocks merge? |
|---|---|---|---|
| Unit | Policy rule evaluation, quiet-hours and frequency math, IST/UTC conversion, state machines (content item, publish job, approval, connection health), prompt template rendering, output schema validators, usage-metering arithmetic, idempotency-key construction | Every PR | Yes |
| Integration | Repository and service code against real PostgreSQL (testcontainers, with pgvector image) and Redis. Worker tasks against real queue. Publish pipeline against the Meta mock server. Model gateway against a stub provider with fault injection. RLS policies applied | Every PR (subset) and full nightly | Yes (subset per PR, full nightly) |
| Contract (connector) | Each platform adapter is tested against **recorded** platform responses (cassettes) for: create media container, publish, status poll, token debug, error codes (rate limit, token expired, permission missing, media rejected), webhook payloads. Cassettes are re-recorded from the sandbox on a schedule and diffed | Every PR (replay); nightly (live sandbox re-record and diff) | Yes for replay; nightly diff opens a ticket |
| Contract (FE↔BE) | Generated OpenAPI from FastAPI is the source of truth. CI checks: (a) breaking-change diff vs `main` (e.g. oasdiff) blocks merge within `/api/v1`; (b) generated TS client compiles; (c) schemathesis property tests against the running API using the schema; (d) every FE call site uses a generated type (lint rule) | Every PR | Yes |
| E2E (Playwright) | Onboarding (7 steps, §9), brand review/edit, campaign and calendar, approval round-trip, schedule-to-publish on Meta mock, emergency pause, inbox reply escalation, usage limit banner. Runs on staging with the Meta test app and mock LLM for deterministic cases; a small set runs with real LLM on a schedule | PR: smoke set (≤10 min). Nightly: full | Smoke blocks merge; full blocks release |
| Security | Cross-tenant isolation suite (see critical-risk-tests.md §2), authz matrix, webhook signature and replay, secrets-in-logs scan, dependency audit, SAST, DAST baseline, prompt-injection suite (also in AI gates) | PR: SAST, secret scan, deps, isolation suite. Nightly: DAST on staging. Pre-release: external pen test | Isolation suite and SAST block merge |
| Load / failure | Realistic mix per §14 (generation, asset upload, scheduling, webhooks, analytics reads, inbox). Fault injection: Redis down, Postgres failover, worker kill mid-publish, Meta 429/5xx, LLM provider timeout, object storage outage | Nightly soak (short); pre-release full run; pilot week 1 | Blocks release, not merge |
| AI evaluation | Golden sets per agent, judge-based rubric scoring, red-team set, regression thresholds | PR touching prompts/models/gateway config; nightly full | Yes for prompt/model changes (see ai-quality-gates.md) |

**Gap**
- G-T02: Load test targets (concurrent tenants, accounts, posts/day, inbox events/hour) are not in the blueprint. Owner: Product + Architect. QA proposes starting point in §8 below; this must be ratified before week 14.

---

## 3. Environments

| Env | Purpose | Data | Platform connectivity | AI | Who deploys |
|---|---|---|---|---|---|
| **dev** (local, docker compose) | Unit and integration, engineer loop | Synthetic fixtures, reset per run | Meta mock server, cassette replay only | Stub provider, fixed responses | Each engineer |
| **CI** (ephemeral) | Every PR: unit, integration, contract replay, isolation, SAST | Testcontainers, fresh per job | Mock only, never live | Stub + recorded | Pipeline |
| **staging** | E2E, nightly live sandbox contract checks, load/failure, pilot rehearsal, UAT | Synthetic tenants only (see §4). No production data, ever | Meta **test app** in development mode, test users, test pages, private test Instagram Professional account, sandbox LLM keys with a hard monthly spend cap | Real model provider with spend cap, plus stub for deterministic suites | Pipeline on merge to `main`; manual approval for pilot-affecting changes |
| **pilot-prod** (ZenStudios, D-010) | Real customer, approval required for every post | Real ZenStudios brand data, consented | Real Meta app in Live mode (only after App Review and Advanced Access for the required permissions; Gap G-T04) | Production key, metered | Deployment approval by Product owner + Architect (§16) |
| **prod** (later tenants) | Real customers | Real | Real | Real | Same gates as pilot-prod plus rollback rehearsal |

**Proposed**
- Staging and prod must not share credentials, Meta apps, webhook secrets or R2 buckets. A test that passes in staging cannot reach a production Meta app. Enforced by config tests that fail if the staging Meta app ID matches the production one.
- **Synthetic checks in prod are read-only.** They call token-debug and capability probes and check that queues drain. They never create a post, reply or message. Publish verification in prod happens only through real approved content.

**Gap**
- G-T03: Whether any Meta sandbox or "unpublished" mode exists for Instagram posting. Instagram has no equivalent of a payments sandbox to my knowledge, so harmless posts on a private test account may be public. Owner: Integrations. Close: check Meta docs and record the answer. Until then, every live publish test uses a test account with no real audience and content tagged `[QA-TEST]` in the caption, and the test publishes only from a fixed allowlist of test accounts.
- G-T04: Meta App Review and Business Verification timelines. Pilot needs Instagram and Facebook publishing permissions with Advanced Access for real customer accounts. Without that, the pilot cannot publish through the API and the blueprint's "approved official integration" criterion (§18.3) is blocked. Owner: Integrations. Close: confirm permissions, review requirements and timelines with the submission date in the plan.

---

## 4. Test data strategy

**Decided**
- Tenant data is tenant-scoped everywhere (§6). Test fixtures are tenant-scoped too.
- No production data in non-production environments (blueprint §14 data protection; DPDP Act 2023 minimisation, §14).

**Proposed**
- **Synthetic tenants.** Four standard fixture tenants, committed to the repo as seed files:
  - `T-A` "Sample Interiors Hyderabad" (a fake interiors business, modelled on the pilot's shape but with invented facts; no real ZenStudios content).
  - `T-B` a second interiors business in the same city, to test confusion risk and cross-tenant access.
  - `T-AG` an agency tenant with two client workspaces (`C-1` linked, `C-2` unlinked), for agency relationship tests.
  - `T-EMPTY` a fresh tenant with no brand profile, for onboarding and empty-state tests.
- **Brand fixtures** include deliberately tricky rules: a prohibited-claims list ("guaranteed", "lowest price in Hyderabad", "ISO certified"), an offer with an expiry date, a product with a price that changes mid-test, and a testimonial list that is empty (to test fabricated testimonials).
- **Inbound message corpus** (for Engagement): English, Hindi, Telugu, Hinglish, code-mixed and transliterated text, emoji-only, spam, abuse, legal threat, refund demand, safety complaint, crisis, positive praise, questions about price and availability. Labelled by two humans; disagreements go to a third reviewer. Stored in `qa/fixtures/` (to be created by QA in week 3; not created yet).
- **Platform recordings** (cassettes) are scrubbed of access tokens, user IDs and page IDs before commit. A pre-commit hook and a CI check fail if a cassette contains a token-shaped string.
- **Object storage fixtures** are small synthetic images and a few short videos made for the test, never stock or customer media without a licence.
- **Time.** Tests take a controllable clock. Scheduling and quiet-hours tests never use wall-clock time. Each test sets tenant timezone and "now" explicitly (see critical-risk-tests.md §8).

**Gap**
- G-T05: Who owns the pilot's real brand data and consent record. Needed before any ZenStudios content is used even in staging (DPDP, §14). Owner: Product + Legal. Close: signed pilot agreement covering staging use.
- G-T06: Whether a synthetic LLM fixture set is acceptable as the eval baseline, or whether the baseline must come from ZenStudios-approved content. Owner: AI seat + Product. Close: decision on the eval baseline (see ai-quality-gates.md).

---

## 5. Testing against social platforms without posting to real audiences

| Platform | Test mechanism | Caveat | Status |
|---|---|---|---|
| Meta (Instagram, Facebook) | (1) Meta test app in development mode with test users and test pages; (2) recorded cassettes for every endpoint used; (3) local Meta mock server with fault injection (429, 5xx, timeouts, duplicate webhook delivery, container stuck IN_PROGRESS, partial success); (4) for live tests, a dedicated test Facebook Page and a dedicated Instagram Professional account used only by QA, with `[QA-TEST]` tagging | Development-mode apps only work for app roles and test users. Whether an unpublished Page or a private Instagram account can receive API posts without public visibility needs checking (G-T03). Graph API version changes break cassettes; pin the version | Proposed; G-T03, G-T04 |
| LinkedIn | Mock server and cassettes only in V1. Live test on a private test organisation page if one can be obtained | Not in V1 publish scope (§11). Capability matrix tests only | Gap G-T07 |
| YouTube | Mock and cassettes. Live uploads use `privacyStatus: private` (or `unlisted`) and are deleted after the test | Upload quota is a limited daily budget; a single video upload uses a large share of the default daily quota (I recall 1,600 units; verify). Keep live YouTube tests to a weekly run | Gap G-T08; not in V1 |
| WhatsApp Business | Mock only. Test with a test phone number from Meta if Business onboarding is set up | Opt-in and template rules (§11) need their own test cases; a messaging product is not a posting channel | Out of V1 scope |
| LLM providers | Stub provider for deterministic tests; real provider in staging with spend caps for eval and smoke | Real calls cost money and are non-deterministic; eval uses temperature 0 where the provider allows it and multiple samples otherwise | Proposed |

**Rule (Proposed):** any test that could publish, reply, message or follow on a real platform account must reference an account ID from the test allowlist, and the connector refuses to call the platform if the account ID is not on the allowlist in non-prod. This is a code-level guard, not a convention.

---

## 6. Environment-to-gate mapping

```mermaid
flowchart LR
  PR[Pull request] --> U[Unit] --> I[Integration subset] --> C[Contract replay] --> S[Isolation + SAST + secrets] --> SM[E2E smoke]
  SM --> M[Merge to main]
  M --> ST[Staging deploy] --> N[Nightly: full E2E, live sandbox contract diff, load soak, DAST, AI full eval]
  N --> R[Release candidate] --> RG[Release gates: pen test findings closed, load targets met, pilot checklist]
  RG --> P[Pilot prod, approval-required]
```

---

## 7. Tooling (Proposed; each needs an ADR-level acceptance by the Architect)

- Backend: pytest, Hypothesis (property tests for policy rules and schedulers), testcontainers (PostgreSQL with pgvector, Redis), schemathesis (OpenAPI-driven fuzzing), respx or responses (HTTP stubs).
- Frontend: Vitest + React Testing Library for components; Playwright for E2E and visual checks; axe-core for accessibility checks on the five-state screens.
- Contract: VCR-style cassette recorder for HTTP (e.g. vcrpy with custom scrubbers), oasdiff for OpenAPI breaking changes, openapi-typescript for generated client.
- Workflow: Temporal test server if Temporal is chosen (Q-006), otherwise Celery in eager and real-broker modes. The choice changes the duplicate-publish test design (see critical-risk-tests.md §1).
- Load: k6 (scripts in JS, separate from app code).
- Security: Semgrep (SAST), gitleaks (secrets), pip-audit and npm audit, OWASP ZAP baseline against staging.
- AI evaluation: a small in-repo harness first; a third-party eval framework only if it earns its place (Gap G-T09).
- Observability assertions: OpenTelemetry in-memory exporter in tests, so tests assert that spans and audit events exist for each action.

**Gap**
- G-T09: Choice of AI eval framework. Owner: AI seat. Close: spike of two options, 2 days, in week 3.

---

## 8. Load and failure test targets (Proposed starting point; ratify under G-T02)

| Metric | Proposed target | Source of target |
|---|---|---|
| Scheduled post dispatch lag (due time to submitted-to-platform) | p95 < 60 s; p99 < 180 s | Typical scheduler tolerance; to be confirmed with Product |
| Emergency pause effect on queued (not yet submitted) jobs | All blocked within 5 s of pause request; no new platform call after 5 s | QA proposal, see critical-risk-tests.md §6 |
| Emergency pause effect on in-flight platform calls | Cannot be recalled. Report as "submitted before pause" with platform ID if it succeeds | Platform reality, Decided by necessity |
| Webhook ingest ack | p95 < 2 s; processing asynchronous; zero events lost after 1 worker kill | QA proposal |
| API read p95 under pilot-scale load | < 400 ms at 100 concurrent users | QA proposal |
| AI draft generation p95 | < 30 s for a 5-platform campaign batch; per-item timeout enforced | QA proposal, depends on provider |
| Scale used for soak | 200 tenants, 2,000 connected accounts (synthetic), 50 posts/min scheduled, 500 webhook events/min, 100 inbox events/min | QA proposal. Gap G-T02 |

Failure drills (each has a pass criterion in qa-plan-by-phase.md): Postgres failover; Redis restart; worker SIGKILL during publish; Meta 429 burst; Meta 5xx for 10 minutes; LLM provider timeout; LLM provider returns invalid JSON; R2 unavailable; clock skew of 5 minutes between API and worker.

---

## 9. Ownership and cadence

- QA owns: test strategy, isolation and security suites (with Security reviewer), E2E, load and failure runs, AI eval harness operation (with AI seat), release checklist.
- Developers own unit and integration tests for their code. A PR without tests for changed policy, publish, auth or tenancy code is not reviewable.
- **Gap G-T10 — capacity.** The blueprint staffs one QA engineer for 7.5–8 FTE (§10). That is not enough for E2E, isolation, contract, AI evals, load and pen-test liaison at the same time. Owner: Product. Close: decide between a second QA/SDET hire from week 6, or a named quality champion per squad with QA building the harness. Recommendation: the second option plus an external pen test budget.

---

## 10. Items to challenge in the blueprint

1. **§5 and §14 name tenant isolation and RLS as "where appropriate".** For this product, cross-tenant leakage is the highest-severity risk (§17). QA proposes RLS on every tenant-scoped table by default, with an explicit exemption list reviewed by the Architect. This is what makes the isolation suite meaningful. **Proposed; needs Architect decision.**
2. **§14 mentions "load testing" but §10 places all hardening in week 16.** Load and failure testing that late cannot change architecture. QA proposes a soak in week 9 (first publish path) and week 13 (inbox), with a full run in week 16. **Proposed.**
3. **§4 says approvals and quiet hours are enforced, but §9 and §18 say nothing about timezone.** Indian SMEs schedule in IST, but agencies may later add non-IST clients and the product's "international expansion" will hit DST. Blueprint silent. QA's test matrix covers this from week 6. **Gap G-T11; owner Product.**
4. **§18 criteria are not testable as written** (e.g. "generate … editable drafts" has no quality bar). QA rewrites them in acceptance-criteria.md. **Proposed.**
5. **Sequencing risk.** Publishing (weeks 7–9) comes before the Approval Centre (weeks 10–11), yet §3 and §4 require approval gates before any publish. QA's gate: no publish code path can be merged to `main` without the approval check; a test enforces it from week 7. **Proposed.**
6. **Usage metering and plan entitlements land in weeks 14–15**, but AI generation starts in weeks 3–6. Unmetered AI calls during build and pilot mean hard quotas cannot be tested. QA asks for metering in the model gateway from week 3. **Proposed.**
7. **Duplicate publish protection is named (§6, §13, §17) but not specified.** Meta's publishing flow (create container, poll, publish) is not obviously idempotent from our side. Retries after a timeout may double-post. See critical-risk-tests.md §1 for the proposed design. **Proposed; needs connector research (G-T13).**
8. **Raw webhook payload retention (§6)** conflicts with deletion requests under DPDP unless the retention job is itself tested. **Proposed.**
9. **Backups (§18.9) have no RPO/RTO.** QA cannot write a restore test without targets. **Gap G-T12; owner DevOps.**
10. **Inbox and analytics scope is an open question (Q-010).** QA will not write inbox acceptance tests until the permitted surfaces are confirmed.

---

## 11. Platform-fact verification list (must close before ticketing connector tests)

**Gap G-T13** — Owner: Integrations. For each item, record the current doc URL and the date checked in `docs/01-discovery/integrations/`:
- Meta: permissions needed for Instagram and Facebook publishing and comments; Advanced Access requirements; whether a container publish call can be retried safely; the publish rate limit per account per rolling 24 hours; whether webhook signatures carry a timestamp (QA believes they do not, which changes replay defence); token lifetimes (long-lived user tokens and page tokens); data deletion callback requirement for apps.
- Instagram: which account types can publish via API; media format limits.
- YouTube: quota cost of upload and list calls; privacy status options.
- LinkedIn: the current product tiers that permit posting and reading comments.
- X (Twitter): paid and tiered (BRIEF); out of V1 scope; do not test.
- TikTok: banned in India (BRIEF); out of scope for India launch.
