# BrandPilot AI: AI cost model

Owner seat: Backend/AI Engineer #1. Blueprint sections: §5 (model gateway), §12 (pricing hypotheses, metering), §14 (cost ceilings), §17 (AI cost risk).
Status legend: **Decided**, **Proposed**, **Gap**.

## 0. Headline findings

1. **Proposed:** At the blueprint's indicative prices, AI variable cost fits within about 26–35% of list price for Starter to Agency, **if allowances are enforced**. The Agency plan at ₹14,999 carries about 35% at its proposed allowance, and about 1.8x that (≈63% of price) if usage is left uncapped at 2x. Overage must be metered, not implied.
2. **Finding:** Image generation is the most expensive single unit (≈₹6–9, about 2.5x a draft call), so it is the lever to cap first. At allowance, draft calls and reply volume are the larger lines in total cost. Model choice matters less than allowance design.
3. **Finding:** Text generation is cheap at current Claude 5.5 prices. A full post draft with three variants costs about ₹2.5. The stack can absorb a text-heavy plan; the risk is images and volume at Agency scale.
4. **Proposed:** Route by task: Haiku 5.5 for classification and checks, Sonnet 5.5 for drafting, Opus 5.5 for rare synthesis. Use prompt caching on the brand core and batch for non-realtime jobs.
5. **Gap:** Image provider price and commercial terms are not confirmed (ImagineArt connector failed to connect during discovery). Figures below use Gemini Nano Banana API list prices as the planning reference.

## 1. Assumptions (all numbers are planning estimates)

| # | Assumption | Value | Basis / status |
|---|---|---|---|
| A1 | FX rate, USD to INR | ₹93 per USD | Market quotes about ₹92.4–92.6 on 11–12 Dec 2026 (TradingEconomics and Twelve Data pages, checked 2026-12-13). ₹93 gives headroom. **Proposed.** Add 3% card/FX fee in pricing, not here. |
| A2 | Anthropic list prices (USD per MTok) | Opus 5.5 $4 in / $20 out; Sonnet 5.5 $2 / $10; Haiku 5.5 $0.10 / $0.50 | Anthropic pricing page, https://platform.claude.com/docs/en/about-claude/pricing , checked 2026-12-13. **Decided as source.** |
| A3 | Cache multipliers | 5-minute write 1.25x; read 0.05x on Sonnet 5.5 and Opus 5.5, 0.1x on Haiku 5.5 | Same source. |
| A4 | Batch discount | 50% on input and output | Same source. Not available for interactive, rate-limited flows. |
| A5 | Token counts | Estimated per task (below). Not measured. Newer Claude tokenizer produces about 30% more tokens for the same text (same source). | **Gap:** measure with count-tokens endpoint on real prompts in Week 3–4. Sensitivity in §5 covers +30%. |
| A6 | Indic token inflation | Telugu and Hindi outputs about 1.4x English tokens per equivalent content | **Gap:** measure. Used only in sensitivity. |
| A7 | Embeddings | `text-embedding-3-small` about $0.02 per MTok (OpenAI); `voyage-4-lite` about $0.02 per MTok, first 200M tokens free (Voyage) | Third-party aggregators (for example https://tokenmix.ai/blog/openai-embedding-pricing and https://aitokenprice.com/embedding-pricing), checked 2026-12-13. **Gap:** verify on vendor pricing pages. Embedding cost is negligible at these volumes. |
| A8 | Image generation | Reference: Nano Banana 2 about $0.067 per 1K image; about $0.101 at 2K | Third-party aggregators (for example https://www.renderahouse.com/blog/nano-banana-pricing and https://benchlm.ai/media-pricing/nano-banana), checked 2026-12-13. **Gap:** confirm Google's Gemini API pricing page and the contracted provider. Background removal cost unknown: assumed inside the image allowance. |
| A9 | Platform overhead | +20% on all usage for retries, timeouts, failed generations, eval runs and dev/staging | **Proposed.** |
| A10 | Draft definition | One draft call = one generation producing 3 platform variants (about 6k input, 1.5k output tokens) | **Proposed** |
| A11 | Posts per draft | 2 draft calls per published post (generate plus one regeneration on average) | **Proposed.** Measure in pilot (blueprint §13 "regeneration rate"). |

Prices, dates and sources listed here must be re-checked each sprint. They are not product commitments.

## 2. Model routing (Proposed)

| Task | Model tier | Why | Fallback |
|---|---|---|---|
| Brand synthesis (onboarding, once per profile) | Opus 5.5 | Quality of extraction matters most; very low volume | Sonnet 5.5 |
| Content plan (30-day) | Sonnet 5.5 | Good planning at reasonable cost | Opus 5.5 if eval shows gap |
| Post draft (3 variants) | Sonnet 5.5 | Brand voice and Hinglish/Telugu quality | Haiku 5.5 for low-stakes variant regeneration only |
| Quality judge (routine) | Haiku 5.5 | Rubric scoring, cheap, always on | Sonnet on escalation |
| Quality judge (escalated) | Sonnet 5.5 | Ambiguous or unsupported claims | Opus 5.5 for release calibration only |
| Reply classification | Haiku 5.5 | Short input, many calls | Rule-based first pass, Haiku second |
| Reply draft, FAQ or praise | Haiku 5.5 | Simple, short | Sonnet |
| Reply draft, sales question | Sonnet 5.5 | Needs brand facts and tone | Opus 5.5 never by default |
| Trend relevance scoring | Haiku 5.5 | Bulk, short | Batch |
| Image brief | Haiku 5.5 | Short | Sonnet |
| Analytics narrative (v1.x) | Sonnet 5.5 | Once per report | Haiku for weekly digest |

Not in v1 defaults: `claude-fable-5-2` ($8 / $40) and Mythos (limited access), both listed on the same pricing page. **Proposed:** exclude from defaults; allow only for a named eval experiment.

## 3. Per-unit cost (USD and INR, base case)

Token counts are planning estimates (A5). Arithmetic: cost = in × input rate + out × output rate.

### 3.1 Brand onboarding (one brand, one run)

| Step | Model | Input tokens | Output tokens | USD | INR |
|---|---|---|---|---|---|
| Structured extraction from ~20 pages / uploads | Sonnet 5.5 | 60k | 4k | 0.16 | 14.9 |
| Profile synthesis with source IDs | Opus 5.5 | 30k | 6k | 0.24 | 22.3 |
| Language and category tagging | Haiku 5.5 | 40k | 5k | 0.0065 | 0.6 |
| Embeddings (about 80k tokens) | Embedding model (A7) | 80k | 0 | 0.002 | 0.2 |
| **Total (interactive)** | | | | **0.41** | **≈ ₹38** |
| Total if synthesis and extraction batched | | | | 0.20 | ≈ ₹19 |

Hard cap per run: ₹60 (agent-workforce §4.1). Re-run allowance: one re-run per onboarding included in plan.

### 3.2 30-day content plan (one brand)

| Step | Model | In | Out | USD | INR |
|---|---|---|---|---|---|
| Campaign plan and calendar | Sonnet 5.5 | 45k | 18k | 0.27 | 25.1 |
| Trend relevance scoring (about 60 items) | Haiku 5.5 | 60k | 15k | 0.0135 | 1.3 |
| **Total** | | | | **0.28** | **≈ ₹26** |

### 3.3 One post draft with three variants (one draft call)

| Item | Without cache | With brand-core cache (4k of 6k input cached) |
|---|---|---|
| Input cost | 6k × $2 = $0.012 | 4k cache read × $0.10 per MTok = $0.0004; 2k uncached × $2 = $0.004 |
| Output cost | 1.5k × $10 = $0.015 | $0.015 |
| Cache write (once per 5 min per brand) | n/a | 4k × $2.50 per MTok = $0.01, amortised over calls in the window |
| **Total USD** | **0.027** | **≈ 0.019 (warm cache)** |
| **INR** | **≈ ₹2.5** | **≈ ₹1.8** |
| Telugu or Hindi variant (1.4x output tokens) | ≈ ₹3.5 | ≈ ₹2.5 |

### 3.4 One quality check (per draft)

| Item | Model | In | Out | USD | INR |
|---|---|---|---|---|---|
| Deterministic checks | none | 0 | 0 | 0 | 0 |
| Judge (every draft) | Haiku 5.5 | 4k | 0.5k | 0.00065 | 0.06 |
| Judge escalation (20% of drafts) | Sonnet 5.5 | 4k | 0.8k | 0.016 × 0.2 = 0.0032 | 0.3 |
| **Total** | | | | **≈ 0.0039** | **≈ ₹0.4** |

### 3.5 One reply draft (Engagement, v1.x)

| Item | Model | In | Out | USD |
|---|---|---|---|---|
| Classification | Haiku 5.5 | 0.8k | 0.08k | 0.00012 |
| Draft, simple (60% of replies) | Haiku 5.5 | 3k | 0.3k | 0.00045 |
| Draft, sales question (40%) | Sonnet 5.5 | 3k | 0.3k | 0.009 |
| **Blended per reply** | | | | **0.0040 ≈ ₹0.4** |

### 3.6 One image generation

| Item | USD | INR |
|---|---|---|
| Image, 1K, Nano Banana 2 reference (A8) | 0.067 | ≈ ₹6.2 |
| Image, 2K reference | 0.101 | ≈ ₹9.4 |
| Image brief (Haiku) | ~0.0002 | ~₹0.02 |
| Background removal, review check (Haiku vision) | Gap | Gap |
| **Planning figure, 1K with overhead** | | **≈ ₹7–8** (Gap on vendor add-ons) |

## 4. Monthly cost by plan (usage pattern and allowance)

Proposed allowances. These are the numbers the plan must enforce; they are not unlimited. Costs include A9 overhead (+20%). Onboarding is amortised over 12 months. Trend scoring is daily.

| Item | Starter ₹1,499 | Growth ₹3,999 | Professional ₹7,999 | Agency ₹14,999 (base) |
|---|---|---|---|---|
| Brands | 1 | 2 | 4 | 25 across client workspaces |
| Published posts / month | 30 | 60 | 150 | 400 |
| Draft calls (2 per post) | 60 × ₹2.5 = ₹150 | 120 × ₹2.5 = ₹300 | 300 × ₹2.5 = ₹750 | 800 × ₹2.5 = ₹2,000 |
| Quality checks | 60 × ₹0.4 = ₹24 | 120 × ₹0.4 = ₹48 | 300 × ₹0.4 = ₹120 | 800 × ₹0.4 = ₹320 |
| Images | 15 × ₹6.2 = ₹93 | 40 × ₹6.2 = ₹248 | 80 × ₹6.2 = ₹496 | 100 × ₹6.2 = ₹620 |
| Reply drafts (Engagement, v1.x) | 100 × ₹0.4 = ₹40 | 500 × ₹0.4 = ₹200 | 1,000 × ₹0.4 = ₹400 | 1,500 × ₹0.4 = ₹600 |
| Content plans (1 per brand) | ₹26 | ₹52 | ₹104 | ₹650 |
| Onboarding, amortised | ₹3 | ₹6 | ₹13 | ₹79 |
| Trend scoring | ₹5 | ₹10 | ₹20 | ₹125 |
| **Subtotal** | **₹341** | **₹864** | **₹1,903** | **₹4,394** |
| Overhead (+20%) | ₹68 | ₹173 | ₹381 | ₹879 |
| **Total AI variable cost / month** | **≈ ₹409** | **≈ ₹1,037** | **≈ ₹2,284** | **≈ ₹5,273** |
| **As % of list price** | **27%** | **26%** | **29%** | **35%** |

Sensitivity (applies to each plan):

| Scenario | Effect on Agency total | Effect on Starter total |
|---|---|---|
| Tokens +30% on token-priced lines (tokenizer, A5) | ≈ +₹1,360 (total ≈ 44% of price) | ≈ +₹90 |
| All drafts Telugu-heavy (1.4x output tokens, ≈ +22% per draft) | ≈ +₹530 | ≈ +₹40 |
| All images at 2K (≈ ₹9.4 each) | ≈ +₹380 | ≈ +₹60 |
| Uncapped Agency usage (2x draft, reply and image volume over allowance) | ≈ ₹9,500 total (≈ 63% of price) | n/a |
| Prompt cache on brand core (draft ₹2.5 → ₹1.8, about 30%) | ≈ −₹670 | ≈ −₹50 |
| Batch for plan and trend scoring (50%) | ≈ −₹460 | ≈ −₹20 |

Reading the table:
- **Starter and Growth** fit comfortably within a 30–35% AI cost ceiling.
- **Professional** fits, but image and reply allowances are the levers.
- **Agency** only works if allowances are enforced per client workspace and each additional brand is priced as overage or a per-brand seat. At 100% usage without caps, the plan is loss-making on AI cost alone.

## 5. Proposed plan allowances (for product pricing decision)

| Plan | Included AI draft calls | Included images | Included reply classifications | Included brands | Overage (Proposed) |
|---|---|---|---|---|---|
| Starter | 60 | 15 | 200 | 1 | Hard stop at 100% for generation; manual drafting still works; overage packs proposed |
| Growth | 120 | 40 | 1,000 | 2 | Overage packs in INR, metered per draft call and per image |
| Professional | 300 | 80 | 2,000 | 4 | Same, plus per-brand add-on |
| Agency | 800 across client workspaces | 100 | 3,000 | 25 | Per-brand add-on beyond 25; per-image overage |

Notes:
- Replies are included only from Growth upwards (blueprint §3 places inbox after v1 core; **Gap:** confirm with Product).
- Allowances are in **AI units** internally (draft = 1, image = 4, reply = 0.2, plan = 5, onboarding = 10) so customers see one number. **Proposed.**
- Blueprint §12 says "avoid unlimited AI generation; make allowances and overages transparent". This table meets that.

## 6. Cost controls (Proposed)

- Per-run budget in the gateway (`budget_inr`), enforced before each call; runs that exceed stop and ask a human.
- Per-tenant monthly AI budget from `plan_entitlements`; at 80% warn; at 100% workspace moves to Copilot-only manual drafting.
- Circuit breaker per provider; fallback provider when configured.
- Daily cost report per tenant from `llm_calls` (tokens, model, cost INR). Alert if a tenant's daily spend exceeds 5x its 30-day median.
- Eval runs tagged separately so they never count against customer quotas and are budgeted separately (about ₹430 per full run; see `quality-and-evals.md` §9).

## 7. Fallback provider (Gap)

The blueprint requires provider fallback (§5, §14). Candidate: Google Gemini (already used for image generation). Its text model prices were not verified in this pass. **Gap (Owner: Backend/AI #1):** check Gemini text model prices and data-processing terms before choosing a fallback; re-run §3 with that model's rates.

## 8. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| COST-001 | Log tokens, cache read/write, model ID and INR cost on every `llm_calls` row | Proposed |
| COST-002 | Enforce per-run and per-tenant budgets in gateway | Proposed |
| COST-003 | Measure real token counts for Anglo, Hindi, Telugu, Hinglish samples (A5, A6) | Gap (Backend/AI #1) |
| COST-004 | Confirm image provider contract, commercial-use terms in India, per-image price (A8) | Gap (Product + Backend/AI #1) |
| COST-005 | Verify embedding prices on vendor pages (A7) | Gap (Backend/AI #1) |
| COST-006 | Verify fallback provider text pricing and DPA (§7) | Gap (Backend/AI #1) |
| COST-007 | Decide allowance numbers and overage packs with Product (§5) | Gap (Product) |

## 9. Sources (checked 2026-12-13)

- Anthropic pricing: https://platform.claude.com/docs/en/about-claude/pricing (primary source for Claude prices, cache multipliers, batch discount and tokenizer note).
- USD/INR: https://tradingeconomics.com/india/currency and https://twelvedata.com/markets/605080/forex/usd-inr/historical-data (market quotes around 92.4–92.6 on 11–12 Dec 2026).
- Image prices: https://www.renderahouse.com/blog/nano-banana-pricing and https://benchlm.ai/media-pricing/nano-banana (third-party; verify with Google).
- Embedding prices: https://tokenmix.ai/blog/openai-embedding-pricing and https://aitokenprice.com/embedding-pricing (third-party; verify with vendors).

Note on the source quality: the Anthropic page is the vendor's own. Everything else is an aggregator and is marked Gap until verified.
