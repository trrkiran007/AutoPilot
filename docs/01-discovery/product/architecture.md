# BrandPilot AI: architecture

Owner: Product / Technical Architect seat. Status: Discovery draft. Checked 2026-12-13.
Legend: **Decided** (blueprint or business settled it) / **Proposed** (our recommendation) / **Gap** (unknown; owner and closing step given).

Where this file challenges the blueprint, it says so. Decisions that need an ADR are listed in `adr-candidates.md`.

---

## 1. Summary of recommendations

| Topic | Blueprint position | Our position | Status |
|---|---|---|---|
| Shape | Modular monolith + async workers | Same. One API service, one worker service, one scheduler, one webhook receiver. Not microservices. | Decided (blueprint 5); Proposed detail |
| Backend language | Python + FastAPI (blueprint 5, 21 "settled") | Keep Python/FastAPI, but make it conditional on staffing (section 3). If the two backend engineers cannot ship Python in week 1, switch to NestJS. | Decided per blueprint; **Proposed challenge** |
| Workflow engine | Temporal or Celery; "avoid multiple engines" | Celery with Redis broker for queued work, plus a Postgres state machine as the source of truth for approvals and publish jobs. No Temporal in v1. | Proposed (section 4); blueprint 21 leaves it open |
| Tenancy | tenant_id everywhere, RLS where it fits | Shared schema, `tenant_id` and `workspace_id` on every tenant-owned row, Postgres RLS enforced on all tenant tables (not "where it fits"), isolation test suite in CI. | Proposed (section 6) |
| Model access | Model gateway | One internal gateway module with provider adapters, prompt registry, schema validation, cost ledger and per-tenant budget. | Proposed (section 5) |
| Connectors | Adapter + capability matrix | Adapter interface with capability snapshots per connected account. Meta is the only adapter in v1. | Proposed (section 7) |
| Hosting | Not specified beyond "managed cloud" | Primary data in an Indian region. Media in an object store in an Indian region, with short-lived signed URLs. | Proposed (section 8); Gap G-A5 |

---

## 2. C4 context

Actors and external systems:

- SME owner or marketer (single brand); agency account manager (multi-client, v1.1); approver (role on a workspace).
- Meta Graph API (Instagram, Facebook). Webhooks from Meta.
- Model providers (Anthropic first; a second provider for failover).
- Image generation provider.
- Payment gateway (billing, see ADR-006).
- Email provider (transactional).
- Permitted research sources: user-supplied website and public pages only in v1; no social scraping.

```mermaid
C4Context
title BrandPilot AI, system context (v1)
Person(owner, "SME owner / marketer", "Creates brands, plans, approves posts")
Person(approver, "Approver", "Reviews and approves drafts")
Person(agency, "Agency account manager", "v1.1: manages client workspaces")
System(bp, "BrandPilot AI", "Governed social marketing operations SaaS")
System_Ext(meta, "Meta Graph API", "Instagram and Facebook publishing and insights")
System_Ext(llm, "Model providers", "Text generation and checks (Anthropic first)")
System_Ext(img, "Image generation provider", "Creative assets")
System_Ext(pay, "Payment gateway", "Subscriptions, invoices (ADR-006)")
System_Ext(mail, "Email provider", "Notifications")
System_Ext(web, "Client website", "User-supplied URL for brand ingestion")
Rel(owner, bp, "Uses", "HTTPS")
Rel(approver, bp, "Approves", "HTTPS")
Rel(agency, bp, "Manages clients", "HTTPS")
Rel(bp, meta, "Publishes, reads insights", "HTTPS, OAuth")
Rel(meta, bp, "Webhooks", "HTTPS, signed")
Rel(bp, llm, "Generates and checks", "HTTPS")
Rel(bp, img, "Generates images", "HTTPS")
Rel(bp, pay, "Billing", "HTTPS, webhooks")
Rel(bp, mail, "Sends notifications", "SMTP/API")
Rel(bp, web, "Fetches brand pages (robots.txt honoured)", "HTTPS")
```

---

## 3. Backend stack: Python/FastAPI or NestJS

**Blueprint and business:** Python + FastAPI is "settled" (blueprint 21). The brief asks the Architect seat to weigh it against BlueMount's Node/TypeScript (NestJS) products (Chintu/GetIt, mate). This is the challenge.

### 3.1 Options

| Criterion | Python + FastAPI | Node/TypeScript + NestJS |
|---|---|---|
| AI and LLM ecosystem | Strongest. Most provider SDKs, evaluation tools, document parsing, pgvector clients, and the Python Temporal SDK are first-class. | Good and improving. Anthropic and most provider SDKs are first-class in TypeScript too. Fewer eval and data tools. |
| Workflow engine fit | Celery is mature. Temporal Python SDK is solid. | BullMQ on Redis is mature. Temporal TypeScript SDK is solid. |
| Code reuse from BlueMount | Little. Chintu/GetIt/mate are NestJS; patterns (modules, guards, DTO validation) do not transfer as code. | High for patterns and some utilities, including auth and tenancy patterns and the team's existing NestJS conventions, but not much direct code, given different domains. |
| Frontend type sharing | Via OpenAPI codegen to TypeScript (needed in any case). | Shared TypeScript types directly, plus OpenAPI. Minor convenience. |
| Team skills | Unknown (Gap G-A1). | Known for BlueMount engineering (NestJS in production in other products). |
| Hiring (India) | Large pool. Python is common in data and AI roles. | Large pool, especially for TypeScript full-stack. |
| Operational consistency | A second backend language if the rest of BlueMount stays on Node. Two stacks on ops, CI, lint, observability. | One stack across BlueMount products. |
| Risk of rework | Low if Python is staffed. | Low if NestJS is staffed; Temporal TS or BullMQ covers workers. |

### 3.2 Recommendation (Proposed)

**Keep Python + FastAPI for the backend, conditional on two checks in week 1:**
1. Both backend/AI engineers can ship Python services (Gap G-A1: skills check; owner: engineering lead).
2. The product's AI work (prompt registry, evaluation, structured outputs, document ingestion) is run by the same team in Python.

**If either check fails, switch to NestJS with the Temporal TypeScript SDK (or BullMQ for v1).** The model gateway and LLM calls work equally well in TypeScript with the Anthropic SDK. The loss is the eval and data tooling, not core function.

Reasoning in favour of Python here: the product is AI-heavy. Its core is generation, structured-output validation, evaluation of drafts against brand rules, and retrieval (pgvector). Those are Python's strongest ecosystem. The cost is a second backend language for BlueMount, which the business should accept knowingly.

Frontend in both cases: React + TypeScript + Tailwind + shadcn (blueprint 5, Decided). Use a Vite SPA for the logged-in app. Next.js is not needed for a logged-in product (Proposed; ADR-013). Generate a typed TypeScript client from the FastAPI OpenAPI schema to keep the contract tight (Proposed).

---

## 4. Workflow engine: Temporal, Celery, or alternatives

### 4.1 What the workflows actually need

Workloads in v1:
- Short tasks: draft generation (seconds to a minute), brand checks, image generation (seconds to minutes), webhook processing.
- Long waits: a draft waits for a human approver (hours to days). A scheduled post waits until its time.
- Multi-step external calls with retries: a Meta publish is at least two calls (create media container, then publish). A timeout after the first call must be reconciled, not blindly retried, to avoid a duplicate post.
- No long-lived agent loops in v1. The blueprint's ten agents are workflow roles, not autonomous loops (blueprint 8).

### 4.2 Options

| Option | Strengths | Weaknesses for v1 |
|---|---|---|
| Temporal | Durable workflows with long waits built in; strong replay and retry model; good for many-step agent orchestration later. | Operating a Temporal cluster is a real cost for 0.5–1 DevOps. Temporal Cloud is a managed option, but its region and data-residency fit for India is Gap G-A2. A second durable state (Temporal's history) must be governed alongside the Postgres state. Overkill for v1 load. |
| Celery + Redis | Mature, simple, team-familiar in Python. Good for short tasks, retries and beat-style scheduling. | No durable waits. Human approval waits and scheduled posts must be modelled in the database. At-least-once delivery means every task must be idempotent. |
| Procrastinate (Postgres-backed queue) | One data store (Postgres), no Redis for the queue, transactional enqueue with the business write (outbox-like). | Smaller community than Celery. Team unfamiliar (Gap G-A1). |
| Custom DB state machine + Celery | Approvals and publish jobs are rows with states, transitions and idempotency keys in Postgres. Celery only executes; it never holds business state. | Requires disciplined state-machine code. This is the recommended pattern regardless of the queue choice. |

### 4.3 Recommendation (Proposed)

**v1: Postgres state machine as the source of truth, Celery (Redis broker) for execution, no Temporal.**

- `publish_jobs`, `approval_requests`, `content_items` and `workflow_runs` hold state, transitions and idempotency keys.
- A scheduler polls due work using `SELECT ... FOR UPDATE SKIP LOCKED` and enqueues Celery tasks. Tasks re-read state and refuse to act on a stale state.
- Every externally visible action (publish, generate-and-store, webhook effect) writes an outbox row in the same transaction as the state change; a relay sends it. This gives at-least-once delivery with idempotent consumers.
- Long waits (approval, scheduled time) are rows, not sleeping workers.

**Adopt Temporal only when at least two of these become true:** (a) multi-step agent workflows with human waits exceed what the state machine can express cleanly; (b) the inbox module needs durable multi-day conversation flows; (c) the team has a named owner for workflow infrastructure; (d) Temporal's data residency is confirmed for India (G-A2). The blueprint already says "avoid operating multiple workflow engines without a clear need" (blueprint 5). We agree.

**Challenge to the blueprint:** blueprint 21 asks "whether Temporal is justified from day one". The answer is no. The durable-wait requirement is met by the database, and the blueprint's own week 7–9 scope (scheduling, queue, idempotency, retry visibility) is fully within the state-machine pattern.

**Publish idempotency (Proposed, detail in ADR-010):** job key = hash of (tenant, workspace, connected account, content version, platform action). Before any retry after an ambiguous failure, query the platform for an existing media object or container for the job key; only re-issue if none exists. Gap G-A3: verify Meta's behaviour for duplicate container creation and whether a container can be queried by our external reference; this decides the reconciliation design.

---

## 5. Model gateway design

**Blueprint (5, 8):** all AI calls go through a model gateway; agents have schema, tools, timeouts, retries, confidence, budget and audit.

### 5.1 Responsibilities

1. **Routing:** map a task class (classify, variant, draft, plan, quality-check, image) to a model and provider by policy, not by the caller.
2. **Structured output:** every task declares an output schema (Pydantic model). The gateway validates the response, performs at most one repair call on validation failure, then fails the task with a reason. Caller code never parses free text.
3. **Prompt registry:** prompts are versioned records (`prompt_versions`), immutable once used, identified by id and hash. Every generation stores the prompt version id and the model id.
4. **Cost ledger:** every call writes a `usage_events` row: tenant, workspace, task class, model, input and output tokens, cache-read tokens, computed cost in paise at the price version in force, latency, outcome.
5. **Budget guard:** before a call, check the tenant's remaining credits (see `pricing-and-unit-economics.md`, section 5) and the workspace's per-day ceiling. Refuse with a typed error, do not silently degrade quality.
6. **Timeouts and retries:** per task class. Retry only on transient errors (429, 5xx, timeout) with bounded exponential backoff; never on schema or policy failures.
7. **Fallback:** provider failover for the same task class only where the schema and quality bar are tested for both providers. Gap G-A4: name the second provider and run the eval on both before enabling failover.
8. **Caching:** stable brand context is marked cacheable (prompt caching). Results of identical deterministic checks may be cached by (prompt version, input hash) within a tenant.
9. **Privacy:** redact personal data from prompts where not needed (phone numbers, emails found in comments). Store prompts and outputs only as long as the retention policy allows (see section 8).
10. **Observability:** OpenTelemetry span per call with model, tokens, latency, cost, outcome; no prompt bodies in traces by default.

### 5.2 Model routing (Proposed starting point)

| Task class | Model class | Rationale |
|---|---|---|
| Classify (comment intent, content class) | Haiku 5.5 | Cheap, high volume (v1.1 inbox) |
| Variants and hooks | Haiku 5.5 | Cheap fan-out |
| Draft captions, plan, brand voice | Sonnet 5.5 | Quality-sensitive |
| Quality review (brand, claims) | Sonnet 5.5 | Judgement; use a deterministic rule set first |
| Batch analytics narration | Sonnet 5.5 via batch API at 50% | Non-interactive |
| Prompt evaluation | Opus 5.5 offline only | Measurement, not product traffic |

Note: this table is a product choice, not yet measured; it needs an eval to confirm quality per task. Gap G-A6: build an eval set from the ZenStudios brand before locking routing.

### 5.3 Data handling

- Data sent to model providers is brand and marketing content plus, in v1.1, comments from people. Personal data flowing to an offshore provider is a DPDP cross-border question (section 8). Gap G-A5.
- Zero data retention (ZDR) options differ by model; the cached skill notes say some newer models require 30-day retention and are not ZDR-eligible. Gap G-A7: confirm ZDR and retention terms for each chosen model before processing any end-customer personal data.

---

## 6. Multi-tenancy and isolation

### 6.1 Options

| Option | Isolation | Cost and ops | Verdict |
|---|---|---|---|
| Shared schema, `tenant_id` + RLS | Strong with RLS enforced and tested | Lowest cost; one migration path | **Recommended** |
| Schema per tenant | Good | Migrations across hundreds of schemas; connection pool issues | Reject for v1 |
| Database per tenant | Strongest | Highest cost; provisioning and ops per tenant | Reject, unless an enterprise contract requires it (later) |

### 6.2 Rules (Proposed)

1. Every tenant-owned table has `tenant_id NOT NULL`, and workspace-owned tables also have `workspace_id NOT NULL`. Both are indexed with the common lookup fields.
2. **RLS is enabled and forced on every tenant table** (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`). The blueprint says "where it fits" (blueprint 6); we say every table. A table without RLS fails a CI check.
3. The application connects as a non-owner role without `BYPASSRLS`. Migrations run under a separate role.
4. The tenant context is set per transaction with `SET LOCAL app.tenant_id` (and `app.workspace_id` where relevant), so it is safe behind a transaction-mode connection pooler.
5. Agency model (v1.1): the agency organisation is a tenant. Client workspaces are workspaces under it. Agency users see a workspace only through a membership row; RLS policies check membership, not only tenant.
6. Background jobs carry tenant and workspace ids in their payload and set the context on start. A job without a tenant id is rejected.
7. Object storage keys are prefixed by tenant id; signed URLs are issued per object and expire quickly (section 8).
8. Secrets (Meta tokens) are not in tenant tables; they are references into an encrypted vault (ADR-009).

### 6.3 Isolation test suite (Proposed, required for v1 acceptance per blueprint 18)

- **Schema-driven test:** introspect the database; fail CI if any table with `tenant_id` lacks forced RLS or a policy. This makes the rule self-enforcing as tables are added.
- **Cross-tenant matrix:** for each API resource, create objects as tenant A, then call every read, write and delete endpoint as tenant B and expect 404 (not 403, to avoid leaking existence). Run for each role.
- **Direct SQL test:** connect as the application role with tenant B's context and attempt to select and update tenant A rows; expect zero rows and no error leak.
- **Agency boundary test (v1.1):** an agency user without membership on client X cannot read or act on client X through any route, including webhooks and exports.
- **Job test:** enqueue a job with a forged tenant id in the payload; it must not run against another tenant's rows.

Gap G-A8: owner for the isolation suite and its review; blueprint 14 requires automated cross-tenant tests. Proposed owner: QA engineer with the backend lead.

---

## 7. Connector adapter boundary and capability matrix

### 7.1 Interface (Proposed)

A connector adapter implements a narrow interface, with one method per capability:

- `capabilities(account) -> CapabilitySnapshot` (what this connected account can do right now, with the permissions granted and the API version)
- `create_publish(job) -> ExternalRef`, `publish_status(ref) -> Status`, `find_by_job_key(job_key) -> ExternalRef | None` (for reconciliation)
- `verify_webhook(headers, body) -> Event` (signature and replay checks)
- `fetch_insights(account, range)` (v1: basic, only if the permission is granted)
- Explicitly absent in v1: `send_message`, `read_inbox`, `reply_comment`. The adapter does not expose them, so the policy engine cannot allow them.

The domain code never calls Meta directly. It calls the adapter through a registry keyed by platform.

### 7.2 Capability matrix (Proposed v1 content)

| Capability | Instagram (professional account) | Facebook Page | Source of truth | Status |
|---|---|---|---|---|
| Publish feed image | Via Graph content publishing; needs `instagram_business_content_publish` with Advanced Access for non-role users | Via Page publishing | Meta docs (checked 2026-12-13): https://developers.facebook.com/documentation/instagram-platform/content-publishing | Gap G-A9: confirm exact permissions and access tier per capability before enabling any UI promise |
| Publish video, carousel | Not in v1 | Not in v1 | — | Deferred |
| Read insights | Permission-gated | Permission-gated | — | Gap G-A9 |
| Comments and messages | Out of v1 (separate permissions and review) | Out of v1 | — | Deferred to v2 |
| LinkedIn, YouTube | Out of v1 | — | — | Deferred to v1.1+ |
| WhatsApp Business | Messaging product; never a posting channel (blueprint 11) | — | — | Separate product, deferred |
| TikTok | Not available in India (per the brief) | — | — | Excluded |
| X (Twitter) | Pay-per-use API as the default; legacy fixed tiers retired (per third-party sources, checked 2026-12-13: https://www.postproxy.dev/blog/x-api-pricing-2026/) | — | developer.x.com | Deferred; Gap G-A10 for current pricing from the official page |

**Meta facts that drive the design (checked 2026-12-13):**
- Advanced Access requires App Review and Business Verification; Business Verification is required when the app will be used by people without a role on the app or its business. Standard Access may suffice for an app that only serves accounts the developer manages (source: https://developers.facebook.com/docs/instagram-platform/app-review).
- Meta fetches media from a publicly accessible URL at publish time. Signed object-store URLs must stay valid through the fetch window (section 8).
- A developer report from April 2026 describes business verification still "In Review" after 10+ days, which blocked App Review submission (one forum post, not an SLA: https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498).
- Rate and quota: check the account's publishing limit endpoint at runtime (`content_publishing_limit` per the Meta docs). Gap G-A11: confirm the current limit value.

### 7.3 Fallback

When a capability is not granted, the account's capability snapshot is `manual`. The product then offers an assisted export (a publish kit: final image, caption, hashtags, scheduled time) for the user to post natively. This is the blueprint's own fallback (blueprint 11) and must be built, not described.

---

## 8. Hosting, data residency and retention (DPDP)

### 8.1 Legal facts (checked 2026-12-13)

- The DPDP Rules were notified on 13 November 2025. Sources describe an 18-month transition, so most obligations, including the cross-border provisions, apply from about **13 May 2027**. Sources differ on the exact phase dates and say the government may accelerate them (sources: https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown ; https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025).
- Cross-border transfer is permitted by default, except to countries the government restricts by notification. Significant Data Fiduciaries may face stricter rules, including on traffic data (per the same secondary sources). **The brief's "data localisation" framing is not what the Rules say.** There is no general localisation mandate that we have found.
- Gap G-A12: legal opinion on whether BlueMount is or could become a Significant Data Fiduciary, and on the DPDP status of brand-page data and commenter data. Owner: legal counsel. Close by: before the pilot takes any follower or commenter data.

### 8.2 Recommendation (Proposed)

- **Primary database and application in an Indian cloud region** (AWS Mumbai, Azure Central India, or GCP Mumbai, whichever the team operates best). Reason: customer trust, latency for Indian SMEs, and room for the rules that may change. This is a choice, not a legal requirement we have found.
- **Media in an Indian-region object store** (for example S3 in Mumbai) with per-object signed URLs valid through the Meta fetch window (minutes, not hours). Cloudflare R2 is cheaper but its data location control for India must be confirmed before use (Gap G-A5).
- **Model providers:** brand content is not personal data in most cases, but commenter and follower data would be. Until G-A12 and G-A7 close, v1 sends no personal data of end customers to model providers.
- **Logs and traces:** no personal data in logs by default; redact tokens and PII at the logger.
- **Retention (Proposed):** raw webhook payloads 30 days; generation prompts and outputs 180 days by default (configurable per tenant); audit events retained per plan (90 days Starter to two years Professional/Agency, see pricing file) but never deleted by application code, only archived; deleted-account data removed within 30 days, with backups aged out on a defined schedule.
- **Data subject requests:** export and deletion endpoints and a documented process. Gap G-A13: owner for the DPDP process and the grievance officer requirement (to check against the Rules).

---

## 9. Modular monolith: module boundaries

One deployable API, one worker image, one scheduler, one webhook receiver route group. Modules are Python packages with a public interface; other modules call that interface, never another module's tables.

| Module | Owns | Public interface (examples) | Phase |
|---|---|---|---|
| `identity` | users, sessions, memberships, roles | `authenticate`, `authorise(actor, action, resource)` | v1 |
| `tenancy` | tenants, workspaces, agency relations (v1.1), plan subscriptions | `current_context()`, `entitlements(tenant)` | v1 |
| `brand` | brand profiles and versions, audiences, products, rules, knowledge sources and chunks | `get_brand_context(workspace, version)`, `propose_profile(...)` | v1 |
| `ai_gateway` | prompt registry, model routing, usage ledger, budget guard | `run(task_class, input, schema, budget)` | v1 |
| `content` | campaigns, pillars, calendar, content items and versions, creative briefs | `create_draft(...)`, `submit_for_approval(...)` | v1 |
| `creative` | media assets and variants (storage keys, renditions) | `store_asset(...)`, `signed_url(...)` | v1 (images) |
| `approvals` | approval requests and events | `request(...)`, `decide(...)` | v1 |
| `policy` | policy rules (versioned), decisions, emergency pause state | `evaluate(action_context) -> Decision` | v1 |
| `publishing` | publish jobs, attempts, platform posts, reconciliation | `schedule(...)`, `dispatch(job_id)` | v1 |
| `connectors` | connected accounts, tokens refs, capability snapshots, adapters | `capabilities(account)`, `adapter(platform)` | v1 (Meta) |
| `audit` | immutable audit events | `record(event)`, `export(filter)` | v1 |
| `billing_metering` | usage events, subscriptions, invoices, entitlements | `check_quota(...)`, `record_usage(...)` | v1 metering; v1.1 payments |
| `inbox` | threads, messages, reply drafts, escalations | — | v2 (stub only in v1) |
| `trends` | research sources and scoring | — | v2 |
| `analytics` | metric snapshots, reports, recommendations | `summaries(workspace, range)` | v1 basic; v2 learning loops |

Rules (Proposed):
1. No module writes another module's tables. Cross-module writes go through the owner's interface.
2. The policy engine is called in the same transaction as any state transition that causes an external effect (see section 10).
3. Audit events are written by the module that performs the action, through `audit.record`, inside the same transaction.
4. Import-linter (or equivalent) enforces the boundaries in CI.

---

## 10. Policy engine and autonomy (summary; detail in ADR-008)

- **Inputs:** tenant, workspace, channel, content class, action (generate, submit, approve, schedule, publish, reply), actor, autonomy mode for (workspace, channel, content class, action), capability snapshot, quota state, quiet hours and frequency limits, brand and claims check results, emergency pause flags.
- **Output:** `allow | require_approval | deny | escalate`, with reasons and the policy version id. Written to `policy_decisions`.
- **Checkpoints:** (a) on generation (quota); (b) on submit (decide whether approval is required); (c) on approve (binds the decision to the approved content version); (d) **at dispatch, immediately before the external call**, re-check pause, capability, quota and approval validity. The pause and the approval must be checked at dispatch, not only when the job was scheduled. Otherwise a pause issued after scheduling does not stop the post.
- **Default mode:** Assisted (blueprint 4). Controlled Autopilot requires an explicit per-channel, per-content-class enablement, a minimum approved-post history and a quality threshold, and is not in v1.
- **Emergency pause:** global, tenant, workspace, channel and campaign levels. Stored as state; the dispatch check reads it fresh (not from cache), so a pause takes effect on the next dispatch.
- **Escalation** (blueprint 4): complaints, sensitive topics, refunds, legal, crisis, low-confidence cases route to a human. In v1 the only inbound-facing escalation is none (no inbox); the rule set is still defined so v2 can use it.
- **Rule form:** declarative rules, versioned as data (`policy_rules`) and evaluated by deterministic code. No LLM decides permission. An LLM may score brand fit; the score feeds a rule, and the rule decides.

---

## 11. Observability and operations (summary)

- OpenTelemetry traces across API, worker and gateway; correlation id on every request and job.
- Metrics: queue depth and age, publish success rate, duplicate-publish alarms (must be zero), token expiry countdown per connected account, model latency and cost per tenant, error rates, budget refusals.
- Alerts: publish failure rate above threshold; any cross-tenant test failure; pause activated; token expiring in under 7 days.
- Backups: point-in-time recovery on Postgres; restore drill before pilot (blueprint 14).
- Environments: dev, staging, production, separate secrets (blueprint 16). Gap G-A14: DevOps coverage is 0.5–1 FTE in the blueprint; this needs one full-time owner by week 2 (see `roadmap-critique.md`).

---

## 12. Container diagram

```mermaid
C4Container
title BrandPilot AI, containers (v1)
Person(user, "User", "Owner, marketer, approver")
System_Boundary(bp, "BrandPilot AI") {
  Container(spa, "Web app", "React, TypeScript, Tailwind, shadcn (Vite SPA)", "Command Centre, brand, calendar, approvals, connections")
  Container(api, "API service", "Python, FastAPI", "Versioned REST /api/v1, OpenAPI, auth, modular domain packages")
  Container(webhook, "Webhook receiver", "FastAPI route group", "/webhooks/{provider}: signature check, replay defence, outbox write")
  Container(worker, "Worker", "Python, Celery", "Draft generation, image jobs, publish dispatch, reconciliation")
  Container(sched, "Scheduler", "Python process", "Polls due publish and job rows with SKIP LOCKED; enqueues tasks")
  Container(gw, "Model gateway", "Python library in API and worker", "Routing, schema validation, prompt registry, usage ledger, budget guard")
  ContainerDb(pg, "PostgreSQL", "with pgvector, RLS forced", "System of record, state machines, outbox, audit")
  ContainerDb(redis, "Redis", "Broker and cache", "Celery broker, rate limits, short-lived locks; never the source of truth")
  ContainerDb(obj, "Object storage", "Indian region, signed URLs", "Brand assets, generated images, renditions")
  Container(vault, "Secret vault", "KMS-backed envelope encryption", "Connector tokens; app holds references only")
  Container(otel, "Telemetry", "OpenTelemetry collector", "Traces, metrics, logs; no PII by default")
}
System_Ext(meta, "Meta Graph API")
System_Ext(llm, "Model providers")
System_Ext(imgp, "Image provider")
System_Ext(pay, "Payment gateway")
Rel(user, spa, "Uses", "HTTPS")
Rel(spa, api, "Calls", "HTTPS JSON")
Rel(api, pg, "Reads and writes (RLS context)", "SQL")
Rel(api, redis, "Rate limit, locks")
Rel(api, gw, "Calls")
Rel(api, obj, "Signed URLs")
Rel(worker, pg, "State and outbox", "SQL")
Rel(worker, gw, "Calls")
Rel(worker, redis, "Celery broker")
Rel(sched, pg, "Due-work polling")
Rel(sched, redis, "Enqueue")
Rel(worker, meta, "Publish, reconcile", "HTTPS")
Rel(meta, webhook, "Webhooks", "HTTPS, signed")
Rel(webhook, pg, "Outbox write")
Rel(gw, llm, "Generate and check", "HTTPS")
Rel(worker, imgp, "Generate images", "HTTPS")
Rel(worker, vault, "Fetch token by reference")
Rel(api, pay, "Billing (v1.1)", "HTTPS")
Rel(api, otel, "Traces")
Rel(worker, otel, "Traces")
```

---

## 13. Open questions and gaps (architecture)

| ID | Gap | Owner | Close by |
|---|---|---|---|
| G-A1 | Backend engineers' Python and Node skills | Engineering lead | Week 1 |
| G-A2 | Temporal Cloud regions and data residency for India (only if Temporal is ever adopted) | DevOps | Before any Temporal decision |
| G-A3 | Meta duplicate-container behaviour and external-reference lookup | Integrations lead | Week 4 (sandbox test) |
| G-A4 | Second model provider and eval parity | AI lead | Week 6 |
| G-A5 | India-region object storage and CDN choice; whether R2 can be bound to India | DevOps | Week 2 |
| G-A6 | Eval set from ZenStudios brand for routing decisions | AI lead + pilot lead | Week 6 |
| G-A7 | Zero-retention and retention terms per model provider | Legal + AI lead | Before any end-customer personal data |
| G-A8 | Owner for cross-tenant test suite | QA + backend lead | Week 2 |
| G-A9 | Meta permissions and access tier per capability, current | Integrations lead | Week 2 |
| G-A10 | X pricing and tier status from the official page | Integrations lead | Before any X work |
| G-A11 | Current Meta publishing limit per account | Integrations lead | Week 4 |
| G-A12 | DPDP legal position (SDF status, page and commenter data) | Legal counsel | Before pilot data intake |
| G-A13 | DPDP grievance and data-request process | Legal + product | Week 8 |
| G-A14 | DevOps owner, full time | Engineering lead | Week 2 |

## 14. Sources (checked 2026-12-13)

- Blueprint sections 4, 5, 6, 8, 11, 14, 16, 18, 21 (local file).
- Meta Instagram platform app review: https://developers.facebook.com/docs/instagram-platform/app-review
- Meta content publishing: https://developers.facebook.com/documentation/instagram-platform/content-publishing
- Meta business verification forum report (single post): https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498
- DPDP Rules timeline (secondary): https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown
- DPDP Rules notification (secondary): https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025
- X API pricing (third-party summary; verify at developer.x.com): https://www.postproxy.dev/blog/x-api-pricing-2026/
