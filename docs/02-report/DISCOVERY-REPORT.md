# BrandPilot AI ("AutoPilot") — Discovery Report

**Date:** 2026-12-13 · **Status:** Discovery complete; awaiting a business Go/No-go
**Inputs:** the business brief (an autonomous social media operations platform) and
`docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf` ("the blueprint")
**Team:** Architect (1), Backend/AI (2), Frontend (2), UI/UX (1), QA (1), DevOps (0.5–1)
**Evidence:** 35 seat documents in `docs/01-discovery/`. Platform and pricing facts were checked
on 2026-12-13. The cross-functional review is in `CROSS-FUNCTIONAL-REVIEW.md`.

Every item is marked **Decided** (settled by business or the blueprint), **Proposed** (the team's
recommendation) or **Gap** (unknown, with an owner).

---

## 1. Recommendation

**Conditional GO, but on a narrower first release than the blueprint describes. Start the
external work this week.**

- **The full blueprint does not fit 16 weeks.** It covers 10 modules, an inbox, agency features,
  billing and four channels. The team's estimate is **24–30 weeks** with the planned 7.5–8 people.
  It is a judgement, not yet built up from a costed list of tasks.
- **A "Governed v1" is feasible in about 16 weeks** if the team adds front-end capacity (§9).
  Governed v1 means:
  - one brand per customer
  - Instagram and Facebook only
  - AI drafts, human approval
  - publishing protected against duplicate posts
  - an emergency pause and an audit trail from day one
  - hard caps on AI usage

  The ZenStudios Interiors pilot then starts in **week 10–11**, not week 16.
- **The schedule depends on Meta more than on engineering.** Customers connecting their own
  accounts need Meta **Advanced Access**, which needs both App Review and Business Verification.
  Our working estimate is weeks 9–13, if we apply in week 0. The pilot does not have to wait for
  it (§6).
- **The economics work only with hard caps.** AI and image costs are healthy when capped
  (26–35% of list price) and dangerous when not (Agency reaches about 63%). Gross margin ranges
  from 20% to 68% depending on image volume. Break-even on fixed costs is roughly **95–160
  tenants**.

**Go conditions (Proposed):** business accepts the Governed v1 scope (§4), resolves the name
question (§2), funds one extra front-end engineer or contractor plus a full-time DevOps owner
(§9), and approves the week-0 actions (§11).

---

## 2. What we sell, and what we can honestly claim

The brief sells "an autonomous marketing department". The blueprint sells "a governed platform
where autonomy is earned". **Both can be true, in sequence:** autonomy is where the product is
going, not what it does on day one.

| Pitch claim | Governed v1 (week 16) | v1.1 (about week 26) | v2 |
|---|---|---|---|
| Creates content | ✅ Plans, drafts and variants for IG/FB, with brand checks | + LinkedIn or YouTube | + video, Indic languages |
| Publishes posts | ✅ After human approval. Via API once Meta grants access; until then, a manual "publish kit" | ✅ Auto-publish for narrow content classes, once earned | More channels |
| Monitors trends | ⚠️ A curated India/Hyderabad festival and event calendar only | + one or two licensed feeds | Trend intelligence from permitted sources |
| Manages audience interactions | ❌ Not in v1: needs separate Meta permissions | — | Inbox with reply drafts and escalation |
| Minimal human intervention | ⚠️ Fewer hours per post, but a person approves every post | Earned autonomy (§7) | Wider autonomy |

- **Launch claim (Proposed):** *"AI plans and drafts your social media, you approve, and every
  step is recorded."* Use "autonomous" only after the pilot proves it. See
  `product/positioning-and-market.md`.
- **Name (Gap: business and counsel).**
  - The brief says "AutoPilot" and the blueprint says "BrandPilot AI". Product and UX each
    independently recommend dropping "AutoPilot":
    - it conflicts with the advice not to promise autonomy at launch
    - UX recommends against "Autopilot" as a label in the product's screens
  - Neither name has been cleared through a trademark registry or domain check.
  - **This must be decided before the Meta and LinkedIn business verifications are filed.** A
    later name change restarts them.
- **Competition:**
  - Zoho Social, SocialPilot and Statusbrew are low-cost India incumbents.
  - Predis.ai is the closest AI-native competitor (about ₹1,700 or more per month at entry).
  - Hootsuite, Buffer, Sprout and Later are global.
  - **Where we can win:** approvals with a full audit trail, a brand profile the AI must follow,
    and reliable publishing for Indian SMEs and agencies. "AI captions" alone does not
    differentiate.

---

## 3. Who we build for first

- **Proposed: SMEs first, agencies in v1.1.** Agency client boundaries are the riskiest permission
  model, so they come after the single-brand path is proven. Design partners who are agencies use
  one tenant per client in v1.
- **Personas** (`ux/personas-and-jobs.md`):
  - SME owner, for example a Hyderabad interiors studio
  - SME in-house marketer
  - agency account manager
  - agency owner
  - client approver, who usually **has no account and approves on a phone**
- **Evidence gap:** ZenStudios Interiors is BlueMount's own business, so the pilot is not
  independent. **At least 6 external SMEs and 3 agencies must be interviewed** before the go
  decision at week 18 (`ux/ux-research-plan.md`).

---

## 4. Governed v1: the MVP scope line (Proposed)

**Line test:** if the ZenStudios 30-day pilot does not need a feature to meet its success
measures (blueprint §13), the feature is out of v1.

**In v1:**
- Registration, one organisation and one workspace. Invitations with fixed roles: owner,
  approver, creator.
- A structured, versioned brand profile the user can edit. It is built from user-supplied URLs
  and typed input. No crawling of social profiles.
- A model gateway with prompt versions, a usage ledger, and refusal when the budget runs out.
- Campaign brief, content pillars, a 30-day calendar, and drafts with variants for Instagram and
  Facebook.
- Images from user uploads plus one image-generation provider. No video.
- **Asset provenance:** every image is tagged real photo, render or AI-generated. For interiors,
  an AI render must never be presented as a finished project.
- Approvals: submit, approve, reject, request changes, and an audit trail. One approver or two
  steps.
- **Policy v1:**
  - approval required by default
  - quotas
  - emergency pause at every level
  - rule-based brand and claims checks
- Meta connector: connect, record what each account can do, publish with duplicate protection and
  reconciliation, show retries. A manual **publish kit** when the API cannot be used.
- Basic reports on published posts. Insight metrics only where Meta has granted them.
- Entitlements on channels, seats, AI credits and images are enforced. **Manual GST invoices.**
- A tenant-isolation test suite, a secrets vault, logs without personal data, and backups with a
  restore drill.

**Out of v1:**

| Moved to v1.1 (about weeks 17–26) | Moved to v2 |
|---|---|
| Controlled Autopilot | Social inbox and replies |
| Agency workspaces | Trend feeds |
| Self-serve billing with UPI AutoPay | Analytics learning loops |
| LinkedIn or YouTube | White-label |
|  | WhatsApp |
|  | Video |
|  | Multi-language generation |

Sources: `product/roadmap-critique.md` §4–6 and `ai/agent-workforce.md`.

---

## 5. Revised plan and gates (Proposed)

| Phase | Weeks | Exit gate |
|---|---|---|
| 0. External start | 0–2 | Meta app created and verification submitted. Name decided. Privacy, terms and data-deletion URLs live. 3 design-partner letters of intent. |
| 1. Foundation | 1–3 | **G1:** RLS forced on every tenant table. Cross-tenant tests pass. Every merge deploys to staging. |
| 2. Brand and AI core | 3–5 | ZenStudios brand profile approved by the client. The gateway records the cost of every call. |
| 3. Plan, drafts, **approvals, pause, audit** | 5–8 | **G2:** a 30-day plan drafted and approved in the product. Pause stops dispatch. Audit trail can be exported. |
| 4. Meta connector and publishing | 7–10 | **G3:** 200 sandbox publishes with zero duplicates, including forced timeouts. The publish kit works end to end. |
| 5. Pilot go-live | 10–14 | Pilot running on Standard Access through app roles (Option A, if Meta allows it) or the publish kit (Option B). |
| 6. Metering and commercial basics | 11–14 | Caps enforced. No AI path without a cap. A CA has reviewed the GST invoice template. |
| 7. Hardening | 14–16 | **G5:** external penetration test with no open high-severity issues. Restore drill passed. Load test on a realistic mix of work. |

**Changes from the blueprint:**
- Approvals, pause and audit move to before publishing. UX, QA, Frontend and Product all called
  for this.
- Metering moves earlier, because AI spending starts in week 3.
- Load "soak" tests run in weeks 9 and 13, not only in week 16.
- The pilot fits inside the 16 weeks.

**Business gates (Proposed):**

| Gate | Week | Go when |
|---|---|---|
| B1 | 14 | At least 90% of planned posts go out, and fewer than 2% of jobs fail |
| B2 | 16 | Enquiries are tracked to their source |
| B3 | 18 | Gross margin is at least 55% and LLM cost per approved post is ₹4–8 |
| B4 | 18 | At least 3 paid design-partner agreements |
| B5 | 18 | Meta Advanced Access status is known |
| B6 | 20 | Public launch |

**Stop at any time if:**
- any data crosses between tenants
- any duplicate or wrong-account post goes out
- Meta rejects the core use case
- blended margin stays below 35% for two periods in a row

Details are in `product/roadmap-critique.md` §7 and `qa/qa-plan-by-phase.md`.

---

## 6. Platforms: what the APIs actually allow (checked 2026-12-13)

Sources: `integrations/platform-capability-matrix.md` and `integrations/app-review-critical-path.md`.

| Platform | v1? | Main constraint |
|---|---|---|
| Instagram (Business/Creator) and Facebook Pages | **v1: publish only** | Serving customers' own accounts needs Advanced Access, which needs App Review and Business Verification. Comments and DMs need separate permissions and reviews. The daily publish limit is reported as both 100 and 50, so read it at runtime. |
| LinkedIn organisation pages | v1.1 | The development tier is capped at 500 calls a day and cannot serve customers. The Standard tier needs a verified organisation and domain. Posting uses the Posts API. |
| YouTube | v1.1 (maybe) | Default quota is 10,000 units a day. A CASA security assessment may apply. Decide by week 2. |
| Google Business Profile | v1.1 candidate | Cheap. Access is granted per project. |
| WhatsApp Business | Separate product | A messaging product with approved templates and opt-in. Not a channel to post to. |
| X | Not planned | Pay per use, too expensive at SME volumes. |
| TikTok | ❌ | Banned in India. |
| Pinterest, Threads | Later | Pinterest's trial access only shows to the creator. Threads' reply scope is unclear. |

**Critical path (from week 0):**
- Meta business verification: 2–6 weeks
- App Review for publishing: weeks 8–12, likely two rounds
- Advanced Access: weeks 9–13
- LinkedIn Standard tier: weeks 7–11
- YouTube OAuth verification: weeks 6–10

**The pilot does not wait for Meta:**
- **Option A:** ZenStudios admins get roles on our Meta app and connect under Standard Access.
  Whether this is allowed is a Gap (G-R3).
- **Option B:** BrandPilot prepares the final post and a person publishes it natively, using the
  publish kit. We always build this.

**Guarantees:**
- A capability is never promised in the product until the platform has granted it and we have
  tested it (blueprint §11).
- Publishing checks what is already live before it retries, because Meta's publish call is
  probably not idempotent.

---

## 7. AI design

Sources: `ai/agent-workforce.md`, `ai/policy-engine.md`, `ai/quality-and-evals.md` and `ai/ai-cost-model.md`.

**Six roles in v1, not ten:**

| Role | What it is |
|---|---|
| Brand | AI |
| Research + Trend | Merged into one AI role. Calendar-based in v1. |
| Strategy | AI |
| Content | AI |
| Quality | AI |
| Creative | A tool, not an agent |
| Publishing | Plain code, no AI |

Engagement and Analytics move to v1.x. Most "agents" are ordinary code with one AI call inside.
The orchestrator owns workflow state, and the policy engine owns permission to act (blueprint §8,
Decided).

**Autonomy ladder (Proposed), in customer-facing words:**

| Mode | What happens | When |
|---|---|---|
| Draft only | AI drafts, a person publishes | Default until the first approved post |
| Approve each post | AI schedules, each post needs approval | Default after onboarding |
| Auto within rules | AI posts without approval inside the rules | v1.1, unlocked per content class |

- **Allowed to post without approval first:** evergreen educational posts and template greetings.
- **Never posts without approval:** testimonials, offers, prices, claims, names, refunds,
  complaints.
- **Unlock threshold:** at least 40 approved items over 30 days, with fewer than 5% changed by a
  person.
- **Trust design:** UX proposes a shadow mode ("here is what I would have done"), a 30-minute
  hold on posts made under a rule, and a track-record card.

**Quality gates:**
- Zero-tolerance "H-gates" block a release: fabricated claims, prompt injection, PII leaks, and
  posting during a pause.
- Regression "R-gates" are measured against a baseline taken in week 4.
- A red-team suite covers **indirect prompt injection** from brand websites and PDFs, plus SSRF
  when ingesting a website. Neither is in the blueprint's risk list.

**Models (Decided as source, checked 2026-12-13):**

| Model | Price per million tokens (in / out) | Used for |
|---|---|---|
| Haiku 5.5 | $0.10 / $0.50 (prompts up to 100k tokens; 5× above that) | Checks and classification |
| Sonnet 5.5 | $2 / $10 | Drafting |
| Opus 5.5 | $4 / $20 | Rare synthesis tasks |

All calls go through a model gateway with fallback, prompt caching, and batching for work that
isn't real time.

**Unit costs at ₹93 to the dollar:**

| Action | Cost |
|---|---|
| Onboarding | ≈ ₹38 |
| 30-day plan | ≈ ₹26 |
| Draft with 3 variants | ≈ ₹2.5 |
| Quality check | ≈ ₹0.4 |
| Image | ₹6–9 |

**Trends:** Google Trends' official API is in alpha and you have to apply for access. `pytrends`
counts as scraping and is prohibited. **v1 is a curated India calendar.**

---

## 8. Architecture (Proposed unless marked)

Sources: `product/architecture.md`, `devops/*` and `frontend/frontend-architecture.md`.

| Area | Recommendation | Status |
|---|---|---|
| Shape | A modular monolith plus async workers | Decided (blueprint) |
| Backend language | FastAPI, **but only if the backend engineers can ship Python**: a skills check in week 1. Otherwise use NestJS and reuse what BlueMount has (Chintu, GetIt, mate). | Gap (Q-007), decide week 1 |
| Workflow engine | **No Temporal in v1.** A PostgreSQL state machine with an outbox, plus Celery workers. Revisit when the agreed triggers are hit. This avoids about ₹0.45–1 lakh a month and a lot of operations work. | Proposed (closes Q-006) |
| Data | PostgreSQL with pgvector. RLS forced on every tenant table. Retrieval (RAG) stays minimal until content needs it. | Proposed |
| Hosting | AWS Mumbai (ap-south-1): ECS Fargate, RDS, ElastiCache, S3. Hyderabad (ap-south-2) for disaster recovery only. App Runner is closed to new customers, Render and Railway have no India region, and Cloud Run Mumbai is the alternative. | Proposed |
| Object storage | S3 in India for anything personal. Cloudflare R2 (blueprint) only for regenerable, non-personal assets, because R2 can't guarantee an India location. | Proposed |
| Frontend | React, TypeScript, Tailwind and shadcn (Decided). TanStack Query. Server-sent events with polling fallback. Cookie sessions. Workspace in the URL, with the cache reset on every switch. Responsive web for v1, with **approvals designed for the phone first**. WCAG 2.2 AA. | Proposed |
| Approvals without an account | An expiring, audited link that needs no login | Proposed (v1 for SMEs) |
| Agency tenancy | One tenant per client in v1. An ADR in v1.1 decides between a tenant per client and workspaces inside the agency's tenant. | Gap (ADR) |
| Observability | OpenTelemetry into Grafana Cloud, plus Sentry. PII is removed before export. | Proposed |
| Data model | The blueprint's §6 entities plus `consent_records`, webhook dedupe, reconciliation and `assisted_tasks` | Proposed (`integrations/data-model.md`) |

---

## 9. Team and capacity

| Seat | Blueprint | Finding | Recommendation |
|---|---|---|---|
| Frontend | 2 FTE | Two engineers give about 128 working days in 16 weeks. Governed v1 needs **about 264 days**: the review recalculated it from the Frontend backlog against the v1 scope line. Even if the estimate is 30% high, that's about 185 days. | **Add one front-end engineer from week 3, plus a contractor for weeks 5–12.** Otherwise the pilot slips to about week 20. |
| Backend/AI | 2 FTE | **Not yet sized from a costed backlog** (Gap G-R1) | The engineering lead sizes it in week 1. The build pack includes a first-pass sized backend backlog. |
| DevOps | 0.5–1 FTE | CI/CD, three environments, secrets, backups and on-call all need an owner from week 1 | **1 FTE from week 1** |
| QA | 1 FTE | Thin for this team size, given AI evaluation work | A second QA engineer at v1.1, or a QA contractor for weeks 9–16 |
| Additional for v1.1 | — | Connectors and billing | One more backend engineer from about week 12 if v1.1 must land by week 26 |

---

## 10. Economics, billing and compliance

Sources: `product/pricing-and-unit-economics.md`, `ai/ai-cost-model.md`, `devops/cost-model.md` and `devops/security-and-compliance.md`.

**Pricing hypotheses (blueprint §12), per month:**

| Plan | Price |
|---|---|
| Starter | ₹1,499 |
| Growth | ₹3,999 |
| Professional | ₹7,999 |
| Agency | ₹14,999+ |

- **Starter** goes head to head with Predis.ai's entry plan.
- **Professional** may be under-priced; test ₹9,999.
- **Proposed test:** annual plans with two months free.
- **GST inclusive or exclusive** is a Gap for the CA to answer.

**Cost of serving a tenant:**
- AI: 26–35% of list price when capped.
- Infrastructure: ₹100–400 per tenant at the margin. Fully-loaded hosting is ₹26–30k a month for
  the pilot and about ₹1.3 lakh at 50 tenants. The 500-tenant estimate (about ₹1,200 per tenant)
  was flagged as over-sized in review; the target is at most ₹400.
- Gross margin: 20–68%.
- Break-even: about 95–160 tenants.

**Indian payment rails:**
- Recurring UPI debits above ₹15,000 need the customer to authenticate each time.
- An existing UPI mandate can't be changed, so a plan change needs a new one.
- The Agency price sits just under the limit, so **v1 uses manual GST invoices** and v1.1 adds a
  payment gateway (ADR).

**Compliance. Counsel must confirm all of it before the pilot takes in any customer data:**
- **DPDP Act 2023:** consent, purpose limitation, breach notice and the rights of data
  principals. The Rules' transition ends about May 2027. It is not a data-localisation mandate,
  but we keep primary data in India anyway.
- **CERT-In:** incidents reported within 6 hours, and logs kept for 180 days.
- **ASCI** advertising standards on claims, and India's **AI-content labelling** draft rules
  (status unknown).
- **Platform data-deletion terms** for Meta, Google and LinkedIn.
- External **penetration test** and legal drafting: neither is costed yet (G-R5).

---

## 11. Decisions business must make

| # | Decision | Team proposal | Needed by |
|---|---|---|---|
| B-01 | Go/No-go on **Governed v1** instead of the full blueprint in 16 weeks | Go | Week 0 |
| B-02 | Product name (AutoPilot or BrandPilot AI). Commission a trademark and domain search. | BrandPilot AI if cleared. Drop "AutoPilot". | **Before Meta verification is filed** |
| B-03 | Start Meta Business Verification, the Meta app, LinkedIn and Google Cloud apps, and the privacy, terms and deletion pages **now** | Yes, this week | Week 0 |
| B-04 | Extra front-end capacity: one engineer plus a contractor | Approve | Week 0 |
| B-05 | DevOps at 1 FTE from week 1 | Approve | Week 0 |
| B-06 | Launch claim wording and the customer-facing autonomy labels | §2 and §7 | Week 2 |
| B-07 | SME first, agencies in v1.1 | Approve, subject to interviews | Week 2 |
| B-08 | Budget for counsel (DPDP, terms, trademark), a CA (GST) and a penetration test | Approve and cost it | Week 2 |
| B-09 | Run 6 SME and 3 agency design-partner interviews, with an incentive budget | Approve | Weeks 0–4 |
| B-10 | ZenStudios provides real brand material and agrees a baseline for the pilot | Yes | Week 3 |
| B-11 | Pricing tests: Professional at ₹9,999, annual pricing, GST inclusive or exclusive | Test in design-partner interviews | Week 6 |
| B-12 | Backend language: FastAPI or NestJS, after the skills check | Engineering lead | Week 1 |

---

## 12. Top risks

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | Meta verification or App Review is delayed or rejected | High / High | Apply in week 0. Run the pilot on Option A or B. Gate B5. A plan for a publish-kit-only position. |
| R2 | Front-end capacity shortfall | High / High | Decision B-04. A cut list applied in order (`frontend/fe-work-breakdown.md` §4). |
| R3 | Image or retry costs erode margin | Medium / High | Hard caps. No uncapped AI path. A stop condition at 35% margin. |
| R4 | Duplicate or wrong-account post | Medium / High | Job keys, reconcile before any retry, a kill-point test matrix (`qa/critical-risk-tests.md`) |
| R5 | Data leaks between tenants | Low / Critical | Forced RLS, a 10-layer isolation suite in CI, cache reset on workspace switch |
| R6 | AI produces fabricated or off-brand claims, or a render is passed off as a real project | Medium / High | A claims allow-list, asset provenance tags, approval by default, H-gates |
| R7 | Prompt injection from brand websites, PDFs or comments | Medium / High | A red-team suite, content isolation in prompts, SSRF guard |
| R8 | Name conflict found late | Medium / Medium | Decision B-02 before verification |
| R9 | Evidence from an internal pilot is not representative | High / Medium | External interviews and 3 paid design partners (gate B4) |
| R10 | Competitors (Zoho, SocialPilot, Predis) add approvals and AI | Medium / Medium | Differentiate on governance, audit and Indian verticals |

---

## 13. Artifact index

| Folder | Contents |
|---|---|
| `docs/00-inputs/` | The business blueprint, as received |
| `docs/01-discovery/BRIEF.md` | The shared brief every seat worked from |
| `docs/01-discovery/product/` | Positioning, pricing, architecture, ADR candidates, roadmap critique |
| `docs/01-discovery/ai/` | Agents, policy engine, brand RAG, evaluations, cost model, trends |
| `docs/01-discovery/integrations/` | Capability matrix, app-review path, connector design, data model, API contracts |
| `docs/01-discovery/frontend/` | 77-route screen inventory, architecture, components, 96-story breakdown |
| `docs/01-discovery/ux/` | Personas, journeys, autonomy and trust UX, IA and wireframes, research plan |
| `docs/01-discovery/qa/` | Test strategy, Given/When/Then acceptance criteria, risk tests, AI gates, phase plan |
| `docs/01-discovery/devops/` | Infrastructure, CI/CD, observability, security and compliance, cost model |
| `docs/02-report/` | This report and the cross-functional review |
| `docs/03-build-pack/` | What developers build from after a Go |
| `docs/DECISIONS.md` | The decision and open-question log |
