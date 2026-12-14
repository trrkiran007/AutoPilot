# ADR-0017: Deployment shape, module boundaries and API contract

- **Status:** Accepted for the deployment shape (one modular monolith with async workers), which the blueprint Decided
  (§5) and the report marks Decided (§8). The OpenAPI tooling and module-lint details are Proposed.
  **Amended 2026-12-14 (ARC-001 D-2, approved by the product owner):** the authored OpenAPI contract is the
  authoritative API source; code is generated from it, not the other way round.
- **Date:** 2026-12-13; amended 2026-12-14
- **Owner:** Architect.

## Context

Blueprint §5 settles on a modular monolith with async workers. The team is two backend and two frontend engineers plus
DevOps and QA. Microservices would multiply operations the team cannot carry. The blueprint also requires `/api/v1`,
OpenAPI, typed clients, pagination, consistent error envelopes, correlation IDs, and async job resources (blueprint §7).

## Decision drivers

1. Operational simplicity for the team size.
2. Module boundaries that stop one domain writing another's tables.
3. A typed contract with the front end that CI can check.
4. Room to split a module out later without a rewrite.

## Options considered

### A. Microservices per domain
- **Cons:** operations and inter-service contracts the team cannot support. Rejected.

### B. Modular monolith: one API service, one worker image, one scheduler, one webhook route group (chosen)
- **Pros:** one deploy; one database; module boundaries enforced in code. The shape is already Decided.
- **Cons:** discipline is needed to keep modules apart.

### C. GraphQL for the front-end contract
- **Cons:** more moving parts. Rejected for v1.

### D. Hand-written API contract
- **Cons:** drift between front end and back end. Rejected.

## Decision

**Shape.** Option **B**. Components:

- **API service** (NestJS, TypeScript, per ADR-0001 and D-013): versioned REST at `/api/v1`.
- **Worker image** (one image, two process types): BullMQ workers on Redis (ADR-0002, D-013).
- **Scheduler** (one process): polls due work with `SKIP LOCKED`.
- **Webhook receiver:** a route group in the API service, not a separate deployable.

The API and worker share an image digest, promoted from staging to prod (infrastructure plan §9).

**Modules.** Public interface per module, owned tables, no cross-module table writes. The module list is architecture §9:
`identity`, `tenancy`, `brand`, `ai_gateway`, `content`, `creative`, `approvals`, `policy`, `publishing`, `connectors`,
`audit`, `billing_metering`. `inbox`, `trends` and `analytics` are stubs or absent in v1.

**API contract.**
- Prefix `/api/v1`. A breaking change needs `/api/v2`.
- **Contract-first (amended 2026-12-14, D-2).** The authored contract, `docs/03-build-pack/contracts/openapi.yaml`, is
  the authoritative API source. Owner's ruling, verbatim: "Approve. Amend ADR-0017 so the authored OpenAPI contract is
  the authoritative API source." Types, the typed client and the zod schemas are generated from it and committed; CI
  fails if they are stale or inconsistent with it, and every API route must bind to one of its operations. A contract
  change is its own PR and merges first. "OpenAPI published from CI" (DoD G1.4) means CI publishes the authored,
  linted file. Pipeline: `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` (ARC-001). *Superseded text: "OpenAPI is
  generated from code. CI fails on drift between the spec and the generated TypeScript client."*
- Typed client: `openapi-typescript` for types and `openapi-fetch` for the client (frontend §0, A-07).
- Every create or publish accepts `Idempotency-Key` (ADR-0006).
- Runtime validation at the API boundary uses zod (B-13, D-014, decided 2026-12-13), as do configuration, webhooks and
  inter-service messages. The OpenAPI file stays the contract, and the zod schemas must not drift from it.
- zod generator (ARC-001 D-3, owner's ruling 2026-12-14): `orval@8.53.0` is the preferred generator; the final
  lock is not approved. `@hey-api/openapi-ts` was rejected in its tested configuration, and any other generator would
  need its own compatibility trial. The lock waits for the round-2 gates on the actual C-1 contract (spec §2.11); the
  pipeline implementation (B1) is blocked until D-3 is formally closed. Tooling status here stays Proposed.
- Consistent error envelope with `code`, a user-safe `message`, `fieldErrors`, `correlationId` and `retryAfter`.
- Cursor pagination. Long operations return a job resource that the client polls or follows over SSE (ADR-0011).
- Contract tests run in CI against the authored spec (ADR candidates ADR-014; amended 2026-12-14, D-2).

## Consequences

- Module rules are enforced by lint rules in CI (for example `eslint-plugin-boundaries` or `dependency-cruiser`), since
  the API is NestJS (ADR-0001). Import-linter is not used.
- Any module that needs independent scaling or deployment must go through a new ADR. Splitting it is a design change, not a ticket.
- The authored OpenAPI document is the interface others build against. Changes must be reviewed as contract changes.
- The SSE events endpoint (`GET /api/v1/events`, frontend §6.1) must be added to the spec. It is a Gap (G-FE-01).

## Revisit triggers

- A module needs a different scaling profile or a separate deploy cadence.
- The team grows enough that one deployable becomes a coordination problem.
- Inbox durability or co-editing forces a WebSocket or a long-running workflow (ADR-0002 triggers).
- The contract generation approach fails in week 1 or 2 and needs a replacement.

## Links

- [Architecture §9 (module boundaries), §12 (containers)](../../01-discovery/product/architecture.md)
- [Infrastructure plan §7 (deployment), §9 (IaC and images)](../../01-discovery/devops/infrastructure-plan.md)
- [Frontend architecture §0 (A-07), §3.3 (idempotency), §6.1 (events endpoint)](../../01-discovery/frontend/frontend-architecture.md)
- [Discovery report §8 (shape row)](../../02-report/DISCOVERY-REPORT.md)
- [ADR candidates ADR-014](../../01-discovery/product/adr-candidates.md)
- [Decision log D-009 (shape), D-014 (B-13, zod)](../../DECISIONS.md)
