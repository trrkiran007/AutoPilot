# Reconciliation record for B-12 (TypeScript with NestJS)

- **Decision:** D-013 in `docs/DECISIONS.md`, decided by the product owner on 2026-12-13.
- **Stack:** TypeScript end to end. NestJS API, BullMQ workers on Redis, React + Vite + Tailwind + shadcn/ui web,
  PostgreSQL 16 with pgvector, Redis, OpenAPI 3.1 contract, Vitest (API, web, workers), Playwright (end to end),
  Docker and OpenTofu.
- **Condition:** the decision must not change the build-pack contracts or ADRs silently. Every change is listed below.
- **Scope of this record:** `docs/03-build-pack/`, `docs/04-delivery/`, `docs/DECISIONS.md`, `CLAUDE.md` and
  `.claude/agents/`. Discovery and report documents are historical and were not edited (section 3 lists the stale
  statements instead).

## 1. Files changed

| File | What changed | Why | Section changed |
|---|---|---|---|
| `docs/DECISIONS.md` | D-013 row added with the stack table. D-009 marked superseded for the backend language and the queue. P-002 and P-008 updated. Q-007 closed. | Record the owner's decision and retire the stale D-009 FastAPI entry (ADR-0001 context). | Decided table; D-013 stack; Proposed list; Open questions |
| `docs/03-build-pack/adr/0001-backend-language-and-framework.md` | Status set to Accepted (TypeScript, NestJS). Reasoning rewritten: review is the constraint under option D, reviewer fluency, one language, BlueMount reuse, TS Anthropic SDK. Test runner chosen (Vitest). Old skills-check rule kept as a superseded section. | Owner asked for ADR-0001 Accepted with the reasoning and the old rule recorded. | Status; Decision; Superseded section; Consequences |
| `docs/03-build-pack/adr/0002-workflow-orchestration.md` | Executor changed from Celery to BullMQ on Redis. Postgres state machine, outbox and SKIP LOCKED scheduler kept as source of truth. Postgres-only alternative replaced by pg-boss or graphile-worker as the named fallback (Procrastinate is Python). Consequences and revisit triggers updated. Status stays Proposed. | Owner asked; queue library is implied by D-013 and stated as such. Added design rule: a BullMQ job carries a job ID and dedupe key only, and the scheduler re-enqueues due rows whose job is missing. | Context; Options B to D; Decision; Consequences; Revisit triggers |
| `docs/03-build-pack/contracts/connector-interface.md` | Section 2 (Python `Protocol`) replaced by a removal note. Section 3 TypeScript interface marked normative. Status line and open item G1 closed. Section numbers unchanged so the references to sections 4 to 9 still resolve. | Owner asked: TypeScript normative, Python `Protocol` removed. The 13 operations and the error classes are the same in both forms. | Status; §2; §3; §9 G1 |
| `docs/03-build-pack/adr/0004-model-gateway-and-provider-strategy.md` | Structured output names zod, with JSON Schema export. | Owner asked to check for Pydantic. ADR-0004 did not name Pydantic or any Python tool; the note names the TypeScript equivalent so the choice is visible. | Decision item 2 |
| `docs/03-build-pack/adr/0013-observability-stack.md` | "OTel SDK" made "OpenTelemetry Node SDK". | Owner asked to change OTel Python to Node. The ADR had no Python reference, so this only names the runtime. | Decision |
| `docs/03-build-pack/adr/0017-modular-monolith-and-api-contract.md` | API service is NestJS. Worker image uses BullMQ. Module rules use lint rules (not import-linter). | Removes FastAPI, Celery and import-linter references. | Decision (Shape); Consequences |
| `docs/03-build-pack/adr/README.md` | Index row 0001 set to Accepted; row 0002 notes BullMQ; status rule allows a Decided DECISIONS entry to accept an ADR; week-1 line updated. | Keeps the index in step with ADR-0001. | Index; status rule; open items |
| `docs/03-build-pack/BACKLOG.md` | INT-005b: "Celery workers" to "BullMQ workers". BE-001 dependency text notes D-013. No sizes, IDs or status changed. | Story text named a Python tool. | INT-005b; BE-001 |
| `docs/03-build-pack/PRD.md` | Row 18 (backend language) closed as decided. | It said the language was open. | Open-items table, row 18 |
| `docs/03-build-pack/README.md` | Connector interface described as TypeScript (normative). B-12 line marked decided. ADR count line: 0001 and 0017 Accepted. | Stale language text. | Pack index; "Before week 1" |
| `CLAUDE.md` | §2: "Pending B-12" replaced by the decided stack. Scaffolding line now blocks `apps/` until B-01, B-04 and D-01 are Decided. | Owner asked; scaffolding must stay blocked for the other reasons. | §2 |
| `.claude/agents/bp-architect.md` | Validator named as an OpenAPI 3.1 validator (`@redocly/cli lint`) instead of the Python package `openapi-spec-validator`. | Python-specific tool in an agent definition. The Python package still works as a standalone checker (see section 2). | Contract rule |
| `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` | §8 rewritten as decided (D-013). Sprint 0 row: language decided. §11 B-12 row: decided. | Owner asked. | §8; §0 table row; §11 |
| `docs/04-delivery/STATUS.md` | B-12 blocker row replaced by a decided row. Sprint 0 "Ready once" now waits for B-01, B-04 and D-01. | Blockers are now B-01, B-04, D-01 and B-02. | Blockers; Sprint 0 |

**Count: 15 files changed** (plus this new file, `docs/03-build-pack/RECONCILIATION-B12.md`, which is 16 in the PR).

Not changed: `contracts/openapi.yaml`, `contracts/schema.sql`, ADR-0003, 0005 to 0012, 0014 to 0016, 0018,
`.claude/agents/` other than `bp-architect.md`, `docs/03-build-pack/DEFINITION-OF-DONE.md`, `docs/04-delivery/SPRINT-PLAYBOOK.md`.

## 2. Hits intentionally left

| Location | Hit | Why it is left |
|---|---|---|
| `contracts/openapi.yaml` | No language hit. Contains "Developers generate code from this file", which is neutral. | Contract must stay language-neutral. Validated with no change (section 4). |
| `contracts/schema.sql` | No language hit. Mentions pgvector and PostgreSQL 16, both neutral. | Contract must stay language-neutral. Parses with no change (section 4). |
| `docs/03-build-pack/README.md:20` | "Validated with `openapi-spec-validator`." | A record of the validation run on this file. The tool is a standalone checker, not a product dependency, and this PR re-runs it. |
| `docs/03-build-pack/adr/0005-connector-adapter-boundary.md:17` | "parse_webhook in its protocol" | The word means the adapter's contract in general, not a Python `Protocol`. |
| `docs/03-build-pack/adr/0011-frontend-state-realtime-session.md:35` | "custom reconnect protocol" | A WebSocket protocol. Not a language reference. |
| `docs/03-build-pack/adr/0003`, `0006`, `0008`, `0012` | pgvector, Redis, ElastiCache, Redis locks | Neutral infrastructure. Redis and pgvector are part of the D-013 stack. |
| `docs/03-build-pack/adr/0001-backend-language-and-framework.md` (options A, superseded section) | FastAPI, Celery, Pydantic, import-linter | This is the recorded option and the superseded rule, kept on purpose. |
| `docs/03-build-pack/adr/0002` (Option C wording) | Procrastinate | Listed in the record as the replaced option, not as the choice. |
| `docs/03-build-pack/BACKLOG.md` | Story sizes, IDs, dependencies other than BE-001 | Owner said not to change them. |
| `docs/03-build-pack/DEFINITION-OF-DONE.md`, `docs/04-delivery/SPRINT-PLAYBOOK.md` | No Python tool named. | Nothing to change. |
| `docs/00-inputs/*.pdf` | Blueprint says FastAPI (§5, §21). | The source document. Not edited. |

## 3. Stale statements in discovery and report (not edited; historical record)

These are background or report text. They are now superseded by D-013. They are not edited, per the owner's condition.

- `docs/02-report/DISCOVERY-REPORT.md:328-329` (Backend language FastAPI or NestJS; Celery workers), `:430` (B-12 open, week 1).
- `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md:27` (X-11, Celery).
- `docs/02-report/summary.html:194, 241` (B-12 open; "18 ADRs" summary).
- `docs/01-discovery/product/architecture.md:15-16, 63-90, 94-118, 137, 260, 284, 318-341, 361` (Python + FastAPI, Celery, Pydantic, import-linter, container diagram).
- `docs/01-discovery/product/adr-candidates.md:12-35` (ADR-001 "Decided for Python/FastAPI"; ADR-002 option (b) Celery; Pydantic output schemas).
- `docs/01-discovery/BRIEF.md:22-23, 59` (Python FastAPI; Celery).
- `docs/01-discovery/devops/ci-cd-and-governance.md:15, 29, 42-51, 69` (ruff, pytest, Testcontainers, Alembic, pip-audit, import-linter).
- `docs/01-discovery/devops/observability-and-slos.md:9` (OpenTelemetry SDK in FastAPI).
- `docs/01-discovery/devops/infrastructure-plan.md:58-70, 102, 133` (Celery option; FastAPI API service; Python lock files).
- `docs/01-discovery/integrations/connector-adapter-design.md:7, 23-26, 209` (interface written as Python `Protocol`s).
- `docs/01-discovery/frontend/frontend-architecture.md:469` (generated spec "from FastAPI").
- `docs/01-discovery/ai/agent-workforce.md:290` (AI-004, Celery vs Temporal).
- `docs/01-discovery/qa/test-strategy.md:16, 50, 134-139` (FastAPI; pytest, Hypothesis, testcontainers, schemathesis, Celery eager mode, pip-audit).
- `docs/01-discovery/qa/critical-risk-tests.md:23, 347` (G-T14: Temporal vs Celery `acks_late`).
- `docs/01-discovery/qa/qa-plan-by-phase.md:119, 359, 394` (Temporal or Celery).

## 4. Validation output (contracts)

Baseline (before edits) and after edits give the same result. The contract files are byte-identical to `main`
(`git diff --quiet` on both files returns 0).

```
openapi-spec-validator (throwaway venv): OK, OpenAPI 3.1.0
@redocly/cli lint docs/03-build-pack/contracts/openapi.yaml: "Your API description is valid", 135 warnings (same as baseline)
pglast.parse_sql docs/03-build-pack/contracts/schema.sql: parses, 166 statements
```

`schema.sql` was not run against a live PostgreSQL in this PR (no `psql` or `pg_ctl` on this machine). The parse
check is a syntax check only. The RLS self-check and the 21 isolation checks noted in the build-pack README need a
throwaway PG 16 run, which belongs to the sprint 0 migration story.

## 5. Test-runner choice

**Vitest for the API, the web app and the workers. Playwright for end-to-end.**

Why Vitest, not Jest for NestJS:
- One runner and one config style across three packages.
- The web app is Vite-based, and Vitest is native to it.
- One mocking and coverage convention for the team.

Cost accepted: NestJS needs decorator metadata in tests, so Vitest needs the SWC transform (`unplugin-swc`). This is a
sprint 0 setup item for `bp-devops`. Fallback, if the transform keeps failing: Jest in the API only. That would be a new ADR.

## 6. Not reconciled (open items, not decided here)

- **B-01 and B-04** (Governed v1 and delivery option D): still proposed. Scaffolding stays blocked.
- **D-01** (human tech lead): not named. Scaffolding stays blocked.
- **B-02** (product name, before the Meta filing): open.
- **Eval harness in TypeScript:** the cost of fewer evaluation libraries is recorded in ADR-0001 and should be checked
  against AI-011 at the week-4 baseline.
- **Design rule added to ADR-0002:** a BullMQ job holds only a job ID and a dedupe key, and the scheduler re-enqueues
  due rows whose job is missing. This is a new design detail that the owner should confirm, since the brief only named
  the executor.
- **Discovery and report documents** (section 3) still say Python. They are historical by the owner's condition.
