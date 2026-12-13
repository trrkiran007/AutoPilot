# Personas and jobs-to-be-done — BrandPilot AI

**Seat:** UI/UX Designer (discovery) · **Date:** 2026-12-13 · **Status:** Proposed (draft for interview validation)

**Legend:** **Decided** = blueprint or business already settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and closing method named.

**Sources:** Blueprint §1, §2, §4, §9, §13, §15, §18 (PDF, 10 pages); `docs/01-discovery/BRIEF.md`; `docs/DECISIONS.md` (D-001 to D-003, Q-001, Q-003).

> **Evidence caveat.** No customer interviews exist yet. Every persona below is a **Proposed composite** built from the blueprint's segments (SMEs and agencies, §12, §15) and Indian SME operating patterns as the team understands them. Names are invented. They must be replaced or confirmed by design-partner interviews (see `ux-research-plan.md`). Nothing here is a finding about a real person, including the ZenStudios Interiors owner.

---

## 1. Segments and mode fit

| ID | Persona | Segment | Primary device | Product role | Default mode it fits |
|---|---|---|---|---|---|
| P1 | Lakshmi, studio owner | SME (blueprint pilot type) | Android phone | Buyer and approver | Copilot, then Assisted Autopilot |
| P2 | Arjun, in-house marketer | SME with 1 marketer | Laptop + phone | Daily operator | Assisted Autopilot |
| P3 | Neha, account manager | Agency (5–12 client brands) | Laptop | Daily operator across clients | Assisted Autopilot, per-client rules |
| P4 | Rahul, agency owner | Agency | Laptop, reviews weekly | Buyer, margin owner | Reviews dashboards, sets policy |
| P5 | Meera, client approver | Agency's client (clinic, retailer, broker) | Phone only, WhatsApp | Approver, no account wanted | Approval-only, no autonomy setting |

**Decided:** Two customer segments, SMEs and agencies (blueprint §1, §12, §15). Agency client workspaces are in scope (§6, §7).
**Gap:** Who buys for an SME, owner or marketer? Affects pricing page and onboarding entry. Owner: Product. Close with interviews (P1 and P2 both asked "who pays, who clicks").
**Gap:** Q-001 (target customer: SMBs vs agencies vs enterprise vs creators) remains open in `DECISIONS.md`. These personas assume SMBs and agencies only, per blueprint §21.

---

## 2. Personas

### P1: Lakshmi, owner of a 7-person interiors studio (Hyderabad)

- **Context:** Residential interiors, Banjara Hills and Kondapur projects. Gets most enquiries by referral and by phone calls after Instagram browsing. Runs WhatsApp groups for the team and for families at each project.
- **Who posts today:** She or her nephew posts from the Instagram app when there is a finished project. Gaps of 3–6 weeks are common. A freelancer was paid for one month and produced generic "modern home" posts.
- **Jobs-to-be-done:**
  - When a project finishes, I want the photos turned into a post and approved in minutes, so my Instagram shows current work without my evening going to it.
  - When I have no content this week, I want a sensible plan handed to me, so I am not staring at a blank calendar.
  - When someone enquires, I want to know which post brought them, so I know what to keep doing.
- **Pains:** No time. Fear of a wrong promise (a price, a timeline, a Vastu claim) going out under her name. Analytics she cannot read ("reach", "impressions").
- **Device habits:** Android mid-range phone, data on and off. Uses Instagram and WhatsApp daily; rarely opens email. Will not open a laptop for a weekly task.
- **Trust concerns about AI acting for her:**
  - "It will say something I did not agree to." She needs to see the exact text before it goes live.
  - "If it posts while I am on a site visit, who is responsible?" She needs a pause she can reach from her phone.
  - "It will not know my clients' homes are private." Photos of client homes need a consent flag.
- **Success means:** 8–12 posts live per month for under 30 minutes of her time per week; at least one enquiry a month she can trace to a post; no post she was surprised by.
- **Mode fit:** Starts Copilot (blueprint §4: new customers). Moves to Assisted Autopilot once she has approved about 20 drafts with few edits (see `autonomy-and-trust-ux.md`).

### P2: Arjun, in-house marketer at a 40-person online education company (Pune)

- **Context:** Only marketer. Reports to the founder. Runs two Instagram accounts, Facebook, LinkedIn and YouTube shorts, all with different owners.
- **Jobs-to-be-done:**
  - When the monthly plan is due, I want to draft a campaign brief and a month of posts from our brand rules, so I spend my time on judgement, not blank pages.
  - When the founder must approve, I want one link that shows the post, its platform preview and the reason it was made, so I stop screenshotting drafts into WhatsApp.
  - When the month ends, I want a report I can send without rebuilding it in a spreadsheet.
- **Pains:** Approval through WhatsApp screenshots; three versions of the same caption; tool sprawl (design tool, scheduler, sheets, chat); founder changes a line at 11pm after it was approved.
- **Device habits:** Laptop during the working day with many tabs. Phone for approvals and checking comments. Uses the platform apps directly for quick Stories.
- **Trust concerns:**
  - He will read every line. He needs to see what changed since the last approval, not only the current text.
  - Auto-publish scares him for brand reasons, and for his own job if an error goes out.
  - He wants the audit trail to answer "who changed this after approval?" in one click.
- **Success means:** Monthly plan drafted in a day, not a week; approval turnaround under 24 hours; zero posts published in a version that was not approved; monthly report in under an hour.
- **Mode fit:** Assisted Autopilot with approval on every publish, and drafts allowed to be scheduled by AI inside approved windows.

### P3: Neha, account manager at a 25-person digital agency (Bengaluru)

- **Context:** Manages 10 client brands across retail, healthcare, real estate and education. Two designers and one copywriter report to her. Each client has a WhatsApp group where approvals happen.
- **Jobs-to-be-done:**
  - When the monthly cycle opens, I want every client's plan and drafts in one queue, so I can work by deadline, not by client.
  - When a client has changed their mind, I want to see which approved version is live, so I can answer without digging.
  - When I hand a client's approval to them, I want them to approve without logging in, so the cycle does not stall for three days.
- **Pains:** Client approval delays; work spread across WhatsApp groups and email; the risk of posting to the wrong client's account; producing 10 times the variants with the same headcount.
- **Device habits:** Laptop and a second monitor. Phone to chase approvals and reply to clients. Uses WhatsApp for client talk and Slack-like internal chat.
- **Trust concerns:**
  - Cross-client leakage. Any hint that one client's brand voice, assets or data appeared in another client's workspace will end the account.
  - Knowing what the AI did for each client, in plain language, when a client asks.
  - Per-client AI usage limits, so one client's heavy use does not spend the agency's budget.
- **Success means:** 10 clients run on the same team size; median approval turnaround under 48 hours including client time; no wrong-client posts; each client's usage visible.
- **Mode fit:** Assisted Autopilot per client. Different clients can sit in different modes at once. Copilot for sensitive clients (healthcare, legal).

### P4: Rahul, owner of a 15-person agency (Hyderabad)

- **Context:** Sells retainers at ₹15k–1L per client per month (indicative; Gap to confirm). Has built his own spreadsheets for margin per client. Wants white-label later.
- **Jobs-to-be-done:**
  - When I add a client, I want to know its cost and margin before I say yes, so I do not sell work I lose money on.
  - When a client asks what they are getting, I want a client-facing report that looks like it came from my agency.
  - When a team member leaves, I want their access removed in one step, so client accounts are not exposed.
- **Pains:** Seat-based tool pricing that penalises growth; clients churn after 3 months with no visible result; AI costs he cannot forecast.
- **Device habits:** Laptop, weekly review. Rarely posts content himself.
- **Trust concerns:**
  - Data isolation and access control for each client (blueprint §14).
  - Margin risk: AI or media costs over plan (blueprint §17) turn into his loss. He needs a cost ceiling he can see.
  - Platform risk: if a client's Meta account is blocked, he needs to know which of his clients are affected.
- **Success means:** Gross margin per client visible monthly; a client renewal rate he can defend; his team's capacity per account manager.
- **Mode fit:** Sets policy defaults for the agency. Rarely touches per-post settings.

### P5: Meera, operations manager at a dental clinic chain (client of P3's agency)

- **Context:** Approves social posts for the clinic in between patient work. Not the owner. Her boss is copied on the approval thread sometimes.
- **Jobs-to-be-done:**
  - When a post arrives for approval, I want to see the image and text and approve or ask for a change in under two minutes, so my day is not disrupted.
  - When I am not sure a claim is allowed, I want the agency to show me why it is there, so I am not the one who gets a notice.
- **Pains:** Logins, passwords and new apps; ten approval requests in a week with no context; having to chase the agency for status.
- **Device habits:** Phone only. Reads WhatsApp within the hour. Opens email at day's end. Low tolerance for new logins.
- **Trust concerns:**
  - Medical and health claims. She needs to know that the agency checked them. The product should flag any claim that needs a licence or a qualifier. **Gap:** what claim rules apply to clinics and dentists in India (ASCI code and sector rules). Owner: legal counsel, before client-approval launch.
  - Personal data: patient photos or names must not appear in content. The product needs a check for this (blueprint §14).
- **Success means:** Approves in 1–2 taps, without logging in; never has to explain a post to her boss; no unapproved post goes out.
- **Mode fit:** Not a user of autonomy settings at all. Only approves or asks for changes. Her approvals are the agency's "approval required" rule in action.

---

## 3. Jobs map (summary)

| Job | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|
| Get a month of posts drafted from brand rules | ✓ (plan handed to her) | ✓ core | ✓ per client | — | — |
| Approve before anything goes out | ✓ core | ✓ core | ✓ routes approvals | ✓ sets policy | ✓ core, the only job |
| Know what went live and why | ✓ | ✓ | ✓ per client | ✓ summary | ✓ "is it live?" |
| Answer comments and DMs | ✓ (when inbox exists) | ✓ | ✓ | — | — |
| See results without a spreadsheet | ✓ enquiries | ✓ report | ✓ client report | ✓ margin | — |
| Keep client data and accounts separate | — | — | ✓ core | ✓ core | — |
| Control what AI may do alone | ✓ | ✓ | ✓ | ✓ sets default | — |

---

## 4. Cross-persona findings and blueprint challenges

| # | Finding | Status | Implication for the blueprint |
|---|---|---|---|
| F1 | **The approver is often not a platform user** (P5). Blueprint §9 and §7 assume every approver has an account with role-based access. | **Proposed** | Add an account-less approval link, scoped to one approval request, expiring, rate-limited and fully audited. Approval-role model must support "external approver" (not only tenant members). Blueprint §4 "approval roles" needs this. |
| F2 | **The buyer and the operator differ in SMEs** (P1 buys and approves, P2 operates). | **Gap** | Pricing and onboarding must work for an owner who never opens the laptop. Test in interviews. |
| F3 | **Phone is the primary approval surface for SMEs and clients.** Blueprint §9 describes a web app shell and does not mention mobile. | **Proposed** | Approval, Command Centre summary and pause must work on a phone browser from day one. The full editor and calendar can be desktop-first. Mobile native app is a later decision (Gap). |
| F4 | **Language.** Blueprint is silent. Drafts and approvals will involve English, Hindi and Telugu mixed copy (Tenglish, Hinglish). | **Gap** | Decide at MVP: UI in English only; AI drafts can include vernacular lines when the brand profile asks for them. Owner: Product. Test with P1 and P5. |
| F5 | **"Autopilot" in the mode names over-promises.** Blueprint §4 names the modes Copilot, Assisted Autopilot and Controlled Autopilot. P1 and P5 will read "autopilot" as "it posts without me". | **Proposed** | Keep the blueprint names internally. In the UI use plain labels: "Draft for me", "Ask before posting", "Post on its own within limits" (detail in `autonomy-and-trust-ux.md`). Product to confirm. |
| F6 | **The pilot is an internal design partner.** Blueprint §13 uses ZenStudios Interiors, which BlueMount treats as an internal proof point. It is not an independent SME sample. | **Proposed** | Run at least 6 external SME and 3 agency interviews before Go. Use ZenStudios as the pilot, not as the research. Also **Gap:** confirm whether this is the same business as the BOS quoting-app customer (formerly ZenStudios). The team's memory notes say keep them separate. Owner: business. |
| F7 | **Client approvers on WhatsApp need opt-in and approved templates** (blueprint §11). A WhatsApp approval link is a messaging product, not a post channel. | **Decided** (per blueprint §11), **Gap** on the approval flow | MVP approval goes by email or web magic-link. WhatsApp approval is a later option, gated by business onboarding and template approval. |
| F8 | **AI labelling and claims** have legal dependencies (P5, P1). | **Gap** | Legal review before launch of any disclosure text. See `autonomy-and-trust-ux.md` §5. |

---

## 5. Open questions for interviews

1. Who pays and who clicks in an SME? Does the owner want to approve only?
2. What do they use today to schedule (if anything) and what did they pay last?
3. How long does an approval take them today, and through which channel?
4. What would make them say "stop, it is posting without me"?
5. Which claims are they not allowed to make (licence, medical, pricing, "guaranteed")?
6. Which language do their customers read on Instagram and WhatsApp?
7. What evidence of results would convince them to pay again in 90 days?
