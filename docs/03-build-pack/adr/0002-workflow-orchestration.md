# ADR-0002: Workflow orchestration

- **Status:** Proposed. Closes Q-006 once accepted. Temporal is not adopted in v1.
- **Date:** 2026-12-13 (proposed); updated 2026-12-13 for B-12 (executor changed from Celery to BullMQ, D-013).
- **Owner:** Architect with DevOps. Queue library confirmed in the foundation sprint, which is now implied by D-013 (BullMQ).

## Context

v1 work has three shapes:

- **Short tasks:** draft generation (seconds to a minute), brand checks, image generation, webhook processing.
- **Long waits:** a draft waits for a human approver (hours to days). A scheduled post waits for its time.
- **Multi-call external sends:** a Meta publish is at least two calls. A timeout after the first call is ambiguous and
  must be reconciled, not blindly retried (ADR-0006).

There are no long-running agent loops in v1. The blueprint's ten agents are workflow roles (six in v1, report §7).

Blueprint §5 says to avoid running several workflow engines without a clear need. Blueprint §21 asks whether Temporal
is needed from day one. The report answers no (P-002).

The backend language is now TypeScript with NestJS (D-013, ADR-0001). The executor named in the first version of this
ADR, Celery, is a Python library and is removed. BullMQ on Redis is the executor.

## Decision drivers

1. Publishing must never duplicate a post. State and idempotency must be durable and inspectable in SQL.
2. Human waits and scheduled posts must survive deploys without a sleeping worker.
3. Operational load: one DevOps engineer at 0.5 to 1 FTE (report §9).
4. One data store for business state. Redis is not the source of truth.
5. Cost: no second durable system in v1.
6. One language for workers, API and web (ADR-0001).

## Options considered

### A. Temporal from day one

- **Pros:** durable waits and replay built in; strong retry and compensation model; good for multi-step agent flows later.
- **Cons:** a second durable store to operate and govern; Temporal Cloud residency for India is unconfirmed (G-A2); the
  team has no workflow-infrastructure owner. The cost is unverified: discovery sources disagree on Temporal's tiers
  (infrastructure plan §5). Overkill for v1 volumes.

### B. Postgres state machine + transactional outbox + BullMQ on Redis (chosen)

- **Pros:** business state, transitions and idempotency keys live in Postgres, where RLS and audit apply. BullMQ is mature,
  TypeScript-native, and fits the NestJS workers (ADR-0001). Long waits are rows, not workers.
- **Cons:** the state-machine code needs discipline. Every task must be idempotent (at-least-once delivery). Redis is one
  more component to operate, and BullMQ jobs are lost if Redis is lost, so jobs must be re-derivable from Postgres.

### C. Postgres-backed queue (pg-boss or graphile-worker) + Postgres state machine (named fallback)

- **Pros:** one data store; no Redis for queues; enqueue is transactional with the business write (`pg-boss` and
  `graphile-worker` both run on Postgres and are TypeScript libraries).
- **Cons:** a smaller community than BullMQ; team unfamiliar (G-A1). Lower throughput ceiling than Redis-backed queues,
  which is acceptable at v1 volumes.
- **Why this option is the fallback:** it is the TypeScript equivalent of the Postgres-only option. It replaces
  Procrastinate, which is a Python library and no longer applies. Choose it only if Redis is judged unnecessary in v1
  (see Revisit triggers).

### D. BullMQ + Postgres state machine

This is option B. It was written as a separate option in the first version of this ADR and is merged into B.

## Decision

Option **B** for v1: BullMQ on Redis as the executor, with the Postgres state machine as the source of truth. Option **C**
(pg-boss or graphile-worker) is the named fallback if Redis is to be removed from v1. The Postgres state machine is the
source of truth in every case.

- **State lives in Postgres:** `publish_jobs`, `publish_attempts`, `approval_requests`, `content_items`, and the generic
  `jobs` table. v1 has no `workflow_runs` table: it returns with the orchestrator story (AI-002), with its own claim
  function (BP-SCHEMA-B15, decision B15-D-1, Proposed).
  Every state change is a transition row with the actor and the policy decision ID.
- **Scheduler:** polls due work with `SELECT ... FOR UPDATE SKIP LOCKED` and enqueues the executor. A scheduler process is
  separate from the API and the workers.
- **Outbox:** every externally visible effect (publish, generate-and-store, notification) writes an outbox row in the same
  transaction as its state change. A relay sends it. Delivery is at-least-once; consumers are idempotent.
- **Tasks are stateless executors.** A task re-reads the job's state on start and refuses to act on a stale state. It
  never holds business state.
- **Long waits are rows.** An approval waits as an `approval_request` in `pending`. A scheduled post waits as a
  `publish_job` in `queued` with `scheduled_for`. No worker sleeps.
- **Queue library: BullMQ.** This follows from D-013 (TypeScript end to end). Celery is removed from the design. The team
  must not run two queues.

### Job identity and claiming

> **Decided 2026-12-13 by the product owner (B-15, D-016).** The architect proposed this rule as P-009 during the B-12
> reconciliation. The owner accepted it and widened it: besides loading and atomically claiming the job and verifying
> idempotency, the worker must **verify tenant ownership** and **re-check account state** (as well as policy and pause)
> before any external call, and reconcile before retrying an uncertain publish. The rest of this ADR (the choice of
> executor, revisit triggers) is still Proposed.

- **A BullMQ job carries only an ID.** The BullMQ `jobId` is the `publish_jobs.id` of the row it executes (or, for
  other work, the `id` of the relevant state-machine row, such as `approval_requests.id` or `jobs.id`). The
  payload holds nothing else that the worker trusts. Tenant and workspace are never taken from the payload; the worker
  resolves them from Postgres (ADR-0003 item 6). Because the ID is deterministic, re-enqueueing the same row is an
  idempotent `add`: BullMQ does not create a second job while one with that ID is still held in Redis.
- **The worker claims work in Postgres, not in Redis.** The principle: on start, the worker attempts a conditional
  state transition in Postgres that succeeds only if the row is still in the state the worker expects. If zero rows
  change, the row was already claimed, finished, paused or cancelled, and the worker does nothing and completes the
  BullMQ job. Only the worker that wins the transition may act. The transition is written with its transition row in
  the same transaction, as for every state change.
- **Before acting, the worker verifies tenant ownership and re-checks account state (B-15).** Ownership means the job and
  everything it touches belong to the tenant and workspace the worker set as context. Account state means the
  connection, the token reference and the capability the action needs are still usable. Either check failing means no
  external call. For publishing, both are steps of the normative procedure below; this ADR does not restate them.
- **The publish claim procedure is not defined here.** It is normative in `contracts/connector-interface.md` §5
  (§5.1 Keys and intent, §5.2 Rules that shape the diagram, §5.3 Transition table, §5.5 Dispatch procedure), and this
  ADR does not restate it. That procedure includes, and an implementation must not skip:
  - the claim by ID, never before `scheduled_for`, with a fresh random nonce as `lease_owner`, and the
    tenant-ownership check (§5.5 steps 2–3). A tenant mismatch **quarantines** the job (no adapter call,
    operator-only release, audit row, escalation `tenant_mismatch`, on-call paged); it never goes to `held`;
  - idempotency verification under the lease (§5.5 step 4);
  - the policy and pause re-check at dequeue (a deny moves the job to `paused` or `held`, not `sending`);
  - the account and connection state re-check (connection and account active, token reference usable, capability
    `available`), which moves the job to `needs_reauth` or `assisted_pending` instead of `sending`;
  - reconcile first: a job that already has an attempt goes `queued` → `reconciling`, never straight to `sending`. In
    v1 there is **no automatic re-send** after an attempt: a `NotFound` goes to `unknown_needs_review`, and only a
    person's `not_published` resolution (recorded in append-only `audit_events`) allows exactly one more send, through
    the same pre-call checks (§5.1, §5.5 step 5). Automatic re-send after a clean-reconcile marker is target behaviour,
    not active until Gap G-B15-10 has merged (§5.8);
  - the lease (`lease_owner`, `lease_until` in `contracts/schema.sql`), set at step 7 to the attempt's call deadline
    (`started_at + maxCallSeconds`, on the database clock) plus a margin and confirmed by heartbeat, so it cannot expire
    while a call is in flight, and a crashed send is recovered through `reconciling` when it does expire (§5.6);
  - a late `Published` result is always recorded, even after the lease was lost or the job moved on (§5.3);
  - the `attempt_count` increment and the `publish_attempts` intent row written when `sending` starts, before the
    platform call.

  The generic `jobs` table follows the same claim principle with its own states (`queued` → `running`,
  `contracts/schema.sql`): steps 1–4 for every kind, and the full pre-call checks (account and token state, policy and
  pause where a checkpoint exists, intent written first) for every kind that calls an external service
  (`capability_probe`, `connection_disconnect`, `webhook_resubscribe`, `knowledge_ingest`, and `asset_scan` when the
  scanner is external). The list is `contracts/connector-interface.md` §5.7. A worker cannot yet load a job by ID alone
  under forced RLS: the by-ID claim functions are Gap G-B15-1 in `docs/DECISIONS.md`, with a Proposed design, to be
  built in story BP-SCHEMA-B15. The `jobs` table also lacks lease columns (Gap G-B15-9): until they exist, a `jobs`
  claim is the conditional `queued` → `running` transition and a `running` job is never re-run automatically (§5.7).
- **The scheduler re-enqueues from Postgres.** It selects due rows (`SKIP LOCKED`) and enqueues them by row ID. It does
  not rely on Redis to know whether a job exists: completed BullMQ jobs are usually removed from Redis, so "the BullMQ
  job is missing" can never on its own be a reason to dispatch. The conditional claim above is what prevents a second
  execution.
- **The guarantee is at-least-once delivery, not exactly-once.** BullMQ and the scheduler can deliver the same row
  more than once (Redis loss, a worker crash after the claim, a re-enqueue race). A duplicate delivery is harmless
  because of the conditional claim. A duplicate post on the platform side is prevented by the publish job key and
  reconcile-before-retry (ADR-0006), not by BullMQ.

## Consequences

- Operating Redis is required for BullMQ. It is a managed ElastiCache service (ADR-0008).
- Redis holds queue hints, rate windows and short-lived locks only. Losing Redis delays work but does not lose it,
  because the scheduler re-derives due work from Postgres. Delivery to workers is at-least-once, so a job may run more
  than once. It is kept from publishing twice only by the conditional claim (see Job identity and claiming,
  Decided by B-15) together with the publish job key and reconcile-before-retry (ADR-0006). BullMQ alone gives no such
  guarantee.
- The chaos and kill-point tests (critical-risk-tests §1.2, K1 to K6) run against this design, and gate G3. The harness
  (INT-016) uses a real Redis and Postgres.
- Temporal is not in the stack, so no Temporal data-residency or pricing work is needed in v1.
- Any task that writes externally must be paired with an outbox row and a state transition, or the reviewer rejects it.
- BACKLOG INT-005b names BullMQ workers on Redis (updated with this ADR).

## Revisit triggers

Adopt Temporal only when **two or more** of these hold. The two discovery documents set slightly different triggers, and
both are kept here.

- Multi-step agent workflows with human waits exceed what the state machine can express cleanly (architecture §4.3 a).
- The inbox needs durable multi-day conversation flows (architecture §4.3 b; inbox is v2).
- A named owner exists for workflow infrastructure (architecture §4.3 c).
- Temporal's India data residency is confirmed (G-A2) (architecture §4.3 d).
- Approval waits exceed 7 days and must survive deploys cleanly (infrastructure plan §5).
- More than three engineers write new workflow types, with frequent compensation logic (infrastructure plan §5).
- Peak publish throughput exceeds about 50 jobs per second, or a saga spans more than three external systems (infrastructure plan §5).

Switch the executor from BullMQ to option C (pg-boss or graphile-worker) when either of these holds:

- Redis is judged unnecessary for v1 and removing it saves more operating cost than the queue features it provides.
- BullMQ's re-enqueue and dedupe behaviour cannot pass the kill-point matrix (K1 to K6) after two tuning rounds.

## Links

- [Architecture §4 (workflow engine, historical)](../../01-discovery/product/architecture.md)
- [Infrastructure plan §5 (Temporal deferred)](../../01-discovery/devops/infrastructure-plan.md)
- [Discovery report §8 (workflow engine), §13](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-11](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-002](../../01-discovery/product/adr-candidates.md)
- [Critical risk tests §1 (kill points)](../../01-discovery/qa/critical-risk-tests.md)
- [Data model §3 (publish tables)](../../01-discovery/integrations/data-model.md)
- [Decision log D-013 (BullMQ implied), D-016 (B-15, job identity and claiming), Gap G-B15-1](../../DECISIONS.md)
- [ADR-0001 (TypeScript and NestJS)](0001-backend-language-and-framework.md)
