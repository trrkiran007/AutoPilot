# BrandPilot AI: pricing and unit economics

Owner: Product / Technical Architect seat. Status: Discovery draft. Checked 2026-12-13.
Legend: **Decided** / **Proposed** / **Gap** (owner and closing step given).

All ₹ figures are indicative. They are a model to test pricing, not a quote. Competitor figures come from `positioning-and-market.md` and are mostly aggregator data.

---

## 1. Hypotheses under test (blueprint 12)

**Decided (as hypotheses, not prices):** Starter ₹1,499; Growth ₹3,999; Professional ₹7,999; Agency ₹14,999+; Enterprise custom, per month. "AI usage is metered and never unlimited" (blueprint 12).

## 2. Sanity check against competitors

| Tier (hypothesis) | Closest competitor evidence (₹ where found) | Read |
|---|---|---|
| Starter ₹1,499 | Zoho Standard ~₹600 annual (agg.); SocialPilot Standard ~₹1,700 annual (vendor file, agg.); Predis Core ~₹1,700–2,800 (USD $19–32) | Sits in the middle of a crowded band. Credible **only** if it includes approval workflow, brand-rule checks and enough AI credits. Predis already sells AI generation at this price, so Starter must sell governance and Meta publishing, not generation. |
| Growth ₹3,999 | SocialPilot Premium ~₹5,100 annual (agg.); Predis Rise ~₹3,500–7,000 | Reasonable. Competitive with SocialPilot if we include more channels or brands. |
| Professional ₹7,999 | Statusbrew Standard ~$129–179 ≈ ₹11,000–16,000 (agg., USD converted at ₹88 assumed) | Under-priced versus the agency-grade tools if the approval tier is meaningful. Test ₹9,999 with design partners; keep ₹7,999 as the anchor only if pilot conversion is weak. |
| Agency ₹14,999+ | Statusbrew Premium ~$229–299 ≈ ₹20,000–26,000 (agg.); Hootsuite ~$99–149 per user per month | Under-priced per client if clients are unlimited. Price the Agency tier on client workspaces and pooled credits, not on seats alone. |
| Enterprise | Not researched | Gap G-U1: decide whether enterprise pricing exists at v1 at all. |

**Proposed price changes to test (not decided):**
- Keep Starter at ₹1,499 but gate it on AI credits and one brand, to protect margin (section 5).
- Move Professional to ₹9,999 if it includes approvals, 3 brands and eight channels. Otherwise it competes on price with Growth-plus.
- Agency: base fee plus per-client-workspace fee (for example ₹14,999 base for 5 client workspaces, ₹1,500 per extra workspace). Gap G-U2: test with agency design partners.
- Annual billing at two months free (about 17% off). Proposed.

**Assumptions for this section:** FX ₹88 per USD (Gap G-U3: confirm the rate used for the business plan). Prices assumed GST-inclusive at 18% (Gap G-U4: confirm with the CA whether the advertised ₹ prices are inclusive or exclusive of GST; the margin tables assume inclusive).

## 3. Cost-to-serve per tenant: model and assumptions

### 3.1 LLM tokens

Prices used (Anthropic first-party, cached skill table dated 2026-11-03; re-verify before budget sign-off, Gap G-U5):

| Model | Input $/MTok | Output $/MTok | Cache read $/MTok | Use in BrandPilot |
|---|---|---|---|---|
| claude-sonnet-5-5 | 2.00 | 10.00 | 0.10 | Drafting, brand-voice generation, plan generation, quality review |
| claude-haiku-5-5 | 0.10 | 0.50 | Not in cached table (Gap G-U5) | Classification, variant fan-out, cheap checks |
| claude-opus-5-5 | 4.00 | 20.00 | 0.20 | Not used in v1 except evaluation of prompts |

Batch API is listed at 50% of standard pricing in the same cached skill note. Useful for overnight plan generation and analytics narration, not for interactive drafting.

Per-call assumption (drafting call): 12,000 input tokens, of which 9,000 are the stable brand context (cacheable), and 2,000 output tokens.
- Sonnet with caching: 9,000 × $0.10/M + 3,000 × $2/M + 2,000 × $10/M = $0.0009 + $0.0060 + $0.0200 ≈ $0.027 ≈ **₹2.4**
- Sonnet without caching: 12,000 × $2/M + 2,000 × $10/M ≈ $0.044 ≈ **₹3.9**
- Haiku variant or check (12,000 in, 2,000 out, no cache assumed): ≈ $0.002 ≈ **₹0.2**

Per approved post, all-in: one drafting call, about 1.5 revision rounds on average, one Haiku check per draft, one Haiku variant set. Estimate **₹4 to ₹8 per approved post** (central ₹6). Caching is the biggest single lever here. Gap G-U6: measure real token counts on the ZenStudios pilot brand context.

Monthly LLM per tenant (all-in, including plan generation and analytics narration):

| Tier | Assumed posts/mo | Attempted generations incl. revisions | LLM ₹/mo (range) |
|---|---|---|---|
| Starter | 30 | up to 2× | ₹250–450 |
| Growth | 90 | up to 2× | ₹600–1,000 |
| Professional | 200 | up to 2× | ₹1,300–2,200 |
| Agency (15 client workspaces) | 300 | up to 2× | ₹1,800–3,300 |

### 3.2 Image generation

Assumption: vendor cost of a generated image is **₹5 to ₹15** (Gap G-U7: obtain a written rate from the image vendor; the team's tooling notes say a generation service is in use, but its API product rate for BrandPilot must be quoted). Background removal or upscaling adds a small increment; assume ₹1 per image.

Benchmark: Predis charges 15 credits per image; its Core plan gives 1,300 credits for $19–32 a month. That implies a retail image price of roughly $0.2–0.4 (₹20–33). It is a retail price, not our cost, but it shows the image is the main thing competitors meter.

| Tier | Images/mo | Image ₹/mo (range) |
|---|---|---|
| Starter | 10 | ₹50–150 |
| Growth | 40 | ₹200–600 |
| Professional | 120 | ₹600–1,800 |
| Agency | 300 | ₹1,500–4,500 |

Video is out of v1 scope. Any video cost must be added as a separate line when it enters scope; a single 8-second video generation at competitor metering (Predis: 200 credits) would be a material cost. Gap G-U8.

### 3.3 Infrastructure

Marginal infrastructure per tenant (database rows, object storage, worker time, egress, observability): **₹100–400 per tenant per month** at 50–200 tenants (Proposed).

Fixed platform cost (environments, CI, observability, backups, security tooling, on-call tooling, Meta and legal costs) is separate and must be amortised. **Gap G-U9:** the team has not costed it. Rough planning placeholder ₹1.5–2.5 lakh per month before the first 100 tenants. Amortised at 50 tenants this is ₹3,000–5,000 per tenant, which would make every tier loss-making. Break-even tenant count must be computed before pricing is locked.

### 3.4 Payments and taxes

- Payment fees: blended **2% of net revenue** (Proposed; Gap G-U10 for the actual MDR per instrument, UPI and card, from the chosen gateway, see `architecture.md` for the billing options).
- GST at 18% is a pass-through on a B2B SaaS invoice in India (Proposed; Gap G-U4 confirm with CA). It is not a cost, but it lowers the net price used in margin.

### 3.5 Customer support

Not included in the gross margin below. Proposed planning allowance **₹200–600 per tenant per month** for SME tiers (onboarding calls, troubleshooting connections, approval queue support). Agency tiers need a higher allowance. Gap G-U11: support model and staffing.

## 4. Gross margin ranges

Net price = list price ÷ 1.18 (GST-inclusive assumption). Gross margin = net price minus LLM, images, infrastructure and payment fees, before support and fixed platform cost.

| Tier | Net price ₹ | Low cost case ₹ (LLM + images + infra + payments) | High cost case ₹ | Gross margin range |
|---|---|---|---|---|
| Starter ₹1,499 | 1,271 | 250 + 50 + 100 + 25 = 425 | 450 + 150 + 400 + 30 = 1,030 | 19%–67% |
| Growth ₹3,999 | 3,389 | 600 + 200 + 200 + 70 = 1,070 | 1,000 + 600 + 600 + 80 = 2,280 | 33%–68% |
| Professional ₹7,999 | 6,779 | 1,300 + 600 + 300 + 160 = 2,360 | 2,200 + 1,800 + 500 + 160 = 4,660 | 31%–65% |
| Agency ₹14,999 | 12,711 | 1,800 + 1,500 + 800 + 300 = 4,400 | 3,300 + 4,500 + 1,500 + 300 = 9,600 | 24%–65% |

**Reading:**
- Before support and fixed cost, every tier can clear 50% at the low cost case. The high case, driven by image volume and by many generation retries, pushes margins below 35%. The spread is mostly **image volume and retries**, not LLM tokens.
- The high cases are only avoided with entitlements (section 5). Without hard caps, a single heavy Starter tenant can cost more than its subscription.
- After a proposed ₹400 per tenant for support and a fixed-cost share, SME tiers are thin. Contribution is positive, but the business must reach roughly 150–250 paying tenants before fixed cost is comfortably covered (Gap G-U9 for the costed number).

**Proposed margin floor for launch:** blended gross margin of at least 55% at the low cost case, measured on pilot and design-partner usage by week 14 (see `roadmap-critique.md` go/no-go).

## 5. Entitlements per plan (Proposed)

"AI credit" = a unit of model cost. Proposed definition: **1 credit ≈ ₹2 of model cost at list price.** Consumption: one drafting call = 2 credits; one Haiku check = 0.1 credit; one plan generation = 15 credits; one image = 6 credits (so the image is metered, not free). Credits are per workspace and pooled per tenant on Agency.

| Entitlement | Starter ₹1,499 | Growth ₹3,999 | Professional ₹7,999 | Agency ₹14,999+ |
|---|---|---|---|---|
| Brands (workspaces) | 1 | 1 | 3 | 5 client workspaces included; +₹1,500 each beyond |
| Connected channels (Meta IG/FB accounts) | 2 | 4 | 8 | 30 pooled across clients |
| Seats (users) | 2 | 3 | 8 | 15, plus ₹300 per extra seat |
| AI credits per month | 300 | 1,000 | 3,000 | 10,000 pooled |
| Images per month | 10 | 40 | 120 | 300 |
| Approval workflow | Single approver (owner) | Single approver plus reviewer | Multi-step approval, role-based | Multi-step, per client |
| Autonomy modes | Assisted only | Assisted only | Assisted; Controlled Autopilot after v1.1 gate | Assisted; Controlled Autopilot after v1.1 gate |
| Audit log retention | 90 days | 1 year | 2 years | 2 years |
| Analytics (IG/FB insights, if permitted) | Post list only | Basic dashboard | Deeper reporting | Consolidated client reporting (v1.1) |
| Support | Email, business hours | Email, priority | Email plus onboarding call | Named contact (agency) |

Notes:
- Starter's 300 credits at 2 per draft is about 150 drafts, more than the 30 planned posts, so the limit bites only on heavy revision or image use. Images are the more likely limiter.
- Entitlements are checked by the policy engine at every generation and before every publish (see `architecture.md`). A tenant at its cap gets a clear message, not a silent failure.
- Channel and seat counts are the easiest to explain to SMEs. Credits are the easiest to abuse, so they must be visible in the UI from day one.

## 6. Overage design (Proposed)

1. **Default is a hard stop**, with a notice at 80% and at 100% of credits and of images. No surprise charges.
2. **Top-up packs** bought by the customer: for example ₹499 for 300 credits and ₹999 for 700 credits; priced at roughly 1.5 to 2 times our cost, so that overage is not a loss-leader. Gap G-U12: confirm the packs against the margin model.
3. **Optional auto top-up** is off by default. If enabled, it is capped per month (for example ₹2,000) and needs an explicit opt-in with the cap shown.
4. **Enterprise-only overage at contract**, invoiced monthly in arrears.
5. **Never bill overage through a recurring UPI mandate above ₹15,000** (see section 7 and `architecture.md` billing ADR).
6. Overage invoices are separate GST invoices, not a change to the subscription.

## 7. Billing constraints that shape the price (checked 2026-12-13)

- The RBI e-mandate framework dated 2026-04-21 sets **₹15,000 per recurring transaction without additional authentication** (report: https://www.businesstoday.in/personal-finance/news/story/rbi-caps-recurring-payments-at-rs15000-without-otp-under-new-e-mandate-framework-526759-2026-04-21). Some categories (for example, credit card bills, insurance and mutual funds) have a higher ₹1 lakh limit per Cashfree docs (https://www.cashfree.com/docs/payments/subscription/upi-autopay); whether Razorpay offers the same is unconfirmed.
- **Razorpay's FAQ says a UPI mandate cannot be modified; it can only be cancelled, and customers can pause it** (https://razorpay.com/docs/payments/recurring-payments/upi/faqs.md, checked 2026-12-13). **This means a plan upgrade or downgrade on UPI AutoPay requires a new mandate**, and a proration charge above ₹15,000 would need customer authentication. This is a material design constraint.
- Cashfree docs say a pre-debit notification must reach the customer's UPI app at least 24 hours before each debit (https://www.cashfree.com/docs/payments/subscription/upi-autopay).
- **Implication:** Agency at ₹14,999 sits just under the ₹15,000 threshold; any add-on (extra client, extra seat) billed on the same mandate would breach it. Price add-ons as separate invoiced items, or use card/net-banking mandates for Agency.
- Gap G-U13: the billing ADR must test the chosen gateway's exact limits, plan-change behaviour and GST invoice generation. Owner: engineering lead with finance. Close by: before billing work starts (see `adr-candidates.md` ADR-006).

## 8. Break-even view (Proposed, rough)

Assume a blended net ARPU of about ₹4,000 per tenant per month (mix of Starter, Growth, Professional) and a gross margin of about 50% after LLM, images, infra and payments. Contribution per tenant ≈ ₹2,000 per month before support (₹400 allowance) gives about ₹1,600 per tenant.

- Fixed platform cost of ₹1.5–2.5 lakh per month (Gap G-U9) divided by ₹1,600 ≈ **95–160 paying tenants** to cover fixed platform cost.

This is why design partners and a small number of high-ARPU Agency clients matter more than tenant count in year one.

## 9. Items for business decision

| # | Decision | Recommendation | Status |
|---|---|---|---|
| D-U1 | Keep or move the four hypothesis prices | Test Professional at ₹9,999; keep the other three; annual at 2 months free | Proposed; validate with design partners |
| D-U2 | Agency pricing model | Base fee plus per-client-workspace fee | Proposed; Gap G-U2 |
| D-U3 | Price GST-inclusive or exclusive | Inclusive, unless CA advises otherwise | Gap G-U4 |
| D-U4 | Enterprise at v1 | Do not publish; sales-led only | Gap G-U1 |
| D-U5 | Overage model | Hard stop default, top-up packs, no silent overage | Proposed |
| D-U6 | Fixed platform cost and break-even | Cost it before pricing is locked | Gap G-U9 |

## 10. Assumptions register

| ID | Assumption | Value used | Owner to confirm |
|---|---|---|---|
| A1 | FX rate | ₹88 per USD | Finance (G-U3) |
| A2 | Anthropic prices | As in section 3.1, cached 2026-11-03 | Engineering (G-U5) |
| A3 | Tokens per drafting call | 12k in (9k cacheable), 2k out | Engineering, measure on pilot (G-U6) |
| A4 | Image vendor cost | ₹5–15 per image | Engineering, vendor quote (G-U7) |
| A5 | Marginal infra per tenant | ₹100–400 | DevOps (G-U9) |
| A6 | Payment fee blended | 2% | Finance, gateway quote (G-U10) |
| A7 | GST treatment | 18%, prices inclusive | CA (G-U4) |
| A8 | Support allowance | ₹200–600 per tenant (SME) | Ops (G-U11) |

## 11. Sources (checked 2026-12-13)

- SocialPilot / Zoho / Statusbrew / Predis / Buffer / Metricool pages as in `positioning-and-market.md`, section 8.
- RBI e-mandate ₹15,000 threshold (report): https://www.businesstoday.in/personal-finance/news/story/rbi-caps-recurring-payments-at-rs15000-without-otp-under-new-e-mandate-framework-526759-2026-04-21
- Razorpay UPI FAQ: https://razorpay.com/docs/payments/recurring-payments/upi/faqs.md
- Cashfree UPI AutoPay docs: https://www.cashfree.com/docs/payments/subscription/upi-autopay
- Anthropic model prices: from the cached pricing table dated 2026-11-03 (claude-api skill); re-verify on the Anthropic pricing page (G-U5).
