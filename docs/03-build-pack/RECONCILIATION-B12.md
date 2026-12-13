# Reconciliation record for B-12 (TypeScript with NestJS)

- **Decision:** D-013 in `docs/DECISIONS.md`, decided by the **product owner** on 2026-12-13. The architect
  (`bp-architect`) authored this reconciliation and the ADR edits; it did not make the decision.
- **Stack (as the owner gave it):** React + TS + Vite; NestJS + TS; TS + BullMQ; PostgreSQL 16 + pgvector; Redis;
  OpenAPI; Tailwind + shadcn/ui; Vitest/Jest + Playwright; Docker + OpenTofu.
- **Architect's refinements, not decided:** zod for runtime validation, Vitest everywhere rather than Jest, and the
  ADR-0002 job identity and claiming rule. These are **P-009** in `docs/DECISIONS.md`, awaiting owner confirmation.
- **Condition:** the decision must not change the build-pack contracts or ADRs silently. Every change is listed below.
- **Scope of this record:** `docs/03-build-pack/`, `docs/04-delivery/`, `docs/DECISIONS.md`, `CLAUDE.md` and
  `.claude/agents/`. Discovery and report documents are historical and were not edited (section 3 lists the stale
  statements instead).

## 1. Files changed

| File | What changed | Why | Section changed |
|---|---|---|---|
| `docs/DECISIONS.md` | D-013 row added (product owner). D-013 stack table holds only what the owner stated. D-009 marked superseded for the backend language and the queue. P-002 and P-008 updated. New **P-009** (Proposed): zod, Vitest everywhere, ADR-0002 job claiming. Q-007 closed. Scaffolding blockers: B-01, B-04, D-01; B-02 noted as blocking the Meta filing only. | Record the owner's decision without adding to it, and retire the stale D-009 FastAPI entry. | Decided table; D-013 stack; scaffolding note; Proposed list (P-002, P-008, P-009); Open questions (Q-007) |
| `docs/03-build-pack/adr/0001-backend-language-and-framework.md` | Status set to Accepted by D-013. Header "Owner: Engineering lead (G-A1)" replaced by "Decided by: the product owner" (architect authored only). Context rewritten (review is the constraint under option D; removed the team-size and X-14 sentences, which now sit in the superseded section). Decision driver 1 changed from team capacity to reviewer fluency; drivers re-ordered. Options A and B rewritten (B marked chosen). Decision rewritten to the owner's stack. Test runner subsection added, marked Proposed (P-009); its trade-off line is headed "Cost". Superseded section holds the old rule **verbatim** from `main`, plus the original X-14 context sentence and the two language-specific consequences. Consequences rewritten (zod and the ADR-0002 claiming rule marked Proposed). Revisit triggers rewritten. Links updated (X-14 link relabelled to the superseded section that cites it). | Owner asked for ADR-0001 Accepted with the reasoning and the old rule recorded. | Status; Date; Owner/Decided by; Context; Decision drivers; Options A and B; Decision; Test runner; Superseded section; Consequences; Revisit triggers; Links |
| `docs/03-build-pack/adr/0002-workflow-orchestration.md` | Date and Owner header lines updated for D-013. Context paragraph on D-013 added. New decision driver 6 (one language). Executor changed from Celery to BullMQ (option B chosen). Option C changed from Procrastinate to pg-boss or graphile-worker as the named fallback. Option D merged into B. Decision text and queue-library bullet updated. New subsection **Job identity and claiming**, marked **Proposed — awaiting product-owner confirmation**: job ID = state-machine row ID; claim principle (conditional state transition in Postgres, zero rows ⇒ do nothing) with no SQL example, and a pointer to `contracts/connector-interface.md` §5 as the normative publish claim procedure (policy/pause re-check, reconcile first when `attempt_count > 0`, lease, attempt increment); at-least-once delivery, duplicates prevented by the job key and reconcile-before-retry (ADR-0006), not BullMQ. Consequences rewritten without the "cannot lose or duplicate" overstatement. Executor revisit triggers added. Links added (D-013, ADR-0001). Status stays Proposed. | Owner asked; the queue library is implied by D-013. The claiming rule is the architect's and awaits the owner. | Date; Owner; Context; Decision drivers; Options B to D; Decision; Job identity and claiming; Consequences; Revisit triggers; Links |
| `docs/03-build-pack/contracts/connector-interface.md` | Section 2 (Python `Protocol`) replaced by a removal note. Section 3 TypeScript interface marked normative. Status line and open item G1 closed. Section numbers unchanged so the references to sections 4 to 9 still resolve. | Owner asked: TypeScript normative, Python `Protocol` removed. The 13 operations and the error classes are the same in both forms. | Status; §2; §3; §9 G1 |
| `docs/03-build-pack/adr/0004-model-gateway-and-provider-strategy.md` | Structured output: no Python validator; zod with JSON Schema export, marked **Proposed (P-009)**. | Owner asked to check for Pydantic. ADR-0004 named no Python tool. zod is the architect's choice, so it is flagged. | Decision item 2 |
| `docs/03-build-pack/adr/0013-observability-stack.md` | "OTel SDK" made "OpenTelemetry Node SDK". | Owner asked to change OTel Python to Node. The ADR had no Python reference, so this only names the runtime. | Decision |
| `docs/03-build-pack/adr/0017-modular-monolith-and-api-contract.md` | API service is NestJS. Worker image uses BullMQ. Module rules use lint rules (not import-linter). | Removes FastAPI, Celery and import-linter references. | Decision (Shape); Consequences |
| `docs/03-build-pack/adr/README.md` | Index row 0001 set to Accepted, decision owner "Product owner (B-12, D-013); architect authored" (was "Engineering lead"); row 0002 notes BullMQ; status rule allows a Decided DECISIONS entry to accept an ADR; week-1 line updated. | Keeps the index in step with ADR-0001 and records who decided. | Index rows 0001, 0002; status rule; open items |
| `docs/03-build-pack/BACKLOG.md` | INT-005b: "Celery workers" to "BullMQ workers". BE-001 dependency text notes D-013 and that scaffolding is still blocked by B-01, B-04 and D-01. No sizes, IDs or status changed. | Story text named a Python tool; BE-001 must not read as unblocked. | INT-005b; BE-001 |
| `docs/03-build-pack/PRD.md` | Row 18 (backend language): decided by the product owner (D-013); BE-001 no longer blocked by B-12 but still blocked until B-01, B-04 and D-01 are Decided; owner column "Product owner, 2026-12-13 (reconciliation authored by the architect)" (was "Engineering lead, week 1"). | It said the language was open. | Open-items table, row 18 |
| `docs/03-build-pack/README.md` | Connector interface described as TypeScript (normative). B-12 line marked decided. ADR count line: 0001 and 0017 Accepted. | Stale language text. | Pack index; "Before week 1" |
| `CLAUDE.md` | §2: "Pending B-12" replaced by the owner's stack (tests "Vitest or Jest, plus Playwright"; zod and Vitest everywhere marked Proposed, P-009). Scaffolding line blocks `apps/` until B-01, B-04 and D-01 are Decided. | Owner asked; scaffolding must stay blocked for the other reasons. | §2 |
| `.claude/agents/bp-architect.md` | Validator named as an OpenAPI 3.1 validator (`@redocly/cli lint`) instead of the Python package `openapi-spec-validator`. | Python-specific tool in an agent definition. The Python package still works as a standalone checker (see section 2). | Contract rule |
| `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` | §8 rewritten as decided by the product owner (D-013). Scaffolding blockers: B-01, B-04, D-01; B-02 blocks the Meta filing, not scaffolding. Sprint 0 row: language decided. §11 B-12 row: decided. | Owner asked. | §8; §0 table row; §11 |
| `docs/04-delivery/STATUS.md` | B-12 blocker row replaced by a decided row. Note that scaffolding waits only for B-01, B-04 and D-01, and B-02 blocks the Meta filing. Sprint 0 "Ready once" waits for B-01, B-04 and D-01. | Keep the blocker list consistent everywhere. | Current state; Blockers; Sprint 0 |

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
| `docs/03-build-pack/adr/0005-connector-adapter-boundary.md:47-53` | snake_case operation names (`discover_capabilities`, `find_by_job_key`, `verify_webhook`, `parse_webhook`, ...) | Language-neutral naming notes for the port, not Python code. The TypeScript names (camelCase) are in connector-interface §3. |
| `docs/03-build-pack/contracts/connector-interface.md` §1 (lines 88-102) | snake_case signatures for all 13 operations (`build_authorize_url` ... `map_error`, `find_post`) | §1 is titled "Language-neutral signatures" on purpose. §3 (TypeScript) is normative. |
| `docs/03-build-pack/contracts/connector-interface.md` §4 (line 236), §5 (lines 251, 289, 321), §7 (line 393), §8 (lines 402, 404) | `map_error`, `find_post`, `resolve_connected_account` | Language-neutral operation names in prose and the state diagram; `resolve_connected_account` is a SQL function in `schema.sql`. |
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

## 5. Test-runner choice (Proposed, P-009)

The owner's decision says **"Vitest/Jest + Playwright"**. The architect proposes **Vitest for the API, the web app and
the workers, and Playwright for end-to-end**. This is **P-009** in `docs/DECISIONS.md` and is not decided until the
owner confirms it.

Why Vitest, not Jest for NestJS:
- One runner and one config style across three packages.
- The web app is Vite-based, and Vitest is native to it.
- One mocking and coverage convention for the team.

Cost: NestJS needs decorator metadata in tests, so Vitest needs the SWC transform (`unplugin-swc`). This is a
sprint 0 setup item for `bp-devops`. Fallback, if the transform keeps failing: Jest in the API only. That would be a new ADR.

## 6. Not reconciled (open items, not decided here)

- **B-01 and B-04** (Governed v1 and delivery option D): still proposed. Scaffolding stays blocked.
- **D-01** (human tech lead): not named. Scaffolding stays blocked.
- **B-02** (product name): open. It blocks the Meta business verification filing, not scaffolding.
- **P-009** (architect's refinements: zod, Vitest everywhere, ADR-0002 job identity and claiming): awaiting the
  product owner.
- **Eval harness in TypeScript:** the cost of fewer evaluation libraries is recorded in ADR-0001 and should be checked
  against AI-011 at the week-4 baseline.
- **Discovery and report documents** (section 3) still say Python. They are historical by the owner's condition.

## 7. Review round 1 (bp-reviewer, request changes on `d1cafbe`)

| # | Finding | Fix |
|---|---|---|
| 1 | PRD said BE-001 is unblocked. | PRD row 18 and BACKLOG BE-001 say BE-001 is no longer blocked by B-12 but still blocked until B-01, B-04 and D-01 are Decided. |
| 2 | ADR-0002 dedupe rule written as decided; guarantee overstated. | New ADR-0002 subsection "Job identity and claiming", marked Proposed — awaiting product-owner confirmation: job ID = `publish_jobs.id` (or the relevant state-machine row id); conditional claim `UPDATE ... WHERE id=$1 AND state='queued' RETURNING`, no-op on zero rows. Consequences now say at-least-once delivery; duplicates on the platform prevented by the job key and reconcile-before-retry (ADR-0006), not BullMQ. ADR-0001 consequence and P-009 match. |
| 3 | Decision owner shown as the architect. | ADR-0001 header, ADR index row 0001, PRD row 18 and delivery plan §8 name the product owner as decider; the architect authored only. |
| 4 | D-013 included zod and Vitest, which the owner did not state. | D-013 stack table now holds only the owner's list. zod, Vitest everywhere and the ADR-0002 claiming rule moved to P-009 (Proposed). ADR-0001, ADR-0004 and CLAUDE.md refer to them as Proposed. |
| 5 | Scaffolding blockers inconsistent (B-02). | Delivery plan §8, DECISIONS and STATUS: scaffolding blockers are B-01, B-04 and D-01; B-02 blocks the Meta verification filing, not scaffolding. |
| 6 | Superseded rule condensed. | ADR-0001 superseded section restores the rule verbatim from `main`, plus the original X-14 context sentence and the Temporal TS SDK consequence. |
| 7 | Dangling X-14 link. | The X-14 sentence is back (in the superseded section) and the link is relabelled to point at it. |
| 8 | snake_case names outside the record. | Listed in section 2 (ADR-0005:47-53; connector-interface §1, §4, §5, §7, §8). |
| 9 | Commit attribution. | See section 8. |
| — | Sections missing from the record. | Section 1 rows for ADR-0001 and ADR-0002 now list every rewritten section, and the DECISIONS, PRD, BACKLOG, CLAUDE.md, delivery-plan and STATUS rows reflect this round. |

The file list in section 1 matches `git diff --stat main...HEAD` (16 files). `contracts/openapi.yaml` and
`contracts/schema.sql` are still byte-identical to `main`.

## 8. Commit attribution note

Commit `d1cafbe` has the trailer `Co-Authored-By: Claude Opus 5.5`, but that commit was authored by an agent running
Claude Haiku 5.5. It is left un-rewritten to avoid force-pushing a shared branch. Later commits on this branch carry
the trailer of the model that actually wrote them.

## 9. Review round 2 (bp-reviewer, request changes on `98af7fe`)

| # | Finding | Fix |
|---|---|---|
| N1 | ADR-0002's claim example (`UPDATE ... SET state = 'sending' WHERE id = $1 AND state = 'queued'`) moved any queued row to `sending`, skipping the policy/pause re-check, the `attempt_count > 0` → `reconciling` rule, the attempt increment and the lease that `connector-interface.md` §5 defines. Copied as written, it would allow a duplicate publish and leave crashed sends unrecoverable. | The SQL example is removed, so there is one source of truth. ADR-0002 "Job identity and claiming" now states only the principle (a conditional state transition in Postgres; zero rows changed ⇒ do nothing) and says the publish claim procedure is normative in `contracts/connector-interface.md` §5 (§5.1-§5.3). It lists the steps an implementation must not skip: policy and pause re-check at dequeue, reconcile first when `attempt_count > 0`, the lease (`lease_owner`, `lease_until`) and crash recovery, and the `attempt_count` increment with the `publish_attempts` intent row. Column and state names checked against `contracts/schema.sql`. The section stays Proposed (P-009). |
| nit | ADR-0002 Consequences: "It does not publish twice only because of …" was ambiguous. | Now "It is kept from publishing twice only by …". |
| nit | ADR-0001: "Cost accepted" inside a Proposed section. | Now "Cost". |
| nit | `98af7fe` trailer names Opus 5.5; git cannot verify it. | Not verifiable from the repo, and not rewritten (no force-push). The round-2 commit was written by Claude Opus 5.5 and carries that trailer. The product owner should confirm `98af7fe`'s author model if it matters. |

The file list in section 1 still matches `git diff --stat main...HEAD` (16 files; this round touched only ADR-0001,
ADR-0002 and this record, all already listed). `contracts/openapi.yaml` and `contracts/schema.sql` are still
byte-identical to `main`.
