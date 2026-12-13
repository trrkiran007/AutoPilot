# Information architecture and wireframes — BrandPilot AI

**Seat:** UI/UX Designer (discovery) · **Date:** 2026-12-13 · **Status:** Proposed (low-fidelity; not visual design)

**Legend:** **Decided** / **Proposed** / **Gap**.

**Sources:** Blueprint §3 (modules), §9 (ten-item primary navigation, onboarding), §10 (roadmap weeks), §11 (capability matrix), §7 (API resource families). Personas and journeys in `personas-and-jobs.md` and `user-journeys.md`.

---

## 1. Is the blueprint's 10-item navigation too much for an SME? (**Proposed**: yes)

Blueprint §9 lists 10 primary items:

1. Home / Command Centre
2. Brands and workspaces
3. Calendar and campaigns
4. Create / Creative Studio
5. Approvals
6. Social Inbox
7. Trends and insights
8. Analytics and reports
9. Connected channels
10. Settings, team, billing and usage

**Challenge:** For P1 (owner) and P2 (single marketer), ten items in the left rail means every visit starts with a choice among ten nouns. Three of them (Brands, Connected channels, Settings) are set-up tasks used once a month or less. Two (Trends and Analytics) overlap in purpose: both answer "what should I post and did it work". Inbox is not available until week 12–13 (blueprint §10), so it should not hold a permanent nav slot on day one. On phones, a ten-item bar cannot be shown at once.

**Proposed navigation: five primary items for SME, plus a utility area.**

| Proposed primary | Replaces blueprint items | Contents |
|---|---|---|
| **Home** | 1 | Command Centre |
| **Plan** | 3, 7 (ideas part) | Calendar, campaigns, pillars, trend suggestions as "Ideas" |
| **Create** | 4 | Draft list, Studio, asset library |
| **Approve** | 5 | Approval Centre, with count badge; the phone's primary destination for P1 and P5 |
| **Inbox** | 6 | Hidden until connected (see §5); then shown with badge |
| **More** (utility) | 2, 7 (insights part), 8, 9, 10 | Insights, Brand, Channels, Team, Billing and usage, Settings |

**For agency mode** (P3, P4), the top bar adds a **client switcher** (a workspace selector, not a nav item), and the primary nav is the same five items scoped to the selected client. Agency-level items go under **More**: All clients, Agency settings, Agency billing, Usage across clients. **Proposed.**

**Decided:** The ten blueprint items are all still present; they are relocated, not removed. Product to approve the mapping. Owner: Product, with the UX seat.

**Gap:** Mobile information architecture. Five items plus More fit a bottom bar. Decide whether the native phone app (not decided in the blueprint) uses the same IA.

---

## 2. Sitemap

```mermaid
flowchart TD
  ROOT[BrandPilot AI]
  ROOT --> AUTH[Sign up / Log in / Invite accept]
  ROOT --> ONB[Onboarding wizard - 7 steps]
  ROOT --> CLIENTS[Agency: client switcher]
  ROOT --> HOME[Home - Command Centre]
  ROOT --> PLAN[Plan]
  ROOT --> CREATE[Create]
  ROOT --> APPROVE[Approve]
  ROOT --> INBOX[Inbox - when connected]
  ROOT --> MORE[More]
  ROOT --> EXT[External approval page - no login]

  PLAN --> CAL[Calendar - month / week / list]
  PLAN --> CAMP[Campaigns and briefs]
  PLAN --> PILL[Content pillars]
  PLAN --> IDEAS[Ideas - trends and suggestions]

  CREATE --> DRAFTS[Drafts list]
  DRAFTS --> EDITOR[Draft editor with platform previews]
  CREATE --> STUDIO[Creative Studio - briefs and generation]
  CREATE --> ASSETS[Asset library - real / render / AI type]

  APPROVE --> QUEUE[Approval queue]
  APPROVE --> HIST[Approval history and audit]

  INBOX --> THREADS[Threads]
  INBOX --> ESC[Escalations]
  INBOX --> LEADS[Leads]

  MORE --> INS[Insights and reports]
  MORE --> BRAND[Brand profile and rules]
  MORE --> CHAN[Connected channels]
  MORE --> AUTO[Autonomy and rules]
  MORE --> TEAM[Team and roles]
  MORE --> BILL[Billing and usage]
  MORE --> SET[Settings]
  MORE --> AUD[Audit trail]
  MORE --> PAUSE[Pause controls]
  MORE --> AGY[Agency: all clients, agency settings]
```

**Decided vs Proposed in the sitemap:** The blueprint's modules (§3) all appear. "Audit trail" and "Pause controls" are placed under More in this proposal, but they are safety functions. Pause is also in the Command Centre top bar and in notifications (see `autonomy-and-trust-ux.md` §7). **Proposed:** Audit trail is reachable from every published item, not only from More.

---

## 3. Mode differences: SME vs agency (**Proposed**)

| Element | SME mode (P1, P2) | Agency mode (P3, P4) |
|---|---|---|
| Entry | Straight to Home for one workspace | Home across clients, with a client list |
| Client switcher | Hidden | Top bar, always visible |
| Calendar | One brand | Per client, plus "all clients" week view |
| Approve | Own team and owner | Internal review, then client approval (external) |
| Autonomy | One set of rules | Agency default, per-client override, agency ceiling |
| Billing | Plan and usage for one business | Seats, client workspaces, usage across clients |
| Onboarding | 7 steps | Agency setup, then 7 steps per client |
| Phone | Full approval and Home | Approval and Home; editing on desktop |

---

## 4. Wireframes (low-fi, ASCII)

Conventions: `[ ]` button, `( )` option, `▾` menu, `░` placeholder, `⚠` warning. Widths approximate a 1280px desktop; phone variants are noted where they differ.

### 4.1 Command Centre (Home)

```
┌───────────────────────────────────────────────────────────────────────┐
│ BrandPilot  [Lakshmi Studio ▾]        ● Working on its own: 0   [Pause ▾]│
├───────┬───────────────────────────────────────────────────────────────┤
│ Home  │  Good morning, Lakshmi                                       │
│ Plan  │  ┌─ Needs you (2) ─────────────┐ ┌─ Going out this week ───┐ │
│ Create│  │ ▸ Approve: Monsoon balconies │ │ Tue 9:00  Before&after ✓│ │
│ Approve│ │   Post due Thu · 1 min      │ │ Thu 9:00  Monsoon bal.  ⏳│ │
│ Inbox ·│  │ ▸ Reconnect Instagram ⚠     │ │ Sat 18:00 Festival      ✓│ │
│ More  │  └──────────────────────────────┘ └─────────────────────────┘ │
│       │  ┌─ Last 7 days ───────────────┐ ┌─ Enquiries (from posts) ┐ │
│       │  │ Published 3 · Saves 41      │ │ 2 this week  [See leads] │ │
│       │  │ Reach 1.8k (up 12%)         │ │                          │ │
│       │  └──────────────────────────────┘ └─────────────────────────┘ │
│       │  Recent on its own: none this week   Incidents: none          │
└───────┴───────────────────────────────────────────────────────────────┘
```

**Phone (375px):** Top bar with state chip and Pause. "Needs you" card first, full width. Bottom bar: Home, Plan, Create, Approve, More (Inbox appears when connected).

**Notes:**
- "Needs you" lists only items that block a person. Cap at 5. Failures are here, not hidden in logs.
- Pause is always in the top bar. "Working on its own" is the autonomy state, shown at all times (**Proposed**; see autonomy doc §9).
- Enquiries card uses the business outcome chosen in onboarding (blueprint §2).

### 4.2 Onboarding wizard (7 steps + pending branch)

```
Step 1 of 7 · Your business                              [Save & finish later]
──────────────────────────────────────────────────────────────────────────
 ● 1 Business   ○ 2 Brand   ○ 3 Import   ○ 4 Connect   ○ 5 Drafts
 ○ 6 Rules      ○ 7 First post

 Business name     [ Lakshmi Interiors                           ]
 City              [ Hyderabad ▾]          Industry [ Interiors ▾]
 Setup type        (•) My business   ( ) I run an agency

                                                    [ Next → ]
```

```
Step 3 of 7 · Check what we found on your website
──────────────────────────────────────────────────────────────────────────
 We read: lakshmiinteriors.example   (public pages only)
 ┌──────────────────────────────────────────────────────────────┐
 │ ✓ Services: Home interiors, modular kitchens  [from /services] │
 │ ✓ Projects: 14 listed                       [from /projects] │
 │ ⚠ Offer: "Free site visit" — found on 2026-06 page, check?  │
 │ ✗ Prices: not found. We won't mention prices.                │
 └──────────────────────────────────────────────────────────────┘
 [ Edit any fact ]                                   [ Looks right → ]
```

```
Step 4 of 7 · Connect Instagram
──────────────────────────────────────────────────────────────────────────
 Status: ◐ Pending — publishing starts when this connects
 ✓ Drafting and approval work now.
 Needs: a professional Instagram account linked to a Facebook Page.
        [ How do I check? ]   [ Connect Instagram ]   [ Later ]
 What we'll be able to do: post · read insights  (replies: not yet)
```

```
Step 6 of 7 · Who approves, and how much runs alone
──────────────────────────────────────────────────────────────────────────
 Approver        [ Lakshmi (you) ▾]   + add approver
 Posting windows [ 9:00–20:00 ▾]
 Mode            (•) Draft only   ( ) Ask before posting (after first post)
 Weekly posts    [ 3 ▾]
 Always asks you: prices · offers · claims · names · complaints   (locked)
                                                    [ Next → ]
```

```
Step 7 of 7 · Your first post
──────────────────────────────────────────────────────────────────────────
 Monsoon balconies · Instagram · Thu 9:00
 Approved ✓   Scheduled ✓   Live ⏳ (appears after publish)
 If it fails: we'll tell you here and in WhatsApp... (Gap: WhatsApp) 
 [ Approve this post ]                                [ Finish ]
```

**Note:** Step 4 "Later" keeps steps 5–6 available. The wizard resumes from the last completed step.

### 4.3 Calendar

```
Plan · Calendar                     [Month] Week  List   Client: All ▾
────────────────────────────────────────────────────────────────────────
        Mon 14     Tue 15     Wed 16     Thu 17     Fri 18     Sat 19
 9:00  [Ideas +]  [Before&  ]           [Monsoon  ]           [Festival ]
                  after ✓               balc. ⏳ ]
 12:00                         [Reel ◌ ]                       
 18:00 [Testim. ◌]                                              
────────────────────────────────────────────────────────────────────────
 Legend: ✓ approved  ⏳ scheduled  ◌ draft  ⚠ failed  ⏸ paused  ⚙ on own
 Side panel: Campaign "Monsoon 2026" · 4 pillars · 12 of 14 posts planned
```

**Rules:**
- Drag only moves approved or draft items; moving an approved item resets approval if the content changes, not if only the time changes (**Proposed**).
- Quiet hours and frequency caps show as shaded areas. A move into them is blocked with the reason.
- Colour is never the only signal. Each status has a glyph and a word in list view.

### 4.4 Draft editor with platform previews

```
Draft · Monsoon balconies                 v3 · AI drafted · Edited by Arjun
───────────────────────────────┬───────────────────────────────────────────
 Caption (for all platforms)   │  Preview: Instagram feed   [IG ▾]
 ┌───────────────────────────┐ │  ┌─────────────────────────────┐
 │ Monsoon planning starts    │ │  │  [ image 4:5 ]              │
 │ with the balcony. Here's   │ │  │                             │
 │ what we did for a 2BHK... │ │  └─────────────────────────────┘
 └───────────────────────────┘ │  Lakshmi Interiors · Caption 412/2200
 + Platform tweak: ▸ Facebook  │  First 125 characters shown ↑
   ▸ LinkedIn  ▸ Instagram     │  #hashtags: 5 (limit 30)
 Image  [ Real project #118 ]  │
   type: Real project photo    │  [Switch: Instagram | Facebook | LinkedIn]
───────────────────────────────┴───────────────────────────────────────────
 Checks                                              Why this? ▸
 ✓ Brand voice  ✓ No prices  ✓ No names  ⚠ "waterproof" not in brand profile
 [ Request change ]  [ Save draft ]  [ Send for approval → ]
```

**Notes:**
- Platform previews show each platform's real truncation and format. The preview must come from the platform's rules table, not a generic box (**Proposed**; table is a Gap until the capability matrix exists).
- Each platform can have its own variant. A single caption can be "for all" or split; the default is one caption with platform tweaks.
- Phone: preview becomes a swipe view; checks are a bottom sheet.

### 4.5 Approval Centre

```
Approve · Queue (3)                         [Mine ▾] [All clients ▾]
────────────────────────────────────────────────────────────────────────
 ▸ Monsoon balconies  · Instagram · due Thu 9:00   ⚠ 1 check   Arjun
     Edited since last approval? No · Submitted 2h ago · AI drafted
 ▸ Festival greeting  · Facebook  · due Sat 18:00  ✓ checks     Lakshmi
     Rule-based · held for review: "date unconfirmed"
 ▸ Testimonial        · Instagram · due Fri 9:00   ✓ checks     Client: Meera
     Waiting for client (sent 1 day ago) · 1 reminder left

────────────────────────────────────────────────────────────────────────
Selected: Monsoon balconies (v3)                          [Preview] [History]
 Change from v2: caption edited by Neha (2 words) → approval was reset
 [ Approve ]   [ Ask for change ]   [ Reject with reason ]
```

**Notes:**
- "Edited since last approval" is the first column of trust for P2. Show it always.
- Client-waiting items show time waiting and the reminder count, not a red alert (**Proposed**).
- Reject requires a reason from a short list plus free text. The reason goes to the audit trail and the brand rules suggestion (`autonomy-and-trust-ux.md` §10 and journey (e3)).

### 4.6 External approval page (client approver, no login)

```
┌─────────────────────────────────────────┐
│ Dental Care Clinic · Approval request    │
│ From: Neha, BrandAgency  (Gap: name)    │
│ ┌─────────────────────────────────────┐ │
│ │         [ image ]                   │ │
│ └─────────────────────────────────────┘ │
│ AI-drafted · Real clinic photo          │
│ "Your smile deserves care this month…"  │
│ Why it was written: Pillar "Patient    │
│ education". No medical claims made.     │
│                                         │
│ [ Approve ]   [ Ask for change ]        │
│ [ Reject ]                              │
│ Expires 20 Dec · Opened from link       │
└─────────────────────────────────────────┘
```

**Note:** No navigation, no other posts, no agency internals. Phone-first.

### 4.7 Autonomy settings

```
More · Autonomy                 Workspace: Lakshmi Studio ▾ · Agency default: —
────────────────────────────────────────────────────────────────────────────
 Mode for this workspace
 ( ) Draft only          Nothing is posted unless you press the button.
 (•) Ask before posting  BrandPilot schedules inside your windows.
                         Nothing goes out until you approve it.
 ( ) Post on its own within rules
     Available when: 2 content classes meet the track record. [See why]

 Rules (1 of 3)                                         [ + New rule ]
 ┌────────────────────────────────────────────────────────────────────┐
 │ Educational tips → Instagram · up to 3/week · 9:00–20:00           │
 │ Status: In shadow test · day 4 of 7 · matches you 6 of 7   [Edit] │
 └────────────────────────────────────────────────────────────────────┘

 Always asks you (locked)
  prices · offers · health or legal claims · names of people ·
  refunds · complaints · first post on a new channel
  [why these?]

 Track record  [ Educational tips · Instagram ▸ ]   Incidents: 0
 Pause  [ Pause this workspace ]
```

**Notes:** Agency mode shows "From agency" tags and a lock icon where the agency ceiling applies. Full rule builder: `autonomy-and-trust-ux.md` §10.

### 4.8 Connected channels with capability badges

```
More · Connected channels
────────────────────────────────────────────────────────────────────────────
 Instagram · @lakshmi.interiors         Professional · Linked to Page ✓
   Status: ● Connected · token ok · checked 10 min ago
   Capabilities   [Publish ✓]  [Schedule ✓]  [Read insights ✓]
                  [Comments ◌ not yet]  [DMs ◌ not yet]  [Delete post ◌ check]
   Last published: 9:00 Thu ✓   Next: Thu 18:00 (rule)
   [ Reconnect ]  [ Pause channel ]  [ Permissions ▸ ]

 Facebook Page · Lakshmi Interiors       ● Connected
   Capabilities   [Publish ✓]  [Schedule ✓]  [Insights ◌]  [Comments ◌]

 LinkedIn · Company page                 ◐ Pending: access tier not confirmed
   Capabilities   [Publish ◌ Gap]  [Insights ◌ Gap]
   Manual fallback: export draft as text + image (you post by hand)

 WhatsApp Business                       ○ Not a posting channel
   Used for: Messaging (replies, enquiries) — later. Requires template approval.

 + Connect a channel
```

**Badge legend (Proposed):** ✓ available and tested · ◌ not available yet, reason shown on tap · ◐ pending platform approval · ⚠ needs attention · Gap = not verified against platform rules.

**Rule (blueprint §11):** Never show a capability as available until the permission is approved and tested. The badge states what is tested, not what is hoped.

### 4.9 Inbox (visible once a channel with inbox permission is connected)

```
Inbox                                         Filter: Needs you (2) ▾
──────────────────┬─────────────────────────────────────────────────────
 ⚠ Complaint      │ Ritu K · Instagram comment on "Monsoon balconies"
   Ritu K · 9m    │ "Work was delayed by 2 months, still no reply!"
 ? Enquiry        │
   Sneha · DM 1h  │ Classified: complaint (High)  → Escalated to you
 ✓ Thank you      │ ─────────────────────────────────────────────────────
   Rahul · 3h     │ Suggested reply: NOT drafted — complaints are
                  │ handled by a person.
                  │ Facts you might need: project #88 status (from
                  │ your CRM — not connected)  [Open project]
                  │ [ Assign to me ]  [ Write reply ]  [ Mark resolved ]
```

**Notes:**
- Complaints get no suggested reply in V1 (blueprint §4 escalation rule). The panel offers facts and a person to assign.
- Replies are drafts only in V1 (`user-journeys.md` journey (d)).
- DM window end time shown when relevant (**Gap**: platform rule to verify).

---

## 5. Build-order implications for IA (**Proposed**)

| Week (blueprint §10) | Visible nav in IA | Notes |
|---|---|---|
| 1–2 Foundation | Home (skeleton), More → Settings, Team | Shell only |
| 3–4 Brand | Onboarding steps 1–3, More → Brand | |
| 5–6 Content planning | Plan, Create (drafts, editor without previews) | |
| 7–9 Connectors | Connected channels, onboarding step 4 | Publish badge is "pending" until tested |
| 10–11 Approval | Approve, external approval page, Autonomy (Draft only / Ask) | Track record off |
| 12–13 Inbox and analytics | Inbox, Insights | Inbox appears only if permitted |
| 14–15 Agency | Client switcher, agency items under More | |
| 16 Pilot | Pause everywhere, audit trail everywhere | Must be in before pilot |

**Risk:** Pause and audit trail are shown in the blueprint as requirements (§4) but are scheduled in the roadmap as later items. **Proposed:** they ship with the first publishing feature (weeks 7–9), not at the end. Owner: Product.

---

## 6. Open items

| # | Item | Owner | Status |
|---|---|---|---|
| I1 | Approve five-item SME navigation and mapping of the blueprint's ten items | Product | Proposed |
| I2 | Phone IA: bottom bar vs native app | Product + Frontend | Gap |
| I3 | Agency client switcher placement and per-client permissions | Product + Architect | Proposed |
| I4 | Platform-specific preview rules (truncation, formats) | Integrations | Gap |
| I5 | Capability badge data source (`capability_snapshots`) and how often it refreshes | Integrations + Architect | Gap |
| I6 | Language: English UI only at MVP? | Product | Gap |
