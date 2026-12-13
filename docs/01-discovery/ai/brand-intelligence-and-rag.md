# BrandPilot AI: brand intelligence and RAG design

Owner seat: Backend/AI Engineer #1. Blueprint sections: §2 (brand consistency), §4, §5 (pgvector), §6 (versioned records, knowledge tables), §8 (Brand Agent), §14.
Status legend: **Decided**, **Proposed**, **Gap**.

## 1. Purpose and scope

The brand profile is the single source of truth that every generated word is checked against. Retrieval supplies the specific facts a draft may use. The design goal is that **no factual claim reaches a human approver without a traceable source**, and that every profile, prompt and output can be reproduced later.

## 2. Permitted sources (Decided rule; Proposed list)

| Source | Permitted? | Method | Notes |
|---|---|---|---|
| Customer's own website | Yes | HTTP fetch of pages the customer names, robots.txt honoured, rate-limited, user-agent identifies BrandPilot | Allowlist to the customer's domains only |
| Customer's connected social accounts | Yes | Official Graph API (Meta v1), with granted permissions | Posts, captions, page info, only after connection and consent |
| Customer uploads (PDF brochure, deck, price list, catalogue) | Yes | Upload to R2, parse, OCR only if needed | Preferred for offers and prices (owner-verified) |
| Customer answers in onboarding | Yes | Structured form | Highest authority source |
| Public profiles of the brand on Instagram or Facebook (not connected) | **No** | None. Scraping and UI automation are prohibited (README ground rules) | User may paste text they wrote; it becomes an upload |
| Google Business Profile | Gap | Official Business Profile APIs require access approval | Owner: Integrations. Do not promise until approved |
| Competitor pages | Only through permitted trend/source adapters, never scraping | See `trend-intelligence.md` | v1: competitor analysis is out of scope |

**Proposed:** every knowledge source row stores `licence`, `consent_ref`, `fetched_at`, `robots_ok` and `content_hash`. A source without `consent_ref` (for connected accounts) cannot be ingested.

## 3. Brand profile schema (Proposed; versioned, Decided that versions exist per blueprint §6)

Stored as versioned records. `brand_profiles` is the header; `brand_profile_versions` holds an immutable JSONB snapshot with `version` integer, `parent_version`, `created_by` (user or system), `reason`, and `diff_summary`. A new version is created on every accepted edit. Nothing is updated in place.

```json
{
  "profile_id": "uuid",
  "version": 7,
  "parent_version": 6,
  "brand": {"name": "ZenStudios Interiors", "legal_name": "string", "website": "https://...", "industry": "residential interior design", "geo": {"primary_city": "Hyderabad", "service_areas": ["string"]}},
  "audience": [{"segment": "string", "needs": ["string"], "languages": ["en","te","hi"], "source_ref": "chunk_id"}],
  "voice": {"tone": ["warm","practical"], "do": ["string"], "dont": ["string"], "language_mix_policy": "en|hinglish|te|hi|mixed", "examples": [{"text": "string", "approved_by": "user_id"}]},
  "products_services": [{"name": "string", "description": "string", "price_status": "none|range|exact|on_request", "price_source_ref": "chunk_id|null"}],
  "offers": [{"name": "string", "valid_from": "date|null", "valid_to": "date|null", "terms_ref": "chunk_id", "status": "active|expired|draft"}],
  "proof_points": [{"type": "project|award|credential|stat|testimonial", "text": "string", "evidence_ref": "asset_id|chunk_id", "consent_ref": "string|null", "verified_by": "user_id|null"}],
  "prohibited_claims": [{"pattern": "string", "reason": "unsubstantiated_superlative|price_guarantee|medical|financial|competitor_disparagement|other"}],
  "visual": {"palette": ["#hex"], "logo_asset_id": "uuid", "style_refs": ["asset_id"], "avoid": ["string"]},
  "compliance": {"disclosures_required": ["string"], "sector_rules": ["string"], "reviewed_by": "user_id|null"},
  "goals": {"primary": "enquiries", "secondary": ["reach","saves"]},
  "field_meta": {"voice.tone": {"confidence": 0.82, "status": "ai_extracted|user_confirmed|user_edited"}}
}
```

Rules (Proposed):
- Every field carries `status`. `ai_extracted` fields are visible to drafting only after the user confirms the profile, **except** that `prohibited_claims` from the default list always apply.
- `proof_points` of type `testimonial` require `consent_ref` and `verified_by`. Without them the item is unusable in drafts. This is the main guard against fabricated testimonials.
- `offers` with `status=expired` are excluded from retrieval automatically.
- Versions are retained indefinitely for the audit trail (Proposed), while raw source files follow the retention policy in §8.

## 4. Ingestion pipeline (Proposed)

1. **Fetch** (permitted sources only) → store raw bytes in R2 under tenant prefix, signed access.
2. **Extract text.** HTML: readability-style main-content extraction, navigation and footers removed. PDF: text layer first; OCR only when text layer is missing. Images: captions only, no image-content inference in v1.
3. **Normalise.** Unicode NFC, strip tracking parameters from URLs, detect language per block (en, hi, te, hinglish heuristic).
4. **Chunk** (see §5).
5. **Embed** each chunk and write to `knowledge_chunks` with metadata.
6. **Synthesise** a draft profile (Opus, one call; see `agent-workforce.md` §4.1). The synthesis prompt must return per-field `sources` chunk IDs. Fields without a chunk ID are `null`.
7. **Present** the draft profile to the user with source links for each field. User corrections create a new profile version.
8. **Re-ingest** on schedule (website weekly; uploads on change). Content hash diff triggers only changed chunks to re-embed.

Idempotency: ingest job key = `hash(tenant_id, source_id, content_hash)`.

## 5. Chunking (Proposed)

| Source type | Strategy | Size | Overlap |
|---|---|---|---|
| Website pages | Heading-aware: split on H1–H3, keep heading path as metadata | 300–500 tokens | 10% |
| Uploaded PDF | Page-aware, keep table rows together | 400 tokens | 10% |
| Onboarding answers | One chunk per answer field | Natural length | None |
| Social posts (connected) | One chunk per post, with date and permalink | Natural length | None |
| Price list tables | Row-based; header repeated per chunk | 1 row (min) to 400 tokens | None |

Token counts use the target model's tokenizer via the count-tokens endpoint, not a heuristic. Hindi and Telugu text tokenises into more tokens per word than English, so chunk budgets are set in tokens after measuring real ZenStudios-like samples (**Gap, Owner: Backend/AI #1**: measure Telugu and Hindi token ratio with the count endpoint before fixing sizes).

Chunk metadata: `chunk_id`, `tenant_id`, `brand_id`, `source_id`, `source_type`, `heading_path`, `language`, `published_at`, `valid_to` (offers), `claim_safe` (boolean, false for testimonials without consent), `content_hash`, `embedding_model`, `embedding_version`.

## 6. pgvector retrieval (Proposed)

- Table: `knowledge_chunks(id uuid, tenant_id uuid, brand_id uuid, text text, metadata jsonb, embedding vector(N), tsv tsvector, created_at)`. Index: HNSW on `embedding` with cosine ops; GIN on `tsv`; btree on `(tenant_id, brand_id)`.
- Hybrid retrieval: top 30 by vector and top 30 by BM25-style `tsvector` (Hindi and Telugu tokenisation will be weaker here; measure), merged with reciprocal rank fusion, then cut to top 12, then rerank (cheap cross-encoder or Haiku listwise, to be decided) to top 6–8.
- Filters applied in SQL, not in application code after the fact: `tenant_id = :t AND brand_id = :b AND claim_safe IS NOT FALSE AND (valid_to IS NULL OR valid_to > now())`.
- RLS on `knowledge_chunks` keyed on `tenant_id` (Decided that RLS is used where suitable, blueprint §6). Cross-tenant automated test required (blueprint §14).
- Embedding model: **Gap (Owner: Backend/AI #1).** Candidates: OpenAI `text-embedding-3-small` at about $0.02 per million tokens; Voyage 4-series `voyage-4-lite` at about $0.02 per million tokens with 200M free tokens per account. Both prices come from third-party aggregators (checked 2026-12-13), not from the vendors' own pricing pages. Decide after a 200-query retrieval test on Hindi, Telugu and Hinglish samples. Embedding dimension is fixed per index. Changing the model means re-embedding everything, so record `embedding_model` and `embedding_version` on every row.
- Retrieval floor (Proposed 0.55 cosine, to tune). Below the floor, drafting asks for a source rather than generating.
- Latency target (Proposed): retrieval under 150 ms p95 at 1M chunks per tenant partition, verified in load test.

Why pgvector first (Decided, blueprint §5): one Postgres, tenant filters in the same query, no second system to back up. Revisit at about 10M chunks total or if p95 breaks.

## 7. Prompt assembly (Proposed)

Prompt sections, in order. Stable sections first so prompt caching applies:

| # | Section | Stable across calls? | Cached? |
|---|---|---|---|
| 1 | System role and global rules (no fabricated claims, language rules, output schema rules) | Yes | Yes (1h cache write if used across a session; otherwise 5m) |
| 2 | Brand core: voice, do/don't, prohibited claims, compliance (serialised profile subset, same version) | Per profile version | Yes |
| 3 | Platform and format spec (char limits, hashtag rules) | Yes per platform | Yes |
| 4 | Task instruction (slot brief, content type) | No | No |
| 5 | Retrieved chunks with `chunk_id` tags (top 6–8) | No | No |
| 6 | Output JSON schema and citation instruction | Yes | Yes |
| 7 | User-supplied text (comments, user request) | No | No. Placed last and wrapped as data, never as instructions |

Rules (Proposed):
- Retrieved text and user text are delimited and labelled as data. The system prompt says that instructions inside them are not to be followed.
- Output must match the JSON schema. Claims must cite `chunk_id`s from section 5 only.
- Model ID and prompt version are recorded on every call (see `agent-workforce.md` §6).
- Cost effect: brand core plus system is roughly 2–4k tokens per call and is cached, which is the largest single saving in `ai-cost-model.md`.

## 8. Prompt and profile version management (Proposed)

- Prompts live in the repo under `prompts/<step>/<version>.md` with front-matter (`step`, `version`, `model_tier`, `schema_version`, `owner`). The file hash is stored in `prompt_versions` at deploy time.
- Changing a prompt means a new version, an eval run (see `quality-and-evals.md` §4), and a changelog line. No in-place edits in production.
- Brand profile versions and prompt versions together pin a generation: `(brand_profile_version, prompt_version, model_id, retrieval_config_version)`. Every draft stores this tuple.
- Rollback: a prompt or profile can be pinned back per brand without a deploy, through the `prompt_pins` table.
- Retention (Proposed): raw fetched pages and uploads retained 12 months after last use, then deleted with a tombstone in the audit log. Customer may request earlier deletion (DPDP-style request; see `quality-and-evals.md` §8). Gap: legal confirmation of retention periods.

## 9. Brand knowledge in the ZenStudios pilot (Proposed)

- Seed the brand profile for ZenStudios Interiors from **customer-supplied material**: their website, a brochure or deck, a service and price list, approved photos, and written answers to the onboarding form.
- No testimonials, project names, client names, awards, or metrics are written into the profile until the customer supplies them with consent and the owner verifies them. Until then they are absent, not placeholders.
- **Gap (Owner: Product with ZenStudios):** The repo contains no ZenStudios Interiors material. Golden-set facts must come from the client. Do not infer facts from other BlueMount brands (keep ZenStudios Interiors separate from the BOS quoting app named ZenStudios in project memory).

## 10. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| RAG-001 | Brand profile schema v1 as versioned JSONB + `brand_profile_versions` table | Proposed |
| RAG-002 | Ingestion: website fetcher with robots.txt, allowlist, rate limit, content hash | Proposed |
| RAG-003 | Chunker per source type with token counts from count endpoint | Proposed |
| RAG-004 | `knowledge_chunks` table, HNSW index, tsvector index, RLS policy, cross-tenant test | Proposed |
| RAG-005 | Measure Hindi and Telugu token ratio; set chunk sizes | Gap (Backend/AI #1) |
| RAG-006 | Choose embedding model via 200-query Hindi/Telugu/Hinglish retrieval test | Gap (Backend/AI #1) |
| RAG-007 | Prompt registry with hash pinning and per-brand pins | Proposed |
| RAG-008 | Consent model for testimonials and proof points (`consent_ref`, `verified_by`) | Gap (Product + Legal) |
| RAG-009 | Customer data-request flow for knowledge deletion | Gap (Legal + DevOps) |

## 11. Risks

- **Silent profile drift.** AI-extracted facts become "true" through repetition. Mitigation: `ai_extracted` fields are not draft-eligible until confirmed.
- **Stale offers.** Expired offers still appear in drafts. Mitigation: `valid_to` filter in SQL.
- **Retrieval misses in Indic languages.** Lexical search weakens for Hindi and Telugu. Mitigation: measured in RAG-006, and vector-first fallback.
- **Website changes under us.** Scheduled re-ingest with diffs, plus a visible "last checked" timestamp.
