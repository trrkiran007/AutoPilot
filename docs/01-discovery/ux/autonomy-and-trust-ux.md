# Autonomy and trust UX — BrandPilot AI

**Seat:** UI/UX Designer (discovery) · **Date:** 2026-12-13 · **Status:** Proposed. This is the signature design problem; the proposals below need prototype testing (see `ux-research-plan.md`).

**Legend:** **Decided** / **Proposed** / **Gap**.

**Sources:** Blueprint §2 (human control by default, progressive autonomy), §4 (three modes, policy engine, emergency pause at every level, audit events), §6 (`policy_rules`, `policy_decisions`, `audit_events`, versioned policies), §17 (autonomous replies risk, default to drafts). Open decision Q-003 in `docs/DECISIONS.md` (default autonomy level) and blueprint §21 ("the precise autonomy policy and content categories eligible for controlled autopilot" is still open).

---

## 0. The problem in one paragraph

Blueprint §4 says autonomy is set per workspace, channel, content type and action. A four-dimension matrix (3 modes × channels × content types × actions) is about 100 cells before anyone has touched it. Owners like Lakshmi (P1) will not fill it in, and agency owners will fill it in wrongly. The design has to make the safe default obvious, make each widening of autonomy a sentence the user can read, make the earned trust visible as evidence, and make stopping the system one tap away.

---

## 1. Three layers, not one matrix (**Proposed**)

| Layer | What the user sets | Options | Who sees it by default |
|---|---|---|---|
| **1. Workspace mode** | One choice per workspace (per client, for agencies) | **Draft only** (Copilot). **Ask before posting** (Assisted Autopilot). **Post on its own within rules** (Controlled Autopilot). | Everyone |
| **2. Rules** | Up to 3 plain-language rules per workspace in V1 | "Let BrandPilot post **educational tips** to **Instagram** without asking, **up to 3 a week**, between **9am and 8pm**." | Only when the user opens "Rules" |
| **3. Fixed limits** | Nothing. Shown as a locked list with the reason | Always ask a person about: prices and offers, refunds, complaints, health or legal claims, personal data, names of people, first post on a new channel, any post with a claim the brand profile does not support | Shown in the rules panel, labelled "Always asks you" |

**Mode labels (plain copy).** The blueprint's names are kept internally. The UI uses:

| Blueprint name | UI label | One-line promise on screen |
|---|---|---|
| Copilot | **Draft only** | "Nothing is posted or sent unless you press the button." |
| Assisted Autopilot | **Ask before posting** | "BrandPilot schedules work inside your windows. Nothing goes out until you approve it." |
| Controlled Autopilot | **Post on its own within rules** | "Only the rules below can go out without you. Everything else still asks." |

**Decided:** Human control by default; Assisted is the default after onboarding (blueprint §2, §4).
**Proposed:** Default for a new workspace is **Draft only** until the first approved post goes live, then **Ask before posting**. This matches blueprint §4 (Copilot for new customers) and §13 (approval for every pilot post), and it resolves the blueprint's ambiguity about what happens during onboarding. Owner: Product (closes Q-003).
**Proposed:** The word "Autopilot" is kept out of the customer UI labels (see personas F5). Product to decide.

### 1.1 Resolution rules (**Proposed**, must be explicit in the UI)

- **Inheritance:** agency default → client workspace → channel. Each level shows "from agency" or "set here".
- **Most restrictive wins.** If the agency says "Ask before posting" and a client rule says "Post on its own", the client rule applies only if the agency allows the client to widen. The agency setting is a ceiling (agency admins can lock it).
- **Hard exclusions in Layer 3 cannot be widened by any rule.** The UI says so.
- **Every effective setting can be explained in one sentence.** Example: "Instagram posts for ZenStudios: Ask before posting. Set here. Agency ceiling: Ask before posting."

---

## 2. Earning autonomy: the track record (**Proposed**)

A rule can only be created or widened when the evidence exists. The Track record card is the gate and the explanation.

**Eligibility for a content class to move to "post on its own" (all must hold):**

| Condition | Proposed threshold | Gap to close |
|---|---|---|
| Time in Ask mode for this content class | ≥ 14 days | Tune with pilot |
| Items approved in this class | ≥ 20 in the last 30 days | Tune; SME volume may be below this, so a lower floor may be needed |
| Approved without substantive edit | ≥ 90% | Define "substantive edit": changes a number, name, claim, offer, or more than 20% of words (**Proposed** definition) |
| Quality check misses | 0 items later reported as wrong | Needs incident data |
| Open incidents | 0 | — |

If the thresholds are not met, the rule can still be drafted, but the "Turn on" button stays disabled with the unmet condition listed. The user sees what is missing.

### 2.1 Track record card (concrete proposal)

```
┌─ Track record · Educational tips · Instagram ────────────┐
│  Last 30 days                                             │
│  Drafted            24                                    │
│  Approved as-is     19   ██████████████████░  79%         │
│  Approved, edited    4   (2 wording, 2 image swap)        │
│  Rejected            1   (reason: "too salesy")           │
│  Reported wrong      0                                    │
│                                                           │
│  To turn on "Post on its own" you need:                   │
│  ✓ 14 days in Ask mode                                    │
│  ✗ 90% approved as-is (now 79%)   ← shown, not hidden     │
│  ✓ 0 incidents                                            │
│                                                           │
│  [ See the 5 drafts that were edited ]                    │
└───────────────────────────────────────────────────────────┘
```

**Note:** The card shows "approved as-is 79%", a number that is lower than the threshold. Showing the shortfall is intentional. It makes the gate believable.

---

## 3. Shadow mode: "What I would have done" (**Proposed**)

In Draft only and Ask before posting, the policy engine evaluates every item as if the rule were on, and records the decision (blueprint §6 `policy_decisions`).

- Each item in the approval queue shows a small line: "Under your rule, this would have posted automatically at 9:00 Thu." or "Would have been held: contains a price."
- When the user approves or rejects, the product records whether the decision matched the rule.
- The Track record card shows agreement: "Your decisions matched the rule on 22 of 24 items."
- Shadow mode is the only way to test a new rule without risk. Users can run a rule in shadow for 7 days before it is live. **Proposed.**

**Gap:** Is shadow mode in V1 or a later release? It needs policy decisions logged for every item, which the blueprint's schema already has, so the cost is mainly the UI and the comparison job. Owner: Architect, with Product.

---

## 4. Explanations: why this draft, why this decision (**Proposed**)

Every AI item has a **Why this?** panel. It answers three questions in plain words: where the idea came from, what was checked, and what was not known.

```
┌─ Why this draft? ─────────────────────────────────────────┐
│ Idea:    Pillar "Before & after" · Trend: "monsoon-proof   │
│          balconies" (source: news site, 3 Dec 2026)        │
│ Brand:   Matches voice "warm, practical". Uses approved    │
│          project photo #118 (real project, Kondapur).     │
│ Checks:  ✓ Brand voice  ✓ Claims (no claim made)          │
│          ✓ Personal data (no names)  ⚠ Image is a render  │
│          Not a photo of a finished project. Label it?     │
│ Not known: Price for this service is not in the brand      │
│          profile, so no price is mentioned.               │
└───────────────────────────────────────────────────────────┘
```

Rules for explanations:
- Always cite a source the user can open (brand fact, pillar, trend with date). No "AI thinks".
- Show failed and warning checks in the same list as passed ones. Hiding them is the fastest way to lose trust.
- No raw model confidence percentages to SMEs. Use "High / Medium / Low" with a sentence on what drives it (**Proposed**). Agencies may request numbers (Gap).

---

## 5. AI-generated content labelling (**Proposed** with **Gap**s)

There are three audiences, and each gets a different label.

| Audience | Label | Where | Status |
|---|---|---|---|
| **Internal team** | "AI drafted" chip on every AI-generated text or image. Once a human edits, "Edited by [name]". | Editor, list, approval queue, audit trail | **Proposed**, always on |
| **Approver, incl. client** | "AI-drafted" on the approval card, with the "Why this?" panel one tap away | Approval page | **Proposed**, always on |
| **Public (on the published post)** | Options: (a) none added by BrandPilot; (b) platform's own AI label, where the platform offers one; (c) a user-set disclosure line the brand chooses to add | Published caption or platform setting | **Gap.** Legal review needed. The team has not checked current Meta labelling rules or Indian rules. Specifically: MeitY draft amendments on synthetically generated content (circulated in late 2025) — current status unknown to this team. Owner: legal counsel, before V1 pilot is public. Do not add disclosure text automatically until then. |

### 5.1 Real vs generated imagery: the specific risk for interiors

For ZenStudios-type businesses, a rendered or AI-generated image of a room, posted as if it were a finished project, is a trust and possibly a consumer-law problem.

**Proposed:** Every media asset has a required type at upload or generation: **Real project photo**, **Rendering or concept**, or **AI-generated**. The draft editor will not let a post call an image a "completed project" unless the asset type is "Real project photo". The Quality check flags it as "Image is a render" (see §4 example).

**Gap:** Whether generated images carry provenance metadata (C2PA or similar) from the image provider used. Owner: Architect, checked with the model gateway choice.

---

## 6. Undo windows and holds (**Proposed**)

Undo is not the same as cancel. The UI must say which one applies.

| Action | Before it goes out | After it goes out |
|---|---|---|
| Approved post at scheduled time | Cancel or reschedule at any time before publish. No hold, because approval is the consent. | "Delete on [platform]" if the API supports deletion for that content type (**Gap**: verify per platform). Otherwise, a link and instructions: "You will need to delete this on Instagram." |
| Rule-based post (Post on its own within rules) | **Hold of 30 minutes** by default, shown as "Going out at 9:00 — cancel". Hold length set per workspace, 0 to 60 minutes. | Same as above. |
| Automated comment reply (V1 allowlist, when inbox exists) | **10-minute hold**, shown as "Replying in 10 min — cancel" | Cannot be undone on platform (**Proposed**: state this plainly in the UI) |
| Rule change | Takes effect at save | "Undo last change" for 24 hours; full history always kept |

**Principle:** The product never implies it can unsend something it cannot unsend.

---

## 7. Emergency pause (**Decided** in principle, blueprint §4; **Proposed** UI)

Pause levels: **Everything** (tenant or agency), **Workspace**, **Channel**, **Campaign**, **Rule**.

- **Where:** Command Centre top bar, a "Pause" button on each channel card, a link in every push notification, and a "Pause" action on each rule.
- **What pause stops:** Publishing and replying. It does **not** stop drafting or approvals, so people can keep working.
- **What the user sees before confirming:** a list of queued items and what will happen to each: "3 posts will wait. 1 will expire at 6pm and be dropped."
- **Resume:** Needs a second confirmation and shows what will go out first.
- **Automatic pause triggers (Proposed):** 3 failed publishes in a row on one channel; a reported incident; token failure on a channel; a sudden spike in quality flags. Automatic pause always notifies the owner.

```
┌─ BRAND · Pause ───────────────────────────────────────────┐
│  Pause what?                                               │
│  (•) This channel: Instagram — Lakshmi Studio              │
│  ( ) This workspace  ( ) All clients for this agency       │
│                                                            │
│  While paused, nothing is published or replied to.         │
│  Drafts and approvals keep working.                        │
│                                                            │
│  Waiting to go out: 3 posts                                │
│   · Thu 9:00  Before & after (approved)  → will wait       │
│   · Thu 18:00 Festival greeting (rule)   → will wait       │
│   · Fri 9:00  Testimonial (approved)     → expires Fri 9am?│
│                                                            │
│  [ Pause ]                       [ Cancel ]                │
└────────────────────────────────────────────────────────────┘
```

**Gap:** what happens to expired posts during pause (dropped vs. flagged for reschedule). Proposed: flagged, never silently dropped.

---

## 8. Audit trail in plain language (**Decided** that it is immutable, blueprint §4 and §6; **Proposed** format)

Each entry is a sentence, with the actor, the object, the outcome and a link to the version. Raw event names are available behind "Details".

```
Today
  9:41  Arjun approved "Monsoon balconies" (version 3) for Thu 9:00.
  9:00  Published to Instagram. Platform confirmed post. Link ↗
  8:58  Rule "Educational tips, 3/week" held this post for review.
        Reason: contains a claim not in brand profile ("waterproof").
  Yesterday
  17:12 Neha edited caption on "Monsoon balconies". Approval reset.
  16:30 Lakshmi paused Instagram for 2 hours. Resumed 18:30.
```

Rules:
- Entries are never edited or deleted. A correction is a new entry.
- Filter by person, rule, channel, action type, date.
- Agencies can export as CSV, and can share a client-scoped view with the client (the external approval page does not show the full trail; **Proposed**).
- Each published post links to its full history: draft versions, checks, approvals, publish attempts.

---

## 9. Trust signals in the Command Centre (**Proposed**)

| Signal | Where | Purpose |
|---|---|---|
| "Working on its own: 3 posts this week" | Command Centre header | Makes autonomy visible, not hidden |
| "Last thing that went out on its own" | Command Centre card | One line, with link |
| Pause state | Top bar, colour-coded | Always visible when paused |
| Incidents this month | Command Centre, only if > 0 | Honest, not buried |

---

## 10. Rule builder: the "Let BrandPilot..." sentence (**Proposed**)

The rule is built from a sentence. The user changes four words, not a matrix.

```
┌─ New rule ────────────────────────────────────────────────┐
│  Let BrandPilot post                                       │
│  [ educational tips        ▾]  to  [ Instagram       ▾]   │
│  without asking,                                           │
│  up to  [ 3 ▾]  a week,  between  [ 9:00 ▾] and [ 20:00 ▾]│
│                                                            │
│  It will still ask you about:  prices · offers · claims    │
│  · names of people · refunds · complaints                 │
│                                                            │
│  Test this rule for 7 days in shadow first   [✓]           │
│                                                            │
│  Turn on needs: ✓ 14 days in Ask · ✗ 90% as-is (now 79%)  │
│                                      [ Save as draft ]     │
└────────────────────────────────────────────────────────────┘
```

**Rules for the builder:**
- Content classes are a fixed list in V1 (**Proposed**): educational tips; project photos (real only); seasonal and festival greetings; announcements of events; testimonials (Gap, not recommended for autonomy); offers and prices (not allowed, always asks); comment replies (allowlist, after inbox exists).
- "Everything" is not an option in V1. A user can have at most three active rules.
- Each rule has a visible expiry: 90 days, then review (**Proposed**).

---

## 11. Agency-specific differences (**Proposed**)

| Topic | SME (P1, P2) | Agency (P3, P4) |
|---|---|---|
| Where autonomy is set | Workspace | Agency default + per client; agency ceiling can lock clients |
| Who sees the trust card | Owner | Account manager sees per client; owner sees summary across clients |
| Client approver | Not applicable | Approves per post, sees "AI-drafted" label; cannot change rules |
| Rule count | 3 | 3 per client, agency-wide cap (Gap: number) |
| Shadow mode | Default on for new rules | Required for any rule the agency sets as default |

---

## 12. Open issues for Product, Architect and Legal

| # | Issue | Owner | Status |
|---|---|---|---|
| T1 | Default mode for a new workspace (Proposed: Draft only until first approved post) | Product | Gap, closes Q-003 |
| T2 | Track record thresholds (§2) | Product + data | Gap; tune in pilot |
| T3 | Shadow mode in V1 or later | Architect + Product | Gap |
| T4 | Public AI disclosure on posts; Indian rules on synthetic content | Legal | Gap |
| T5 | Image provenance metadata from generation providers | Architect | Gap |
| T6 | Which platform post deletions are possible through API | Integrations | Gap, verify on Meta docs with date |
| T7 | Expired post handling during pause | Product | Proposed: flag, don't drop |
| T8 | Claims list for clinics and interiors (what must always ask) | Legal + pilot | Gap |
