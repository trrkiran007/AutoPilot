# BrandPilot AI: roadmap critique

Owner: Product / Technical Architect seat. Status: Discovery draft. Checked 2026-12-13.
Legend: **Decided** / **Proposed** / **Gap**.

Verdict in one line: **the 16-week plan is not realistic for the full blueprint scope. It is roughly realistic for a cut MVP if the Meta work starts this week and the approval workflow moves earlier.**

---

## 1. Is the 16-week plan realistic for 7.5–8 FTE?

### 1.1 The scope is larger than the plan admits

Blueprint 3 defines ten modules. Blueprint 10 schedules, in 16 weeks: tenancy and auth, a brand intelligence pipeline with knowledge ingestion, content planning and generation, a Meta connector with capability checks, scheduling, publish queue and retry visibility, an approval centre and creative pipeline with a media library and policy checks, an inbox with reply suggestions and escalation, baseline analytics and reports, agency workspaces with roles and usage metering, plan entitlements and billing foundation, onboarding, and a hardening week covering security review, load and failure testing, documentation and runbooks.

That is at least five distinct products. The plan allocates roughly one and a half weeks per module. Realistic estimate for the blueprint scope: **24–30 weeks** with this team (judgement, not measured; Gap G-R1: an estimate by the engineering lead from a sized backlog).

### 1.2 Specific problems in the plan

| # | Problem | Evidence | Effect |
|---|---|---|---|
| P1 | Meta integration is scheduled for weeks 7–9, but platform review must start in week 0. | Blueprint 11 says start developer-app registration, business verification and permission review "in parallel with product development" and blueprint 20 lists it P0. The plan does not show it on the timeline. Meta docs (checked 2026-12-13) say Advanced Access needs App Review and Business Verification. | The publishing path cannot be proven with real customers until review completes, which may land after week 9 or later. |
| P2 | Business verification has no stated duration in the plan. | One developer forum post from April 2026 describes verification "In Review" for 10+ days, which blocked App Review submission (anecdote, not an SLA: https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498). | The critical path has an unknown external duration. Gap G-R2: Meta's current published timelines for verification and review. Owner: integrations lead. |
| P3 | Approvals and creative are in weeks 10–11, after publishing. | Blueprint 10. Approvals are the core of the governed claim (`positioning-and-market.md`). | The pilot cannot run "approval-required publishing" (blueprint 13) until week 10 at the earliest. The main product promise would be untested for longest. |
| P4 | The 30-day pilot is placed in week 16. | Blueprint 13 requires a 30-day pilot. Blueprint 10 places "pilot readiness" in week 16. | If the pilot starts in week 16, results land around week 20 at the earliest. The go/no-go for the business is therefore post-week-20. |
| P5 | Inbox (weeks 12–13) needs separate messaging and comment permissions and reviews. | Blueprint 11: "Never promise … inbox access … until the required permissions are approved and tested." | Inbox cannot be built and shipped in two weeks, and its review is outside the plan. |
| P6 | Hardening is one week. | Blueprint 14 requires isolation tests, security review, load and failure tests, backup restore, alerts and runbooks. Blueprint 18 requires them tested. | One week is enough for the test scripts but not for remediation of what they find, nor for scheduling an external security review (lead time is typically weeks; Proposed planning assumption). |
| P7 | DevOps at 0.5–1 FTE. | Blueprint 10 team assumption. | CI/CD, three environments, secrets, backups, observability and on-call all need an owner from week 1. Half a person is not enough. |
| P8 | Agency workspaces (weeks 14–15) before the single-brand path is proven. | Blueprint 10. | Adds the riskiest permission model (client boundary, RLS membership) before the simplest one is in production. |
| P9 | Brand intelligence ingestion of websites and social profiles (weeks 3–4). | Blueprint 9 imports "public brand information and social profiles where permitted". | Crawling websites is a legal and reliability question (robots.txt, terms). Social profile import without official API access is prohibited by the brief and blueprint 2 (no scraping). Scope must be cut to user-supplied URLs plus connected accounts. |
| P10 | Billing foundation (weeks 14–15). | Blueprint 10, 12. | Billing is not needed for a pilot (manual invoices suffice). A UPI-mandate design also has constraints (see `pricing-and-unit-economics.md`, section 7) that need a spike, not a sprint. |

---

## 2. Critical path

| Track | Item | Weeks (proposed; external durations are placeholders) |
|---|---|---|
| External | Meta app registration; privacy policy, terms, data-deletion URL | 0–2 |
| External | Meta business verification (duration unknown, Gap G-R2) | 0–6 (placeholder) |
| External | Meta App Review, Standard then Advanced Access | 6–12 (placeholder; cycle time unknown) |
| Internal | Tenancy, auth, RLS, schema, isolation suite | 0–3 |
| Internal | Brand profile and model gateway v0 | 3–6 |
| Internal | Plan, drafts, approvals, policy v1 | 6–10 |
| Internal | Meta connector on sandbox and pilot path | 8–11 |
| Internal | Publish queue, idempotency, reconciliation | 9–12 |
| Internal | ZenStudios pilot (30 days) | 11–15 |
| Internal | Metering, caps, manual invoicing | 11–14 |
| Internal | Hardening, pen test, restore drill, go/no-go | 14–16 |

**Critical path:** business verification → App Review → Advanced Access → live multi-customer publishing. Internal work can proceed around it, but **no customer other than a tester or a role-holder can publish through the SaaS app until Advanced Access is granted** (see section 3, option B for the pilot path). Mark the Advanced Access date as the single largest schedule risk.

Note on the chart: external durations are placeholders. Gap G-R2 must replace them with Meta's current timelines and our measured submission cycles.

---

## 3. The pilot does not need Advanced Access to start

Checked 2026-12-13 from Meta's instagram-platform app-review documentation (https://developers.facebook.com/docs/instagram-platform/app-review): Standard Access may be enough when the app serves only accounts the developer manages or accounts of people with a role on the app. Advanced Access (with Business Verification) is required for use by people without a role.

Options for ZenStudios Interiors (blueprint 13):

- **Option A (preferred if it holds):** ZenStudios' Instagram and Facebook admins are added as app testers or roles on the BrandPilot Meta app and connect under Standard Access during the 30-day pilot. Gap G-R3: confirm this is permitted for a paying customer's own accounts and the role limit, with Meta's current terms. Owner: integrations lead.
- **Option B (always available):** the assisted publish kit. BrandPilot prepares the final image, caption, hashtags and schedule; ZenStudios posts natively. This tests the approval, drafting and audit path without the publish connector. It is weaker evidence for the publish claim, but it runs regardless of Meta.
- **Option C:** pilot publishes via the connector only after Advanced Access. Not recommended as the only path.

Recommendation (Proposed): run Option A if G-R3 confirms it, and always build Option B. The pilot then does not wait for Meta.

---

## 4. What to cut or defer

| Item (blueprint reference) | Proposed decision | Reason |
|---|---|---|
| Social Inbox, reply suggestions, escalation (3, 9, 11, 12–13) | **Defer to v2** | Needs messaging and comment permissions with separate review; not needed for the publish-centred pilot. Keep only the policy rules in the schema. |
| Trend Intelligence (3) | **Defer to v2**; manual trend notes in v1 | Needs permitted sources; risk of scraping. |
| Controlled Autopilot in production (4, 19) | **Defer to v1.1**, gated by pilot evidence | Blueprint 13 itself says narrow automation only after review. |
| Analytics learning loops (3) | **Defer**; baseline post and insight reporting only | Insight permissions and data volume; the pilot needs baseline numbers, not learning. |
| Agency client workspaces and roles (10, 14–15) | **Defer to v1.1** | Riskiest permission model; design partners can use separate tenants. |
| Usage metering (14–15) | **Keep in v1, but only the enforcement needed for caps and logging**; detailed metering dashboards in v1.1 | Caps protect margin from day one (`pricing-and-unit-economics.md`). |
| Billing foundation with UPI AutoPay (14–15) | **Defer to v1.1**; manual GST invoices in v1 | Plan-change and mandate constraints need a spike (ADR-006). |
| White-label (1, 12, 21) | **Defer to v2** | Blueprint 21 already lists it as open. |
| LinkedIn, YouTube (11) | **Defer to v1.1+** | Each needs its own app review; the pilot is Instagram and Facebook (blueprint 13). |
| WhatsApp Business (11) | **Defer**; separate product | Messaging product with templates and consent (blueprint 11). |
| Video generation and creative briefs for video (3, 8) | **Defer** | Cost and complexity; image only in v1. |
| Website and social profile ingestion beyond user-supplied URLs (9) | **Cut to user-supplied URLs plus connected accounts** | Legal and scraping risk (P9). |
| Mid-funnel "knowledge base" with pgvector retrieval (5, 6) | **Keep minimal**: structured brand profile plus a small document store; add retrieval when the content needs it | Premature RAG is an unmeasured cost. |
| Multi-language content (implied by India) | **Defer**; English plus simple Hindi copy by user input only | Prompts and evals are per language. |

---

## 5. Revised phased plan

Assumes the team in blueprint 10 (7.5–8 FTE) with one full-time DevOps owner from week 1 (change from 0.5–1 FTE, Proposed). Week numbers from kickoff.

| Phase | Weeks | Scope | Exit criteria |
|---|---|---|---|
| **0. External start (parallel)** | 0–2 | Create Meta app; start business verification; publish privacy policy, terms, and a data-deletion endpoint (Meta requires these for review); DPA templates; decide product name (G-N1, G-N4); five design-partner interviews (G-P2); ZenStudios baseline plan | Verification submitted; name decision; three design-partner letters of intent |
| **1. Foundation** | 1–3 | Repo, CI/CD, three environments, observability baseline, auth, tenancy and RLS, isolation suite skeleton, PostgreSQL schema for MVP tables, app shell, audit events | RLS forced on all tenant tables; cross-tenant suite green on the schema; deploy to staging on every merge |
| **2. Brand and AI core** | 3–5 | Brand profile (structured, versioned, user-edited), user-supplied URL ingestion (robots.txt honoured), model gateway v0 with prompts registry and usage ledger, first AI brand profile for ZenStudios | Profile reviewable and versioned; gateway records cost per call; ZenStudios profile approved by the client |
| **3. Plan, drafts and approvals** | 5–8 | Campaign brief, pillars, 30-day calendar, drafts and variants, submit / approve / reject with audit trail, policy engine v1 (approval requirement, quotas, pause), claims and brand checks (rule-based first) | A 30-day ZenStudios plan drafted, edited and approved in the product; audit trail exported; pause stops a draft from advancing |
| **4. Meta connector and publishing** | 7–10 | Meta adapter for Instagram and Facebook; capability snapshot; publish queue with job keys, state machine, reconciliation; token vault; assisted publish kit (manual fallback) | 200 sandbox publishes with zero duplicates; forced timeouts reconcile correctly; manual fallback works end to end |
| **5. Pilot go-live** | 10–14 | ZenStudios 30-day pilot on Option A (Standard Access if G-R3 confirms) or Option B (publish kit); baseline measurement; lead capture | Pilot running; weekly metrics captured; failed-job rate tracked |
| **6. Metering and commercial basics** | 11–14 | Entitlement enforcement, credit caps and top-up design (no payments yet), manual GST invoicing, usage visibility for users | Caps enforced in tests; invoice template reviewed by CA; no uncapped AI path |
| **7. Hardening and readiness** | 14–16 | Isolation and auth tests in CI, restore drill, load test on realistic mixes (blueprint 14), security review or external pen test (scheduled from week 2), runbooks, incident response, release checklist | Pen-test findings closed or accepted; restore drill passed; go/no-go review |

**Week-16 outcome:** a working MVP for the single-brand SME path, with the pilot running or complete. Not a multi-tenant agency product, not inbox, not autopilot.

### 5.1 Post-16 gated work

| Gate | Work |
|---|---|
| v1.1 (weeks 17–26, gated by pilot and Meta status) | Advanced Access launch for paying customers; self-serve billing (ADR-006); Controlled Autopilot for named content classes; agency client workspaces (with the isolation tests extended); LinkedIn or YouTube, one at a time |
| v2 (gated by evidence) | Social inbox with policy-checked reply drafts; trend intelligence from permitted sources; analytics learning loops; white-label; video |

---

## 6. MVP scope line

**In MVP (v1):**
- Registration, one organisation, one workspace, invitations with fixed roles (owner, approver, creator).
- Brand profile: structured, versioned, user-edited; ingestion from user-supplied URLs and typed input only.
- Model gateway with prompt versions, usage ledger and budget refusal.
- Campaign brief, pillars, 30-day calendar, drafts and variants for Instagram and Facebook.
- Image creation from user uploads and one image provider (ADR-011 decision pending); no video.
- Approvals: submit, approve, reject, request changes, audit trail; single approver or two-step.
- Policy v1: approval requirement by default, quotas, emergency pause (all levels), rule-based brand and claims checks.
- Meta connector for Instagram and Facebook: connect, capability snapshot, publish with idempotency and reconciliation, retry visibility; manual publish kit fallback.
- Basic reporting of published posts; insight metrics only where granted.
- Entitlements: channels, seats, credits, images, enforced; manual invoicing.
- Tenant isolation suite, secrets vault, logs without personal data, backups with a restore drill.

**Out of MVP (listed in section 4):** inbox, trends, autopilot beyond scheduling inside approved windows, agency workspaces, payments automation, white-label, LinkedIn, YouTube, WhatsApp, video, multi-language, enterprise features.

**Line test:** if a feature is not needed for the ZenStudios 30-day pilot to pass its success measures (blueprint 13), it is out of MVP.

---

## 7. Go / no-go criteria

Thresholds marked "Proposed" are starting points to agree with the business. They are not yet approved.

### 7.1 Engineering and platform gates

| Gate | When | Go criteria (Proposed) | No-go action |
|---|---|---|---|
| G0 Start | Week 2 | Name decided or working-name risk accepted; Meta verification submitted; DevOps owner full time; team skills check passed (G-A1); three design-partner letters of intent | Hold build; resolve the blocker |
| G1 Foundation | Week 3 | Cross-tenant suite green; RLS forced on all tenant tables; staging deploy automated | Extend phase 1; do not start connectors |
| G2 Core | Week 8 | Approval workflow with audit trail demoable; policy pause verified at dispatch; a 30-day plan drafted for ZenStudios | Cut plan breadth before extending dates |
| G3 Publish | Week 10 | Zero duplicate publishes across 200 sandbox runs including forced timeouts; reconciliation verified; manual fallback works | Pilot uses Option B only |
| G4 Pilot readiness | Week 14 | Restore drill passed; pen-test findings triaged; runbooks written; isolation suite in CI | Delay pilot publishing; keep Option B |
| G5 Release | Week 16 | Security review complete with no open high-severity findings; load test on realistic mix passed; go/no-go signed | Limited release to pilot only |

### 7.2 Pilot and business gates

| Gate | When | Go criteria (Proposed) | Decision owner |
|---|---|---|---|
| B1 Pilot working | Week 14 (two weeks of pilot data) | At least 90% of planned posts approved and published or handed to the publish kit; failed-job rate below 2%; zero brand or factual corrections that reached publish; time to approve a post measured against the pilot baseline | Founder and product |
| B2 Pilot value | Week 16 (30-day pilot complete, if started week 11) | Enquiries tracked through the lead path, with source attribution; content production time reduced versus baseline by a measured amount agreed in advance (target to set with ZenStudios); no claim of causality from social metrics alone (blueprint 13) | Founder |
| B3 Unit economics | Week 18 | Measured gross margin at or above 55% at the low cost case for the pilot tenant and two design partners (see `pricing-and-unit-economics.md`, section 4); LLM cost per approved post within ₹4–8 | Founder and finance |
| B4 Willingness to pay | Week 18 | At least three design partners sign paid pilot terms at a price at or above the proposed tier price; at least one agency conversation sized for v1.1 | Founder |
| B5 Platform path | Week 18 | Meta Advanced Access status known with a date; if not approved, a decision to continue on the publish kit for paying customers (with that limit disclosed) or to pause launch | Founder and integrations lead |
| B6 Public launch | Week 20 | B1–B5 met or explicitly accepted with a risk note; name cleared (G-N1); legal review of privacy notice and DPA completed (G-A12); claim wording checked against platform capabilities | Founder, counsel |

### 7.3 Stop conditions (any time)

- Any cross-tenant data exposure in production: stop new onboarding until root cause and tests are fixed.
- Any unapproved duplicate or wrong-account publish: pause publishing for that connector.
- Meta review rejects the core use case and no path is accepted: revise positioning to publish-kit only, and re-plan.
- Blended gross margin below 35% for two consecutive measurement periods: freeze generation features and tighten caps before adding tenants.

---

## 8. Team and budget notes

- Team per blueprint 10 is adequate for the cut MVP but not for the full scope. Consider one additional backend engineer for the connector and billing work from week 4 if the business wants v1.1 by week 26 (Gap G-R4: budget decision).
- One full-time DevOps owner from week 1 is recommended (change from 0.5–1 FTE).
- Costs of external reviews, penetration testing, legal drafting (privacy, DPA, terms) and the India-region cloud are not in the blueprint. Gap G-R5: cost them before the schedule is committed.

## 9. Gaps and owners

| ID | Gap | Owner | Close by |
|---|---|---|---|
| G-R1 | Sized backlog and effort estimate for the blueprint scope | Engineering lead | Week 1 |
| G-R2 | Meta's current published timelines for business verification and App Review, and our submission cycle time | Integrations lead | Week 2 |
| G-R3 | Whether paying customers' own accounts may connect under Standard Access via roles, and the role limit | Integrations lead + counsel | Week 3 |
| G-R4 | Budget for an additional backend engineer for v1.1 | Founder | Week 2 |
| G-R5 | Cost of legal drafting, penetration test and cloud region | Founder + finance | Week 2 |
| G-N1, G-N4 | Trademark and domain checks | Counsel and founder | Week 2 |
| G-P2 | Design-partner interviews (willingness to pay, segment order) | Product | Week 2 |
| G-U1 to G-U13 | Pricing and unit-economics gaps (see pricing file) | Product, finance | Week 6 |
| G-A1 to G-A14 | Architecture gaps (see architecture file) | Engineering lead | Per item |

## 10. Sources (checked 2026-12-13)

- Meta Instagram platform app review (Standard vs Advanced Access, business verification): https://developers.facebook.com/docs/instagram-platform/app-review
- Meta content publishing: https://developers.facebook.com/documentation/instagram-platform/content-publishing
- Meta business verification report (single forum post, anecdote): https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498
- Blueprint sections 3, 4, 6, 9–14, 18, 20 (local file `docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf`).
