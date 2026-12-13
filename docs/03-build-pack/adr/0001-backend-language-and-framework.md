# ADR-0001: Backend language and framework

- **Status:** Accepted (2026-12-13), by decision D-013 (product owner, B-12): **TypeScript with NestJS** across the API,
  the workers, the web app and the contracts. Closes Q-007 and the Gap G-A1 skills check for this choice.
- **Date:** 2026-12-13 (proposed); 2026-12-13 (accepted)
- **Decided by:** the product owner, 2026-12-13 (B-12, recorded as D-013). The architect (`bp-architect`) authored this
  ADR and the reconciliation only; it did not make the decision. Reviewer of record: the human tech lead (D-01), once
  named.

## Context

The blueprint (§5, §21) names Python + FastAPI and calls it settled. The discovery team challenged that, because
BlueMount's other products (Chintu/GetIt, mate) run NestJS. The product is AI-heavy: generation, schema-validated
output, evaluation, and retrieval (pgvector).

Under delivery option D (`docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` §8), Claude Code
agents write the code and one human lead reviews it. Review is therefore the constraint, not typing speed. The earlier
human-team test (a three-day skills check per engineer) no longer answers the question, because the agents do not have
to be fluent in the language; the reviewer does.

`DECISIONS.md` D-009 listed FastAPI as "Decided (blueprint)". That entry was stale against the report, which marked the
choice as a Gap (Q-007, B-12). D-009 is now superseded for the backend language by D-013.

## Decision drivers

1. The human reviewer reads the language fluently and can review every risky PR line by line (option D; delivery plan §5).
2. One language across web, API, workers and contracts, so that types, lint, CI and on-call are one stack.
3. Reuse of BlueMount patterns (modules, guards, DTO validation, tenancy) from the NestJS products.
4. Fit with AI work: structured output, the model gateway, the evaluation harness, the pgvector client.
5. A typed contract with the React client, generated from OpenAPI (ADR-0017).

## Options considered

### A. Python + FastAPI

- **Pros:** strongest AI and evaluation ecosystem; Pydantic maps well to the gateway's output schemas; Celery is mature
  (see ADR-0002); the architecture doc (§3) favours it for this product.
- **Cons:** a second backend language beside the BlueMount Node products, so a second stack in CI, lint, observability
  and review. Little code reuse from Chintu, GetIt or mate. The human reviewer reads Python less fluently than
  TypeScript, which matters most under option D.

### B. Node/TypeScript + NestJS (chosen)

- **Pros:** one language end to end; the reviewer already reviews NestJS daily (Chintu, GetIt, mate); shared TypeScript
  types with the React app; the Anthropic TypeScript SDK is first-class; BullMQ covers the workers (ADR-0002); the
  OpenAPI typed client (`openapi-typescript`, `openapi-fetch`) is native.
- **Cons:** fewer evaluation and data-processing libraries, so the eval harness is written in TypeScript and some
  offline analysis may need a script in another language later (record it as a new ADR if so); the pgvector client is the
  Node `pg` driver plus a pgvector helper; NestJS test runs need the SWC transform for decorator metadata (see
  Test runner below).

## Decision

**TypeScript with NestJS for the API, BullMQ on Redis for workers (ADR-0002), React + Vite + Tailwind +
shadcn/ui for the web app, PostgreSQL 16 with pgvector, Redis, OpenAPI 3.1 as the API contract, Docker and OpenTofu for
infrastructure, and Vitest or Jest plus Playwright for tests.** This is the stack the product owner decided; the full
table is in `docs/DECISIONS.md` D-013. On 2026-12-13 the owner narrowed the test runner to Vitest (B-14, D-015) and chose
zod for runtime validation (B-13, D-014); both are below.

The queue library is implied by this decision: BullMQ, not Celery. The state machine, the outbox and the scheduler stay
in Postgres (ADR-0002).

### Test runner (Decided, B-14 / D-015)

> **Decided 2026-12-13 by the product owner (B-14, D-015):** "Vitest as the unified test runner across the TypeScript
> monorepo." This accepts the architect's proposal P-009 and narrows D-013's "Vitest/Jest". Playwright stays for end to
> end.

**Decided: Vitest for the API, the web app and the workers.** Jest was the alternative, because NestJS ships a Jest preset.

- Why Vitest: one runner and one config style across three packages; native to the Vite web app; faster in CI; one set
  of mocking and coverage conventions for the team.
- Cost: NestJS controllers and providers rely on decorator metadata, so Vitest needs `unplugin-swc` (or the SWC
  plugin) in the test config. This is a one-time setup in sprint 0, owned by `bp-devops`.
- Playwright runs the end-to-end suite (ADR-0017 contract tests and the pilot journey, BACKLOG QA-008 and C-46).
- Revisit if the SWC transform breaks more than once in a sprint. Falling back to Jest in the API only would reverse
  part of B-14, so it needs a new owner decision as well as a new ADR.

### Superseded: the week-1 skills check (recorded, not applied)

> **Superseded 2026-12-13 by D-013 and delivery option D.** The rule below was written for a human team that had to
> choose a language by testing each engineer. It is kept here verbatim from the Proposed version of this ADR, as a
> record of how the question was first framed, and because a human team (options A to C in the delivery plan) would
> still use it. Under option D the skills check is not run, and the reviewer's fluency decides instead.

Original context (verbatim): "Discovery could not decide this. Nobody has measured whether the two backend engineers
can ship Python services, and the backend has never been sized (review X-14)."

Original rule (verbatim):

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

Original language-specific consequences (verbatim; the other original consequences carry over to Consequences below):

- **If FastAPI:** the Python worker stack uses Celery (ADR-0002). The typed client is generated from the OpenAPI schema
  (ADR-0017). Import-linter enforces module boundaries.
- **If NestJS:** the worker uses BullMQ on Redis (or the Postgres state machine with a Postgres-backed queue). The
  Temporal TypeScript SDK is the trigger-based upgrade path. Module rules are enforced with lint, not import-linter.

## Consequences

- The API is a NestJS application with one module per domain (ADR-0017). Module boundaries are enforced by lint rules
  (for example `eslint-plugin-boundaries` or `dependency-cruiser`), wired in CI by `bp-devops`. Import-linter is not used.
- Workers are BullMQ consumers on Redis. Redis holds queue hints only. If Redis loses a job, the scheduler re-derives due
  work from Postgres state, so no business state lives in Redis (ADR-0002). How a job is identified and claimed is
  **Decided** by B-15 (D-016): the payload carries only the job ID, and the worker claims it in Postgres (ADR-0002;
  publish procedure in `contracts/connector-interface.md` §5.5). Delivery is at-least-once; a duplicate post is prevented by the publish job key and reconcile-before-retry
  (ADR-0006), not by BullMQ.
- **Decided (B-13, D-014): zod for runtime validation** at API boundaries, configuration, model outputs, webhooks and
  inter-service messages. The model gateway's structured output uses zod with JSON Schema export for provider
  structured-output options (ADR-0004); API request and response validation follows ADR-0017.
- The eval harness is written in TypeScript. The cost is fewer off-the-shelf evaluation libraries, to be recorded
  against AI-011 if it slows the week-4 baseline.
- The typed client is generated from `contracts/openapi.yaml` with `openapi-typescript`, and drift fails CI (C-03).
- The state machine, the outbox, the RLS pattern, the gateway contract and the connector interface are unchanged. Only
  the executor and the lint tooling changed.
- Operations: one language across CI, lint, observability (OpenTelemetry Node SDK, ADR-0013), and on-call.
- `docs/DECISIONS.md` D-009 is marked superseded for the backend language, and Q-007 is closed (done in the same PR).

## Revisit triggers

- The human tech lead (D-01) cannot review NestJS PRs at the agreed pace after the first two sprints.
- A workload needs a library that is materially better in Python and cannot be reached from TypeScript without a
  second service. That would be a new ADR, not a rewrite.
- The eval or data work moves to a team whose main language is Python.
- The SWC test transform fails repeatedly (see Test runner, B-14).
- A BlueMount-wide platform decision changes the Node baseline.

## Links

- [Decision log D-013, D-014 to D-016 (B-13 to B-15), P-009 (accepted, superseded), D-009 (superseded), Q-007 (closed)](../../DECISIONS.md)
- [Delivery plan §8 (backend language under option D)](../../04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md)
- [Reconciliation record for B-12](../RECONCILIATION-B12.md)
- [Discovery report §8, §13 (Gap Q-007)](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-14 (backend never sized; cited in the superseded section)](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Architecture §3 (backend stack, historical)](../../01-discovery/product/architecture.md)
- [Connector adapter design §1 (historical)](../../01-discovery/integrations/connector-adapter-design.md)
