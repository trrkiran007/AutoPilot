# Cross-functional review of the discovery report

**Date:** 2026-12-13 · **Reviewed:** `DISCOVERY-REPORT.md` and the 35 seat documents behind it
**Reviewers:** Product/Architect, Backend/AI ×2, Frontend ×2, UI/UX, QA, DevOps, reviewing from
both the business and the technology side.

The seats worked in parallel, so some of their conclusions disagreed. This review records each
disagreement, what settled it, and where the seat documents still need to change. **When a seat
document and this review disagree, this review wins** until the seat document is updated.

---

## 1. Conflicts found and how they were resolved

| # | Conflict | Seats | Resolution | Status |
|---|---|---|---|---|
| X-01 | **Is the team big enough?** Product said the blueprint team "is adequate for the cut MVP". Frontend said even its "pilot-minimum" needs 282 days against 128. | Product vs Frontend | Neither was measuring the same thing. Frontend's pilot-minimum was cut from the *full blueprint*, not from Product's narrower v1 line. Recalculating Frontend's 96-story backlog against the v1 line (dropping agency, billing automation, reports, notifications, external approvers for agencies and the autonomy matrix, and shrinking creative screens) gives **about 264 days, 2.1× capacity**. Even if the estimate is 30% high, it's about 185 days. **Product's claim does not hold for the frontend.** | Resolved → report §9, decision B-04 |
| X-02 | **Hosting cost per tenant.** Product assumed ₹100–400 at the margin. DevOps estimated about ₹1,200 per tenant (fully loaded) at 500 tenants. | Product vs DevOps | Both numbers are internally sound but measure different things: marginal vs fully loaded. However, DevOps's 500-tenant topology (a large RDS instance, a read replica, heavy observability) is sized for more load than 500 small SME tenants generate. Observability log volume is its own biggest unknown. **Target: at most ₹400 per tenant fully loaded at 500 tenants**, set as an engineering budget, with a log-sampling policy before launch. Re-run the estimate in the AWS Pricing Calculator. | Resolved (target set). The estimate itself remains a Gap. |
| X-03 | **Haiku 5.5 price.** The reviewer doubted the AI seat's $0.10/$0.50 because it is about 10× cheaper than Haiku 4.5. | AI vs review | Checked again on the Anthropic pricing page (2026-12-13): **confirmed**. The AI seat missed one detail: prompts over 100k tokens cost $0.50/$2.50. Our prompts are short, so the cost model holds. | Resolved; AI cost model stands |
| X-04 | **Agency tenancy.** Integrations recommends a separate tenant per client. The blueprint and Frontend's stories (P-29, P-30) assume client workspaces inside the agency's tenant. | Integrations vs Frontend/blueprint | Agencies are in v1.1, so v1 needs no decision: design-partner agencies get one tenant per client. **An ADR is required before v1.1** to weigh isolation against agency convenience (cross-client views, billing roll-up). | Deferred → ADR-009 |
| X-05 | **Social inbox in v1.** Frontend scoped it "v1, conditional" (14 days). Product and Integrations defer it. | Frontend vs Product | **Defer to v2.** Comment and DM permissions need their own Meta review, and the pilot does not need an inbox. The policy rules for replies stay in the schema. | Resolved |
| X-06 | **Trend intelligence.** AI proposes a curated calendar in v1. Product says defer to v2 and use manual notes. | AI vs Product | **v1 = a curated India and Hyderabad festival and event calendar** feeding the Strategy role. It is cheap and legal. Market it as "calendar suggestions", **not** "trend monitoring". | Resolved |
| X-07 | **The word "Autopilot".** UX recommends removing it from customer screens. Business's working name is "AutoPilot". | UX vs business brief | Product independently recommends retiring "AutoPilot". The team proposes **BrandPilot AI** (if cleared), with the modes "Draft only / Approve each post / Auto within rules". **Business decides (B-02).** | Escalated to business |
| X-08 | **Pause and audit timing.** The blueprint puts them at weeks 14–16 (with hardening). UX, QA and Frontend want them with the first publishing feature. | All vs blueprint | **Adopted.** Pause, audit trail and a minimal approval gate ship in phase 3 (weeks 5–8), before the Meta connector. A product that publishes can't exist without them. | Resolved |
| X-09 | **When the pilot starts.** The blueprint has "pilot readiness" in week 16. QA notes that a 30-day pilot then falls outside the plan. | QA vs blueprint | **The pilot slice is built first and the pilot starts before the connector is finished**: weeks 10–11 at full staffing, about weeks 12–14 with the recommended team (see X-21). | Resolved |
| X-10 | **The first milestone.** Blueprint §20 shows an AI brand profile in week 2. §10 shows it in weeks 3–4. | Frontend found the inconsistency | Use the revised plan: brand profile in **weeks 3–5**. The week-2 milestone is a running multi-tenant shell with auth and a brand record. | Resolved |
| X-11 | **Workflow engine.** Product proposed Celery plus a Postgres state machine. DevOps proposed an outbox plus a worker queue. | Product vs DevOps | These are compatible: one design described two ways. ADR-002 will specify it. No Temporal in v1. | Resolved |
| X-12 | **Object storage.** The blueprint chose Cloudflare R2. DevOps warns R2 cannot guarantee an India location. | DevOps vs blueprint | Personal data and customer uploads go in S3 in Mumbai. R2 is allowed only for regenerable public assets. | Resolved |
| X-13 | **Number of agents.** The blueprint has 10. AI proposes 6 roles. | AI vs blueprint | **6 roles adopted** for v1. Engagement and Analytics follow their features into v1.x and v2. | Resolved |
| X-15 | **Agency tenancy is described three ways**: in the data model, in architecture §6.2 and in frontend §2. DECISIONS D-008 reads as if the mechanism were settled. | Found while writing ADRs | D-008 settles the *offering* ("agency client workspaces"). It does not settle the *mechanism*. ADR-0009 (Deferred) owns that. Until it's decided, all three seat descriptions count as options, not designs. | Resolved |
| X-16 | **The connector doc includes inbox and reply methods. Architecture leaves them out of v1.** | Integrations vs Architect | Follow ADR-0005: the v1 adapter interface has publish, status, metrics and token methods only. Inbox methods are reserved for v2. | Resolved |
| X-17 | **Model routing differs** between architecture §5.2 and the AI cost model. | Architect vs AI | **ADR-0004 is authoritative**: Haiku for checks and classification, Sonnet for drafting, Opus only for brand synthesis at onboarding. Model IDs: `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`. | Resolved |
| X-18 | **The policy doc describes a v1 workflow for unlocking Controlled Autopilot.** The report puts that mode in v1.1. | AI vs report | **The report wins.** v1 ships the policy engine with the modes stored as data, but "Auto within rules" is switched off and can't be unlocked. The unlock workflow and its thresholds ship in v1.1. | Resolved |
| X-19 | **Exchange rate.** The pricing doc uses ₹88 to the dollar and the AI cost model uses ₹93. | Product vs AI | Use **₹93** (the more conservative rate) for all cost planning. At ₹88, AI costs come out about 5% lower, so the margins in the report are a slight under-estimate. That direction is safe. | Resolved |
| X-20 | **The report stated App Runner's closure as fact.** The infrastructure plan marks it unverified. | Report vs DevOps | The report now says "reported closed, verify". This changes nothing, because ECS Fargate is the recommendation either way. | Resolved |
| X-14 | **Backend effort was never sized.** No seat sized the backend. | Gap found in review | Sized in `03-build-pack/BACKLOG.md`: **256 days**. See X-21. The engineering lead confirms it in week 1 (G-R1). | Sized (first pass) |
| X-21 | **The capacity assumption fails for the whole team, not just frontend.** The backlog sizes Governed v1 at 680 days (≈ 10.6 FTE for 16 weeks). Backend/AI/integrations need 256 days against 128. Frontend needs 272 against 128, or 216 even with the B-04 addition first proposed. | Backlog vs report §1 and §9 | The report's first verdict ("feasible in ~16 weeks with one extra frontend engineer") was **wrong**, and it has been withdrawn. The report now offers three options (§9). Recommended is **B: about 10 FTE, Governed v1 at about week 22–24, the pilot at about week 12–14 on the publish kit**, with the pilot slice built first. **Lesson for this team:** we gave a schedule verdict before the backend was sized, and that should not happen again. | Resolved → report §1, §9, B-04 |
| X-22 | **Gate G4 was missing** from report §5. | Backlog vs report | G4 (pilot readiness) is defined in `DEFINITION-OF-DONE.md`. | Resolved |
| X-23 | **Audit export.** Gate G2 needs it by week 8, but the frontend plan deferred it. | Backlog vs Frontend | Pulled forward into phase 3. Audit export is part of the governed claim. | Resolved |
| X-24 | **Pause latency.** QA acceptance says 5 seconds; the policy design says 60. | QA vs AI | **5 seconds.** A pause that takes a minute isn't an emergency control. | Resolved |
| X-25 | **Live updates.** Report §8 proposed server-sent events, but the API contracts leave them out of v1. | Report vs Integrations | **Polling in v1.** Server-sent events wait until after the pilot (one of the backlog's cuts). | Resolved |

---

## 2. Business review

| Question | Verdict |
|---|---|
| Does the plan deliver the brief, "an autonomous marketing operations system"? | **Partly at v1, fully by design.** v1 delivers the operations system (plan, draft, approve, publish, audit). Autonomy comes in stages and has to be earned. That is the honest version of the brief, and it is also how buyers come to trust it. |
| Is there a market? | Probably, but **unproven**. The incumbents are cheap. The way in is governance plus Indian verticals. Paid design partners (gate B4) are the real test, and the internal pilot is not. |
| Is the business model viable? | **Conditionally.** It needs hard caps, a blended revenue per tenant of about Growth level, and about 95–160 tenants to break even. Starter at ₹1,499 is an entry tier, not a profit tier. |
| What is the largest business risk? | Meta access. Second is weak willingness to pay against Zoho, SocialPilot and Predis. |
| What does business need to spend before week 0? | Nothing beyond staff time. Counsel, CA, penetration-test, and India-region cloud costs must be estimated by week 2 (B-08). |

## 3. Technology review

| Question | Verdict |
|---|---|
| Is the architecture sound for the team size? | **Yes, after simplifying.** Monolith, Postgres, no Temporal, AWS Mumbai, and one connector. |
| What is the riskiest engineering area? | Publishing correctness: no duplicate posts, reconciliation, and expired tokens. QA's kill-point matrix (K1–K6) covers it and must pass gate G3. |
| What is the biggest open technical decision? | The backend language (B-12). Decide in week 1, from the team's actual skills. |
| Is quality under control? | It is specified. The acceptance criteria are now testable (22 scenarios), and the AI gates and isolation suite are designed. Thresholds are placeholders until the week-4 baseline. |
| Is security and compliance under control? | It is designed but **not legally confirmed**. Counsel must review DPDP roles, CERT-In and platform deletion terms before customer data comes in. |

## 4. Sign-off

| Seat | Sign-off | Condition |
|---|---|---|
| Product / Architect | ✅ Conditional | B-01, B-02, B-03 |
| Backend / AI #1 | ✅ Conditional | The ZenStudios golden set uses real client material (B-10) |
| Backend / AI #2 (Integrations) | ✅ Conditional | Meta applications start in week 0 (B-03) |
| Frontend ×2 | ⚠️ Conditional | B-04 option B or A is approved. |
| Backend / AI ×2 (capacity) | ⚠️ Conditional | B-04 option B or A is approved, and the top 30 stories are re-sized in week 1 |
| UI/UX | ✅ Conditional | Interviews are funded (B-09) |
| QA | ✅ Conditional | A QA contractor in weeks 9–16 or a second QA at v1.1 |
| DevOps | ✅ Conditional | 1 FTE from week 1 (B-05) |

**Team verdict: Conditional GO for Governed v1 with option B: about 10 FTE, about 22–24 weeks,
and the pilot at about week 12–14.** It is **not** a GO for the full blueprint, and **not** a GO
for 16 weeks with the planned team.

## 5. Seat documents to update after this review

- `product/roadmap-critique.md` §8: "team adequate" is corrected by X-01.
- `devops/cost-model.md` §4: re-estimate against the ₹400 target (X-02).
- `frontend/fe-work-breakdown.md` §3: add the Governed-v1 scenario of about 264 days (X-01).
- `ai/ai-cost-model.md` A2: add Haiku's price tier for prompts over 100k tokens (X-03).
