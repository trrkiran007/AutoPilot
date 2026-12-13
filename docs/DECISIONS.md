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
| Tests | Vitest/Jest, plus Playwright | ADR-0001 |
| Infrastructure | Docker, OpenTofu | ADR-0008 |

This table holds only what the product owner decided. Details the architect added while reconciling (zod, Vitest
everywhere) are **P-009** below and are not decided. Consequences that follow from the decision without a new choice
(BullMQ replaces Celery; the TypeScript connector interface is normative; the OpenTelemetry Node SDK; the typed client
from `openapi-typescript`) are listed in `docs/03-build-pack/RECONCILIATION-B12.md`.

**Still blocking scaffolding** (D-013 does not decide these): B-01 and B-04 (Governed v1 and delivery option D; proposed
as P-001 and P-008) and D-01 (human tech lead). `apps/` stays unscaffolded until B-01, B-04 and D-01 are recorded as
Decided. B-02 (product name) is also open, but it blocks the Meta business verification filing, not scaffolding.

## Proposed by discovery (2026-12-13), waiting for business

See `docs/02-report/DISCOVERY-REPORT.md` §11 for decisions B-01 to B-12, and
`docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` for conflicts X-01 to X-14. Headlines:

- **P-001:** Build Governed v1, not the full blueprint: IG and FB only, approvals, pause and audit,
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
  becomes BullMQ. **Decided as D-013 (B-12).**
- **P-009 (2026-12-13, architect, during the B-12 reconciliation): awaiting product-owner confirmation.** Refinements
  to D-013 that the owner did not state:
  - **zod** for runtime validation, including the model gateway's structured output, with JSON Schema export for
    providers (ADR-0004, ADR-0001).
  - **Vitest everywhere** (API, web, workers) rather than Jest for the NestJS API. NestJS needs the SWC transform
    (`unplugin-swc`) for decorator metadata. Fallback: Jest in the API only (ADR-0001, Test runner).
  - **ADR-0002 job identity and claiming:** the BullMQ job ID is the state-machine row ID, and the worker claims work
    with a conditional state transition in Postgres. Delivery is at-least-once; duplicates on the platform side are
    prevented by the job key and reconcile-before-retry (ADR-0006), not by BullMQ.
- **P-007:** Pause takes effect within 5 seconds. v1 uses polling, and server-sent events come
  after the pilot.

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
