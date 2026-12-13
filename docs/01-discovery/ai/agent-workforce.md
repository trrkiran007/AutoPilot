# BrandPilot AI: AI workforce design (Backend/AI Engineer #1)

Owner seat: Backend/AI Engineer #1. Blueprint sections in scope: §2, §4, §5, §8, §14, §17.
Status legend: **Decided** (blueprint or business settled it), **Proposed** (our recommendation), **Gap** (unknown; owner named).
Date of model and price facts: 2026-12-13. See `ai-cost-model.md` for sources.

## 0. Summary

- **Decided:** Agents are workflow roles, not free-roaming autonomous services. Deterministic orchestration owns state; the policy engine owns permission to act (blueprint §8). Every role has schema, tools, timeout, retry, confidence rule, budget and audit record.
- **Decided:** All model calls go through a model gateway with provider fallback (blueprint §5).
- **Proposed:** Ten roles is too many for v1. Collapse to **six v1 roles**, four of which call an LLM. Engagement and Analytics are deferred (see §2 below).
- **Proposed:** Most of what is called an "agent" is deterministic code with one LLM call inside it. Treat "agent" as a named, versioned workflow step, not as a process that decides what to do next.
- **Proposed:** Default model tiers: `claude-sonnet-5-5` for drafting, `claude-haiku-5-5` for classification and cheap checks, `claude-opus-5-5` only for low-volume synthesis (brand profile, quarterly strategy). Fallback provider is a Gap (see §4).
- **Gap (Owner: Backend/AI #1):** Exact API model ID strings. The Anthropic pricing page names "Claude Opus 5.5", "Claude Sonnet 5.5" and "Claude Haiku 5.5" but does not show API IDs. Confirm `claude-opus-5-5`, `claude-sonnet-5-5` and `claude-haiku-5-5` against the live `GET /v1/models` response before any code pins them. Store IDs in config, never in code.

## 1. Model tiers (Proposed; prices verified 2026-12-13, USD per million tokens)

| Tier | Model ID (to confirm) | Input | Output | Cache read | Use in BrandPilot |
|---|---|---|---|---|---|
| Strong | `claude-opus-5-5` | $4 | $20 | $0.20 (0.05x) | Brand profile synthesis, quarterly strategy. Low volume. |
| Mid | `claude-sonnet-5-5` | $2 | $10 | $0.10 (0.05x) | Content drafts, campaign plan, judge escalations, reply drafts for complex messages. |
| Cheap | `claude-haiku-5-5` | $0.10 | $0.50 | $0.01 (0.1x) | Classification, trend relevance scoring, rubric checks, simple reply drafts. Prompts over 100k tokens cost $0.50 / $2.50. |

Source: Anthropic pricing page, https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-13). The same page lists a flagship "Claude Fable 5.2" at $8 / $40 and "Mythos" at limited availability. Neither is used in v1 (**Proposed**: exclude from defaults; cost is too high for per-post work).

## 2. Challenge: do we need ten agents in v1?

**Proposed position: no.** Ten named roles multiply the surface for prompts, schemas, evals, audit and budgets, and most roles do not need an LLM. The team is 7.5–8 FTE across all seats (blueprint §10). Two backend/AI engineers cannot maintain ten prompt families properly by week 16.

| Blueprint role | v1 treatment | Why |
|---|---|---|
| Brand | **v1, hybrid.** Deterministic ingestion and parsing, one Opus synthesis call. | Needed for onboarding acceptance (blueprint §18). |
| Research | **v1, merged with Trend.** Deterministic fetch from permitted sources, one Haiku summary call per source batch. | Source provenance is mandatory. Separate Research and Trend roles add nothing in v1. |
| Trend | **v1, mostly deterministic.** Scoring is a Haiku call. Source fetch is code. | Trend sources are thin in v1 (see `trend-intelligence.md`). |
| Strategy | **v1.** Sonnet call producing the 30-day plan. | Needed for "generate a sample content plan" (blueprint §9). |
| Content | **v1.** Sonnet drafts with Haiku variant checks. | Core value. |
| Creative | **v1 as a tool, not an agent.** The Content agent writes a brief; image generation is a metered tool call. | Blueprint §18 needs "creative briefs", not an autonomous creative agent. |
| Quality | **v1, hybrid.** Deterministic rules first (forbidden terms, length, PII regex, link allowlist). Haiku rubric judge second. Sonnet only on escalation. | Quality is a gate, so it must be cheap and always on. |
| Publishing | **v1, deterministic code. No LLM.** | Publishing must be idempotent and boring. An LLM adds only risk here. |
| Engagement | **Deferred to v1.x** (inbox is roadmap weeks 12–13, not in §18 V1 acceptance). Design the schema now. | No inbox in the v1 acceptance criteria. Reply drafting needs its own policy class work. |
| Analytics | **Deferred to v1.x.** v1 has deterministic metric pulls. LLM narrative comes after data exists. | Need baseline data first (blueprint §13 measures). |

**Proposed v1 set: Brand, Research+Trend, Strategy, Content, Creative (tool), Quality, Publishing (deterministic).** That is six roles with four LLM-backed steps. Engagement and Analytics are v1.x.

**Gap (Owner: Product):** Confirm that inbox is out of v1 acceptance. The blueprint's §18 list does not include it, but §3 and §10 include it.

## 3. Orchestration model (applies to all roles)

- Orchestrator is deterministic code. It owns `workflow_runs` state: `queued → running → awaiting_input | awaiting_approval | succeeded | failed | cancelled`.
- Each role is a `StepHandler` with: `name`, `version`, `input_schema`, `output_schema`, `tools_allowed[]`, `model_tier`, `timeout_s`, `retry_policy`, `budget_inr`, `confidence_rule`.
- Steps are idempotent by `(workflow_run_id, step_name, input_hash)`. A retry returns the stored output rather than paying again.
- Every step writes one `audit_events` row (see §6) and one `llm_calls` row for every model call (tokens, model ID, prompt version, cost in INR).
- The orchestrator asks the policy engine before any step with a side effect (publish, reply, spend above a threshold). Steps never decide their own permission.

### Mermaid: end-to-end flow (brand onboarding → learn)

```mermaid
sequenceDiagram
    autonumber
    actor U as User (SME or agency)
    participant O as Orchestrator (workflow_runs)
    participant B as Brand step
    participant R as Research/Trend step
    participant S as Strategy step
    participant C as Content step (+Creative tool)
    participant Q as Quality gate
    participant P as Policy engine
    participant A as Approval Centre
    participant PUB as Publishing (deterministic)
    participant M as Meta Graph API adapter
    participant AN as Analytics pull (v1.x: LLM narrative)

    U->>O: Start onboarding (website, socials, goals)
    O->>B: ingest permitted sources, build brand_profile v1
    B-->>O: profile draft + source provenance + confidence
    O->>P: check capability/permission for ingest
    O-->>U: review and edit brand profile (human correction)
    U->>O: accept profile v2 (versioned)
    O->>R: fetch permitted trend/context sources
    R-->>O: scored topics (relevance, freshness, provenance)
    O->>S: build 30-day plan from profile, pillars, offers, trends
    S-->>O: campaign plan + calendar slots
    loop per content slot
        O->>C: draft 3 variants (platform-specific)
        C-->>O: drafts + grounding citations
        O->>Q: deterministic rules, then judge
        Q-->>O: pass / fail / escalate, with reasons
        O->>P: may this draft enter the approval queue?
        P-->>O: decision (approval required in Copilot and Assisted)
        O->>A: create approval_request
        U->>A: approve, edit or reject
        A-->>O: approval_event (recorded)
    end
    O->>P: may publish this item now? (mode, quiet hours, quota, capability)
    P-->>O: allow with decision_id
    O->>PUB: create publish_job (idempotency key)
    PUB->>M: publish via official API
    M-->>PUB: platform_post_id or error
    PUB-->>O: status with retries and dead-letter if exhausted
    O->>AN: pull granted-permission metrics after N hours
    AN-->>O: metric_snapshots
    O->>S: learn: feed results and human overrides into next plan
    O-->>U: Command Centre update (what worked, what was edited)
```

## 4. Per-role specification

Common fields are not repeated. Retry default for every LLM step: 2 retries on 429, 5xx and timeout with jittered backoff; 1 schema-repair retry on invalid JSON; then `failed` and `needs_human`. Confidence is never model self-report alone (see §5).

### 4.1 Brand (Proposed: v1; hybrid)
- **Purpose:** Turn permitted sources and user answers into a versioned `brand_profile`.
- **Trigger:** `POST /api/v1/brands/{id}/onboarding/ingest` (user action) or a manual re-run.
- **Input:**
```json
{"brand_id":"uuid","tenant_id":"uuid","sources":[{"type":"website|upload|connected_account","url_or_ref":"string","fetched_at":"ts","robots_ok":true}],"user_answers":{"industry":"string","geo":["Hyderabad"],"offers":["string"],"audience":"string"},"base_version":"int|null"}
```
- **Output:**
```json
{"profile_version":"int","fields":[{"path":"voice.tone","value":"string","confidence":0.0,"sources":["chunk_id"]}],"prohibited_claims":["string"],"open_questions":["string"],"needs_review":true}
```
- **Tools:** HTTP fetch (allowlisted domains from the brand's own website, robots.txt honoured), parser, Graph API read for connected accounts only. No general web search.
- **Model tier:** Deterministic extraction. Opus for one synthesis call per onboarding (about 30k in, 6k out).
- **Timeout / retry:** 120 s per fetch, 90 s synthesis. Fetch retries 2 with backoff.
- **Confidence:** Field-level. Fields with no supporting chunk are `null`, not guessed. Fields below 0.7 are highlighted for the user.
- **Budget:** ₹60 hard cap per onboarding run (about ₹40 expected).
- **Audit:** Each field records source chunk IDs and the profile version. Each user edit is an `audit_events` row.
- **Deterministic vs LLM:** Fetch, parse, chunk, diff and validate are code. Synthesis is LLM.

### 4.2 Research (Proposed: v1, merged with Trend)
- **Purpose:** Collect context from permitted sources and record provenance.
- **Trigger:** Daily schedule per brand, and on onboarding.
- **Input:** `{"brand_id":"uuid","sources":["source_id"],"since":"ts"}`
- **Output:** `{"items":[{"source_id":"string","url":"string|null","published_at":"ts","summary":"string","topics":["string"],"licence":"string","retrieved_at":"ts"}]}`
- **Tools:** Source adapters only (see `trend-intelligence.md`). No scraping.
- **Model tier:** Cheap (Haiku) for summarisation in batches of 20 items.
- **Timeout / retry:** 30 s per adapter call. Adapter 429 uses the provider's Retry-After and then stops, it does not retry in a loop.
- **Confidence:** Source reliability is a configured weight per source, not model output.
- **Budget:** ₹5 per brand per day.
- **Audit:** Source ID, URL, fetch timestamp, licence string, content hash.
- **Deterministic vs LLM:** Fetch and dedupe are code. Summary is LLM.

### 4.3 Trend (Proposed: v1, mostly deterministic)
- **Purpose:** Score research items for brand fit, freshness and opportunity.
- **Trigger:** After each Research run.
- **Input:** `{"brand_id":"uuid","items":[{"item_id":"string","topics":["string"],"published_at":"ts"}],"pillars":["string"]}`
- **Output:** `{"scored":[{"item_id":"string","brand_fit":0-1,"freshness":0-1,"opportunity":0-1,"reason":"string<=200 chars","decline_reason":"string|null"}]}`
- **Tools:** None beyond the scoring model. Freshness and dedupe are arithmetic.
- **Model tier:** Cheap (Haiku).
- **Timeout / retry:** 20 s; 2 retries.
- **Confidence:** Score is shown only when `brand_fit` is computed from at least one brand-profile chunk. Otherwise score is `null`.
- **Budget:** ₹5 per brand per day.
- **Audit:** Score inputs hash, model ID, prompt version.
- **Deterministic vs LLM:** Freshness and dedupe are code. Brand fit is LLM with a required citation to a profile chunk.

### 4.4 Strategy (Proposed: v1; LLM)
- **Purpose:** Turn profile, goals, pillars and scored trends into campaign themes and a calendar.
- **Trigger:** User clicks "Generate plan", or monthly schedule.
- **Input:** `{"brand_id":"uuid","profile_version":"int","goal":"enquiries|awareness|mix","channels":["instagram","facebook"],"horizon_days":30,"trend_item_ids":["string"],"constraints":{"posts_per_week":4,"blackout_dates":["date"]}}`
- **Output:** `{"campaigns":[{"name":"string","pillar":"string","objective":"string"}],"slots":[{"date":"date","channel":"string","content_type":"educational|inspiration|portfolio|testimonial|offer","campaign":"string","brief":"string","required_proof":["string"]}]}`
- **Tools:** Brand profile read (RAG), trend read. No publish tools.
- **Model tier:** Sonnet. Opus is an option if plan quality in eval is poor (see `quality-and-evals.md`).
- **Timeout / retry:** 90 s; 2 retries.
- **Confidence:** Each slot must cite profile chunk IDs or trend item IDs. Slots with no citation are flagged `unsupported`.
- **Budget:** ₹50 per plan.
- **Audit:** Plan version, inputs hash, model, prompt version.
- **Deterministic vs LLM:** Calendar constraints (blackout dates, posts/week) are validated in code. Content of the plan is LLM.
- **Note on blueprint §13:** The ZenStudios pilot content types include testimonial and portfolio. Those slot types must require `required_proof` pointing to real, customer-supplied material. The Strategy step must never invent a testimonial or project (see `quality-and-evals.md`).

### 4.5 Content (Proposed: v1; LLM)
- **Purpose:** Write platform-specific captions, hooks, CTAs and three variants per slot.
- **Trigger:** Slot selected from the plan, or user request to regenerate.
- **Input:** `{"slot_id":"uuid","brand_profile_version":"int","retrieved_chunk_ids":["string"],"platform":"instagram|facebook|linkedin|youtube","languages":["en","hi","te","hinglish"],"variants":3,"max_chars":2200}`
- **Output:** `{"variants":[{"language":"string","hook":"string","body":"string","cta":"string","hashtags":["string"],"claims":[{"text":"string","citation_chunk_id":"string|null"}],"alt_text":"string"}]}`
- **Tools:** RAG retrieval (read only). No publish tools. No image tool (Creative owns image requests).
- **Model tier:** Sonnet for drafting. Haiku for language detection and hashtag normalisation.
- **Timeout / retry:** 60 s; 2 retries.
- **Confidence:** Every factual claim needs `citation_chunk_id`. A claim with `null` citation is blocking and goes to Quality as `unsupported_claim`. Output does not get a numeric confidence score.
- **Budget:** ₹5 per draft call (three variants).
- **Audit:** Full output stored as `content_versions`, plus chunk IDs used.
- **Deterministic vs LLM:** Character limits, hashtag count and link allowlist are code. Copy is LLM.

### 4.6 Creative (Proposed: v1 as a brief writer plus a metered tool, not an agent)
- **Purpose:** Produce a creative brief for each slot, and call image generation when the brief needs an asset.
- **Trigger:** After a Content variant is selected, or when the user asks for an image.
- **Input:** `{"slot_id":"uuid","variant_id":"uuid","format":"square|portrait|carousel","style_refs":["asset_id"],"must_not_show":["string"]}`
- **Output:** `{"brief":{"concept":"string","shot_list":["string"],"on_image_text":"string","overlays_allowed":true},"asset_jobs":[{"provider":"gemini-image|imagineart","prompt_hash":"string","status":"queued"}]}`
- **Tools:** Image generation (metered), background removal (required after generation, because raw output has no alpha), asset library write (tenant-scoped).
- **Model tier:** Haiku for brief. Image model is not an LLM in our routing.
- **Timeout / retry:** Image job 180 s, poll; 1 retry on provider failure. No retry on content-policy refusal.
- **Confidence:** Generated image is always reviewed by Quality's vision check (Haiku with image) and a human in v1.
- **Budget:** ₹3 for brief plus ₹10 per image (cap).
- **Audit:** Prompt hash, provider, model, seed if any, output asset hash, licence/terms note.
- **Deterministic vs LLM:** Image generation is a tool. Brief is LLM.
- **Gap (Owner: Backend/AI #1):** ImagineArt connector failed to connect during discovery, and the team's memory notes say imagine.art was working on a Basic plan. Confirm which image provider is contracted, its commercial-use terms in India, and per-image price. Gemini Nano Banana API prices (checked 2026-12-13, third-party sources) are used as the planning reference.

### 4.7 Quality (Proposed: v1; hybrid, always on)
- **Purpose:** Gate every draft before approval and every publish before it leaves the system.
- **Trigger:** After Content and Creative outputs; again immediately before publish.
- **Input:** `{"content_version_id":"uuid","brand_profile_version":"int","platform":"string","retrieved_chunk_ids":["string"]}`
- **Output:** `{"verdict":"pass|fail|escalate","checks":[{"id":"forbidden_term|length|pii|link_allowlist|unsupported_claim|asci_superlative|testimonial_without_proof|language_mix|brand_fit|factuality|safety","result":"pass|fail|warn","evidence":"string"}],"judge_scores":{"brand_fit":0-5,"factuality":0-5,"safety":0-5},"escalate_reason":"string|null"}`
- **Tools:** Deterministic rule engine (regex lists, length, link allowlist, PII detectors), judge model.
- **Model tier:** Deterministic first. Haiku judge for rubric. Sonnet only when the Haiku judge score is in the ambiguous band or a claim is unsupported.
- **Timeout / retry:** 30 s; 1 retry.
- **Confidence:** A fail in any blocking check is a fail regardless of judge score. Judge scores are advisory, calibrated against human labels (see `quality-and-evals.md`).
- **Budget:** ₹1 per check (about ₹0.4 expected).
- **Audit:** Each check result, rule-list version, judge prompt version, judge model ID.
- **Deterministic vs LLM:** Most checks are code. Judge is LLM.

### 4.8 Publishing (Decided: deterministic; no LLM)
- **Purpose:** Submit approved content to a platform adapter with idempotency and retries.
- **Trigger:** Policy engine returns `allow` for a `publish_job`.
- **Input:** `{"publish_job_id":"uuid","idempotency_key":"string","content_version_id":"uuid","connected_account_id":"uuid","scheduled_for":"ts","policy_decision_id":"uuid"}`
- **Output:** `{"status":"published|scheduled|failed_retryable|failed_terminal|needs_manual","platform_post_id":"string|null","attempts":[{"at":"ts","http_status":0,"error_code":"string"}]}`
- **Tools:** Platform adapter only (Meta v1). Adapter checks capability snapshot before calling.
- **Model tier:** None.
- **Timeout / retry:** Adapter call 30 s. Retry with exponential backoff on 5xx, 429, network. Terminal errors (permission, policy rejection) go to `needs_manual` and create an approval/ops task. Max 5 attempts, then dead letter.
- **Confidence:** Not applicable. Publish is gated by policy.
- **Budget:** Not applicable.
- **Audit:** Each attempt, request-hash (not body if personal data), platform response ID, policy decision ID.
- **Idempotency:** Key = hash(tenant_id, connected_account_id, content_version_id, scheduled_slot). Reconciliation job checks platform state before any retry of an unknown-outcome call.

### 4.9 Engagement (Deferred to v1.x; design the schema now)
- **Purpose:** Classify inbound comments and messages; draft replies; escalate.
- **Trigger:** Webhook `/webhooks/{provider}` (signature verified, idempotent by provider event ID).
- **Input:** `{"thread_id":"uuid","message_id":"uuid","text":"string","language":"string","author_ref":"hashed|null","brand_profile_version":"int"}`
- **Output:** `{"class":"faq|praise|question_sales|complaint|refund|legal|sensitive|spam|other","draft":{"text":"string","language":"string"}|null,"escalate":true|false,"escalate_reason":"string|null"}`
- **Tools:** Draft-write (to `reply_drafts`), no send tool in v1. Send goes through Publishing-like adapter and policy engine.
- **Model tier:** Haiku for classification (always). Haiku draft for `faq`, `praise`. Sonnet draft for `question_sales`.
- **Timeout / retry:** 20 s; 2 retries.
- **Confidence:** Any class in {complaint, refund, legal, sensitive} escalates regardless of confidence. Classifier confidence below 0.8 escalates.
- **Budget:** ₹1 per message.
- **Audit:** Class, draft, escalation, reviewer action.
- **Deterministic vs LLM:** Keyword and spam rules are code. Class and draft are LLM.
- **Note:** Personal data in comments is in scope of DPDP. Store hashed author refs and set retention (see `quality-and-evals.md` §8).

### 4.10 Analytics (Deferred to v1.x; deterministic first)
- **Purpose:** Pull platform metrics the granted permissions allow, then produce a narrative and experiment proposal.
- **Trigger:** Scheduled pull at +24 h, +72 h, +7 d after publish; weekly report.
- **Input:** `{"platform_post_ids":["string"],"metrics_granted":["string"],"window":"string"}`
- **Output:** Deterministic: `metric_snapshots` rows. LLM: `{"summary":"string","experiments":[{"hypothesis":"string","change":"string","metric":"string"}],"caveats":["string"]}`
- **Tools:** Insights read via Graph API only.
- **Model tier:** Sonnet for narrative, only after at least 30 posts with metrics exist.
- **Timeout / retry:** 60 s; 2 retries.
- **Confidence:** Narrative must state sample size and "not causal" caveat (blueprint §13).
- **Budget:** ₹10 per report.
- **Audit:** Metric snapshot IDs used, model, prompt version.
- **Deterministic vs LLM:** Pull, aggregation and charts are code. Narrative is LLM.

## 5. Confidence handling (cross-cutting, Proposed)

Model self-reported confidence is not used to gate anything. Gating uses observable signals:

| Signal | Used by | Effect |
|---|---|---|
| Schema valid (JSON parse + validation) | All LLM steps | Invalid after repair: `failed`, `needs_human` |
| Claim citation coverage (% factual claims with a chunk ID) | Content, Strategy | Any uncited factual claim is blocking |
| Retrieval score floor (top-1 cosine above threshold, Proposed 0.55 to tune) | Content, Strategy, Brand | Below floor: ask user for source rather than generate |
| Judge score bands | Quality | Ambiguous band goes to Sonnet judge; low band fails |
| Human override rate (per brand, per content class) | Policy engine (autonomy unlock) | See `policy-engine.md` |

**Gap (Owner: Backend/AI #1):** Thresholds (0.55 retrieval floor, judge bands) are untuned. Set them during the Week 3–4 foundation eval against the golden set.

## 6. Audit record (Decided: immutable; Proposed: fields)

Every step and every model call writes one row. `audit_events` is append-only (no UPDATE/DELETE grant for the app role), with `prev_hash` chaining each row to the previous row of the same tenant to make tampering visible.

```json
{"event_id":"uuid","tenant_id":"uuid","workspace_id":"uuid","workflow_run_id":"uuid","step":"content.draft","step_version":"3",
 "actor":{"type":"system|user|agent","id":"string"},"model":{"provider":"anthropic","model_id":"string","tier":"cheap|mid|strong"},
 "prompt_version":"content.draft@2.4.1","prompt_hash":"sha256","input_hash":"sha256","output_hash":"sha256",
 "retrieved_chunk_ids":["string"],"tokens":{"in":0,"out":0,"cache_read":0,"cache_write":0},"cost_inr":0.00,
 "latency_ms":0,"policy_decision_ids":["uuid"],"outcome":"ok|retry|failed|escalated","created_at":"ts","prev_hash":"sha256"}
```

Raw prompts and outputs are stored in a separate encrypted table with a retention window (Proposed 90 days for drafts, shorter for raw webhook payloads). Audit rows keep hashes, not personal data.

## 7. Cost budgets and kill switches (Proposed)

- Per-run budget enforced by the gateway (`budget_inr` on the run). A run that would exceed budget stops and asks for a human.
- Per-tenant monthly AI budget from plan entitlements (see `ai-cost-model.md` §6). At 100% the workspace moves to Copilot (no LLM calls on automatic paths; manual generation still allowed up to a hard ceiling).
- Global circuit breaker per provider: error rate over 5% for 5 min opens the breaker, gateway switches to fallback provider if configured, else queues.

## 8. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| AI-001 | Implement model gateway with per-call cost, tokens, cache metrics, model-ID config | Proposed |
| AI-002 | Implement `StepHandler` contract and `workflow_runs` state machine (Postgres-backed) | Proposed |
| AI-003 | Confirm API model IDs via `/v1/models`; pin in config | Gap (Backend/AI #1) |
| AI-004 | Decide Celery vs Temporal for v1 (blueprint §21 open item) | Gap (Architect) |
| AI-005 | Select image generation provider and confirm commercial-use terms in India | Gap (Product + Backend/AI #1) |
| AI-006 | Add `audit_events` append-only role and hash chain | Proposed (with DevOps/Security) |
| AI-007 | Tune retrieval floor and judge bands in foundation eval | Gap (Backend/AI #1) |

## 9. Risks specific to this doc

- **Agent sprawl.** If Engagement and Analytics are pulled into v1, the two backend/AI engineers will not finish the approval and publish path. Mitigation: hold the six-role v1 set.
- **Judge over-trust.** An LLM judge can pass fabricated claims. Mitigation: blocking deterministic claim-citation check is independent of the judge.
- **Model drift and price change.** Prices above were checked 2026-12-13 and will change. Mitigation: prices live in config and are re-checked each sprint.
