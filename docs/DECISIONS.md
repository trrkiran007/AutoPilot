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
| D-009 | 2026-12-13 | Architecture direction: React/TS, FastAPI, PostgreSQL, Redis, object storage, modular monolith with async workflows. *Discovery is re-checking the backend language against BlueMount's NestJS stack; see Q-007.* | Blueprint §21 |
| D-010 | 2026-12-13 | First pilot customer is ZenStudios Interiors (Hyderabad, residential interiors): 30 days on Instagram and Facebook, with approval required for every post. | Blueprint §13 |
| D-011 | 2026-12-13 | Publish only through official APIs or approved providers. No scraping and no browser automation. | Blueprint §2, §11 |
| D-012 | 2026-12-13 | Code lives in the private GitHub repo `trrkiran007/AutoPilot` (answers D-03). | Business |

## Proposed by discovery (2026-12-13), waiting for business

See `docs/02-report/DISCOVERY-REPORT.md` §11 for decisions B-01 to B-12, and
`docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` for conflicts X-01 to X-14. Headlines:

- **P-001:** Build Governed v1, not the full blueprint: IG and FB only, approvals, pause and audit,
  caps, manual GST invoices. *It is sized at 680 days, about 10.6 FTE over 16 weeks (see review
  X-21).*
- **P-002:** No Temporal in v1. Use a Postgres state machine plus an outbox and Celery. *(Answers
  Q-006.)*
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
  becomes BullMQ.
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
| Q-007 | Backend language: Python/FastAPI (blueprint) or Node/NestJS (existing BlueMount stack)? | Architect | Gap |
| Q-008 | Is white-label in the first paid agency release or a later tier? | Product | Gap (Blueprint §21) |
| Q-009 | Data residency, retention, and DPDP / international compliance. | DevOps | Gap (Blueprint §21) |
| Q-010 | Which inbox and analytics capabilities do the approved platform permissions actually allow? | Integrations | Gap (Blueprint §21) |
