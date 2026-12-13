# ADR-0001: Backend language and framework

- **Status:** Proposed. The choice is made by a week-1 skills check, using the decision rule below. No language is assumed here.
- **Date:** 2026-12-13
- **Owner:** Engineering lead (Gap G-A1). Business sign-off per B-12.

## Context

The blueprint (§5, §21) names Python + FastAPI and calls it settled. The discovery team challenged that.
BlueMount's other products (Chintu/GetIt, mate) run NestJS. The product is AI-heavy: generation, schema-validated
output, evaluation, and retrieval (pgvector). The team is two backend/AI engineers, two frontend engineers, 1 DevOps,
and 1 QA.

Discovery could not decide this. Nobody has measured whether the two backend engineers can ship Python services, and
the backend has never been sized (review X-14). `DECISIONS.md` still lists FastAPI as "Decided (blueprint)" under D-009.
That entry is stale against the report, which marks the choice as a Gap (Q-007, B-12).

## Decision drivers

1. Both backend/AI engineers can ship production services in the chosen language in week 1 (team capacity).
2. Fit with AI work: structured output, evaluation harness, document parsing, pgvector client.
3. Operational consistency with the rest of BlueMount (one stack for CI, lint, observability, on-call).
4. Reuse of BlueMount patterns (modules, guards, DTO validation, tenancy patterns) from the NestJS products.
5. Typed contract with the React client (OpenAPI generation is needed either way).

## Options considered

### A. Python + FastAPI

- **Pros:** strongest AI and evaluation ecosystem; Pydantic maps well to the gateway's output schemas; Celery is mature
  (see ADR-0002); Python is common in Indian data and AI hiring. The architecture doc (§3) favours it for this product.
- **Cons:** a second backend language beside the BlueMount Node products, so a second stack in CI, lint and
  observability. Little code reuse from Chintu/GetIt/mate. Depends on the team actually shipping Python (unknown today).

### B. Node/TypeScript + NestJS

- **Pros:** one stack across BlueMount; team-known patterns; shared TypeScript types with the React app; the Anthropic
  SDK is first-class in TypeScript. BullMQ or the Temporal TypeScript SDK covers workers (see ADR-0002).
- **Cons:** fewer evaluation and data-processing libraries; a Python-side eval harness would still be needed for offline
  work, or evaluation would be built in TypeScript. Migrating later would be costly.

## Decision

> **Superseded in part by delivery option D (2026-12-13).** If Claude Code agents write the code,
> the skills check below no longer applies. Choose the language the **human reviewer reads fluently**:
> TypeScript / NestJS is proposed. See `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` §8.
> The rule below still applies to a human team (options A–C).

Make the choice in week 1 with a timeboxed skills check. This is a rule, not a guess.

1. **The check:** each backend/AI engineer builds the same thin slice in the candidate framework, timeboxed to three
   working days. The slice has four parts:
   - an authenticated, tenant-scoped REST endpoint that writes to Postgres with `SET LOCAL app.tenant_id` (ADR-0003);
   - a background task that claims a row with `SKIP LOCKED` (ADR-0002);
   - a model call through a gateway stub that validates a response against a schema and performs one repair attempt
     (ADR-0004);
   - an OpenAPI document that generates a typed TypeScript client.
2. **Rule:**
   - Choose **FastAPI** if both engineers complete the slice in time, and the eval and AI-pipeline owner is one of them.
   - Choose **NestJS** if either engineer cannot complete the slice in time, or only one engineer can ship Python. The
     team has to be able to ship both halves of the system.
   - If both complete the slice but neither can own the eval pipeline in Python, choose **NestJS** and build the eval
     harness in TypeScript. Record the cost as a consequence.
3. **Record the result** in this ADR (set Status to Accepted, add the outcome and the date). The result is binding until
   a revisit trigger fires.

Until the check, the build pack assumes neither language. Everything below this line is language-neutral except where
marked.

## Consequences

- **If FastAPI:** the Python worker stack uses Celery (ADR-0002). The typed client is generated from the OpenAPI schema
  (ADR-0017). Import-linter enforces module boundaries.
- **If NestJS:** the worker uses BullMQ on Redis (or the Postgres state machine with a Postgres-backed queue). The
  Temporal TypeScript SDK is the trigger-based upgrade path. Module rules are enforced with lint, not import-linter.
- The state machine, the outbox, the RLS pattern and the gateway contract are the same in both cases. Only the
  executor and the lint tooling change.
- The second backend language is a known cost if FastAPI is chosen while BlueMount stays on Node. Operations must
  absorb it knowingly, as the architecture doc says.
- `DECISIONS.md` D-009 must be updated when this ADR is accepted. It currently reads as a settled decision.

## Revisit triggers

- Either engineer leaves or joins, changing the skills result.
- The eval or data work moves to a team whose main language is different.
- The check result is contested in review.
- A BlueMount-wide platform decision changes the Node or Python baseline.

## Links

- [Discovery report §8, §13 (Gap Q-007)](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-14](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Architecture §3 (backend stack)](../../01-discovery/product/architecture.md)
- [ADR candidates ADR-001](../../01-discovery/product/adr-candidates.md)
- [Decision log D-009, Q-007, B-12](../../DECISIONS.md)
- [Connector adapter design §1 (language not settled)](../../01-discovery/integrations/connector-adapter-design.md)
