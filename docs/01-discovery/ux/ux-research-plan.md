# UX research plan — BrandPilot AI

**Seat:** UI/UX Designer (discovery) · **Date:** 2026-12-13 · **Status:** Proposed. Needs Product sign-off on recruiting and budget.

**Legend:** **Decided** / **Proposed** / **Gap**.

**Sources:** Blueprint §2, §4, §9, §13 (pilot measures), §15 (design partners: "guided pilot in exchange for structured feedback"), §18 (V1 acceptance), §21 (open decisions). `personas-and-jobs.md`, `user-journeys.md`, `autonomy-and-trust-ux.md`, `information-architecture-and-wireframes.md` in this folder.

---

## 1. Purpose

Answer, before and during the build, the questions that decide whether the product is worth building in its blueprint form:

1. Will an SME owner approve posts on a phone, without a laptop, at a weekly rhythm?
2. Will a client approver act on a no-login link?
3. Will users accept a "Draft only → Ask → Post on its own" ladder, and do they understand what is allowed?
4. Can an SME reach first value (a first approved post) inside the time target, given that platform connection may not be ready?
5. Which features in the blueprint do users not need in the MVP?

**Decided:** Design partners are part of the Stage 1 go-to-market (§15). Research is not a substitute for the pilot.

---

## 2. Assumptions to test

Each assumption has a method, a pass threshold and what happens if it fails. Thresholds are **Proposed**; Product confirms before fieldwork.

| ID | Assumption | Why it matters | Method | Pass | If it fails |
|---|---|---|---|---|---|
| A1 | SME owners will approve drafts from a phone within 2 minutes | Approval is the core loop; P1 has no laptop habit | Usability task T3 on a phone, 8 SME owners | ≥ 6 of 8 complete in ≤ 2 min | Desktop-first approval; re-scope mobile to status and pause only |
| A2 | Client approvers (P5) will approve via email or web link without a login | Agency model depends on it | Task T4 with 6 clients of agencies | ≥ 5 of 6 complete without asking for help | Add WhatsApp path earlier (needs template approval, adds cost) or redesign |
| A3 | Users will accept Draft only as the default and move up only with evidence | Autonomy default (Q-003) | Prototype test T5 + interview | ≥ 70% state they would stay in Ask mode for 2+ weeks; ≥ 50% accept the track record gate | Default to Draft only for longer; redesign Track record card |
| A4 | "Post on its own within rules" is understood as bounded, not "everything" | Brand and trust risk; positioning tension | Comprehension test: show 3 rule sentences; ask what happens with a price | ≥ 80% correctly say a price asks first | Rewrite copy; reduce rule options |
| A5 | First approved post within 25 minutes of active time is achievable | TTFV target | Task T1 timed, with brand facts pre-supplied vs. entered | Median ≤ 25 min active time | Cut wizard fields; move brand intelligence to after first post |
| A6 | Pending platform connection does not stop SMEs from continuing | Meta approval may lag (blueprint §11, §17) | Test with a "pending" connection state; count abandonment at step 4 | Abandonment at pending ≤ 25% | Show value before connection (sample plan first) |
| A7 | SMEs trust AI-extracted brand facts when each shows its source | Blueprint §9 step 3 is the highest-trust point | Task T2: review extracted facts; count wrong facts caught | ≥ 80% of seeded errors caught | Improve source display; add mandatory review |
| A8 | Users understand "AI-drafted" and real vs. render labels | Interiors risk: renders passed off as projects | Show 6 images; ask which can be called "completed project" | ≥ 90% correct classification | Stronger asset-type gate |
| A9 | Agency account managers need per-client rule isolation and see it as a must | Agency differentiator | Agency interview; Task T6 | Agency interviewees name isolation as top-3 need | Drop per-client rules from V1 |
| A10 | Five primary nav items are enough for SMEs | IA challenge to blueprint §9 | Tree test (card sort) with 10 SME users | ≥ 75% find each task in ≤ 2 clicks | Restore items |
| A11 | SMEs will pay for the approval and scheduling loop more than for generation | Pricing (blueprint §12) | Van Westendorp-style price questions; "what would you cancel first?" | Loop features ranked above generation by ≥ 60% | Re-weight packaging; test generation-led pitch |
| A12 | The price bands in blueprint §12 (₹1,499 to ₹14,999+) are plausible for the target segments | Pricing hypothesis | Price sensitivity in interviews, with competitor reference (Zoho Social, SocialPilot, Statusbrew, Predis.ai — pricing to be checked, not assumed) | Starter band accepted by ≥ 50% of SME interviewees | Adjust packaging before Go |
| A13 | Users accept that some platform capabilities (inbox, comments) are not available at launch | Honesty rule (blueprint §11) | Show capability badges; ask whether they would still sign up | ≥ 60% still willing | Delay launch promise; narrow positioning |
| A14 | Override rate falls as drafts improve | Override rate is a success metric | Track edits per approved draft over 4 weeks in pilot | Falls by ≥ 30% between week 1 and week 4 | Investigate brand profile quality and prompts |

**Gap:** Some assumptions (A11, A12) need pricing research the team does not have yet. Owner: Product. Competitor prices must be checked on each vendor's site with a date before use.

---

## 3. Participants

### 3.1 Segments and counts (**Proposed**)

| Group | Count | Who | Notes |
|---|---|---|---|
| SME owners (P1-type) | 8 | Service or product SMEs, 3–30 staff, in Hyderabad and 1–2 other cities | Majority Android. Include 2 who never post themselves |
| SME marketers (P2-type) | 5 | In-house marketers, 1 per company | Mix of laptop-first and phone-first |
| Agency account managers (P3-type) | 5 | Agencies with 5–15 clients | |
| Agency owners (P4-type) | 4 | Owners of agencies with 5–30 staff | Price and margin interviews |
| Client approvers (P5-type) | 6 | Clients of participating agencies | Recruit through the agency, not directly; consent through agency and participant |
| ZenStudios Interiors pilot | 3–4 | Owner, marketer, 1 enquiry-handler | Used as pilot, **not** as independent research sample (persona F6) |

**Total:** about 30 participants across interviews and usability sessions. Some participants do both.

**Gap:** Is the ZenStudios Interiors pilot business the same entity as the BOS quoting-app customer? The team's memory notes say keep them separate. Owner: business. Must be answered before any participant data is shared.

### 3.2 Screening (**Proposed**)

- Must post on Instagram or Facebook for the business at least once a month, OR be responsible for it.
- Must not be employed by a competitor SaaS vendor or a marketing-tech firm.
- Mix: at least 4 of 8 SME owners in Hyderabad; at least 2 in a non-Hyderabad city; at least 3 in Tier 2 cities (to test data costs and device spread).
- Interiors, local services, professional services, retail and education (blueprint §15 verticals). At least 1 from each of three verticals.
- Exclude anyone whose main business is adult content, gambling, cryptocurrency or prohibited ad categories (safety screen).

### 3.3 Ethics and privacy (**Decided** in principle, DPDP Act 2023 applies per BRIEF; **Proposed** practice)

- Written or recorded consent before each session. Recording only with consent.
- Participants may stop at any time and keep the incentive.
- Do not record client names, patient names or clients' home addresses. Use sample brand data for prototype tests.
- Store recordings in a restricted folder, deleted after 90 days (**Proposed** retention; Gap: confirm with legal).
- Agency-recruited client approvers: the agency does not see session content.

**Gap:** Incentive amounts and budget. Proposed: ₹1,000–1,500 per 45-minute session for SME owners and agency staff; ₹500–750 for client approvers. Owner: Product + finance. Check with local norms before fieldwork.

---

## 4. Interview guide (45 minutes, Hindi, Telugu or English)

**Opening (5 min):** Introduce the team and purpose. Say clearly this is not a sales call and that nothing is being built for them right now. Get consent.

**Part A — Context (10 min)**
1. Walk me through the last post you published. Who decided, who made it, how long did it take?
2. Where do your posting ideas come from? Who decides what is on-brand?
3. What tools do you use today for posting, planning, approvals and reports? Which do you pay for?
4. What is the last time something went out that should not have? What happened next?

**Part B — Approvals (10 min)**
5. How does approval work now? Who approves, through which channel, how long does it take?
6. Show me a recent approval thread (screenshot, if they consent). What was hard?
7. If you could approve from your phone in one minute, what would you need to see first?
8. (Clients) What do you need to know before you say yes to a post? What would make you worry?

**Part C — Trust and autonomy (10 min)**
9. Imagine a tool that posts for you without asking. What would it have to show you first?
10. What is a post it must never publish on its own? (Prompt: price, promise, medical claim, person's name.)
11. If it got one thing wrong, what would you need to see, and what would you need to do?
12. Show card: "Draft only / Ask before posting / Post on its own within rules." Which would you pick today? Which in 3 months? What would change your mind?

**Part D — Results and money (10 min)**
13. How do you know a post worked? What number do you care about, and why?
14. How do you know an enquiry came from social media?
15. Show price list (blueprint §12, marked as hypotheses). What would you cancel first if money got tight?
16. What would make you renew after 90 days?

**Closing (5 min):** Anything we did not ask that we should have? Thank, confirm incentive, confirm any follow-up session.

**Interviewer rules:** Do not show prototypes in Part A or B. Do not pitch. Ask "why" once per answer. Note every workaround (WhatsApp screenshot, shared login, spreadsheet) as a finding.

---

## 5. Usability test tasks

Test on a clickable prototype (Week 3–4 of discovery) and again on the first build (Week 10–11, approval; Week 7–9 for publishing). Seed data: a fictional interiors business ("Lakshmi Interiors") and a fictional clinic ("Dental Care Clinic"). No real client data.

| ID | Task | Start | Success | Time target | Measures |
|---|---|---|---|---|---|
| T1 | "Set up the business and get your first post ready for approval." | Sign-up screen | Draft is in the approval queue; step 6 settings saved | ≤ 25 min active | TTFV (A5), completion, errors |
| T2 | "Check the business facts we found from the website and correct one that is wrong." | Wizard step 3 with 2 seeded errors | Catches and fixes both errors | ≤ 5 min | A7 |
| T3 | "Approve the post due Thursday from your phone." | Phone, Approve tab | Approved with no help | ≤ 2 min | A1 |
| T4 | (Client approver) "Your agency sent a post. Approve the one you like, and ask for a change on the other." | Email link, no login | Both actions done | ≤ 2 min | A2 |
| T5 | "The AI wants to post educational tips on its own. Turn that on for Instagram, 3 a week, daytime only." | Autonomy settings | Rule created in shadow; understands it can still ask about prices | ≤ 3 min | A3, A4 |
| T6 | (Agency) "Client B must never get Client A's brand voice. Show where each client's rules come from." | Client switcher, rules | Explains inheritance and lock | ≤ 3 min | A9 |
| T7 | "Something went wrong. The Instagram post did not go out. Fix it." | Failed publish card (prototype state) | Reschedules or fixes the crop; does not post twice | ≤ 3 min | Journey (e1), error copy |
| T8 | "Pause everything for the next 2 hours." | Command Centre | Pause done; understands drafts still work | ≤ 1 min | Emergency pause discoverability |
| T9 | "Find out which post brought the most enquiries last month." | Insights or Home | Finds the answer or says it cannot be known (and why) | ≤ 3 min | Attribution clarity |

**Metric definitions for each task:** Completion (yes/no/with help), time on task, errors, comprehension questions, System Usability Scale (SUS) at the end of each session (Proposed).

**Sample size:** 5 users per segment per round is enough to find most usability issues in each segment; 3 rounds across the discovery and build (**Proposed**).

---

## 6. Success metrics

### 6.1 Product metrics (**Proposed** definitions; the blueprint gives no targets)

| Metric | Definition | Initial target | Notes |
|---|---|---|---|
| **Activation** | % of new workspaces that connect a channel OR approve a draft within 7 days, and reach a first approved post within 14 days | ≥ 60% in pilot | Two-path definition because connection may lag |
| **TTFV (time-to-first-value)** | Active minutes from sign-up to first approved draft | Median ≤ 25 min | From journey (a) |
| **Time-to-first-post** | Calendar time from sign-up to first live post | Median ≤ 48 h | Depends on platform connection |
| **Approval turnaround** | Hours from "send for approval" to decision, working hours only; client approvals separately | SME median ≤ 4 h; client median ≤ 24 h | Blueprint §13 measure "approval turnaround" |
| **Override rate** | % of AI drafts materially edited or rejected before approval; plus % of automated actions reverted or paused | Falls ≥ 30% from week 1 to week 4 | Blueprint §13 "human override rate" |
| **Weekly owner time** | Minutes per week, self-reported and logged | ≤ 30 min | P1 success |
| **Publish success** | % of scheduled posts that publish without manual intervention | ≥ 95% (**Proposed**; blueprint has no number) | Failures counted by cause |
| **Duplicate posts** | Count | 0 | Blueprint §17 risk |
| **Incident rate** | Live content later reported wrong or unsafe, per 100 published | 0 for pilot | Blueprint §13 "brand corrections, factual errors" |
| **Autonomy retention** | % of rules still on at 30 days | Reported, no target | Tests the trust ladder |

### 6.2 Pilot measures (blueprint §13) mapped to research

| Blueprint measure | Observed by | Gap |
|---|---|---|
| Execution: content approved, scheduled, published; failed jobs; time saved per post | Product metrics above | Time-saved baseline needs pre-pilot logging of ZenStudios' current time per post |
| Audience: reach, saves, comments, follower quality | Platform insights (where granted) | Platform permission gaps (blueprint §11) |
| Demand: enquiries, qualified leads, consultations, source attribution | Lead capture path | Needs a consistent capture path; Gap: which path (form, WhatsApp, phone) |
| Efficiency: production time, approval turnaround, cost per useful asset | Time logs; approval timestamps | Cost per asset needs AI and media cost data (blueprint §17) |
| Quality: brand corrections, factual errors, escalations, human override | Incident log; override metric | — |

**Blueprint requirement (§13):** establish a baseline before the pilot, and do not claim causality from short-term social metrics. The research plan adopts this: the pilot reports pre/post comparisons with a stated limit, not attribution.

---

## 7. Timeline (aligned with blueprint §10)

Discovery is before the build; the build weeks are in the blueprint. Research shares the calendar with the foundation sprint.

| When | Activity | Output |
|---|---|---|
| Discovery week 1 | Confirm assumptions, thresholds, recruiting; pick ZenStudios pilot scope; resolve identity Gap | Signed research plan |
| Discovery weeks 1–2 | Recruit; 12 SME and agency interviews (Part A–D) | Interview synthesis, assumption update |
| Discovery weeks 2–3 | Clickable prototype: onboarding, Approve, Autonomy, Connected channels | Prototype |
| Discovery weeks 3–4 | Usability round 1 (T1–T9, 5 per segment); tree test for nav (A10) | Findings with severity; changes to IA doc |
| Build weeks 2–3 (brand) | Round 2 on Brand step (T2) with real extraction output | Extraction trust data (A7) |
| Build weeks 9–11 (publishing, approval) | Round 3: T3, T4, T5, T7, T8 on working build; client approver test | Go-readiness evidence for A1–A4, A6 |
| Build week 13–14 (inbox, agency) | T6, T9; inbox escalation checks | A9, A10 final |
| Week 16 (pilot) | Pilot measures per §6; 30-day ZenStudios pilot; weekly check-in | Pilot report, Go/no-go input |

**Gap:** Discovery week count is not set in the blueprint (only the 16-week build). Owner: Product.

---

## 8. Go gates from UX research

The team should not go to Go unless these hold (**Proposed**):

1. A1, A2, A3 and A5 pass on at least one round of testing with external participants (not only the ZenStudios pilot).
2. No open critical usability issue in onboarding step 4 (connection) and step 7 (first post).
3. Pause is found by 9 of 10 users in T8.
4. Every blueprint Mode label in the UI is tested for comprehension (A4).
5. Capability badges match what is tested, with no capability shown as available that has not passed its permission review (blueprint §11).
6. External approval (T4) is possible without login, and the audit trail shows the external approver.

---

## 9. Risks to the research itself

| Risk | Mitigation |
|---|---|
| The pilot is internal and friendly; results overstate demand | Use 6+ external SMEs and 3+ agencies; label pilot findings as internal (persona F6) |
| Prototype tests overstate how well platform connection works | Test the pending state and the failed-publish state explicitly (T7) |
| SMEs say they want AI autonomy but behave cautiously | Measure behaviour (rules created, rules kept), not stated intent |
| Client approvers are recruited through agencies who choose the friendliest clients | Ask agencies for one "difficult" client; record recruitment source |
| Sessions in Telugu or Hindi lose meaning in translation | Interviewer and note-taker in participant's language; quotes translated and kept in original |
| Research delays the build | Prototype testing runs in parallel with the foundation sprint, not before it |

---

## 10. Open questions

| # | Question | Owner | Status |
|---|---|---|---|
| R1 | Are ZenStudios Interiors and the BOS quoting-app customer the same business? | Business | Gap |
| R2 | Incentive budget and amounts | Product + finance | Gap |
| R3 | Data retention for recordings (proposed 90 days) | Legal | Gap |
| R4 | Recruiting channel for SMEs (partner list, agency communities, WhatsApp groups) | Product | Gap |
| R5 | Which competitor pricing is current (check each vendor's site, date it) | Product | Gap |
| R6 | Is a separate research budget approved for 30 participants? | Business | Gap |
