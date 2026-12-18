# Decisions and open questions

Every entry is marked **Decided**, **Proposed** or **Gap**. "Blueprint §n" refers to
`docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf`.

## Decided

| ID | Date | Decision | Source |
|---|---|---|---|
| D-001 | 2026-12-13 | This is a product of its own, not a custom social media scheduling tool. | Business |
| D-002 | 2026-12-13 | It is positioned as an autonomous marketing operations system, not an AI content generator. | Business |
| D-003 | 2026-12-13 | Discovery is staffed to mirror the build team (7.5–8 FTE across 6 seats). | Business |
| D-004 | 2026-12-13 | BlueMount Software owns it as a standalone product brand. | Blueprint §21 |
| D-005 | 2026-12-13 | Initial market is India, with international expansion to follow. | Blueprint §21 |
| D-006 | 2026-12-13 | Customer segments are SMEs and digital marketing agencies. | Blueprint §21 |
| D-007 | 2026-12-13 | Operating model: human approval by default, plus controlled autopilot governed by policies. | Blueprint §21 |
| D-008 | 2026-12-13 | Delivery: multi-tenant SaaS with agency client workspaces, and white-label as an option. | Blueprint §21 |
| D-009 | 2026-12-13 | Architecture direction: React/TS, FastAPI, PostgreSQL, Redis, object storage, modular monolith with async workflows. **Superseded for the backend language and the queue by D-013 (2026-12-13).** The other parts stand. | Blueprint §21 |
| D-010 | 2026-12-13 | First pilot customer is ZenStudios Interiors (Hyderabad, residential interiors): 30 days on Instagram and Facebook, with approval required for every post. | Blueprint §13 |
| D-011 | 2026-12-13 | Publish only through official APIs or approved providers. No scraping and no browser automation. | Blueprint §2, §11 |
| D-012 | 2026-12-13 | Code lives in the private GitHub repo `trrkiran007/AutoPilot` (answers D-03). | Business |
| D-013 | 2026-12-13 | **B-12, backend language: TypeScript end to end, with NestJS for the API and BullMQ for workers.** The stack is below. This closes Q-007 and supersedes D-009 for the backend language and the queue (Celery is removed). Review is the constraint under delivery option D, and the human reviewer reads NestJS daily. Reconciled in ADR-0001, ADR-0002, ADR-0004, ADR-0013, ADR-0017, the connector interface and the agent definitions; see `docs/03-build-pack/RECONCILIATION-B12.md`. | Product owner (B-12) |
| D-014 | 2026-12-13 | **B-13:** "Zod for runtime validation across API boundaries, configuration, model outputs, webhooks and inter-service messages." Accepts and widens the zod item of P-009 (which named the model gateway's structured output). Recorded in ADR-0001, ADR-0004 and ADR-0017. | Product owner |
| D-015 | 2026-12-13 | **B-14:** "Vitest as the unified test runner across the TypeScript monorepo." Accepts the Vitest item of P-009 and narrows D-013's "Vitest/Jest" to Vitest; Playwright stays for end to end. Recorded in ADR-0001. | Product owner |
| D-016 | 2026-12-13 | **B-15:** "Background job payloads carry only the job ID. Workers load and atomically claim jobs from PostgreSQL, verify idempotency and tenant ownership, re-check policy/pause/account state before external execution, and reconcile before retrying uncertain publishing operations." Accepts and widens the job-claiming item of P-009: it adds tenant-ownership verification and the account-state re-check. Recorded in ADR-0002 and ADR-0001; the normative publish procedure is `contracts/connector-interface.md` §5. Raises Gaps G-B15-1 to G-B15-3 below. | Product owner |
| D-017 | 2026-12-13 | **Agent model assignments.** "Opus: bp-architect, bp-security, bp-reviewer. Sonnet: implementation agents, QA, DevOps and UX. Haiku only for explicitly delegated low-risk mechanical tasks." (Quoted verbatim. The architect reads "implementation agents" as bp-backend, bp-ai-engineer, bp-integrations, bp-frontend-content and bp-frontend-platform, and "QA, DevOps and UX" as bp-qa, bp-devops and bp-ux.) Recorded as the `model` field in `.claude/agents/bp-*.md` (authoritative) and in `CLAUDE.md` §2 "Models". | Product owner |
| D-018 | 2026-12-14 | **B-01: GO on Governed v1** (accepts P-001). Owner's conditions, verbatim: "Instagram and Facebook only. Human approval before publishing. Pause and audit controls. No uncontrolled autonomous publishing or automatic re-send." This matches the PRD: approval is required for every post in v1 (FR-049), Controlled Autopilot is v1.1, and automatic re-send stays off (connector-interface §5.8). Anything outside Governed v1 still needs an owner decision. | Product owner |
| D-019 | 2026-12-14 | **B-04: GO on delivery option D** (accepts P-008), following `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md`. Owner's conditions, verbatim: "Claude Code orchestrator and specialist agents. Initially 3–4 concurrent implementers. Contract-first development and isolated worktrees. QA independently authors tests. Every removed or weakened test assertion must be disclosed. Independent security review for sensitive functionality. Human approval for merges." Recorded as rules in `CLAUDE.md` §3. | Product owner |
| D-020 | 2026-12-14 | **D-01: Human tech lead and merger is the founder and product owner, at 0.5 FTE (20 hours a week).** Owner's terms, verbatim: "You retain final technical and merge authority. I provide architecture recommendations, decision analysis and independent PR reviews. Claude Code executes the engineering work." ("You" is the founder; "I" is the owner's AI solution architect and independent reviewer.) Claude Code agents hold no merge or technical authority. **Schedule consequence:** at 0.5 FTE, human review is about 3–5 PRs a day (risky PRs count double) and is the critical path; the plan's week numbers assume about 1 FTE, so they are re-forecast at G-CAL (end of week 2). | Product owner |

### D-013 stack

| Layer | Choice | Where it is recorded |
|---|---|---|
| Frontend | React, TypeScript, Vite | ADR-0011, `CLAUDE.md` §2 |
| Backend API | NestJS, TypeScript | ADR-0001, ADR-0017 |
| Workers | TypeScript, BullMQ | ADR-0002 |
| Database | PostgreSQL 16 with pgvector | `contracts/schema.sql`, ADR-0003 |
| Cache and queue | Redis | ADR-0002, ADR-0008 |
| API contract | OpenAPI | ADR-0017, `contracts/openapi.yaml` |
| UI components | Tailwind and shadcn/ui | ADR-0011 |
| Tests | Vitest/Jest, plus Playwright (narrowed to Vitest by D-015, B-14) | ADR-0001 |
| Infrastructure | Docker, OpenTofu | ADR-0008 |

This table holds only what the product owner decided. Details the architect added while reconciling (zod, Vitest
everywhere) were **P-009** below; the owner accepted them on 2026-12-13 as D-014 (B-13) and D-015 (B-14). Consequences that follow from the decision without a new choice
(BullMQ replaces Celery; the TypeScript connector interface is normative; the OpenTelemetry Node SDK; the typed client
from `openapi-typescript`) are listed in `docs/03-build-pack/RECONCILIATION-B12.md`.

**Scaffolding gate: closed on 2026-12-14** by D-018 (B-01), D-019 (B-04) and D-020 (D-01). Sprint 0 is authorised
from the merge of the PR that records them; `apps/` may then be scaffolded within Governed v1. (On 2026-12-13 the owner
had stated that B-13, B-14, B-15 and the model assignments were **not** approval to scaffold; that remains true of
those decisions.) B-02 (product name) is still open; it blocks the Meta business verification filing, not
scaffolding.

## Proposed by discovery (2026-12-13), waiting for business

See `docs/02-report/DISCOVERY-REPORT.md` §11 for decisions B-01 to B-12, and
`docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` for conflicts X-01 to X-14. Headlines:

- **P-001:** **Decided as D-018 (B-01), 2026-12-14.** Build Governed v1, not the full blueprint: IG and FB only, approvals, pause and audit,
  caps, manual GST invoices. *It is sized at 680 days, about 10.6 FTE over 16 weeks (see review
  X-21).*
- **P-002:** No Temporal in v1. Use a Postgres state machine plus an outbox and a queue executor. The executor is
  BullMQ under D-013 (Celery was the Python default and is removed). *(Answers Q-006.)*
- **P-003:** Host on AWS Mumbai, with Hyderabad for disaster recovery. Keep primary data in
  India. *(Partly answers Q-009.)*
- **P-004:** Six AI roles in v1. Engagement and Analytics are deferred.
- **P-005:** Build the pilot slice first. The pilot starts around week 12–14, on Meta app roles or
  on the publish kit.
- **P-006:** Staffing option B: add one backend/AI engineer and one frontend engineer from week 3,
  keep the frontend contractor for weeks 5–12, and make DevOps 1 FTE. That is about 10 FTE, with
  Governed v1 at about week 22–24. *This replaces the earlier proposal of one extra frontend
  engineer only.*
- **P-008 (2026-12-13):** **Delivery option D**: Claude Code agents (`.claude/agents/bp-*`) build
  under one human tech lead and merger, following `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md`.
  The schedule is a hypothesis until G-CAL in week 2. Under option D, B-12 is proposed as
  TypeScript / NestJS, because review is the limit and you review NestJS daily. ADR-0002's queue
  becomes BullMQ. **Decided as D-013 (B-12)** for the language, and **as D-019 (B-04), 2026-12-14** for option D.
- **P-009 (2026-12-13, architect, during the B-12 reconciliation): accepted 2026-12-13 and superseded by D-014 (B-13),
  D-015 (B-14) and D-016 (B-15).** Kept as the record of what was proposed. The owner's wording is broader than this
  proposal in two places: zod covers every boundary, not just model output (D-014), and the claim rule adds tenant
  ownership and the account-state re-check (D-016). Refinements to D-013 that the owner did not state:
  - **zod** for runtime validation, including the model gateway's structured output, with JSON Schema export for
    providers (ADR-0004, ADR-0001).
  - **Vitest everywhere** (API, web, workers) rather than Jest for the NestJS API. NestJS needs the SWC transform
    (`unplugin-swc`) for decorator metadata. Fallback: Jest in the API only (ADR-0001, Test runner).
  - **ADR-0002 job identity and claiming:** the BullMQ job ID is the state-machine row ID, and the worker claims work
    with a conditional state transition in Postgres. Delivery is at-least-once; duplicates on the platform side are
    prevented by the job key and reconcile-before-retry (ADR-0006), not by BullMQ.
- **P-007:** Pause takes effect within 5 seconds. v1 uses polling, and server-sent events come
  after the pilot.

## Gaps raised by D-016 (B-15), 2026-12-13

Found while checking `contracts/schema.sql` against B-15, and in review round 1 of PR #2 (G-B15-4 to G-B15-8) and round 2 (G-B15-9 to G-B15-12). They
need a schema or API contract change, which story BP-B13-15 does not make. **All of them are closed by one follow-up
story, BP-SCHEMA-B15** (`docs/04-delivery/STATUS.md`), which must merge before any worker story. Until each is closed,
`contracts/connector-interface.md` §5 says what the worker does instead (fail closed).

**Status (2026-12-14, BP-SCHEMA-B15 phase B):** the database side of every gap is implemented in
`db/migrations/0002_schema_b15.*.sql` and `contracts/schema.sql` (spec `docs/03-build-pack/SCHEMA-B15-SPEC.md`). The
`openapi.yaml` parts (G-B15-8, and the API halves of G-B15-4, 12 and 13) stay open under P-010. "Closed" below means
closed when the phase B PR merges.

| ID | Gap | Owner | Closes when |
|---|---|---|---|
| G-B15-1 | **A worker cannot load a job from its ID alone.** Every tenant table has forced RLS, and `brandpilot_worker` is `NOBYPASSRLS`, so a read by ID returns nothing until `app.tenant_id` is set, and the BullMQ payload (ID only) does not carry the tenant. The only pre-tenant path is `lease_due_publish_jobs`, which leases a batch of due jobs, not a named one. There is no by-ID equivalent for `publish_jobs`, the generic `jobs` table or `approval_requests`, and ADR-0002 names a `workflow_runs` table that `schema.sql` does not define. **Proposed resolution: see "G-B15-1 Proposed resolution" below** (recommended by `bp-security` in review round 1). | Architect + Security (BP-SCHEMA-B15, merged before any worker story) | The functions are in `schema.sql` and the migration, with the RLS self-check and the isolation tests below. **Closed by BP-SCHEMA-B15** (`claim_publish_job`, `claim_reconcile_job`, `claim_job`; `workflow_runs` dropped for v1, B15-D-1 Decided 2026-12-14). |
| G-B15-2 | **No escalation reason for a tenant-ownership mismatch.** `escalation_events.reason_code` allows `dead_letter`, `capability_blocked`, `budget_exhausted`, `quality_escalate`, `override_rate_alarm`, `unknown_outcome`. None describes "the job's tenant, workspace or account do not match". Proposed: add `tenant_mismatch`. | Architect + Security | The value is in `schema.sql` and in the `escalation.opened` reason list. **Closed by BP-SCHEMA-B15.** |
| G-B15-3 | **Format `video` has no capability key.** `publish_jobs.format` allows `video`, but connector-interface §6 defines no `publish.video` key. Fail-closed means a `video` job never passes the account-state re-check and goes to `assisted_pending`. Either add the key or drop the format for v1. | Architect + Integrations | `schema.sql` and §6 agree. **Closed by BP-SCHEMA-B15** (`publish.video`, B15-D-2 Decided 2026-12-14). |
| G-B15-4 | **No quarantine state.** A tenant-ownership mismatch must leave the job in a state that no user action or policy re-evaluation leaves, released only by a platform operator. No existing state fits: `held` and `paused` return to `queued` through ordinary edges; `unknown_needs_review` is left by a tenant user (`:resolve-unknown`); `failed_terminal` has no exit at all. Proposed: add `quarantined` to `publish_jobs.state` (and to the `publish_jobs_queue_idx` exclusion) and to `PublishJobState` in `openapi.yaml`, with exits to `queued` and `cancelled` by an operator procedure only. Interim: `failed_terminal` with `last_error.code = 'tenant_mismatch'`, escalation `dead_letter` until G-B15-2 closes, audit row, on-call page; no release (connector-interface §5.3) (superseded by B15-D-6, E23: authorised platform staff may release it). | Architect + Security | The state is in `schema.sql` and `openapi.yaml` and the operator release is in a runbook. **Database half closed by BP-SCHEMA-B15** (state and operator functions; runbook owed by DevOps). **API half open:** P-010 item 2. |
| G-B15-5 | **`lease_due_publish_jobs` ignores `scheduled_for`** (`schema.sql` lines 1079–1101). A `queued` job with a future `scheduled_for` and a null `next_attempt_at` can be leased early. Add `AND (pj.scheduled_for IS NULL OR pj.scheduled_for <= now())`. Interim: the worker checks `scheduled_for` after setting tenant context and releases the lease (connector-interface §5.5 step 2). | Architect | The condition is in the function and tested. **Closed by BP-SCHEMA-B15.** |
| G-B15-6 | **`SECURITY DEFINER` functions do not put `pg_temp` last in `search_path`.** Every function in `schema.sql` §9 uses `SET search_path = pg_catalog, public`; with `pg_temp` unlisted, Postgres searches it first for relations, so a session's temp table can shadow `publish_jobs` inside a BYPASSRLS function. Fix: `SET search_path = pg_catalog, public, pg_temp` on every definer function (or `pg_catalog, pg_temp` with `public.`-qualified names), and extend the RLS self-check to fail any definer function without a pinned `search_path` or executable by `PUBLIC`. | Architect + Security | All definer functions pinned; self-check enforces it. **Closed by BP-SCHEMA-B15** (`security_self_check()`). |
| G-B15-7 | **The lookup role's grants are broader than the claim needs.** `GRANT UPDATE ON publish_jobs TO brandpilot_lookup` (`schema.sql` line 1423) covers every column. Narrow it to the claim columns (`lease_owner`, `lease_until`, and `state`, `updated_at`, `version` if the claim also moves `rate_limited`/`failed_retryable` to `queued`). Also `REVOKE TEMP ON DATABASE` from `brandpilot_app` and `brandpilot_worker`. | Architect + Security | The grants are narrowed in `schema.sql` and the migration. **Closed by BP-SCHEMA-B15.** |
| G-B15-8 | **`openapi.yaml` still states a 60-second pause target.** The pause operation's description (`openapi.yaml` line 1447) says "Target effect under 60 seconds (SLO, Proposed)". `CLAUDE.md` §4.8, NFR-PAUSE-01, acceptance A-11 and connector-interface §5.4 require 5 s. Change the description to 5 s. Interim: the 5 s rule governs; the OpenAPI text is descriptive only. | Architect | `openapi.yaml` says 5 s. **Open:** P-010 item 1 (separate contract PR). |

| G-B15-9 | **The generic `jobs` table has no lease.** `jobs` (`schema.sql` lines 1108–1132) has no `lease_owner`, `lease_until`, `next_attempt_at` or `scheduled_for`, so the Proposed `claim_job` below cannot set a lease or check a schedule, and connector-interface §5.7's lease rules cannot hold. Add the four columns (with the `publish_jobs_lease_ck`-style pairing check) and build `claim_job` on them. Interim: a `jobs` claim is the conditional `queued` → `running` transition, a `running` job is never re-run automatically (a sweep marks it `failed`/`interrupted`), and no `jobs` worker story merges before BP-SCHEMA-B15. | Architect + Security | Columns and `claim_job` in `schema.sql`. **Closed by BP-SCHEMA-B15.** |
| G-B15-10 | **The retry marker and the attempt start can be changed after the fact.** `brandpilot_app` and `brandpilot_worker` hold `UPDATE` on `reconciliation_events` and `publish_attempts` (`schema.sql` line 1403), and neither table is append-only. A changed `checked_at` or `result`, or a changed `started_at`, could make a clean-reconcile marker valid when it is not. Make `reconciliation_events` insert-only (REVOKE UPDATE, DELETE, TRUNCATE; no-mutation trigger like `capability_snapshots`); write `missing_on_platform` rows only through the reconciler's definer function (and the `:resolve-unknown` `resolved` row through its own); make `publish_attempts.started_at` (and `call_deadline_at`, G-B15-11) immutable by trigger. Interim (review round 3, delivery-lead decision): **no marker is trusted and there is no automatic re-send after an attempt**. A `NotFound` goes to `unknown_needs_review`, and only a person's resolution (`published`, `not_published` authorising one re-send and recorded in append-only `audit_events`, or cancel) moves the job on (connector-interface §5.1). The clean-reconcile marker is target behaviour (§5.8). Closing this gap is its precondition, not its activation: activation is a separate owner decision and contract change, and v1 has no automatic re-send. | Architect + Security | Grants, triggers and functions in `schema.sql`. **Closed by BP-SCHEMA-B15.** Automatic re-send stays inactive: activating §5.8 is a separate owner decision. |
| G-B15-11 | **`maxCallSeconds` is not recorded per attempt.** The reconciler's wait and the marker's timing depend on the value in force when the attempt started, but only adapter code holds it, so a deploy that lowers it would shorten the wait for an attempt already running. Add `publish_attempts.call_deadline_at timestamptz NOT NULL`, set in step 7 as `started_at + maxCallSeconds`, immutable. Interim: every deadline uses the fixed `MAX_CALL_SECONDS_CEILING` (900 s), which may only increase; a configured value below it is ignored. The migration that adds the column backfills existing attempts with `started_at` plus the ceiling in force. | Architect | Column in `schema.sql`; §5.1 and §5.6 read it. **Closed by BP-SCHEMA-B15.** |
| G-B15-12 | **Nothing blocks leaving `failed_terminal`.** `brandpilot_app` can `UPDATE publish_jobs.state` and no trigger checks transitions, and `openapi.yaml` `:resolve-unknown` documents no `409` for `failed_terminal` (where an interim `tenant_mismatch` job sits) or `quarantined` (`:retry` already documents `409 conflict` for "not retryable in the current state"). Add a transition trigger that allows leaving those states only through the operator path and the late-`Published` correction (and allows `unknown_needs_review` → `cancelled`), and document the `409` on `:resolve-unknown`. Interim: the API returns `409 conflict` for them. | Architect + Security | Trigger in `schema.sql`; `openapi.yaml` documents the `409`. **Database half closed by BP-SCHEMA-B15** (transition trigger). **API half open:** P-010 item 3. |
| G-B15-13 | **`openapi.yaml` does not describe the v1 human-gated retry.** `:cancel` (line 2411) refuses `unknown_needs_review`, so outcome (c), cancel by an operator or tenant admin, has no API; and `:retry` (line 2436) says a not-found reconcile "returns to `queued`", which v1 does not do (it goes to `unknown_needs_review`). `schema.sql` already allows both states (`publish_jobs.state` CHECK) and has no transition table, so only the API contract changes. Interim: only a platform operator cancels from `unknown_needs_review`, through the operator runbook; `:retry` follows connector-interface §5.3. | Architect | `:cancel` accepts `unknown_needs_review` for operators and tenant admins; `:retry` and `:resolve-unknown` describe the v1 rule. **Database half closed by BP-SCHEMA-B15** (`cancel_unknown_publish_job`). **API half open:** P-010 item 4. |
| G-B15-14 | **The `tenant_mismatch` alert has no database trigger.** Without one, a direct `UPDATE` that changes `state` and clears `last_error` leaves nothing for a check on the job row to find. Add a trigger on `publish_jobs` that writes an audit row and raises an alert on any change to `state` or `last_error` of a job whose `last_error.code` is `tenant_mismatch` (with G-B15-12). Interim: an app-level alert in the code path that changes a job's state, plus a periodic audit query (Proposed every 5 minutes) that compares append-only `audit_events` rows carrying `reason: tenant_mismatch` with each job's current `state` and `last_error`, and pages on-call on any difference. | Architect + Security | Trigger in `schema.sql`. **Closed by BP-SCHEMA-B15.** |

**Columns needed (corrected in round 2).** Round 1 said the R1 retry fix needs no new column. That holds for the marker
itself, which uses `reconciliation_events`, but the security review showed that a trustworthy marker also needs the
per-attempt deadline (`publish_attempts.call_deadline_at`, G-B15-11) and append-only rows (G-B15-10). The generic `jobs`
table needs lease columns (G-B15-9). **Round 3:** v1 does not use the marker at all; after an attempt only a human
resolution allows a send, so the marker (connector-interface §5.8) waits for G-B15-10. **Phase B:** G-B15-10 is
closed, and the marker is still **not active**. Closing the gap is its precondition, not its activation, which needs a
separate owner decision and contract change.

### G-B15-1 Proposed resolution (for BP-SCHEMA-B15)

**Status: built in BP-SCHEMA-B15 phase B** (spec §2.4), as recommended by `bp-security` in review round 1 of PR #2.

- **One narrow by-ID claim function per claimable table**, for example
  `claim_publish_job(p_job_id uuid, p_owner text, p_lease_seconds int)` and `claim_job(p_job_id text, p_owner text,
  p_lease_seconds int)` (the latter needs the `jobs` lease columns, G-B15-9). `LANGUAGE plpgsql SECURITY DEFINER`, owned by `brandpilot_lookup`, `SET search_path =
  pg_catalog, public, pg_temp` (G-B15-6), `REVOKE ALL … FROM PUBLIC`, and `GRANT EXECUTE` to `brandpilot_worker`
  **only**: the API never claims.
- **Body: a single `UPDATE`** that sets `lease_owner` and `lease_until` (and moves `rate_limited`/`failed_retryable` to
  `queued`) `WHERE id = p_job_id AND state IN (…) AND (next_attempt_at IS NULL OR next_attempt_at <= now()) AND
  (scheduled_for IS NULL OR scheduled_for <= now()) AND (lease_until IS NULL OR lease_until < now())`, `RETURNING id,
  tenant_id, workspace_id`. `p_lease_seconds` is checked against a fixed range (for example 30–600) and `p_owner`'s
  length is checked; `p_owner` is a fresh random nonce per claim. A `FOR UPDATE SKIP LOCKED` CTE form avoids queueing
  on the row lock under concurrent deliveries.
- **The reconciler gets its own fixed function**, `claim_reconcile_job(p_job_id uuid, p_owner text, p_lease_seconds
  int)`, which leases only `reconciling` jobs and `sending` jobs whose lease has expired. The state set is fixed inside
  each function body and is never a caller parameter, so a caller cannot widen what a BYPASSRLS function will lease
  (review round 2, L5).
- **Returns only `(job_id, tenant_id, workspace_id)` or zero rows.** Zero rows look the same for a job that does not
  exist, another tenant's job that is not due, a job already claimed and a finished job, so a forged or guessed ID is
  no existence oracle. A guessed ID that matches a due job only dispatches that job as its own tenant would have. The
  worker counts zero-row results and alerts on a spike (queue enumeration).
- **The claim binds the transaction** to the job's tenant and the job (spec §2.12, B15-D-5): the worker does all later
  work as `brandpilot_worker` under forced RLS in that context, and starts every later transaction on the job with
  `bind_publish_job`/`bind_job`; `app.tenant_id` is ignored for workers (connector-interface §5.5 step 3 onwards). The function has no side
  effect besides the lease; the `sending` transition and the `publish_attempts` intent row are the record.
- **Tests:** a forged ID; another tenant's due ID claimed with tenant A's context already set (the claim returns B's
  tenant and the worker switches context); a double claim; an expired-lease takeover.
- **Rejected:** a non-tenant `job_index (job_id, table, tenant_id)` table (a second, RLS-free copy of the tenant mapping,
  an existence oracle, and a TOCTOU window between lookup and lease), and a BYPASSRLS worker role (violates ADR-0003
  rule 3, DoD B2 and NFR-ISO-01).
- **`workflow_runs`:** dropped from ADR-0002 for v1 (B15-D-1, Decided 2026-12-14).

## BP-SCHEMA-B15 decisions (owner decision 2026-12-14)

Recommendations from `docs/03-build-pack/SCHEMA-B15-SPEC.md` §6 (spec IDs D-1 to D-12), reviewed by the delivery lead
and implemented in phase B. The spec has the options and reasoning.
- **Decided by the product owner on 2026-12-14:** B15-D-1 to D-12, in the owner's words in the Status column.
- **B15-D-5 and B15-D-7: Decided by the product owner on 2026-12-14**, with the owner's conditions below.
  - D-5: conditions verified: AC-65 to AC-79 and AC-91 to AC-94 and AC-96 pass; `bp-security` final check confirmed the conditions met at `4c53b1a` (spec §2.12, §2.14).
  - D-7: conditions verified: AC-80 to AC-86, AC-88 to AC-90 and AC-95 pass; `bp-security` final check confirmed the conditions met at `4c53b1a` (spec §2.13, §2.14).
  - D-5, in the owner's words: "Implement a database-enforced tenant execution context established atomically during
    job claim. Workers must not be able to switch or forge tenant context after claiming a job. Add adversarial
    tests covering tenant switching, context reuse, concurrent claims and stale workers."
    Underlying condition: "A guessed ID must not allow a worker to acquire arbitrary work. The database must establish the job's tenant context and execution authority atomically. Every subsequent operation must remain confined to that context."
  - D-7, in the owner's words: "Implement a permanent, independently protected audit record for every acknowledged
    rollback. The record must survive the rollback operation itself and must not be forgeable or deletable by the
    ordinary application role."
    Underlying condition: "The acknowledgement mechanism must require explicit, authorised action and leave an audit record. It must never become an ordinary application-level bypass of database protections."
- These decisions do not authorise application scaffolding (see "Scaffolding gate" above; scaffolding was authorised separately by D-018 to D-020).

| ID | Decision | Decision | Status |
|---|---|---|---|
| B15-D-1 | `workflow_runs` | Not in v1; the generic `jobs` table carries all background work. Dropped from ADR-0002; returns with the orchestrator story (AI-002). | Owner, 2026-12-14: "Accept — Use the general job queue." **Decided by the product owner on 2026-12-14.** |
| B15-D-2 | `video` format | Add the `publish.video` capability key; fail-closed until an adapter probe reports it `available`. | Owner, 2026-12-14: "Accept — Enforce platform-specific capability flags." **Decided by the product owner on 2026-12-14.** |
| B15-D-3 | Who resolves and cancels an unknown outcome | Resolve: `tenant_owner`, or `workspace_admin` or `approver` of the job's workspace. Cancel: `tenant_owner`, or `workspace_admin` of the workspace. | Owner, 2026-12-14: "Accept — Owner, workspace admins and approvers can resolve; only owner/admin can cancel." **Decided by the product owner on 2026-12-14.** |
| B15-D-4 | Platform-operator access | A `brandpilot_operator` role (NOLOGIN, granted to named staff logins) that can execute only the three operator functions. DevOps owns the logins and the runbook. | Owner, 2026-12-14: "Accept — Audited, least-privilege access." **Decided by the product owner on 2026-12-14.** |
| B15-D-5 | Claim of a guessed ID | Zero rows for every non-claimable ID; a guessed due ID is claimed as its own tenant. The tenant is never taken from the payload (D-016). | Owner, 2026-12-14: "Accept with conditions — Atomic claim, tenant-scoped execution context and no arbitrary cross-tenant access." **Decided by the product owner on 2026-12-14**; conditions verified: AC-65 to AC-79 and AC-91 to AC-94 and AC-96 pass; `bp-security` final check confirmed the conditions met at `4c53b1a`. |
| B15-D-6 | Interim `failed_terminal` + `tenant_mismatch` rows | A permanent stop for app and worker; only platform staff release one, with `operator_release_quarantined_job` (edge E23, audited like a quarantine release; spec AC-87). None exist before the pilot. | Owner, 2026-12-14: "Accept — Permanent stop unless explicitly released by authorised platform staff." **Decided by the product owner on 2026-12-14.** |
| B15-D-7 | Rollback policy | Reversible (tested down file) until the first pilot tenant; forward-only after. A production down needs `bp-security` sign-off. | Owner, 2026-12-14: "Accept — Reversible before pilot; forward-only after pilot commencement." **Decided by the product owner on 2026-12-14**; conditions verified: AC-80 to AC-86, AC-88 to AC-90 and AC-95 pass; `bp-security` final check confirmed the conditions met at `4c53b1a`. |
| B15-D-8 | Audit row protection (L-1) | App and worker keep `INSERT` on `audit_events`; `audit_events_authz` forces `occurred_at` and `seq`, limits `actor_kind`, and reserves the resolution types for guard functions. | Owner, 2026-12-14: "Accept — Trigger protection; human approvals through dedicated functions." **Decided by the product owner on 2026-12-14.** |
| B15-D-9 | `publish_jobs.scheduled_for` | Immutable; a reschedule is a cancel plus a new job. | Owner, 2026-12-14: "Accept — Cancel and recreate to reschedule." **Decided by the product owner on 2026-12-14.** |
| B15-D-10 | Where migrations live | `db/migrations/` and `db/tests/` now; moved to `packages/db/` when scaffolding is authorised (`CLAUDE.md` §3). | Owner, 2026-12-14: "Accept — Until scaffolding is authorised." **Decided by the product owner on 2026-12-14.** |
| B15-D-11 | Propagation delay (60 s) and 900 s ceiling | Database constants (`bp_publish_propagation_delay()`, the `call_deadline_at` CHECK). Changing either is a migration. Both values stay Proposed (G7, G-A3). | Owner, 2026-12-14: "Accept — Database-owned constants, with documented rationale and tests." **Decided by the product owner on 2026-12-14.** |
| B15-D-12 | Worker write access to approval tables | None in v1. | Owner, 2026-12-14: "Accept — Approval authority remains separate from execution authority." **Decided by the product owner on 2026-12-14.** |

**P-010 (Proposed, 2026-12-14): `openapi.yaml` contract PR for BP-SCHEMA-B15.** A separate PR, not made in phase B,
with four additive or descriptive changes (full text in `SCHEMA-B15-SPEC.md` §7, P-1 to P-4). It merges before any API
story that touches publishing.
1. G-B15-8: the `createPause` description says 5 s, not 60 s.
2. G-B15-4: `PublishJobState` gains `quarantined` (platform staff only).
3. G-B15-12, L-2: `:resolve-unknown` documents `409 conflict` and the resolver roles (`403`), and says that
   `not_published` authorises exactly one re-send.
4. G-B15-13, L-4: `:cancel` accepts `unknown_needs_review` for the B15-D-3 roles; `:retry` says a not-found reconcile
   goes to `unknown_needs_review`.
5. G-B15-3, D-2: `CapabilitySnapshot.capabilities` (line 3650) adds `publish.video` to its key list. Additive. The
   database accepts every key the contract lists plus `publish.video` (`capability_snapshots_keys_ck`).

**B15-D-7 is enforced in the database** (PR #3 security review F-3): when tenant data exists, the down migration
refuses with `BP900`, naming every gap it would re-open, unless the documented acknowledgement
`brandpilot.b15_down_ack = 'reopens-security-gaps:<database>'` is set. This holds in **both** modes (PR #3 round 2,
R2-1): map mode only chooses how quarantined rows are mapped and is not an acknowledgement, and no refusal message
suggests it as a way round. Running it on production still needs `bp-security` sign-off.

### BP-SCHEMA-B15 follow-ups (from the PR #3 security review)

| ID | Follow-up | Owner | State |
|---|---|---|---|
| B15-F5 | Bind the human resolver to a session: `resolve_unknown_publish_job` and `cancel_unknown_publish_job` take the `auth_sessions` id or token hash and check it is live, for `p_actor_user_id` and the job's tenant. Today the app asserts the actor, as it does for approvals. Contract change (new argument). | `bp-architect` + `bp-security` | Open |
| B15-F6a | Make `tenant_mismatch` escalations, and resolving `unknown_outcome` escalations, guard-only. Needs a guard function for the quarantine step, which the worker writes today. | `bp-architect` | Open |
| B15-F6b | The `bp_security_alert` consumer treats the audit row as the source of truth, because any role can `pg_notify` the channel. | `bp-devops` | Open |
| B15-F6c | Pin `search_path` on `app_tenant_id()`. Not done now: a `SET` clause stops the planner inlining it into every RLS policy. Needs a measured decision. The baseline trigger helpers, including `chain_policy_decision_row` (round 2, R2-5), are pinned in this story, and `security_self_check()` item 10 now fails on any unpinned function except `app_tenant_id()`. | `bp-architect` | Open |
| B15-F6d | Reserve audit types by prefix instead of the exact list in `audit_events_authz`, so that a new security-relevant type cannot be forged before someone adds it. Renames the reserved types, so it is an interface change. | `bp-architect` + `bp-security` | Open |
| B15-F6e | Allow-list the keys of `record_reconcile_event.p_detail`, so that the worker cannot store raw platform bodies. | `bp-integrations` + `bp-security` | Open |
| B15-F2w | **Closed in round 7 phase 2 by D-5 (spec §2.12.5): every W edge out of a leased state requires `OLD.lease_owner` = the bound context's nonce digest (`BP003`), a stale worker's bind returns zero rows, and a bound transaction holds the job row lock.** History: the worker fences every write to a claimed job with `WHERE lease_owner = bp_lease_digest(<its nonce>)`. The database cannot tell which worker holds a live lease: E01 checks that *a* lease is live, not *whose*, so a stale worker A can still take E01 under worker B's live lease (round 2, R2-2, accepted residual). No double send results: B's later E01 fails because `attempt_count` moves only on `queued` → `sending`, and the attempt row is unique per `(publish_job_id, attempt_no)`. Later hardening: E01 checks `OLD.lease_owner = current_setting('brandpilot.claim_owner', true)` with the worker setting it by `SET LOCAL`; and a two-worker test documenting today's residual (`bp-qa`). | `bp-integrations` | Closed (round 7; AC-75) |
| B15-F7 | The rollback audit table (spec §2.13) is safe from every role except a superuser and the database owner. Round 8 (spec §2.14.1, security F1): `0001a` refuses to run except as a superuser, and leaves `brandpilot_audit_owner` with no members (it revokes any it finds, whatever the grantor); `security_self_check()` item 12 fails on any `pg_auth_members` row for it. Residuals: (1) a superuser can always alter or erase the record; (2) the migrator owns the database, so `DROP DATABASE` (its own, or `WITH (FORCE)` with superuser help) removes the audit with everything else; it has no `CREATEDB`, so the loss is visible; (3) the migrator can tear down `0002` controls by hand without calling the writer, so no record is made (round 9, §2.14.6); (4) the migrator can add spurious records, including from stand-in objects it creates with `0002`'s names after a real down, but cannot alter or erase any record (final check L1, spec §2.14.6); a record is evidence of a teardown attempt, not proof of a rollback. Mitigations, owned by `bp-devops`: superuser credentials held by DevOps only, outside every runtime; production `brandpilot_migrator` credentials also stay out of every runtime; database backups; DDL statement logging (`log_statement = 'ddl'`); `bp_security_alert` (`schema_rollback`) and the down's `BP_SECURITY_ALERT` warning shipped to an external append-only log, which is the record of truth. | `bp-devops` + `bp-security` | Open (residual: superuser, database owner) |
| B15-R8 | Round 8 (security review of `7ce71ce`, spec §2.14, AC-88 to AC-93). F1: see B15-F7. F4: a deferred constraint trigger on the audit table refuses any record whose transaction did not remove `0002`'s objects (corrected in round 9: see B15-R9 N1; the migrator can still add a record, never alter or erase one). F2: `lease_owner` and the execution context store `bp_lease_digest(nonce)` (SHA-256), never the nonce; binding needs the nonce. F3: the five API-only lookups are revoked from the worker; `resolve_connected_account` raises `BP007` in a bound transaction; self-check item 13 fails on any other worker-executable RLS-bypassing definer. F5: a `WITH HOLD` cursor keeps rows read under an earlier context; accepted, equivalent to caching in worker memory. | `bp-architect` | Implemented; D-5 and D-7 stay pending until AC-88 to AC-93 pass |
| B15-R9 | Round 9 (final security review of `402f513`, spec §2.14.6, AC-94 to AC-96). **N1:** the writer refuses unless `0002` is applied, records the OIDs of `0002`'s 15 triggers, 5 key functions, context table and new column, and the deferred trigger requires every recorded OID gone at commit (renaming no longer passes); one record per transaction. Residual (accepted, Low): the migrator can still create a record by dropping those objects by hand, and the counts are caller-reported; it cannot alter or erase a record. **N3:** bound means confined: the six lookups, `operator_locate_publish_job` and the app and operator guard functions raise `BP007` in a bound transaction, whatever the login's roles. **N4:** self-check item 13 is an exact allowlist of `SECURITY DEFINER` functions, any owner, that any role a worker login can reach may execute. **N2, binding requirement on the worker story:** lease nonces are sent only as bound parameters, never as SQL literals, and never logged; each worker deployment uses its own database login, not shared with other services (or DevOps revokes other sessions' `pg_stat_activity` query text from worker logins). Residual: a literal nonce is visible in `pg_stat_activity` and error logs to the same login and to any role with `pg_read_all_stats`/`pg_monitor`, and bound parameters are logged when `log_statement` or `log_min_duration_statement` logs the statement; either lets a reader bind the job within its tenant. DevOps requirement (L3): worker logins run with `log_parameter_max_length = 0`, and monitoring query-text sampling is off or redacted for them; workers must not run with those exposures; enforced by worker code review (`contracts/connector-interface.md` §5.5 step 2). | `bp-architect`; N2 `bp-backend` + `bp-devops` | Implemented (N1, N3, N4); N2 binding on the worker story |
| B15-F9 | **Self-check items 2 to 4 scan only schema `public`** (security final check L2). A superuser-owned `SECURITY DEFINER` function outside `public`, executable only by app or operator roles, is caught by no item (item 13 covers only roles a worker login can reach). Follow-up: extend items 3 and 4 to every non-system schema. | `bp-architect` + `bp-security` | Open |
| B15-F10 | **Self-check item 13's body rule is a textual tripwire** (security final check I1). It matches the context names in the function's source, so a comment satisfies it. Changing an allowlisted body is a reviewed migration, and AC-94 is the behavioural guard; item 13 is described as a tripwire, not proof. Follow-up: replace the text match with a behavioural check, or record the allowlisted bodies' hashes. | `bp-architect` + `bp-security` | Open |
| B15-F8 | Which `jobs.kind` may record a late `Published` for a job with no live lease (spec §2.12.5), and through which binding. | `bp-integrations` | Open (worker story) |
| B15-F4L | App and worker can take `ACCESS EXCLUSIVE` on `jobs`, `tenants`, `pauses` and `connected_accounts` (round 2, R2-4, baseline). `LOCK TABLE` needs table-level `UPDATE`, `DELETE` or `TRUNCATE`: they hold `UPDATE` and `DELETE` on the last three, which the app needs (settings, pauses, accounts), and only `DELETE` on `jobs`, which is unguarded by the B15 trigger. Not revoked in this story, because no worker or API design yet says whether `jobs` rows are deleted. Mitigation: the app, worker and sweep connections set `lock_timeout` (proposed 5 s), so a held lock fails callers fast instead of queueing every tenant. Decide whether to revoke `DELETE ON jobs` from app and worker before the worker story. | `bp-devops` (`lock_timeout`) + `bp-architect` (`jobs` DELETE) | Open |

## Contract pipeline (ARC-001), owner review 2026-12-14

**P-011 (ARC-001 phase A): contract-first code generation.** The product owner reviewed PR #6 on 2026-12-14 and
approved the direction with amendments. Full plan, acceptance criteria and evidence requirements:
`docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` (§7). Rulings are quoted verbatim. A decision marked "conditions
pending" is not approved until the owner has reviewed the named evidence.

| ID | Subject | Owner's ruling (verbatim) | Status | Condition and evidence |
|---|---|---|---|---|
| D-1 | Story ID and scope | "Approve ARC-001." | Approved (owner, 2026-12-14) | — |
| D-2 | Contract is the source | "Approve. Amend ADR-0017 so the authored OpenAPI contract is the authoritative API source." | Approved (owner, 2026-12-14) | ADR-0017 amended in PR #6. |
| D-3 | zod generator | **Closure (owner, 2026-12-15).** The owner's answer to "Do you formally approve closing D-3?": "Close D-3". Owner decisions, verbatim: V1–V5: "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior." V6–V8: "Reject these three listed email forms as product policy. QA must establish the wider validation boundary." V9–V12: "Tighten Ajv in the QA differential harness. No Zod or generator change." Platform scope: "Approve the precisely tested macOS 26.6.2 Apple silicon and pinned Debian 12 Docker environments, with the documented architecture limitations." Independent verification: "Passed on the owner's Mac." **Round 2 review (2026-12-14), verbatim:** "D-3 remains open. The round-two evidence identifies Orval 8.53.0 with the candidate configuration as the preferred implementation, but I am not yet approving the final generator lock. Before closure, the product owner must independently review the Linux reproducibility results, sample the conformance and format tests, and explicitly decide how the response-side default mismatches and documented format differences are handled. The mandatory B1 unsupported-construct check must detect any newly unsupported OpenAPI construct and fail unless it is covered by an explicitly reviewed exception or refinement. AC-68 remains mandatory. Windows-specific reproducibility and remaining platform-binary licence checks may be tracked as follow-ups, provided the supported platform scope is documented. B1 remains blocked until the product owner formally closes D-3." **Second review (2026-12-14), verbatim:** "select Orval 8.53.0 as the preferred Zod generator. Do not retain hey-api as an approved fallback." "An alternative generator would need its own compatibility trial." "I am not yet approving the final generator lock." Gates: T5 (the full Ajv-versus-Zod mutation and conformance corpus), T6 (formats and patterns), T7 (type agreement with openapi-typescript), T10 (full dependency, install-script and licence audit), T12 (generation and parsing performance), and cross-platform reproducibility outside macOS. "These should run against the actual C-1 contract, not just the scratch version." "B1 should remain blocked until these gates pass and the generator decision is formally closed." (Supersedes the first review, verbatim: "Keep orval as the preferred Zod generator, conditional on documented compatibility testing against the actual OpenAPI contract. Keep hey-api as fallback. Do not lock the generator choice until the trial evidence is reviewed." Its "Keep hey-api as fallback" sentence is withdrawn by the second review.) | **D-3 CLOSED (owner, 2026-12-15).** orval 8.53.0 with the round-2 candidate configuration locked; `@hey-api/openapi-ts` 0.99.0 rejected in its tested configuration (strips provider fields, accepts unknown fields on closed objects). | Locked: `orval` 8.53.0 with the round-2 candidate configuration (`docs/03-build-pack/evidence/arc-001-b0-round2/orval.config.candidate.mjs`: `exactOptional` and the two `schemaExtension` refinements), trial lockfile sha256 `225abd61…c2e0`, generated `zod.gen.ts` sha256 `c8f39bcc…626f`. The round-2 ruling's B1 conditions stand: the unsupported-construct check is mandatory, and AC-68 is mandatory. Follow-ups, as that ruling allows: Windows reproducibility, the remaining platform-binary licence checks, and QA's email-boundary comparison and Ajv tightening. Evidence: `docs/03-build-pack/evidence/arc-001-d3-decision-pack/README.md` §3.6 (the owner's run). B1 may be dispatched once PR #11, which records this closure, is merged. |
| B1-L1 | Unsupported-construct register L-1: response-header schemas | "L-1 and L-2: APPROVED by the product owner, effective 2026-12-15." Scope, verbatim: "L-1 covers only the response-header validation boundary. It does NOT exempt incoming request-header parameters. It does not let server-generated headers violate their schemas, and it does not excuse security-sensitive headers from conformance tests. Independent HTTP response-conformance tests remain required as features land: CorrelationId must be a valid UUID; ETag and Location must conform; rate-limit and Retry-After headers must be valid; Set-Cookie must keep its security attributes; Cache-Control must match declared behaviour." | **Approved (owner, 2026-12-15), with the scope limits quoted.** | `packages/contracts/unsupported-constructs.yaml` L-1 (`approved_on: '2026-12-15'`). The gate applies it to the `response-header` location class only; request-header parameters are the `parameter` class and are validated. The response-conformance tests named in the ruling are owed by the stories that implement those headers, tracked in `docs/03-build-pack/BACKLOG.md` as **QA-016** (`X-Correlation-Id`), **QA-017** (rate-limit headers and `Retry-After`; Gap G-ARC-RL: no implementing story yet), **QA-018** (`ETag`, `Location`), **QA-019** (`Set-Cookie`) and **QA-020** (`Cache-Control`), each with owner and acceptance criteria. |
| B1-L2 | Unsupported-construct register L-2: top-level non-JSON 2xx bodies | "L-1 and L-2: APPROVED by the product owner, effective 2026-12-15." Scope, verbatim: "L-2 is approved only for `GET /events` (`text/event-stream`) and `GET /webhooks/{provider}` (`text/plain` verification challenge). It means only that those top-level non-JSON 2xx bodies are not validated by generated zod response schemas. Request parameters are NOT exempt. Still required: SSE protocol, framing, event-envelope, replay and tenant/workspace isolation tests; webhook challenge tests (constant-time token check, exact echo only on success, correct content type, 403 on invalid); no sensitive data in event payloads. L-2 does NOT approve the Proposed event catalogue in events.md." | **Approved (owner, 2026-12-15), for the two named operations only.** | `packages/contracts/unsupported-constructs.yaml` L-2 carries a `scope` of exactly those two operation / status / media-type pairs; any other non-JSON 2xx body, and any non-JSON request body, fails `contracts:lint`. A `response-2xx-non-json` entry without a scope is rejected. The SSE and webhook tests named in the ruling are owed by those stories, tracked in `docs/03-build-pack/BACKLOG.md` as **QA-021** (`GET /events`, with BE-010) and **QA-022** (`GET /webhooks/{provider}`, with INT-010), each with owner and acceptance criteria. |
| D-4 | `additionalProperties` | **Second review (2026-12-14), verbatim:** "D-4 is approved for the current contract. The C-1 OpenAPI changes still require a separate review." Approved: the 102 retained Appendix A objects as closed; the AuditEventDetail flattening; the 28 Appendix B open-valued objects, including the 4 corrected shapes; the 2 composition wrappers treated separately; the 45 already-false objects staying closed. (First review: "Revise. Apply `additionalProperties: false` to explicitly closed application-owned schemas. Do not apply it indiscriminately to extensible objects or provider payloads. Review all 104 schemas individually.") | **Approved for the current contract (2026-12-14); C-1 contract implementation subject to separate review.** | Machine-derived inventory and spec Appendices A, B, D, E (`docs/03-build-pack/evidence/arc-001-b0/`). The C-1 PR that applies them is reviewed separately. |
| D-5 | Generated files committed | "Approve committed generated files, protected by deterministic regeneration and drift verification." | Approved (owner, 2026-12-14) | — |
| D-6 | Response contract violations | "Revise. Server-side response contract violations must fail closed, return a generic 500 response and produce a structured, redacted internal diagnostic." | Approved with conditions; conditions pending | Diagnostic specified (spec §2.5.3); AC-26, AC-56, AC-57 passing, reviewed in B3. |
| D-7 | Web response validation | "Approve error validation always and success validation in development and tests, with production shadow validation considered separately." | Approved (owner, 2026-12-14) | Follow-up ARC-003: production shadow validation. |
| D-8 | Validation failures | "Approve 422 for validation failures. Never echo untrusted input." | Approved (owner, 2026-12-14) | — |
| D-9 | Event contracts | "Approve deferral of event contracts to ARC-002." | Approved (owner, 2026-12-14) | — |
| D-10 | Ownership split | "Approve the ownership split, with explicit one-writer enforcement." | Approved with conditions; conditions pending | Path-ownership CI check (spec §2.14, AC-62); `CLAUDE.md` §3 rows added by the owner. |
| D-11 | Lint rules | "Approve only after documenting the lint rules, severity levels, warning baseline and exception policy." | Approved with conditions; conditions pending | Owner review of spec §2.3 and Appendix C; AC-60, AC-61. |
| D-12 | TypeScript 6 and `openapi-typescript` | "Conditional approval. Prove actual compatibility with TypeScript 6; compiler success alone is not sufficient." | Approved with conditions; conditions pending | Three proofs (spec §2.12, AC-59), recorded in B1. |
| D-13 | Toolchain (ADR-0019) | "Conditional approval. Verify exact pinned Node, pnpm, TypeScript and generator versions in CI." | Approved with conditions; conditions pending | CI `toolchain` job (spec §2.13, AC-58). |

D-3 decision pack (2026-12-14), reviewed by the owner; **D-3 closed by the owner on 2026-12-15** (see the D-3 row):
`docs/03-build-pack/evidence/arc-001-d3-decision-pack/README.md`.

Owner instruction, verbatim: "Resolve the OAuth callback success-response defect in a separate contract PR before
implementing ARC-001." Done as ARC-001-C0 (PR #7), waiting for the owner's merge. QA, for the record: `bp-qa`
authors its tests independently and must disclose every removed or weakened assertion (D-019).

### ARC-001-C1 (PR #8): lint exceptions, baseline and deferred D-4 checks, decided 2026-12-14

The product owner ruled on PR #8 (the C-1 contract PR) on 2026-12-14. The rulings are quoted verbatim where quoted.
Spec: `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` §2.3.3, §2.3.4, AC-60, AC-65 to AC-67.

| ID | Subject | Owner's ruling | Status | Where |
|---|---|---|---|---|
| C1-E2 | Exception E-2: `getHealth` has no 4xx (`operation-4xx-response` at `#/paths/~1health/get/responses`) | "Approve." Keep the exception, with review trigger "getHealth changes". "Do not add a fictitious 4xx response just to satisfy a generic lint rule." | Approved (owner, 2026-12-14, PR #8) | `contracts/lint-exceptions.yaml` E-2 |
| C1-E3 | Exception E-3: `ValidationFailedDetails` unused (`no-unused-components`) | "Approve." The suppression stays limited to that component. "B1's stale-suppression check must also ensure the exception is removed when the component becomes referenced or ceases to produce the lint finding." | Approved (owner, 2026-12-14, PR #8); B1 condition: AC-67 | `contracts/lint-exceptions.yaml` E-3; spec AC-67 |
| C1-BL | Lint baseline | "Approve." The 134 inherited findings (110 `operation-4xx-response`, 24 `tag-description`) are frozen from `main` at the C-1 base, after C0 and before C1. After C1 merges the baseline is shrink-only, and new findings need separate exceptions. E-2 and E-3 stay outside the baseline. Skipping the 24 optional tag descriptions is accepted. | Approved (owner, 2026-12-14, PR #8) | `contracts/lint-baseline.json`; spec §2.3.3, AC-60 |
| C1-D4X | Four non-configurable D-4 checks: (a) `properties` without `type`; (b) a composition wrapper with `additionalProperties`; (c) a wrapper with `x-bp-object-class` and class/value agreement; (d) an `allOf` with a closed branch | "Approve conditionally" deferral to B1. Required B1 safeguards: (1) explicit validators for all four conditions; (2) an independent negative mutation test for each; (3) mandatory in `contracts:lint`, not optional diagnostics; (4) "Until B1 is active, every intervening OpenAPI contract PR must include an independent manual review of these four conditions. Do not rely on the current inventory script as if it already covers them." | Approved with conditions; conditions pending (B1) | Spec AC-65, AC-66, §2.3.4 interim rule |

### ARC-001-B1: review-trigger fingerprints (E-1, E-2, E-3), decided 2026-12-15

The owner ruled on the B1 round-2 finding "E-2 vs AC-6" on 2026-12-15, and put PR #15 on hold the same day with
findings on that ruling. Both are quoted verbatim below. This supplements C1-E2 above; it does not replace it. Spec:
`docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` §2.3.4 ("Review triggers"), AC-61.

Owner's ruling, verbatim:

> 2. E-2 vs AC-6 — APPROVE OPTION (a)
> Implement annotation-insensitive fingerprints for E-1, E-2 and E-3.
> Exclude these annotation-only fields:
>
> * `description`
> * `summary`
> * `example`
> * `examples`
> * `externalDocs`
>
> Keep behaviour-affecting contract fields in the fingerprint, including:
>
> * Parameters
> * Request bodies
> * Response codes and schemas
> * Security requirements
> * Operation identifiers and other operational fields
>
> Recompute the approved fingerprints using the normalized representation.
> Add regression tests proving:
>
> 1. A description-only or example-only change does not trigger E-2.
> 2. A change to an actual request, response, security or validation field does trigger review.
> 3. The E-1 and E-3 fingerprints continue to detect their relevant behavioural changes.
>
> AC-6 must pass without weakening its acceptance criterion.

Owner's hold on PR #15 (2026-12-15), the finding this row delivers, verbatim:

> | Transitive $ref dependencies included in review fingerprints | scopeFingerprint() still hashes only the configured JSON Pointer values. It does not resolve referenced components. | Open |

| ID | Subject | Owner's ruling | Status | Where |
|---|---|---|---|---|
| B1-E2a | Review-trigger fingerprints ignore annotations (E-2 vs AC-6) | "APPROVE OPTION (a)", quoted in full above. | Approved (owner, 2026-12-15) | `withoutAnnotations` and `scopeFingerprint` in `packages/contracts/scripts/lint-baseline.ts`. Every value, in the scope and in each referenced component, is hashed without `description`, `summary`, `example`, `examples` and `externalDocs`. Name-map entries are kept whatever their name, and data values (`default`, `const`, `enum`, `x-*`) are kept. Regression tests: `packages/contracts/test/lint.test.ts` (E-1 behavioural change; round 4 S-2, data values) and `packages/contracts/test/review-closure.test.ts` (annotation-only edits fire nothing; request, response, header, parameter, security and validation changes fire E-1, E-2 and E-3). QA's AC-61 cases are in `tests/contracts/lint.test.ts`. The fingerprints are recomputed in `contracts/lint-exceptions.yaml`. Spec §2.3.4 and AC-61 are reconciled. |
| B1-REF | Review fingerprints follow referenced components | The hold quoted above: "scopeFingerprint() still hashes only the configured JSON Pointer values. It does not resolve referenced components." | Delivered 2026-12-15 for the owner's re-review; the hold is lifted only by the owner | `reviewClosure` in `lint-baseline.ts`. The closure follows every `$ref` in keyword position, and every security scheme a `security` requirement names, transitively and through cycles. For an operation scope it also includes the implicit inputs: the path item's `parameters` and `servers`, root `servers`, and root `security` when the operation has none of its own (`implicitInputs`). A `$ref` inside a data value is data: it is kept, not followed. An external or unresolvable reference fails `contracts:lint` closed. Tests: `packages/contracts/test/review-closure.test.ts`. The contract is unchanged (sha256 `749d4cd1...341d`). E-1 and E-2's `reviewed_sha256` changed only because their closures now include `Error`, `ErrorCode` and, for E-2, `responses/Error` and `headers/CorrelationId`, plus root `servers` and the absent path-level `parameters` and `servers`. E-3's value is unchanged, because its scope references nothing. |

### ARC-001-B0 round 2: copied schemas, decided 2026-12-14

The product owner ruled on 2026-12-14, when authorising B0 round 2 after C-1 merged (59fc319). C-1 flattened
`AuditEventDetail` and keeps `AutonomySettingsWrite`'s `overrides.items`, `quiet_hours` and `frequency` as copies of
the `AutonomySettings` read-side shapes. Spec: `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` AC-68.

| ID | Subject | Owner's ruling | Status | Where |
|---|---|---|---|---|
| B0R2-CD | Explicit copies versus composition for `AuditEventDetail`/`AuditEvent` and `AutonomySettingsWrite`/`AutonomySettings` | "Keep the explicit schemas rather than introducing a closed allOf composition that would reintroduce the issue D-4 resolved." B1 adds a copy-drift invariant with negative tests proving that changing either side alone fails. | Decided (owner, 2026-12-14); B1 condition: AC-68 | Spec AC-68 |
| B0R2-CD2 | Copy-drift ruling, restated in full (supplements B0R2-CD) | "Keep the duplicated contract schemas explicitly defined in full. Do not refactor them into `$ref` or `allOf` compositions at this stage. Their duplication is accepted, but schema drift is not." B1 must include automated structural-equivalence tests ensuring: "`AuditEventDetail` retains the same 11 shared properties and definitions as `AuditEvent`." "`AutonomySettingsWrite.overrides.items`, `quiet_hours` and `frequency` remain structurally identical to their corresponding read-side definitions in `AutonomySettings`." "Independent mutations to either copy cause the relevant test to fail." "These checks are mandatory B1 acceptance criteria, not optional diagnostics." | Decided (owner, 2026-12-14); mandatory B1 acceptance criterion AC-68 | Spec AC-68 |


### ARC-001 timing acceptance (AC-55(b), AC-55(c)), decided 2026-12-15

The owner ruled on QA's timing proposal: "APPROVED WITH THE FOLLOWING CLARIFICATIONS." Spec:
`docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` AC-55 ("AC-55 expected responses", "Timing measurement").

| ID | Subject | Owner's ruling (verbatim) | Status | Where |
|---|---|---|---|---|
| T-55c | 200 ms checks (AC-55(c), node-limits) | "Approve the 40-request sequential measurement, 5 warm-ups, nearest-rank p95 below 200 ms (38th smallest), and maximum below 1,000 ms. Every request must still produce its individually specified response, and the handler-invocation counter must remain unchanged." | Approved (owner, 2026-12-15) | QA tests in PR #15 (`node-limits.test.ts`) and PR #16 (`boundary-regex.spec.ts`) |
| T-55map | Expected response per input | "1 MB query/path/header: transport rejection (431 or reset), no envelope. 1 MB body exceeding the parser limit: 413 `payload_too_large`. 12 KB query/path/header fitting within the request head: 422 `validation_failed`. Any request head exceeding 16 KiB: 431 or reset, no envelope." "Resolve the contradictory 1 MB query assertions currently in PR #16. Do not retain an application-envelope expectation for an input that Node rejects at the transport layer." | Approved (owner, 2026-12-15) | PR #16 |
| T-55b | 5 ms check (AC-55(b)) | "Approve one warm-up per exact probe input, followed by one measured execution, with every measured probe still strictly below 5 ms. No percentile relaxation." | Approved (owner, 2026-12-15) | `tests/contracts/regex.test.ts` |
| T-iso | Isolation | "Run the timing suite as a separate, serial phase after the ordinary tests. Prevent other test, container, database or installation jobs from running concurrently on the same host." | Approved (owner, 2026-12-15) | QA's Vitest configuration; the CI step is B2's |
| T-evid | Evidence | "These approvals establish the acceptance criteria, not proof of implementation. Preserve the proposed tests' correctness assertions. Re-run the measurements on CI and against the actual B3 implementation; the Express stand-in results are preliminary evidence only." "Do not weaken or remove additional assertions without a separate owner decision." | Recorded; evidence pending | CI runs and the B3 PR |

Also decided 2026-12-15, **AC-6 amendment**: "Keep the SHA-256 contract hash in every generated file's provenance
banner. Do not remove it or move it exclusively to MANIFEST.json." Amended AC-6 text: spec §3.1.

### ARC-001: path ownership for every tracked file (D-10, CLAUDE.md §3), decided 2026-12-16

The owner ruled by merging PR #23 at `981dfea` (merge commit `ee36bc2`). Its description said that merging it was
the ruling. Before that, the owner held #23 at `a7a2eb4` and asked for three corrections, relayed by the kickoff
session; all three were made before the merge. Exact row text: `CLAUDE.md` §3.

| ID | Subject | Decision | Status | Where |
|---|---|---|---|---|
| O-ALL | Completeness | Spec §2.14 requires one owner agent per path and complete ownership-map coverage. The current map uses one owner per entry and has no root-level `**` catch-all. B2's `--complete` mode verifies coverage only: every tracked path must match a key. Since B2 (PR #19, merged as `8d21d5b`), the checker also rejects any map entry that names more than one owner (`also`, lists, several names). It does not reject catch-all globs. | Decided (owner, 2026-12-16) | `CLAUDE.md` §3; PR #19 |
| O-QA | Tests | `bp-qa` owns `db/tests/` alone (split from the migrations row), `apps/*/vitest*.mts`, and every test kept beside the code (`apps/*/src/**/*.spec.{ts,tsx}`). The test rule beats every area row, including platform and module folders | Decided (owner, 2026-12-16) | `CLAUDE.md` §3; precedence in B2's checker |
| O-SHELL | App shells | The API shell goes to `bp-backend`; the web shell to `bp-frontend-platform`. Spec files are excluded from both | Decided (owner, 2026-12-16) | `CLAUDE.md` §3 |
| O-DOCS | Documents | Build-pack specs, records and `evidence/` (new files only) go to `bp-architect`. Wireframes go to `bp-ux`. PRD, backlog, definition of done and `docs/04-delivery/` go to `delivery-lead`. `docs/00-inputs/`, `docs/01-discovery/` and `docs/02-report/` go to `delivery-lead` **read-only**. No checker enforces read-only; it is a `CLAUDE.md` rule | Decided (owner, 2026-12-16) | `CLAUDE.md` §3 |
| O-OWNER | Owner's files | `CLAUDE.md`, `README.md`, this file and `.claude/agents/` belong to the owner. Agents and the delivery lead only propose changes, in a PR the owner approves and the tech lead merges (D-020) | Decided (owner, 2026-12-16) | `CLAUDE.md` §3 |
| O-AC62 | Drift check | AC-62 reads every §3 row, including `owner` and `delivery-lead`, and compares in both directions: a missing row, a wrong owner, or an extra `ownership.yaml` key all fail. Authored by `bp-qa` | Decided (owner, 2026-12-16) | `tests/contracts/repo.test.ts`, commit `babe419` on PR #19 |

### ARC-001-B3: contract-violation counter and required checks, decided 2026-12-16

The owner gave a preliminary direction on A-13 during the B3 review. B3 implements that proposed model and merged at
`4c467f0`. This PR asks the owner to confirm the final wording of A-13a through A-13c. Merging this PR records that
confirmation. The required-checks list (Q13) came in the same review message.

| ID | Subject | Decision | Status | Where |
|---|---|---|---|---|
| A-13a | Unit of the counter | `contract_response_violations_total` goes up by one for each response that fails response validation, labelled with the first violation's code. It counts failed responses, not invalid fields. The structured log keeps the full violation list and total | Decided (owner, 2026-12-16) | `apps/api/src/platform/contract/telemetry.ts`, `interceptor.ts` |
| A-13b | Boundary faults | Boundary faults are not response-schema failures and do not touch that counter. They go to their own counter, `contract_boundary_faults_total{reason}`. A fault still writes its redacted `contract.boundary_fault` log record | Decided (owner, 2026-12-16). Implemented in `1435ded`. PR #20's final review added a third reason, `invalid_envelope`, for an error body that fails its own schema (`14474de`) | `telemetry.ts`, `send.ts` |
| A-13c | In-process totals | `readContractViolations()` is a test and read seam, not operational telemetry. The OpenTelemetry counter is the production metric once OPS-004 registers the SDK. Totals counted before registration are not replayed to the new provider; only later increments are exported | Decided (owner, 2026-12-16) | `telemetry.ts` doc comments |
| Q13 | Required checks on `main` | Six checks are required: `toolchain`, `contracts`, `ownership`, `lint, typecheck, test, build, audit`, `database suite` and `secret scan`. `fresh checkout` runs but is not required. Also: require a pull request before merging, and require conversation resolution. Merge commits stay allowed, with no linear-history rule | Decided (owner, 2026-12-16). Owner-reported as applied in GitHub settings; not independently verified because the GitHub integration receives HTTP 403 when reading branch protection | GitHub branch protection |

### I-3 first journey: owner decision register (PR #29)

**Status: the seven Wave 0 rows are decided (I3-D1, I3-D5, I3-D9, I3-D11, I3-D12a, I3-D14, I3-D18, 2026-12-17), and I3-D2 (2026-12-18); every other row is pending.** The delivery lead prepared this register from the I-3 planning
proposal, `docs/04-delivery/plans/I-3-FIRST-JOURNEY-PROPOSAL.md` §9, PR #29 at `7745816` (revision 3.1). Options,
trade-offs and consequences are in that section; this table gives the summary and the delivery lead's
recommendation, which is only a recommendation.

**How a row becomes decided:** the owner writes the ruling in the *Ruling* column, in this PR or a later one, and sets
*Status* to "Decided (owner, date)". A row still marked Pending when this PR merges stays pending. **What is enforced**
today: nothing. Each decision takes effect only in the stories and files the *Where it takes effect* column names,
once those are merged.

**Wave 0 gate.** No I-3 implementation is dispatched until PR #29 has merged and these rows are decided on `main`:
I3-D1, I3-D5, I3-D9, I3-D11, I3-D12a, I3-D14 and I3-D18. Branch protection (Q13) is already active (verified
2026-12-16). Every other row must be decided before the first story the *Needed by* column names.

| ID | Subject | Options (proposal §9) | Delivery lead's recommendation | Ruling | Status | Needed by | Where it takes effect |
|---|---|---|---|---|---|---|---|
| I3-D1 | Scope and shape of I-3 | A: all at once. B: three milestones (M1 governed loop, M2 AI drafts with quota and pause, M3 URL ingestion and extraction). C: without extraction (amends `SPRINT-RESET-2026-12-15.md` §4) | B | **I3-D1 — Option B: APPROVE**<br>Adopt the three-milestone delivery plan in §3–§5 of the I-3 proposal.<br><br>• M1: Deliver the governed journey with a typed brand profile, campaign brief, draft editing and human approval. M1 does not include AI generation.<br>• M2: Add AI drafts through the governed model gateway, with quota enforcement and a working pause control.<br>• M3: Add URL knowledge sources and AI-assisted brand-profile extraction. I-3 is complete only when M3 meets the adopted I-3 definition.<br><br>Do not adopt Option C: removing extraction would change the previously adopted I-3 scope. Do not treat an M1 or M2 demonstration as completion of I-3.<br>The estimates in the proposal are planning hypotheses, not delivery commitments. Recalibrate them at G-CAL using actual delivery and human-review evidence.<br>**Rationale:** This preserves the previously adopted product scope while allowing useful, independently reviewable milestones and earlier demonstrations. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: nothing yet; the milestones become the tracked plan when the I3-D11 docs PR merges | Any dispatch (Wave 0 gate) | Proposal §3–§5 |
| I3-D2 | Sign-in for I-3 | (a) Email one-time code as the contract defines, dev capture sink. (b) Wait for the IdP vendor (SEC-11). (c) Passwords (contradicts ADR-0018) | (a), with BE-002's "password" wording marked superseded for I-3 | **I3-D2 — Option (a): email one-time code.** The owner answered the delivery lead's question "Do you want to open I3-D2 and adopt the one-time email code for sign-in?" with "Yes, open I3-D2" (chat, 2026-12-18).<br>As option (a) states: sign-in uses the email one-time code the contract already defines (`openapi.yaml:100-150`; `auth_otp_challenges`, `auth_sessions`). Codes go to a dev/test capture sink that refuses to start in production; a real email provider is a later decision. BE-002's "password" wording is superseded for I-3. MFA (G-A02) is not in I-3. | **Decided (owner, 2026-12-18)**. Policy: as ruled. Enforced: not yet; by BE-002a, P-03a and P-04 once merged | BE-002a (W1) | BE-002a, P-03a, P-04 |
| I3-D3 | Roles while G-A01 is open | Editor creates and submits; a named reviewer with the approver or owner role approves; pause roles per I3-D15; replaced when BE-005 lands | Accept | — | **Pending** | BE-016-I3 (W2) | BE-016-I3, POL-001a.1 |
| I3-D4 | Policy stub in I-3 | No `policy_decisions` row in I-3; nothing can publish; pause control in M2 | Accept, tracked as POL-001 | — | **Pending** | BE-016-I3 (W2) | BE-016-I3 |
| I3-D5 | "Done" before staging exists | "Done (local)": CI plus local Docker; DoD D7 met when OPS-002a lands | Accept | **I3-D5 — APPROVE WITH CLARIFICATION**<br>For I-3, permit the interim status “Locally complete (staging pending)” when the applicable required CI checks pass and the story's Docker-backed local integration and acceptance tests pass.<br>This is an interim delivery status. It is not “Done” under `docs/03-build-pack/DEFINITION-OF-DONE.md` §2. In particular, D7 — deployment to staging through the pipeline and demonstration against the gate checklist — remains outstanding until OPS-002a provides the staging environment.<br>No story may be represented as fully DoD-complete merely because its local and CI checks pass. Once OPS-002a is available, the applicable staging checks and demonstrations must actually pass before D7 is marked complete. Do not treat the arrival of OPS-002a alone as satisfying D7.<br>**Rationale:** This avoids blocking useful local development while preserving the existing Definition of Done and preventing local success from being misrepresented as staging readiness. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: by the status record only; no CI check distinguishes "Locally complete (staging pending)" from Done | BE-004 (Wave 0 gate) | Every I-3 story |
| I3-D6 | Direction of the M2 and M3 contract and schema slices | C-I3a (generation operation, pause semantics), M-I3a (ledger and prompt tables), C-I3b (extraction); each still its own PR, D-4 review and owner merge. C-I3p is not under I3-D6 | Approve the direction; rule on each PR | — | **Pending** | C-I3a (W1) | C-I3a, M-I3a, C-I3b |
| I3-D7 | Model provider in dev and CI | Mock provider only in CI; real calls only in the owner's dev environment with the owner's key; agents never handle the key | Accept | — | **Pending** | AI-001a (W2) | AI-001a, CI |
| I3-D8 | B-10 and the eval gate | (a) Interim SYNTHETIC golden set, DoD A4 marked interim. (b) Hold AI stories until B-10 and a private repository | (a) | — | **Pending** | AI-011s (W3) | AI-011s, every AI story's DoD A4 |
| I3-D9 | Network failures on the web client | Map to a typed offline error (S-I3n spec amendment, P-NET), or let screens handle `TypeError` | Typed offline error | **I3-D9 — Typed offline error: APPROVE**<br>Adopt the typed offline/network error specified by S-I3n and implemented by P-NET.<br>The shared web API client must map genuine transport-level network failures to the typed offline error. `ResourceState` must use that error to display the Offline state. Screens must not each implement their own raw `TypeError` handling.<br>Preserve the existing handling of HTTP responses and application errors. Do not classify ordinary HTTP 4xx/5xx responses, validation failures or intentional request cancellation as offline network failures.<br>QA must verify that a genuine network failure produces the Offline state and that ordinary server/application errors do not incorrectly produce it.<br>**Rationale:** Network failure handling belongs at the shared API boundary. This gives the application consistent offline behaviour and avoids duplicated, divergent screen logic. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: not yet; by S-I3n, P-NET and their QA tests once merged | S-I3n (Wave 0 gate) | S-I3n, P-NET, C-02a |
| I3-D10 | Size of the generated plan in I-3 | Full 30-item plan, or a small plan (for example 3 items) with S04.1 kept as a G2 gate | Small plan | — | **Pending** | AI-006a (W3) | AI-006a |
| I3-D11 | Backlog bookkeeping | Delivery lead adds the NEW IDs, the §4.5 traceability and M1–M3 to `BACKLOG.md` and `STATUS.md` in a docs PR; one lead session dispatches I-3 | Accept | **I3-D11 — Backlog bookkeeping and dispatch coordination: APPROVE**<br>After the Wave 0 decisions are recorded, the delivery lead must submit and merge a documentation PR that updates `docs/03-build-pack/BACKLOG.md` and `docs/04-delivery/STATUS.md` with:<br><br>• The new I-3 story IDs and their ownership, sizes and dependencies.<br>• The §4.5 traceability and acceptance mapping.<br>• The M1–M3 grouping and milestone dependencies.<br><br>No I-3 implementation dispatch may begin until this documentation PR is merged and the applicable Definition of Ready checks pass.<br>Exactly one active delivery-lead/orchestrator session is responsible for I-3 planning, dispatch coordination and the authoritative status record. Parallel delivery-lead sessions must not independently plan or dispatch overlapping I-3 work.<br>This does not restrict the approved parallel-work model: up to three independent implementation writers may work concurrently in isolated worktrees, with QA and read-only reviewers working alongside them. The human tech lead retains final review and merge authority.<br>**Rationale:** One orchestration authority prevents conflicting assignments and stale status, while preserving parallel implementation and independent QA. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: by the delivery lead's dispatch process; no CI check | Any dispatch (Wave 0 gate) | `BACKLOG.md`, `STATUS.md` |
| I3-D12a | M1 brand profile fields (G-FE-06, first half) | (a) The seven fields `openapi.yaml:3674` names. (b) A smaller set. (c) A larger set now | (a); exact types ruled on C-I3p's PR | **I3-D12a — Option (a): APPROVE**<br>The M1 brand-profile schema must contain exactly the seven fields already identified in the contract:<br><br>1. `name`<br>2. `story`<br>3. `audience`<br>4. `products`<br>5. `tone`<br>6. `languages`<br>7. `prohibited_topics`<br><br>Do not reduce this to a smaller M1 profile or expand it with additional fields at this stage.<br>C-I3p must propose explicit types, length limits and the required/optional semantics for each field. Those details remain subject to the owner's review of the C-I3p PR; this ruling does not pre-approve arbitrary schema details.<br>The M1 schema must be closed against unrecognised fields. Later M3 additions must follow §7.1: additive optional properties only. Renaming, removing, retyping or making an existing field required requires a data migration and a separate owner decision.<br>**Rationale:** The seven fields provide the agreed M1 profile without prematurely designing the extraction-specific schema. A closed, typed contract makes the M1 profile predictable and testable. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: not yet; by C-I3p's contract once the owner approves and merges it | C-I3p (Wave 0 gate) | C-I3p, BE-011a, P-11a |
| I3-D12b | Extraction trigger and the G-FE-21 milestone | How extraction starts, which optional fields it adds, whether the first-run milestone is M3 | AI seat proposes; C-I3b carries it; milestone at M3 | — | **Pending** | C-I3b (W3) | C-I3b, AI-004a, P-12a |
| I3-D13 | Ownership gaps | (a) Split AI-003a and POL-001a by module owner; BE-013a in `modules/brands`. (b) Move `metering` and `policy` to the AI seat. (c) Handoff on every such PR | (a) | — | **Pending** | AI-003a.1, BE-013a (W3) | `CLAUDE.md` §3 (only if b), the split stories |
| I3-D14 | Tests first without a red `main` | (a) Frozen QA part, joint green merge (amends `SPRINT-PLAYBOOK.md` §2 in PR #29). (b) Quarantine on `main`. (c) Red `main` | (a), with (b) only for later E2E steps | **I3-D14 — Option (a): APPROVE.**<br><br>Adopt the frozen-QA, joint-green-merge procedure in §2.1 of the proposed SPRINT-PLAYBOOK.md.<br><br>For risk:high stories, and every story with a QA part, QA must independently author and freeze its tests before implementation begins. The implementation branch must start from the reviewed QA freeze SHA, preserve QA commits and assertions, and be the only PR that merges the combined implementation and QA work to main after all required checks pass.<br><br>A standalone QA PR must never merge failing tests to main. The quarantine procedure in option (b) is permitted only for the later-milestone steps of the cross-story I-3 E2E suite, as documented in the proposal.<br><br>**Rationale:** Preserve test independence, contract-first development, auditability and a continuously green main branch. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: by review only once PR #29 merges §2.1 (the delivery lead records each freeze SHA; reviewers check `git diff <freeze> <head> -- <QA paths>`); no CI check enforces it | BE-004 (Wave 0 gate) | `SPRINT-PLAYBOOK.md` §2.1, every QA part |
| I3-D15 | What a pause is in I-3 | (a) One automation pause: stops automated actions (generation now, publishing later); workspace and campaign scopes; contract roles; human actions continue. (b) Two kinds of pause (`applies_to`). (c) As (a), also blocking submit and approve | (a) | — | **Pending** | C-I3a (W1) | C-I3a, POL-001a.1/.2, C-PAUSE |
| I3-D16 | AI-001a's scope in I-3 | (a) All of AI-001a. (b) Reduced: mock, one real adapter with the model configurable, timeouts, ledger, no automatic fallback; fallback is AI-001c. (c) Mock only | (b) | — | **Pending** | AI-001a (W2) | AI-001a, AI-001c |
| I3-D17 | Approval scope in I-3 | (a) Submit and approve, plus version binding. (b) Also reject and request changes. Self-approval is decided by I3-D18, not here | (b) if the M1 demo should show a "no"; otherwise (a) | — | **Pending** | BE-016-I3 (W2) | BE-016-I3, C-19 |
| I3-D18 | Self-approval in I-3 | (a) Refuse: approver ≠ submitter and ≠ author of the approved version, `403 forbidden`; a one-member workspace cannot complete an approval. (b) Allow, as an explicit owner risk acceptance; S05.6 not claimed and the demos say so | (a) | **I3-D18 — Option (a): APPROVE**<br>Self-approval is prohibited as a fixed I-3 rule.<br>The approver must be different from both:<br><br>• The person who submitted the item for approval.<br>• The author of the exact content version being approved.<br><br>An attempt that violates either condition must be refused with `403 forbidden`. This is an invariant for I-3, not a configurable policy choice.<br>A workspace with only one member cannot complete the approval step. The synthetic end-to-end test must demonstrate both a valid approval by a distinct user and refusal of self-approval.<br>Before QA freezes its test fixture, reconcile the proposal's stated seed cardinality: §4.0 says two tenants and three users, whereas the I3-D18 consequence says two users per tenant. The approval-test fixture must have at least two distinct users in every workspace in which the approval journey is exercised. Prefer two users per tenant if retaining the stated two-tenant seed.<br>**Rationale:** Human approval must mean that a second person actually reviewed the exact version being approved. Allowing self-approval would weaken the meaning of the approval control and make the I-3 demonstration misleading. | **Decided (owner, 2026-12-17)**. Policy: as ruled. Enforced: not yet; by C-I3p, BE-016-I3 and Q-I3-3 once merged. Open action: the seed cardinality (§4.0) is reconciled in the I3-D11 docs PR, before QA freezes the fixture | C-I3p (Wave 0 gate) | C-I3p, BE-016-I3, Q-I3-3 |

### I-3 Wave 0 follow-on rulings (owner, 2026-12-18)

The owner adopted these rulings in chat on 2026-12-18 ("Yes, I adopt them"). The external technical reviewer drafted the wording and recommended it; the owner then adopted it as owner decisions. They settle the questions the Wave 0 reviews raised on PR #38 (BE-004), PR #39 (C-I3p) and PR #36 (UX-I3). The *Ruling* column gives the adopted wording. *Enforced* records what is true today.

| ID | Subject | Ruling | Status | Where it takes effect |
|---|---|---|---|---|
| I3-W0-1 | C-I3p brand-profile fields (I3-D12a's types) | Approve the proposed seven-field table, with only `name` required: `name` string 1–120; `story` 1–2000; `audience` 1–1000; `tone` 1–300; `products` and `prohibited_topics` lists of up to 50 items, each 1–200; `languages` 1–5 values (table as proposed in PR #39). | **Decided (owner, 2026-12-18)**. Enforced: by C-I3p's contract once PR #39 merges | C-I3p, BE-011a, P-11a |
| I3-W0-2 | Brand-profile languages | 1. M1 supports `en`, `hi`, `te`.<br>2. Adding a language is additive under §7.1 from a data-schema and migration perspective. Existing stored profiles remain valid; no data migration is required.<br>3. Every addition still requires a contract PR and compatibility verification.<br>4. BrandPilot's current coordinated server/web deployment is the compatibility invariant for M1.<br>5. Before independently deployed mobile or third-party clients are introduced, clients must tolerate unknown language codes, or deployments must preserve equivalent compatibility.<br>Hinglish remains a separate language-mix policy, not another language code in M1. | **Decided (owner, 2026-12-18)**. Enforced: point 1 by C-I3p's contract once PR #39 merges; points 2–5 by review only | C-I3p, every later contract PR that adds a language |
| I3-W0-3 | Author of an AI-generated version (I3-D18) | The human who triggered generation is its author (`requested_by`). | **Decided (owner, 2026-12-18)**. Enforced: not yet; by BE-016-I3 and its QA part | BE-016-I3, AI stories that create versions |
| I3-W0-4 | Missing `requested_by` (I3-D18) | Fail closed: refuse approval with 403. | **Decided (owner, 2026-12-18)**. Enforced: not yet; by BE-016-I3 and its QA part | BE-016-I3 |
| I3-W0-5 | Self-approval 403 and its reason details | Approve a fixed, non-configurable `forbidden` response. Approve a future closed enum: `approver_is_submitter`, `approver_is_author`, `missing_role`. No user IDs or names. Keep this out of #39 and implement through a separately reviewed contract change. | **Decided (owner, 2026-12-18)**. Enforced: the fixed 403 by C-I3p once PR #39 merges; the reason enum not yet, by a later contract PR | C-I3p, a later contract PR, BE-016-I3 |
| I3-W0-6 | Tenant-owner visibility (BE-004) | A live `tenant_owner` membership sees every workspace in their own tenant. A revoked tenant owner sees no workspaces. | **Decided (owner, 2026-12-18)**. Enforced: by BE-004 and its QA tests once PR #38 merges | BE-004 |
| I3-W0-7 | `getTenant` without a live membership (BE-004) | `getTenant` returns 404, using the same no-access envelope. | **Decided (owner, 2026-12-18)**. Enforced: by BE-004 and its QA tests once PR #38 merges | BE-004 |
| I3-W0-8 | ARC-001 AC-48 amendment | Record the normative `CONTRACT-PIPELINE-SPEC.md` §3.8 amendment in **S-I3n**, rather than treating it as a new product decision in `DECISIONS.md`. | **Decided (owner, 2026-12-18)**. Enforced: not yet; by S-I3n | S-I3n, `CONTRACT-PIPELINE-SPEC.md` §3.8 |
| I3-W0-9 | Session-token safeguards (BE-002a prerequisite) | Before BE-002a starts, the session-token security rules must be recorded in `DECISIONS.md`: minimum 128-bit CSPRNG tokens, hash-only storage, no token logging, secure cookie attributes, and session revocation when membership is revoked. | **Decided (owner, 2026-12-18)**. This row records the rules (bp-security's review of PR #38 gives the detail: `randomBytes(32)`, cookie HttpOnly, Secure and SameSite=Lax). Enforced: not yet; by BE-002a and its QA part | BE-002a |
| I3-W0-10 | UX-I3 T1: approval interaction | Approve is one tap, with no extra confirmation screen. | **Decided (owner, 2026-12-18)**. Enforced: not yet; by C-19 | C-19, `design/i3/` |
| I3-W0-11 | UX-I3 T5: mobile navigation | Use a bottom tab bar at the 375 px mobile breakpoint. | **Decided (owner, 2026-12-18)**. Enforced: not yet; by P-02 | P-02, `design/i3/` |

## Open questions

| ID | Question | Owner | Status |
|---|---|---|---|
| Q-001 | Name: "AutoPilot" in the business brief vs "BrandPilot AI" in the blueprint. Which is it, and is it clear of trademark conflicts? | Business + Product | Gap |
| Q-002 | Which channels are in the MVP, and in what order? | Integrations | Gap (Blueprint §21) |
| Q-003 | The exact autonomy policy, and which content classes qualify for controlled autopilot. | AI + UX | Gap (Blueprint §21) |
| Q-004 | Plan limits, included AI credits, and overage pricing. | Product | Gap (Blueprint §21) |
| Q-005 | Reuse of existing ads work. `adsapp_full` is an unrelated classifieds marketplace, so there is no code to reuse. Only AdPilot's channel-legality lessons carry over. | Architect | **Closed 2026-12-13** |
| Q-006 | Do we need Temporal from day one, or will a simpler task queue do? | Architect + DevOps | Gap (Blueprint §21) |
| Q-007 | Backend language: Python/FastAPI (blueprint) or Node/NestJS (existing BlueMount stack)? | Architect | **Closed 2026-12-13** by D-013: TypeScript with NestJS |
| Q-008 | Is white-label in the first paid agency release or a later tier? | Product | Gap (Blueprint §21) |
| Q-009 | Data residency, retention, and DPDP / international compliance. | DevOps | Gap (Blueprint §21) |
| Q-010 | Which inbox and analytics capabilities do the approved platform permissions actually allow? | Integrations | Gap (Blueprint §21) |
