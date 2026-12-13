# ADR-0002: Workflow orchestration

- **Status:** Proposed. Closes Q-006 once accepted. Temporal is not adopted in v1.
- **Date:** 2026-12-13
- **Owner:** Architect with DevOps. Queue library confirmed in the foundation sprint.

## Context

v1 work has three shapes:

- **Short tasks:** draft generation (seconds to a minute), brand checks, image generation, webhook processing.
- **Long waits:** a draft waits for a human approver (hours to days). A scheduled post waits for its time.
- **Multi-call external sends:** a Meta publish is at least two calls. A timeout after the first call is ambiguous and
  must be reconciled, not blindly retried (ADR-0006).

There are no long-running agent loops in v1. The blueprint's ten agents are workflow roles (six in v1, report §7).

Blueprint §5 says to avoid running several workflow engines without a clear need. Blueprint §21 asks whether Temporal
is needed from day one. The report answers no (P-002).

## Decision drivers

1. Publishing must never duplicate a post. State and idempotency must be durable and inspectable in SQL.
2. Human waits and scheduled posts must survive deploys without a sleeping worker.
3. Operational load: one DevOps engineer at 0.5 to 1 FTE (report §9).
4. One data store for business state. Redis is not the source of truth.
5. Cost: no second durable system in v1.

## Options considered

### A. Temporal from day one

- **Pros:** durable waits and replay built in; strong retry and compensation model; good for multi-step agent flows later.
- **Cons:** a second durable store to operate and govern; Temporal Cloud residency for India is unconfirmed (G-A2); the
  team has no workflow-infrastructure owner. The cost is unverified: discovery sources disagree on Temporal's tiers
  (infrastructure plan §5). Overkill for v1 volumes.

### B. Postgres state machine + transactional outbox + Celery (Redis broker)

- **Pros:** business state, transitions and idempotency keys live in Postgres, where RLS and audit apply. Celery is
  mature and team-familiar in Python. Long waits are rows, not workers.
- **Cons:** the state-machine code needs discipline. Every task must be idempotent (at-least-once delivery). Redis is one
  more component.

### C. Postgres-backed queue (Procrastinate) + Postgres state machine

- **Pros:** one data store; no Redis for queues; enqueue is transactional with the business write.
- **Cons:** a smaller community; team unfamiliar (G-A1).

### D. BullMQ + Postgres state machine (only if ADR-0001 chooses NestJS)

- Same design as B, with BullMQ on Redis as the executor.

## Decision

Option **B** for v1, with C as the named alternative if Redis is to be removed from v1. The Postgres state machine is
the source of truth, in every case.

- **State lives in Postgres:** `publish_jobs`, `publish_attempts`, `approval_requests`, `content_items`, `workflow_runs`.
  Every state change is a transition row with the actor and the policy decision ID.
- **Scheduler:** polls due work with `SELECT ... FOR UPDATE SKIP LOCKED` and enqueues the executor. A scheduler process is
  separate from the API and the workers.
- **Outbox:** every externally visible effect (publish, generate-and-store, notification) writes an outbox row in the same
  transaction as its state change. A relay sends it. Delivery is at-least-once; consumers are idempotent.
- **Tasks are stateless executors.** A task re-reads the job's state on start and refuses to act on a stale state. It
  never holds business state.
- **Long waits are rows.** An approval waits as an `approval_request` in `pending`. A scheduled post waits as a
  `publish_job` in `queued` with `scheduled_for`. No worker sleeps.
- **Queue library:** Celery is the default. The foundation sprint may swap it for Procrastinate (option C) if Redis is
  judged unnecessary, but the team must not run two queues.

## Consequences

- Operating Redis is required for Celery. It is a managed ElastiCache service (ADR-0008).
- The chaos and kill-point tests (critical-risk-tests §1.2, K1 to K6) run against this design, and gate G3.
- Temporal is not in the stack, so no Temporal data-residency or pricing work is needed in v1.
- Any task that writes externally must be paired with an outbox row and a state transition, or the reviewer rejects it.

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

## Links

- [Architecture §4 (workflow engine)](../../01-discovery/product/architecture.md)
- [Infrastructure plan §5 (Temporal deferred)](../../01-discovery/devops/infrastructure-plan.md)
- [Discovery report §8 (workflow engine), §13](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-11](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-002](../../01-discovery/product/adr-candidates.md)
- [Critical risk tests §1 (kill points)](../../01-discovery/qa/critical-risk-tests.md)
- [Data model §3 (publish tables)](../../01-discovery/integrations/data-model.md)
