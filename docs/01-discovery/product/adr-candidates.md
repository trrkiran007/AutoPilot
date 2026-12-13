# BrandPilot AI: ADR candidates

Owner: Product / Technical Architect seat. Status: Discovery draft. Checked 2026-12-13.
Each ADR has: title, context, options, recommendation, status. Status uses the brief's legend: **Decided** (blueprint or business settled it), **Proposed** (our recommendation, not yet accepted), **Gap** (needs an owner and a closing step). Where the blueprint has settled something and we challenge it, the status says "Decided (blueprint) / challenge proposed".

Numbering follows the blueprint's 16 (repository governance: ADRs for tenancy, orchestration, model gateway, connector boundaries and billing). ADRs go in the build pack's ADR register once accepted.

---

## ADR-001: Backend language and framework

- **Context:** Blueprint 5 and 21 settle on Python + FastAPI; BlueMount's other products (Chintu/GetIt, mate) use Node/TypeScript with NestJS. The product is AI-heavy (generation, structured output, evaluation, retrieval). Team composition is 2 backend/AI engineers and 2 frontend engineers (blueprint 10).
- **Options:** (a) Python + FastAPI; (b) Node/TypeScript + NestJS.
- **Recommendation:** (a), conditional on engineering skills check in week 1 (Gap G-A1). Fall back to (b) if either check fails. Frontend React + TypeScript + Tailwind + shadcn as blueprint; Vite SPA; typed client generated from OpenAPI.
- **Status:** Decided (blueprint 21) for Python/FastAPI. **Challenge proposed** with conditional fallback; needs business and engineering-lead acceptance. Gap G-A1 (owner: engineering lead; week 1).

## ADR-002: Workflow orchestration engine

- **Context:** Work includes short tasks, long human waits (approvals), scheduled publishes, and multi-call external publishes that must not duplicate. Blueprint 21 asks whether Temporal is justified from day one. Blueprint 5 says avoid operating multiple workflow engines.
- **Options:** (a) Temporal from day one; (b) Celery + Redis with Postgres state machine; (c) Postgres-backed queue (Procrastinate) with Postgres state machine; (d) BullMQ (if ADR-001 switches to Node).
- **Recommendation:** (b) for v1. Postgres holds all business state, transitions, idempotency keys and outbox rows; Celery executes; the scheduler uses `SKIP LOCKED`. Re-evaluate Temporal when two of the triggers in `architecture.md` section 4.3 hold. Option (c) is a close second if Redis is to be removed from v1.
- **Status:** Proposed. Blueprint 21 leaves it open, so this is a decision for the engineering lead. Gap G-A2 (Temporal region and residency, needed only if (a) is ever chosen).

## ADR-003: Tenancy isolation

- **Context:** Multi-tenant SaaS, agency client workspaces later, DPDP-era personal data (blueprint 6, 14). Blueprint says RLS "where it fits".
- **Options:** (a) shared schema with `tenant_id` and RLS forced on every tenant table; (b) schema per tenant; (c) database per tenant.
- **Recommendation:** (a). RLS forced on all tenant tables (challenge to "where it fits"), non-owner application role without BYPASSRLS, transaction-scoped context (`SET LOCAL`), schema-introspection CI check, and cross-tenant test matrix (blueprint 14, 18). Reject (b) and (c) for v1; (c) remains an enterprise-contract option.
- **Status:** Proposed. Blueprint 14 requires isolation tests (Decided); the RLS-on-every-table rule is a challenge. Gap G-A8 (owner of the isolation suite).

## ADR-004: Model gateway and provider strategy

- **Context:** Blueprint 5 requires a gateway for model selection, cost tracking, structured outputs, retries, fallbacks and prompt versioning. Pricing depends on token cost (`pricing-and-unit-economics.md`). Retention and ZDR terms differ by model.
- **Options:** (a) direct SDK calls from each module; (b) one internal gateway module with provider adapters and a routing table; (c) a third-party gateway or router as a managed service.
- **Recommendation:** (b). Internal module in `ai_gateway` with: task-class routing, Pydantic output schemas with one repair attempt, versioned immutable prompts, usage ledger per call, budget guard per tenant and workspace, typed refusals. Primary provider Anthropic (Sonnet 5.5 for drafting and checks, Haiku 5.5 for cheap classification and variants). Second provider for failover added only after the eval passes on it. Reject (c) for v1 to avoid another data processor before DPDP positions are settled.
- **Status:** Proposed. Gateway requirement is Decided (blueprint 5). Gaps: G-A4 (second provider, owner AI lead, week 6), G-A6 (eval set, owner AI lead and pilot lead), G-A7 (ZDR and retention per model, owner legal and AI lead).

## ADR-005: Connector adapter boundary and capability matrix

- **Context:** Blueprint 11 requires a connector adapter, a capability matrix by platform, account type, permission and API version, and manual or assisted fallbacks. Meta Advanced Access depends on App Review and Business Verification (checked 2026-12-13 against Meta's app-review documentation). Only Meta is in v1.
- **Options:** (a) one generic social API for all platforms; (b) per-platform adapters behind a narrow capability interface with a capability snapshot per connected account; (c) per-platform microservices.
- **Recommendation:** (b). Narrow interface (publish, status, find-by-job-key, webhook verify, insights if granted); messaging and inbox capabilities absent from the interface in v1 so the policy engine cannot allow them. Capability snapshot refreshed on connect and at dispatch. A `manual` capability state routes to the assisted publish kit. Reject (c).
- **Status:** Decided (blueprint 11 requires an adapter and a matrix); design Proposed. Gap G-A9 (current Meta permission per capability, owner integrations lead, week 2).

## ADR-006: Billing and payments provider in India

- **Context:** Blueprint 12 and the brief require GST-compliant invoicing, recurring billing and metering. Checked 2026-12-13: RBI e-mandate framework (dated 2026-04-21) sets ₹15,000 per recurring UPI transaction without additional authentication; Razorpay's FAQ says a UPI mandate cannot be modified, only cancelled or paused, which means plan changes need a new mandate; Cashfree describes a 24-hour pre-debit notification. The Agency tier at ₹14,999 is just under the ₹15,000 threshold.
- **Options:** (a) Razorpay Subscriptions (UPI AutoPay and cards); (b) Cashfree subscriptions; (c) a global processor with INR support; (d) manual invoicing and bank transfer for design partners in v1, gateway in v1.1.
- **Recommendation:** (d) for the pilot (manual GST invoices, no recurring mandate), then (a) or (b) in v1.1 after a short technical spike that tests: plan change behaviour, proration above ₹15,000, GST invoice generation, webhook reliability, and refund flows. Keep overage billed as separate invoices, never as increases to a UPI mandate. Gap G-U13 (owner engineering lead with finance; before billing work starts).
- **Status:** Proposed. Billing provider is open per blueprint 21. Gap G-U4 (GST inclusive or exclusive, owner CA).

## ADR-007: Hosting region and data residency (DPDP)

- **Context:** The DPDP Rules were notified 13 November 2025 with an 18-month transition (about 13 May 2027). Secondary sources say cross-border transfer is permitted by default except to restricted countries, with stricter rules for Significant Data Fiduciaries. The brief's "localisation" framing does not match what we found. Blueprint 21 leaves residency open.
- **Options:** (a) Indian region for primary data and media; (b) a global region; (c) multi-region with Indian primary.
- **Recommendation:** (a). Application, primary database and media in an Indian cloud region; no end-customer personal data sent to model providers until legal review closes (G-A12, G-A7); logs free of personal data; retention rules as in `architecture.md` section 8. Reassess when Stage 3 international expansion starts (blueprint 15).
- **Status:** Proposed. Blueprint 21 lists residency as open. Gap G-A5 (India-region object storage and CDN choice; owner DevOps; week 2), Gap G-A12 (legal position on SDF status and commenter data; owner legal counsel; before pilot data intake).

## ADR-008: Autonomy and policy engine design

- **Context:** Blueprint 4 requires per-workspace, per-channel, per-content-type, per-action autonomy; a policy check before every action; quiet hours, frequency and budget limits; immutable audit; emergency pause at four levels. Launch posture must be Assisted (see `positioning-and-market.md`).
- **Options:** (a) rules as code only; (b) declarative versioned rules evaluated by deterministic code; (c) LLM-assisted permission decisions.
- **Recommendation:** (b). Rules are data (`policy_rules`, versioned), evaluated deterministically; LLM outputs (for example brand-fit scores) feed rules but never decide permission. Checkpoints: generate, submit, approve, and dispatch. The dispatch check re-reads pause and approval state fresh, so a pause applies to already-scheduled posts. Controlled Autopilot is off in v1 and needs an explicit enablement record, a minimum approved history and a quality threshold. Reject (c).
- **Status:** Proposed; the requirements are Decided (blueprint 4). Gap G-P1 (positioning and autonomy stage ladder, owner founder), and the content classes eligible for Controlled Autopilot remain open (blueprint 21), owner product.

## ADR-009: Secrets and connector token vault

- **Context:** Blueprint 6 and 14 require encrypted tokens, a secret manager, rotation and restricted access; only references in ordinary tables.
- **Options:** (a) encrypted columns with an application key; (b) cloud KMS envelope encryption with a secret store; (c) a third-party vault product.
- **Recommendation:** (b). Tokens stored in a secret store encrypted with a KMS key per environment; database holds `token_vault_refs` only; access by a dedicated service role; rotation and expiry monitored (alert at 7 days before token expiry). Reject (a) because the application key becomes a single point of compromise.
- **Status:** Proposed; storage of tokens as references is Decided (blueprint 6). Gap G-A14 (DevOps owner, week 2).

## ADR-010: Publish idempotency and reconciliation

- **Context:** Blueprint 6 requires idempotent publish jobs keyed on stable internal job keys plus platform, account and content identifiers. Blueprint 17 names duplicate posts as a risk. Meta publish is a multi-call sequence, so a timeout after the first call is ambiguous.
- **Options:** (a) retry blindly on timeout; (b) job key uniqueness plus reconciliation query before any retry after an ambiguous failure; (c) no retries, manual re-publish.
- **Recommendation:** (b). Unique constraint on the job key; a state machine with explicit states (queued, dispatching, awaiting-platform, published, failed-retryable, failed-final, needs-reconciliation); reconciliation before retry; a zero-duplicate alarm.
- **Status:** Proposed. Gap G-A3 (Meta container behaviour and lookup by external reference; owner integrations lead; week 4 in sandbox).

## ADR-011: Image generation provider and asset rights

- **Context:** Creative Studio needs image generation (blueprint 3). Commercial-use rights, output licence and cost per image vary by provider. The team's own tooling uses a third-party image service; that tooling is not the product's provider choice. Background removal is needed on generated PNGs.
- **Options:** (a) one image provider with a commercial licence for generated output; (b) two providers with routing; (c) customer-supplied images only in v1.
- **Recommendation:** (a) or (c) for v1. Choose after a written quote and licence review. Store the provider, model and prompt version with each asset for provenance (blueprint 3 and 17 on source provenance). Build a no-generation path (customer uploads) so the pilot is not blocked by image vendor terms.
- **Status:** Gap. Owner: product with legal. Close by: week 6. Gap G-U7 (image cost), G-U8 (video cost if ever in scope).

## ADR-012: Observability stack

- **Context:** Blueprint 5 and 14 require OpenTelemetry traces, metrics, error reporting and dashboards; logs must not carry personal data (DPDP, section 8).
- **Options:** (a) managed observability SaaS outside India; (b) self-hosted OpenTelemetry collector with a backend in the Indian region; (c) a managed backend in India if available.
- **Recommendation:** (b) or (c) depending on the Indian-region availability of the chosen backend (Gap). Redaction at the logger; prompt bodies excluded from traces by default.
- **Status:** Proposed. Gap G-A5 extension (owner DevOps; week 2).

## ADR-013: Frontend application shape

- **Context:** Blueprint 5: React + TypeScript + Tailwind + shadcn. The product is a logged-in workspace with no public SEO pages except marketing.
- **Options:** (a) Vite SPA; (b) Next.js with server rendering; (c) separate marketing site plus SPA.
- **Recommendation:** (c). Marketing site separate (it need not share the app's build), logged-in app as a Vite SPA. Typed client from OpenAPI.
- **Status:** Decided (blueprint stack) / Proposed (shape). Owner: frontend lead.

## ADR-014: API contract and versioning

- **Context:** Blueprint 7 requires `/api/v1`, OpenAPI, typed clients, pagination, consistent error envelopes, correlation ids and async job resources.
- **Options:** (a) hand-written contracts; (b) OpenAPI from code with generated TypeScript client and contract tests; (c) GraphQL.
- **Recommendation:** (b). Contract tests run in CI against the generated spec; breaking changes need a new major version prefix. Reject (c) for v1.
- **Status:** Decided (blueprint 7) for REST and OpenAPI; generation approach Proposed.

## ADR-015: Product name

- **Context:** Blueprint 21 settles "BrandPilot AI". The brief refers to "AutoPilot" from the business brief. Trademark and domain checks are not done (see `positioning-and-market.md`, section 6).
- **Options:** (a) BrandPilot AI; (b) AutoPilot; (c) a new name after counsel search.
- **Recommendation:** (a) as working name only, until counsel search (Gap G-N1) and domain check (G-N4) close; retire "AutoPilot" as a product name.
- **Status:** Decided (blueprint) for working name; Gap (trademark, domain). Owner: founder and counsel.

## ADR-016: Meta app scope and permission requests

- **Context:** Meta reviews each permission requested; unneeded permissions are a common rejection reason (checked 2026-12-13: https://developers.facebook.com/docs/instagram-platform/app-review). Blueprint 11 says never promise capabilities before approval.
- **Options:** (a) request every permission for a complete product at submission; (b) request only what v1 uses (publishing, basic page and account read) and expand later.
- **Recommendation:** (b). Keep the v1 permission set minimal; inbox and comment permissions are a separate later review.
- **Status:** Proposed. Gap G-A9 (exact permission names and their review requirements; owner integrations lead; week 2).

---

## Summary table

| ADR | Title | Status | Key gap |
|---|---|---|---|
| 001 | Backend language | Decided (blueprint), challenged | G-A1 skills check |
| 002 | Workflow engine | Proposed | G-A2 (only if Temporal) |
| 003 | Tenancy isolation | Proposed (RLS on all tables) | G-A8 |
| 004 | Model gateway and providers | Proposed | G-A4, G-A6, G-A7 |
| 005 | Connector boundary | Decided (req.), design Proposed | G-A9 |
| 006 | Billing in India | Proposed (pilot manual first) | G-U13, G-U4 |
| 007 | Hosting and DPDP | Proposed | G-A5, G-A12 |
| 008 | Autonomy and policy engine | Proposed | G-P1, content classes |
| 009 | Secrets and token vault | Proposed | G-A14 |
| 010 | Publish idempotency | Proposed | G-A3 |
| 011 | Image provider and rights | Gap | G-U7 |
| 012 | Observability | Proposed | G-A5 |
| 013 | Frontend shape | Decided (stack), Proposed (shape) | none |
| 014 | API contract | Decided (REST/OpenAPI), Proposed (generation) | none |
| 015 | Product name | Decided (working), Gap (legal) | G-N1, G-N4 |
| 016 | Meta permission scope | Proposed | G-A9 |
