# End-to-end user journeys — BrandPilot AI

**Seat:** UI/UX Designer (discovery) · **Date:** 2026-12-13 · **Status:** Proposed

**Legend:** **Decided** / **Proposed** / **Gap** (as in `personas-and-jobs.md`).

**Personas used:** P1 Lakshmi (SME owner), P2 Arjun (SME marketer), P3 Neha (agency account manager), P4 Rahul (agency owner), P5 Meera (client approver). See `personas-and-jobs.md`.

**Sources:** Blueprint §4 (modes and policy engine), §8 (agents), §9 (onboarding, 7 steps), §11 (platform caveats), §13 (pilot), §17 (risks), §18 (V1 criteria).

**Platform facts:** Platform permissions, review rules and rate limits change often. Anything below that depends on Meta, LinkedIn, YouTube or WhatsApp rules is marked **Gap** until checked against the current platform documentation with a date. The team has **not** checked these in this pass.

---

## Shared design targets

| Target | Value | Status |
|---|---|---|
| Time-to-first-value (TTFV): first AI draft the user approves, from sign-up, active time | ≤ 25 minutes | **Proposed** |
| Time-to-first-post (first live post, from sign-up, calendar time) | ≤ 48 hours, because platform connection and review can wait | **Proposed**. Blueprint §9 demands an approved post going live; it does not give a time. |
| Approval turnaround (submit to decision), SME | median ≤ 4 hours in working hours | **Proposed** |
| Approval turnaround, client approver (P5) | median ≤ 24 hours; 80% decided within 48 hours | **Proposed** (validate in the pilot) |
| Weekly time for an SME owner | ≤ 30 minutes | **Proposed** (P1 success criterion) |
| Every screen | Five states: Loading, Success, Empty, Error, Offline, built from shared primitives | **Proposed** (adopted from the BlueMount Chintu design practice; the team should confirm the rule applies here) |
| Copy | Functional: says what the thing is and does. No marketing taglines in product UI. | **Proposed** (same BlueMount rule) |

---

## Journey (a): First-time onboarding to first published post

Maps to blueprint §9's seven steps, plus a sign-up step and a "pending connection" branch. The blueprint already expects a pending/manual state when platform approval is not ready (§20, first two-week milestone).

| # | Step | Screen (see IA doc) | User does | System does | Emotion (expected) | Failure points |
|---|---|---|---|---|---|---|
| 0 | Sign up and choose setup type | Sign-up; "Business" or "Agency" | Email or phone, name, business or agency | Creates tenant and workspace (blueprint §9.1) | Curious; wants it quick | Phone OTP cost and delivery in India (**Gap**: which OTP and SMS provider; DPDP consent wording). Choosing wrong type (agency vs business) is hard to undo. |
| 1 | Organisation and workspace | Wizard step 1 | Name the business, city, industry | Creates workspace | Neutral | Too many fields. Keep to 4. |
| 2 | Brand basics | Wizard step 2 | Website URL, products or services, audience, geography, goal | Starts brand ingestion job | Hopeful | Users do not know their own "audience" in words. Offer 5 examples to pick. |
| 3 | Import public brand information | Wizard step 3 | Confirms what was found | Brand Agent reads public website and profiles where permitted (§9.3) | **Trust moment.** Relief if right, alarm if wrong | Wrong facts (wrong city, old offers). Must show source per fact. Website blocked or JS-heavy: fall back to manual. Social profile scraping is **not** allowed (BRIEF lesson, no scraping). |
| 4 | Connect one social account | Wizard step 4; Connected channels | Logs in with Meta, chooses Page or Instagram account | Checks account type and permissions; writes capability snapshot | Anxious ("will it post on my behalf?") | (a) Instagram account is personal, not professional. (b) No Facebook Page linked. (c) Meta app not yet approved (**Gap**: status of Meta app review and business verification; blueprint §11 says start now). (d) User denies a permission. Each needs a named next step, not an error code. |
| 4b | **Pending branch** | Connected channels: "Pending" badge | Continues; can draft without connection | Holds publish jobs; keeps drafts | Relieved if explained | Users may think the product is broken. Show what works now (drafts, approvals) and when publishing unlocks. |
| 5 | Sample plan and first drafts | Wizard step 5; Calendar; Draft editor | Reviews 1 plan and 3–5 drafts; edits one | Content Agent + Quality Agent produce drafts with checks | **Peak moment.** Delight or disappointment is decided here | Generic copy (voice not learned). Off-brand image. Too many drafts. Solve by generating 3 drafts, not 15, and showing "why this draft" for each. |
| 6 | Approval roles, posting windows, mode, limits | Wizard step 6; Autonomy settings | Accepts defaults or changes two things | Stores policy version (blueprint §6 versioned records) | Wants to finish | The autonomy setup is the hardest decision in the product. Default to "Ask before posting" for everything (see `autonomy-and-trust-ux.md`). Do not show the full matrix. |
| 7 | First approved post goes live | Approval Centre; Post lifecycle screen | Approves one post; sees it scheduled, then live | Publish job, idempotency key, status updates | **Payoff.** Must be visible and reassuring | Publish fails at 9am (token or permission). The user's first experience is then a failure. Have a visible retry and a support contact in the first-post screen. |

**Exit state:** One approved post with visible lifecycle (approved, scheduled, published, with a link). Blueprint §9 and §18 require this.

**Metrics:** Completion of steps 0–7 (funnel). Drop-off at step 4 (connection) is the main expected loss (**Proposed** hypothesis, to test).

**Design notes:**
- The wizard can be left and resumed. Progress is saved after every step. Required for P1 on a bad connection.
- Step 4 must allow "I'll connect later" without losing steps 5–6.
- Step 3 is the highest-trust moment and needs the most copy care. Facts must show their source.

---

## Journey (b): Weekly content cycle — plan, generate, review, approve, schedule

Primary user: P2 (SME marketer), P1 (owner, approve only), P3 (agency, per client).

| # | Step | Screen | User does | System does | Emotion | Failure points |
|---|---|---|---|---|---|---|
| 1 | Monday: see the week | Command Centre | Opens on phone or laptop; reads "This week: 4 drafts to review, 2 posts to approve" | Summarises calendar, approvals, failures | Calm if short | Too many widgets. Cap Command Centre at 5 cards for SME. |
| 2 | Plan the month or week | Calendar (campaign view) | Accepts or edits the campaign brief and 4 pillars | Strategy Agent proposes themes; Trend Agent offers 2–3 timely topics with reasons | Engaged | Trend suggestions that are irrelevant or stale. Show freshness and fit score. Trend sources must be permitted (blueprint §3) — **Gap:** which sources are permitted for MVP. |
| 3 | Generate drafts | Create / Draft list | Picks a slot, taps "Draft" | Content Agent writes per platform; Creative Agent proposes image brief; Quality Agent checks | Hopeful | Long wait. Show progress per draft, not a spinner. |
| 4 | Review drafts | Draft editor with platform previews | Edits caption, swaps image, reads "Checks" | Shows checks: brand, claims, personal data, platform format | Careful; wants control | Caption length limits differ by platform. Preview must match each platform's limits. Source of image not clear: show whether AI-generated (see `autonomy-and-trust-ux.md` §5). |
| 5 | Request changes or approve | Approval Centre | Approves, rejects with reason, or asks for change | Records approval event (immutable), version hash | Relief or irritation | Approval of a version that was then edited. Must block: approval is tied to a version, and any edit returns it to review. |
| 6 | Schedule | Calendar | Drags approved post to a slot, or accepts AI-suggested time | Publishing Engine queues job with idempotency key | Confident | Quiet hours and frequency caps silently changing a time. Explain any moved time. |
| 7 | Publish and see result | Calendar, post detail | Glances at status | Publish attempt; webhook or poll for result | Satisfied | Silent failure. Every failure goes to the Command Centre. |
| 8 | Friday: check results and enquiries | Insights (SME summary) | Reads 3 numbers: reach, saves, enquiries | Analytics Agent summarises, marks what is attributable | Wants a clear answer | Vanity metrics. Lead with the business outcome the user chose (blueprint §2). Enquiry attribution needs a capture path (blueprint §13). |

**Friction to remove:** Approvals returning to WhatsApp screenshots (P2). The approval link must show the same platform preview the editor shows.

**Metrics:** Drafts reviewed per week; approval turnaround; edits per approved draft (override signal); percent of scheduled posts that publish without manual intervention.

---

## Journey (c): Agency onboards a new client and gets client approval

Primary: P3 (account manager), P4 (owner sets defaults), P5 (client approver). Maps to blueprint §6 (`agency_client_relationships`) and §18 (invite users with roles).

| # | Step | Screen | User does | System does | Emotion | Failure points |
|---|---|---|---|---|---|---|
| 1 | Add client workspace | Clients list; "Add client" | Name, brand basics, plan (uses entitlements) | Creates client workspace under agency tenant; applies agency default policy | Efficient | Accidentally inheriting another client's rules. Show "inherits from agency defaults: 4 settings" before confirm. |
| 2 | Connect client's social account | Connected channels (client scope) | Client logs in to Meta themselves, or agency uses an approved business-manager path | Checks permissions; capability badges | Friction, depends on client | Agency does not own the client's Page. Gap: Meta business-manager access rules for agencies. The client may not want to share a login. Design for the client to connect. |
| 3 | Invite client approver | Client > People | Adds Meera by email or phone; picks "Client approver" role | Creates scoped external identity with approval-only permissions | Neutral | Invitations sent to the wrong person. Show the name before sending. Invite link expiry visible. |
| 4 | Agency builds a batch | Calendar (client scope), Draft list | Generates a month, approves internally | Quality checks, including client-specific prohibited claims | Pressure to deliver | Agency approves its own work with no second person. Policy option: "internal reviewer required" (Proposed). |
| 5 | Send for client approval | Approval request | Selects posts, adds a note | Creates approval request with expiring link; email or SMS (**Gap**: WhatsApp requires approved templates and opt-in, blueprint §11) | Hopeful | The link lands in spam or is opened on desktop. Link works on phone, no login, no password. |
| 6 | Client opens link | Client approval page (external, no login) | Reads one post, taps "Approve", "Ask for change", or "Reject" with a reason | Records external approver identity by link, timestamp, IP region (DPDP: minimal data) | 1–2 minutes; anxious about claims | Client is shown tools they did not ask for. Approval page shows only the post, the reason it was made, and three buttons. |
| 7 | Change requested | Agency Approval Centre | Sees change note, edits, resubmits | New version; old approval voided | Irritated but clear | Client's changes conflict with brand rules. Show the conflict and let the agency decide. |
| 8 | Approved batch goes to scheduler | Calendar | Confirms schedule | Publish jobs created per post | Satisfied | Client approved a post but the agency edited a caption after. Version binding prevents this. |
| 9 | Client receives a report | Client-facing report (white-label later) | Reads monthly report | Report built from granted metrics only | Pleased | Showing metrics the platform did not grant. Must show "not available" with reason. |

**Design notes:**
- The external approval page is a separate, minimal surface. It must not expose any other client data, the agency's internal notes or other posts.
- Approval link: one request per link, expiry set by agency (default 7 days, **Proposed**), revocable.
- P5 needs to see who else is in the approval chain. Show "Sent by Neha at BrandAgency" (**Gap:** agency name display rules for white-label).

**Metrics:** Client approval turnaround (median, 80th percentile); percent approved without change; percent of approval links opened; client approval drop-off.

---

## Journey (d): Inbound comment or DM, including escalation

**Blueprint dependency:** Social Inbox is built in weeks 12–13 (§10). Comment and DM access depends on Meta permissions and app review (§11). Until that is granted, this journey runs in a "not available" state. **Gap:** exact comment and DM permissions for Instagram and Facebook Pages, and the messaging window rules, to be checked against Meta documentation.

| # | Step | Screen | User does | System does | Emotion | Failure points |
|---|---|---|---|---|---|---|
| 1 | Message arrives | Inbox list; push or email digest | Notices in the list, or on phone | Webhook received, signature verified, deduplicated | Neutral to anxious if complaint | Webhook delay. Show "last synced" time. |
| 2 | Classify | Thread header tags | Reads tag: question, enquiry, complaint, spam, sensitive | Engagement Agent classifies; confidence shown | Trusting if accurate | Misclassified complaint as question. Show confidence. Low confidence goes to human. |
| 3 | Suggested reply | Reply panel | Edits, sends, or discards | Drafts with source (brand FAQ, price list) | Relieved to get a start | Reply invents a price or availability. Only cite approved facts. Unknown facts: draft says "I'll check and reply" and escalates. |
| 4 | Escalate | Escalation banner | Assigns to a person | Escalation event; SLA timer | Concerned | Hard escalation triggers: refund, legal, health, safety, crisis words, angry tone (blueprint §4). These are never auto-replied. |
| 5 | Send | Thread | Sends human-approved reply | Publishing Engine sends within platform rules | Satisfied | Replying outside the platform messaging window. Show the window's end time (**Gap:** rules). |
| 6 | Lead captured | Lead card | Confirms enquiry details | Creates lead with source (post, ad, thread) | Pleased | Duplicate leads from the same person. Deduplicate by contact, show merge. |

**Autonomy for replies (MVP):** Drafts only. Blueprint §19 and §17 say default to drafts. No automatic DM replies in V1 (**Proposed**). Automatic comment replies only from a narrow allowlist (for example "thank you" to positive comments), added after the pilot (**Proposed**).

**Metrics:** Median time to first response; percent of replies sent as drafted (override rate for replies); escalation rate and time to human decision.

---

## Journey (e): Something goes wrong

Three scenarios, one pattern: detect, say what happened in plain words, offer one next step, keep the user informed, log it.

### (e1) Failed publish

| Step | User sees | System does |
|---|---|---|
| Detect | Command Centre card: "Post did not go out at 9:00 — Instagram rejected it" | Publish attempt failed; error class mapped to plain reason (format, permission, token, platform limit, duplicate) |
| Explain | "The image is 1080×1920 and this account accepts 1:1 and 4:5 for feed. Choose a crop." | Suggests fix (crop) with preview |
| Act | Buttons: "Fix and reschedule", "Post at next window", "Cancel" | Idempotent retry only after user action or safe automatic retry for transient errors; bounded retries, dead-letter after limit (blueprint §14) |
| Confirm | Status changes to "Live" or "Needs you" with reason | Audit event records attempts and final state |

**Failure points:** Retrying a publish that actually succeeded (duplicate post). Idempotency key per job and platform response check (blueprint §6). Users need the message "Posted once. Retry did not post again."

### (e2) Expired token or lost permission

| Step | User sees | System does |
|---|---|---|
| Detect | Connected channels: red badge "Reconnect needed — Instagram". Banner in Command Centre with count of affected posts | Token expiry tracked from connection health; permission check on each publish (blueprint §4 policy engine) |
| Protect | Scheduled posts for this account are paused, not dropped. "3 posts are paused until you reconnect." | Publish jobs held in state `blocked_auth`, not failed |
| Act | One button: "Reconnect" opens Meta login | Re-auth flow; capability snapshot refreshed |
| Recover | "Reconnected. 3 posts resumed at their set times, except 1 that passed its window: reschedule?" | Resumes queue; expired slots flagged |

**Failure points:** Users do not notice the red badge (P1). Send an email and a push to the owner, and to the account admin. Token-expiry warnings before the expiry date, not after. **Gap:** how far ahead Meta token expiry can be known; verify.

### (e3) AI produced off-brand or unsafe content

| Step | User sees | System does |
|---|---|---|
| Catch | Draft shows flag: "Brand check: says 'cheapest in Hyderabad' — no evidence in brand profile" | Quality Agent cites the rule that failed and the source |
| Choose | "Rewrite without this claim", "Keep and ask for evidence", "Discard" | Rewrite creates new version; approval reset |
| Learn | "Add 'cheapest' to prohibited claims for this brand?" | Creates brand rule change with versioning; user confirms (not automatic) |
| If it got through | Post is live, user reports it: "Report a problem" | Pause that post, incident record, notify approver, show how it was approved and by whom (audit). |

**Design rule:** The product never blames the user for approving the content. The approval screen shows that the Quality check flagged it, so an approver can make an informed decision.

**Metrics:** Brand-correction rate per 100 drafts; incidents (content live that should not have been); time to pause after report.

---

## Journey (f): Raising autonomy from Copilot to Controlled Autopilot

Primary: P1 (owner), P2 (marketer), P4 (agency owner sets agency default). Mode names in the UI are plain labels (see `autonomy-and-trust-ux.md` §1); the blueprint names are used internally.

| # | Step | Screen | User does | System does | Emotion | Failure points |
|---|---|---|---|---|---|---|
| 1 | Sees evidence | Autonomy settings, "Track record" card | Reads: "Last 21 drafts for educational posts: 19 approved as-is, 2 edited for wording, 0 blocked" | Computes from approvals, edits and policy decisions | Curious, proud | Counting approvals that were rushed. Show a time-based window, not only counts. |
| 2 | Chooses a scope | Autonomy settings, "Let BrandPilot..." sentence builder | Picks one content class, one channel, a cap per week, and hours | Builds a policy rule and shows it in plain sentence | Cautious | Too wide a scope ("everything"). Refuse "everything" in V1. Max three rules at a time (**Proposed**). |
| 3 | Sees what is excluded | "Always asks you first" list | Reads locked rules: refunds, complaints, prices, health claims, first post on a new channel | Hard-coded exclusions shown | Reassured | Users assume exclusions are removable. Mark them as fixed, with reason. |
| 4 | Confirms | Confirm screen with a 7-day trial | Confirms the rule "for 7 days, then review" | Writes policy version; starts shadow comparison | Nervous but in control | Silent renewal. Expiry must return to the previous mode unless renewed. |
| 5 | Works under the rule | Command Centre "Working on its own: 3 posts this week" | Glances. Can pause in one tap | Publishes within rule; logs every action with the rule ID | Trusting | Auto-published post the user dislikes. Undo: cancel if still scheduled; otherwise incident report (see `autonomy-and-trust-ux.md` §3). |
| 6 | Review at 7 days | Notification and review card | Keeps, narrows or removes rule | Re-scores track record | Satisfied or cautious | Forgetting to review. Auto-revert to asking if no decision in 3 days (**Proposed**). |

**Gate to raise:** Track record threshold met in the content class, and policy checks have no unresolved incidents. Thresholds are **Proposed** in `autonomy-and-trust-ux.md` §2. **Gap:** tune with pilot data.

**Metrics:** Share of rules that are kept after 7 days; rules reverted; incidents per rule; override rate before and after raising.

---

## Cross-journey findings

| # | Finding | Status |
|---|---|---|
| J1 | Phone must handle approval, pause and status. Desktop handles drafting and calendar. | **Proposed** |
| J2 | The first 48 hours depend on platform permissions. A product that waits for Meta approval before showing anything will lose SMEs. Drafting and approval must work before publishing connects. | **Proposed**, consistent with blueprint §20 |
| J3 | Approvals must be bound to a version. Any edit after approval returns the post to review. | **Decided** in principle (blueprint §18 audit trail); mechanism **Proposed** |
| J4 | Escalation and refunds are never automated. | **Decided** (blueprint §4 and §17) |
| J5 | Platform-caused failures (token, permission, format) must reach the user in plain words and must never create duplicate posts. | **Decided** in principle (§14); copy **Proposed** |
| J6 | Client approval needs a no-login path. | **Proposed**; WhatsApp path **Gap** (§11 templates and opt-in) |
