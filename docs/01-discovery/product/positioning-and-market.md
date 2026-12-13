# BrandPilot AI: positioning and market

Owner: Product / Technical Architect seat. Status of this document: Discovery draft, not approved.
Market facts checked 2026-12-13 by web search. Third-party aggregator prices are marked as such. Confirm on each vendor's pricing page before any figure goes into a sales deck.

Legend: **Decided** = the blueprint or business has settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and closing step given.

---

## 1. The positioning tension, resolved

**Decided (blueprint 2, 4, 19):** human control by default; autonomy is earned per workspace, channel, content type and action; the product is a "governed marketing operations platform", not "an unrestricted collection of autonomous agents".

**Decided (business pitch, per brief):** the sales pitch describes an *autonomous* marketing department.

The two cannot both be the headline at launch. Here is why, from the platform and product facts:

- Autonomous publishing to Instagram and Facebook depends on Meta's Advanced Access, which needs App Review and Business Verification (see `architecture.md` and `roadmap-critique.md`). Until that is granted for the SaaS app, we cannot honestly promise unattended posting to customers' accounts.
- The blueprint's own pilot is approval-required for every post (blueprint 13). Controlled Autopilot has no evidence base until the pilot has run.
- A wrong autonomous reply or post is a brand and legal event. Trust is lost faster than it is earned.

**Proposed launch claim (use this wording externally):**

> BrandPilot drafts, plans and schedules your social posts for Instagram and Facebook from your brand's own rules. Nothing goes live until the person you chose approves it. You decide, rule by rule, where the system may act on its own later.

Supporting claims we can make at launch, each tied to a feature in the v1 scope:
- "Every post is checked against your brand rules and prohibited claims before it reaches the approver."
- "Every generation, approval and publish is in an audit trail you can export."
- "Usage is metered and shown to you; there is no unlimited AI."

**Claims to avoid until the evidence exists:**
- "Autonomous marketing department", "runs your marketing for you", "set and forget". (These describe Controlled Autopilot, which is not in v1.)
- "Automatic posting" or "automatic replies" for any platform whose permission is not yet approved and tested (blueprint 11 explicitly forbids this).
- Results promises ("3x engagement"). The pilot section (blueprint 13) says not to claim causality from short-term social metrics.

**Staged narrative (Proposed):**
1. Launch (v1): "AI-drafted, human-approved, auditable." Assisted Autopilot is the default and the only autonomous-looking mode (scheduling inside approved windows).
2. After pilot evidence (v1.1+): "Autopilot where you allow it." Controlled Autopilot for named content classes only (e.g., recurring educational posts with no price, claim or customer-name content), gated by an approval-rate threshold.
3. Later: "Your marketing team, with a rulebook." Only once inbox, analytics learning loops and agency workflows are proven.

Gap G-P1: Business must confirm the stage ladder above is acceptable to the founder's pitch. Owner: founder. Close by: next positioning review.

---

## 2. Target segments: SME or agency first

**Decided:** both segments are in scope; initial market India (blueprint 12, 21).

**Proposed: launch with single-brand SMEs as the first paying segment; agencies as the second segment, opened once v1 is proven.**

Reasons:
- The pilot (ZenStudios Interiors) is a single-brand SME. Its path (one workspace, one brand, one or two Meta accounts, approval by one owner) is the path the v1 policy engine and connector can support in 16 weeks. Agency workspaces, cross-client permissions and multi-client Meta business access are the riskiest parts of the build (blueprint week 14–15 is too late for them to be proven).
- Agencies need per-client Meta business access. Each client's Page or Instagram account must be connected to the agency's Business Manager and verified through the app; this multiplies the connector and support load before we have a support model.
- Agencies have the highest ARPU and are the best distribution channel (blueprint 15 Stage 3). Their value comes from multi-client approval and reporting, which is what Stage 2 of GTM should add.
- SMEs are price-sensitive and churn-prone. We accept that trade-off only with a self-serve first-value path (blueprint 18: "a pilot customer can complete the end-to-end workflow without engineering intervention").

Counter-argument we considered: agencies bring the highest revenue per design-partner conversation, and the blueprint's pricing pivot (Agency ₹14,999+) is the most differentiated tier. If design-partner interviews show agencies will pay before SMEs do, switch the order. Gap G-P2: five design-partner interviews (three SME, two agency) with willingness-to-pay questions. Owner: product. Close by: week 2.

Vertical templates (blueprint 15 Stage 2) that we should build first: residential interiors (pilot), local services (clinics, salons, coaching), and real estate. Retail and professional services follow.

---

## 3. Competitor map

India prices are in ₹ where a source gave them. Global prices are in USD. Aggregator figures are marked (agg.). No vendor's own India price page was fetched directly in this pass; treat every number as needing a live check (see the "Gap" column).

| Product | Positioning | Entry price (as found) | Mid tier (as found) | India / ₹ evidence | Notes for BrandPilot | Gap / to verify |
|---|---|---|---|---|---|---|
| Zoho Social | Scheduling and social suite inside the Zoho family; strong India presence | Standard ₹600/mo billed annually (agg.) | Professional ₹1,725/mo annual (agg.); Premium ₹2,595/mo annual (agg.) | Yes, ₹ figures found via aggregator; one source gives Standard ₹900 monthly. Source: https://www.socialpilot.co/insights/zoho-social-pricing (checked 2026-12-13, agg.) | Price anchor at the bottom. Strong bundling with Zoho CRM. Weak on brand-rule governance and AI drafting depth (not verified). | Confirm on zoho.com/social/pricing |
| SocialPilot | India-founded scheduling tool; agency-friendly | Standard ₹1,700/mo annual, ₹2,000 monthly (vendor pricing file, quoted by aggregator) | Premium ₹5,100/mo annual, ₹6,000 monthly (agg.) | Yes, INR pricing; 14-day trial. Sources: https://www.socialpilot.co/socialpilot-pricing.md; https://www.capterra.com/p/144332/SocialPilot/pricing/ (checked 2026-12-13) | Closest India competitor in scheduling and agency use. Shares the "Pilot" naming family, see section 6. | Gap: the USD tiers on Capterra/G2 ($30–$200) do not match the INR tiers; confirm which is current |
| Statusbrew | Agency-grade social management, inbox, approvals | Lite $69–89/mo (agg.); Standard $129–179/mo; Premium $229–299/mo | Premium includes approval workflows (per one source) | Prices in USD only in sources found. Sources: https://napoleoncat.com/blog/statusbrew-pricing/ ; https://www.capterra.com/p/155456/Statusbrew/pricing/ (checked 2026-12-13, agg.) | Benchmark for agency pricing and approval features. Per-seat and per-client elements. | Gap: ₹ conversion and India pricing; confirm approval-workflow tier |
| Predis.ai | AI-native content generation (creatives, video, posts) with scheduling | Core ~$19–32/mo (annual vs monthly) ≈ ₹1,700–2,800 | Rise ~$40–79/mo ≈ ₹3,500–7,000; Enterprise+ ~$212–249/mo | USD only. 1,300 credits on Core; images 15 credits each. Sources: https://www.capterra.com/p/231932/Predisai/pricing/ ; https://predis.ai/pricing/ (checked 2026-12-13) | The most direct AI-first competitor at our Starter price. Implied retail image cost ~$0.2–0.4 (≈ ₹20–33). Wins on generation speed and volume; not a governance product. | Gap: sources disagree on free trial and free tier |
| Hootsuite | Enterprise-grade suite; per-user pricing | Standard about $99/user/mo (10 accounts, per one source) | Other sources cite $149/user | USD; ₹ not found | Expensive per seat; the agency-seat argument against it is strong. Buffer's comparison page is vendor-authored. Source: https://buffer.com/resources/alternatives-to-hootsuite-free-how-buffer-and-hootsuite-compare/ (checked 2026-12-13) | Gap: conflicting list prices; verify on hootsuite.com |
| Buffer | Simple scheduling, low price per channel | Essentials $5–6 per channel/mo; free plan 3 channels | — | USD; ₹ not found. Source: same Buffer page (vendor-authored) | Price per channel makes 2–4 channel SMEs cheap. We cannot match a free tier with an LLM cost base. | Gap: confirm current channel pricing |
| Sprout Social | Enterprise analytics and inbox | Essentials about $79/user/mo (annual, one comparison source) | — | USD; ₹ not found | Enterprise benchmark only; not an SME competitor. | Gap: verify |
| Later | Visual planning and scheduling, creator-leaning | Starter about $18.75/mo billed yearly (one source) | — | USD; ₹ not found | Competes on visual calendar UX. | Gap: pricing page shows yearly only per one source; verify |
| Metricool | Analytics plus scheduling; brand-based pricing | Starter $25/mo for 5 brands; +$10 per X account | Free plan: 1 brand, 20 posts/mo | USD; ₹ not found. Source: https://metricool.com/compare-metricool/ (vendor-authored, checked 2026-12-13) | Brand-based pricing is a useful model reference for our Agency tier. | Gap: verify |
| Ocoya | AI-assisted copy and creatives for SMEs and agencies | Not researched in this pass | — | — | Expected direct competitor at SME price. | Gap G-P3: research pricing and features |
| Vista Social | Agency-oriented scheduling and reporting | Not researched in this pass | — | — | Expected agency competitor. | Gap G-P3 |
| AI-native "autonomous marketing" entrants | Startups claiming an autonomous marketing team | Not researched in this pass | — | — | The launch claim must be checked against them. | Gap G-P4: a dedicated scan of recent launches and their claims, with dates. Owner: product |

### What the map says

1. **The ₹ price band is crowded at the bottom.** Zoho's Standard (~₹600 annual, agg.) and SocialPilot's Standard (~₹1,700 annual) bracket our ₹1,499 Starter. Predis Core (~₹1,700 to ₹2,800) is the closest AI-first alternative at the same price.
2. **We are not competing on scheduling.** Every competitor schedules. Scheduling is a commodity feature and must be included, not sold.
3. **Governance is not a stated feature of the low-priced tools we found.** Zoho, SocialPilot and Predis advertise scheduling, generation and collaboration. We did not find evidence that any of them offers per-action autonomy policy, audit exports for an approval chain and brand-rule blocking. This is a finding from limited research, not a proof: Gap G-P5, a feature-by-feature check on each competitor's approval and brand-guideline features.

---

## 4. Where BrandPilot can win

**Proposed wedge (in order of defensibility):**

1. **Governed approval with an audit trail at SME prices.** Mid-market tools have approvals, but priced for enterprise (Statusbrew Premium ~₹20k+ per agency view). Our Professional tier (₹7,999) can carry multi-step approvals.
2. **Brand rules and prohibited-claims checks before publish.** This is the blueprint's core. It is a visible feature we can demo in five minutes.
3. **India-native billing and tax.** INR pricing, GST-compliant invoices, UPI-friendly billing (see `pricing-and-unit-economics.md`). Several competitors show INR but may not give GST invoices for Indian SMEs (Gap G-P6: verify invoice support of each competitor).
4. **Vertical templates for Indian service SMEs.** Interiors, clinics, coaching, salons. Competitors are generic.
5. **Agency per-client approvals (v1.1).** Brand-based pricing as in Metricool, with per-client approval queues.

**Where we should not try to win in v1:** cheapest scheduling (Buffer/Zoho), enterprise inbox and analytics (Sprout, Hootsuite), visual creative tooling depth (Predis, Canva-class tools), and global reach.

**Risks to the wedge:**
- SocialPilot and Zoho can add AI drafting quickly. Our defensibility is the governance layer plus vertical data, not generation.
- Predis can add approvals. Its generation speed and credit model are strong.
- Our own platform access (Meta) is the main constraint, and competitors who already have Advanced Access are years ahead on that. Gap G-P7: confirm each competitor's Meta access tier (not visible from public pages).

---

## 5. Pricing signals (summary; detail in `pricing-and-unit-economics.md`)

- Starter ₹1,499 sits between Zoho Standard (~₹600 annual) and SocialPilot Standard (~₹1,700 annual). It is credible only if it includes an approval workflow and AI drafting that Predis Core (~₹1,700+) does not.
- Growth ₹3,999 sits under SocialPilot Premium (~₹5,100 annual). Good position.
- Professional ₹7,999 is well under Statusbrew's mid tier. Could be priced higher, but the blueprint wants it as the approval tier, which we should not underprice.
- Agency ₹14,999+ is well under Statusbrew Premium (~₹20k+ if the ₹ conversion holds). Per-client pricing must be modelled; see the unit economics file.

---

## 6. Name and trademark check

### 6.1 "BrandPilot" and "AutoPilot"

**Decided:** the blueprint settles on "BrandPilot AI" (blueprint 21). The brief asks us to treat it as the product name and mark the conflict with "AutoPilot" as a Gap for business.

| Name | Finding (checked 2026-12-13) | Status |
|---|---|---|
| BrandPilot | Web search found no Indian trademark record for "BrandPilot" or "Brand Pilot" in any class. The search was not a registry search. Source (general guides only): https://www.intepat.com/blog/trademark-class-35-india (checked 2026-12-13). | **Gap G-N1.** Owner: BlueMount's trademark counsel. Close by: a formal search on the IP India public trademark database for "BrandPilot" and "Brand Pilot" across Classes 9, 35 and 42, plus a common-law search (app stores, Google, Instagram). |
| AutoPilot | Web search found one weak, unnamed source describing a Class 42 dispute involving a large AI firm and a local firm; it could not be tied to the mark "AutoPilot". Source: https://www.aicerts.ai/news/?p=21773 (checked 2026-12-13, low reliability). "Autopilot" is a generic English word used across many software and vehicle marks; registrability is weak. | **Gap G-N2.** Owner: counsel. Recommendation below. |
| SocialPilot (existing product) | An India-founded social scheduling tool in the same category. Shares "Pilot" and the marketing-software class. | **Gap G-N3** (confusion risk). Confirm class coverage with counsel. Not a registry check. |
| "AdPilot" (BlueMount's own product family, per BlueMount memory notes) | A BlueMount product name using the same "Pilot" suffix. | **Decided internal fact** to consider: the family already has two "Pilot" names. Adding a third makes the family harder to protect. |

### 6.2 Domains and handles

**Gap G-N4.** This pass had no WHOIS or domain lookup tool. Owner: BlueMount. Check, for "brandpilot" and "autopilot": .com, .ai, .in, .co.in; Instagram, Facebook and LinkedIn handles; app store names. Record the results in this file.

### 6.3 Recommendation (Proposed)

1. **Keep "BrandPilot AI" as the working name, but do not commit to public branding or paid marketing until G-N1 and G-N4 are closed.** BrandPilot is more distinctive than AutoPilot.
2. **Retire "AutoPilot" as a product name.** It is generic, shares the "Pilot" family with SocialPilot and AdPilot, and collides with our own mode vocabulary ("Controlled Autopilot" is an autonomy mode in blueprint 4). Using it as a product name would make the autonomy feature and the brand hard to tell apart in sales.
3. **Use "autopilot" only as a mode term** inside the product, and rename it in the UI if counsel flags it.
4. If G-N1 finds an existing BrandPilot mark in Classes 9, 35 or 42, shortlist alternatives now (before the logo, domain and app-store listing exist), and test each with the same search.

Decision owner: business (founder). Decision needed by: before the first external design-partner communication.

---

## 7. Items for business decision

| # | Decision | Recommendation | Status |
|---|---|---|---|
| D-P1 | Launch claim (section 1) | Use the "approved by you, auditable" wording; no "autonomous department" claim until pilot evidence | Proposed |
| D-P2 | First segment (section 2) | SME first, agency second | Proposed; Gap G-P2 interviews |
| D-P3 | Product name | Keep BrandPilot AI pending G-N1, G-N4; retire AutoPilot | Gap G-N1, G-N2, G-N4 |
| D-P4 | Competitor scan depth | Complete G-P3 and G-P4 before pricing lock | Gap |

## 8. Sources (checked 2026-12-13)

- Zoho Social pricing (agg.): https://www.socialpilot.co/insights/zoho-social-pricing
- SocialPilot pricing file: https://www.socialpilot.co/socialpilot-pricing.md
- SocialPilot on Capterra: https://www.capterra.com/p/144332/SocialPilot/pricing/
- Statusbrew (agg.): https://napoleoncat.com/blog/statusbrew-pricing/ ; https://www.capterra.com/p/155456/Statusbrew/pricing/
- Predis.ai: https://predis.ai/pricing/ ; https://www.capterra.com/p/231932/Predisai/pricing/
- Buffer comparison (vendor-authored): https://buffer.com/resources/alternatives-to-hootsuite-free-how-buffer-and-hootsuite-compare/
- Metricool comparison (vendor-authored): https://metricool.com/compare-metricool/
- Trademark class guide (general): https://www.intepat.com/blog/trademark-class-35-india
- AI trademark dispute article (low reliability): https://www.aicerts.ai/news/?p=21773
