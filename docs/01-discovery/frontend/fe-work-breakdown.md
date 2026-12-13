# Frontend work breakdown: BrandPilot AI v1

**Seats:** Frontend Engineer #1 (content operations) and Frontend Engineer #2 (platform) · **Date:** 2026-12-13 · **Status:** Proposed. Capacity finding in §3 needs a decision before Week 1.

**Legend:** **Decided** = blueprint or business settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and close date in §6.

**Sources:** `screen-inventory.md` (screen IDs), `frontend-architecture.md` (state, realtime, capability model), `component-inventory.md` (components and build order), blueprint §5, §10, §13, §18, §20, §21, `docs/01-discovery/integrations/platform-capability-matrix.md`, `docs/01-discovery/qa/test-strategy.md`, `docs/01-discovery/ux/personas-and-jobs.md`.

---

## 0. Summary

1. **The two-engineer frontend plan does not fit the 16-week v1 scope.** Core frontend work is about 316 engineer-days (FE#1 172, FE#2 144). Two engineers provide about 128 productive days over 16 weeks. Even after the cuts in §4, the pilot-minimum scope is about 282 days, which is roughly 2.2 times capacity. This is the decision that matters most (§9, D-FE-01).
2. **Approvals come after publishing in the roadmap, but the pilot requires approval on every post** (blueprint §13 and §10). A minimal approval gate must move into Weeks 8 to 9 (C-19).
3. **The social inbox is not available for the pilot.** Meta comment reads need Advanced Access, and DMs are not in the MVP channel plan. Inbox screens are conditional and are not counted in the pilot scope (about 14 days saved).
4. **Blueprint §20 expects an AI brand profile review in the first two weeks.** The roadmap places it in Weeks 3 to 4 (G-FE-21).
5. **Blueprint §7 does not define resources the front end needs** for autonomy and pause, audit, onboarding progress, the event stream, the dashboard summary, notifications and data requests (G-FE-01, 10, 12, 14, 15, 19, 20, 22). Architect must add them before Week 3.

---

## 1. Sizing and capacity assumptions

| Item | Value | Basis |
|---|---|---|
| Size S | 2 ideal engineer-days | One screen or one component with tests |
| Size M | 4 ideal engineer-days | A feature with several components, states and tests |
| Size L | 8 ideal engineer-days | A multi-part feature; should be split before Week 5 |
| Productive share | 80% of a 5-day week | Meetings, reviews, incidents, on-call |
| Capacity per engineer | 4 productive days per week, 64 days over 16 weeks | Derived |
| Capacity for two engineers | 128 days | Derived |
| Accuracy | About ±30% | Early estimates, no designs yet (G-FE-18) |

Estimates exclude design work (done by the UX seat), backend work, and QA-owned E2E harness work, except where a story says otherwise.

---

## 2. Phase map (blueprint §10, 16 weeks)

| Phase (weeks) | FE#1 (content ops) | FE#2 (platform) | Backend or external dependency | FE exit criteria |
|---|---|---|---|---|
| Foundation (1 to 2) | Design tokens, five-state primitives, typed client pipeline, mocks (C-01 to C-04) | Scaffold, shell, auth, session, invitation, i18n, scope context, workspace switcher (P-01 to P-08, P-25) | Auth contract, session model (G-FE-03), OpenAPI spec (G-FE-09) | A user can sign up, sign in, and switch workspace; every primitive has tests and axe checks |
| Brand and AI foundation (3 to 4) | Shared content primitives | Onboarding steps 1 to 3, brand list and profile review, versions, rules, sources, realtime client (P-09 to P-16) | Brand profile API and extraction job (G-FE-06); onboarding progress (G-FE-20) | A user can review and edit an AI-extracted brand profile with provenance and version history |
| Content planning (5 to 6) | Command Centre shell, campaigns, calendar read views, draft editor, previews, quality panel (C-05 to C-14) | Tenant isolation suite starts (P-24); capability gating (starts Week 7) | Campaign, content and calendar APIs; Quality Agent schema (G-FE-31) | A user can create a campaign, see the calendar, and edit a draft for two platforms with checks shown |
| Connectors and publishing (7 to 9) | Schedule from calendar, publish queue, job timeline, retry, pause, minimal approval gate, reschedule (C-15 to C-23) | Channels list, connect flow, channel detail, health events, onboarding steps 4 and 7 (P-17 to P-23) | Meta app review status (G-FE-23); publish job states (G-FE-11); pause API (G-FE-12) | A scheduled post publishes on the Meta test app with visible states and a working pause |
| Approval and creative (10 to 11) | Approval queue, diff review, comments, external approver page, autonomy matrix, audit trail, media library, creative brief (C-24 to C-39, C-41) | Not on critical path (FE#2 supports the onboarding governance step and the isolation suite) | Approvals and policy API (G-FE-14); audit API (G-FE-15); signed upload URLs (DevOps) | Every pilot post can be approved from the approval screen on desktop and phone; audit shows who approved what |
| Inbox and analytics (12 to 13) | Command Centre performance widget (C-42); inbox only if permitted (C-43 to C-45) | Analytics overview, post table, baseline report (P-26 to P-28) | Metric availability (G-FE-07); inbox permissions (G-FE-23) | Baseline metrics show with capability states; no zero is shown for unavailable data |
| Agency and commercial (14 to 15) | Audit export (C-40) | Agency clients, client switcher, members, roles, settings, plans, usage, billing, invoices (P-29 to P-39) | Billing provider (G-FE-04); data-request endpoint (G-FE-22) | An agency owner can create clients, invite members, and see usage per client |
| Hardening and pilot (16) | Pilot E2E journey, accessibility fixes, performance tuning, pilot support hooks (C-46 to C-49) | Accessibility fixes (P-40); white-label spike (P-41) | Staging with Meta test app; pilot runbook | Pilot journey passes in staging; no open P0 or P1 defects in frontend |

---

## 3. Capacity check

### 3.1 Scope scenarios

| Scenario | FE#1 days | FE#2 days | Total | Ratio to 2-FE capacity (128) | Engineer-weeks at 2 FE |
|---|---|---|---|---|---|
| Full core v1 (all `v1` items in §5) | 172 | 144 | 316 | 2.5 | 40 weeks |
| Pilot-minimum (after §4 cuts) | 154 | 128 | 282 | 2.2 | 35 weeks |
| Pilot-minimum, estimates 30% lower | 108 | 90 | 197 | 1.5 | 25 weeks |

Inbox (conditional, 14 days) and Later items (34 days) are excluded from all three.

### 3.2 Levelled schedule

Each engineer's work was scheduled in order of earliest start, at 4 productive days per week, with each story's start no earlier than its planned week.

| Scenario | FE#1 last story finishes | FE#2 last story finishes | Stories finishing after Week 16 (FE#1 / FE#2) |
|---|---|---|---|
| Full core | Week 44 | Week 36 | 31 / 23 |
| Pilot-minimum | Week 40 | Week 32 | 28 / 18 |

These are planning numbers from rough estimates, not a delivery commitment. The conclusion holds at 30% lower estimates: the pilot-minimum FE#1 queue alone is about 27 weeks of work.

### 3.3 Options

| Option | What it means | Fits Week 16? | Cost and risk |
|---|---|---|---|
| **A. Add two frontend engineers** from Week 3 (four in total) | Gives 256 productive days over 16 weeks | Almost. Pilot-minimum needs 282, so about 26 days still have to come out (cut candidates in §4 plus one more item) | Hiring lead time. Onboarding cost in the middle of build. |
| **B. Keep two engineers and narrow the pilot** | The pilot runs on publish, approve, onboarding, calendar and basic analytics. Agency and billing move after the pilot. | Yes, if §18 changes | Changes the blueprint's V1 acceptance criteria (§18). Needs Product sign-off. Agency roll-out is later. |
| **C. Keep scope, move the pilot** | Pilot runs in about Week 32 to 35 | No | Delays the pilot and the proof point (§13). Weakens the 16-week plan. |
| **D. Add one engineer plus contract support** | Three in total, plus a contractor for agency and billing screens (Weeks 14 to 15) | Partly. The gap shrinks to about 10 to 15 days. | Contractor needs a full handover. Recommended if B is rejected. |

**Recommendation (Proposed):** Option A or D, decided in Week 0. If neither is possible, Option B, with Product sign-off on the narrowed §18 scope.

---

## 4. Cut candidates (pilot-minimum scope)

These are the cuts applied in §3.1. Each one is reversible after the pilot. None of them changes a blueprint acceptance criterion by itself, but together they reduce the agency and analytics surface.

| Story | Change | Days saved | Why it can wait |
|---|---|---|---|
| P-26 Analytics overview | L to M | 4 | Baseline numbers are in the post table (P-27) |
| P-28 Reports | defer | 4 | CSV export from P-27 covers the pilot's baseline |
| P-31 Per-client usage | defer | 2 | Only needed once agencies are live |
| P-38 Invoices | defer | 2 | Pilot is invoiced manually or not yet |
| P-39 Notification settings | defer | 2 | Email defaults are enough |
| P-15 Knowledge sources | M to S | 2 | Upload only, no ingestion status UI |
| C-40 Audit export | defer | 2 | The audit list (C-38) shows what the pilot needs |
| C-34 Template picker | defer | 2 | Pilot uses briefs, not templates |
| C-42 Command Centre performance widget | defer | 4 | Analytics page is enough for the pilot |
| C-35 Autonomy matrix | L to M | 4 | Pilot uses one mode for all posts |
| C-29 Approver rules | M to S | 2 | Pilot has one owner approver |
| C-33 Asset detail | M to S | 2 | Basic preview only |
| C-31 Creative brief form | M to S | 2 | Fields reduced to the pilot's brief |

Total saved: 34 days (FE#1 18, FE#2 16). Cuts alone do not solve the capacity gap. See §3.3.

---

## 5. Epics and stories

Stories are grouped by epic. The "Scope" column shows `v1`, `v1, reduced` (cut candidate), `v1, conditional` (inbox, depends on permission), or `Later`. Epic totals are in §5.3.

### 5.1 FE#2: platform (owner: Frontend Engineer #2)

Epics: E-P1 Foundation shell and auth (P-01 to P-08, P-25); E-P2 Brand and onboarding (P-09 to P-16); E-P3 Channels and capabilities (P-17 to P-23); E-P4 Analytics (P-26 to P-28); E-P5 Agency, team, settings, billing (P-29 to P-39); E-P6 Hardening (P-40 to P-42).


| ID | Story | Size | Days | Weeks | Scope | Depends on |
|---|---|---|---|---|---|---|
| P-01 | Scaffold web app: Vite, React, TypeScript strict, Tailwind, shadcn init; lint, typecheck, unit test in CI | S | 2 | 1 | v1 | None; stack Decided in blueprint §5 |
| P-02 | App shell: routing, layouts, route guards, 404/500 pages, workspace-scoped URLs | M | 4 | 1-2 | v1 | P-01 |
| P-03 | Auth screens: sign up, log in, verify email, forgot/reset password | M | 4 | 1-2 | v1 | BE /auth contract (Week 1) |
| P-04 | Session handling: cookie session, 401/403 handling, CSRF header, logout clears all cached state | M | 4 | 2 | v1 | BE session model decision (Gap G-FE-03) |
| P-05 | Invitation acceptance page (/invite/:token) | S | 2 | 2 | v1 | BE invitations resource |
| P-06 | i18n scaffold (English only, ICU keys), en-IN number and date formatting, ₹ and IST | S | 2 | 2 | v1 | None |
| P-07 | Tenant and workspace context: membership-checked scope, scoped query keys, cache reset on switch | M | 4 | 2 | v1 | BE /me and memberships |
| P-08 | Workspace switcher and create-workspace dialog | S | 2 | 2 | v1 | P-07 |
| P-09 | Realtime client: SSE stream with polling fallback, reconnect, shared across tabs | M | 4 | 3 | v1 | BE event stream endpoint (Gap G-FE-01) |
| P-10 | Onboarding wizard shell (stepper, resume, save per step) and steps 1-2 (setup type, brand basics) | M | 4 | 3 | v1 | Onboarding progress resource (G-FE-20); first-run milestone (G-FE-21) |
| P-11 | Brands: list, create, overview with profile completeness and next action | M | 4 | 3 | v1 | /brands |
| P-12 | Brand profile review and edit: AI-extracted fields with source and edited-by-human markers | L | 8 | 3-4 | v1 | Brand profile API and extraction job shape (Gap G-FE-06) |
| P-13 | Brand profile version history and diff | M | 4 | 4 | v1 | brand_voice_versions API |
| P-14 | Brand rules editor: do/don't, prohibited claims, examples | M | 4 | 4 | v1 | /brand-rules |
| P-15 | Knowledge sources: add URL or file, show ingestion status | M | 4 | 4 | v1, reduced M to S | Knowledge source resource; ingestion job state (G-FE-06) |
| P-16 | Onboarding step 3: brand import with live progress | M | 4 | 4 | v1 | P-09, ingestion job |
| P-17 | Capability gating: CapabilityBadge, entitlement and permission reason copy, flag hooks | M | 4 | 7 | v1 | /social/capabilities; /me/entitlements (Gap G-FE-02) |
| P-18 | Connected channels list with connection health | M | 4 | 7 | v1 | /social/connections, /social/accounts |
| P-19 | Connect flow: OAuth return, 'what you granted' review, pending or manual state | M | 4 | 7-8 | v1 | Meta app review and Advanced Access status (G-FE-23) |
| P-20 | Channel detail: permissions, capability matrix, token expiry, reconnect | M | 4 | 8 | v1 | /social/capabilities |
| P-21 | Connection health events and app-wide token-expiry banner | S | 2 | 9 | v1 | P-09, health events |
| P-22 | Onboarding step 4: connect first account | S | 2 | 8 | v1 | P-19 |
| P-23 | Onboarding step 7: first approved post confirmation and lifecycle | S | 2 | 9 | v1 | C-17, C-19 |
| P-24 | Tenant-isolation E2E suite (cross-workspace and cross-client cache leak tests), started early | M | 4 | 6 | v1 | P-07 |
| P-25 | CI gates: bundle budget, Lighthouse CI, axe on shared primitives | S | 2 | 2-3 | v1 | C-02 |
| P-26 | Analytics overview: KPI tiles, date range, channel filter, permission-limited states | L | 8 | 12-13 | v1, reduced L to M | /analytics; metric availability per permission (Gap G-FE-07) |
| P-27 | Post performance table with sort and CSV export | M | 4 | 13 | v1 | /published-posts, post_metrics |
| P-28 | Baseline report: builder, saved list, view, CSV export | M | 4 | 13 | Defer to after pilot | /reports |
| P-29 | Agency: client workspace list and create client | M | 4 | 14 | v1 | /agency-clients |
| P-30 | Client switcher, scope breadcrumb, out-of-scope handling (404, no existence leak) | M | 4 | 14-15 | v1 | P-07, P-29 |
| P-31 | Agency: per-client usage view | S | 2 | 15 | Defer to after pilot | usage_events API |
| P-32 | Members: list, invite, remove, change role | M | 4 | 14 | v1 | /members, invitations |
| P-33 | Roles: read-only permission matrix | S | 2 | 14 | v1 | Role matrix (Gap G-FE-05) |
| P-34 | Settings: organisation, security (sessions), data request form (DPDP) | M | 4 | 14-15 | v1 | Data-request endpoint (G-FE-22) |
| P-35 | Plans and entitlements display, upgrade gate | M | 4 | 14 | v1 | plan_entitlements; billing provider (Gap G-FE-04) |
| P-36 | Usage meters: AI generation, connected accounts, seats; overage in ₹ | M | 4 | 15 | v1 | usage_events |
| P-37 | Billing: hosted checkout and portal redirect, subscription status | M | 4 | 15 | v1 | Billing provider decision (Gap G-FE-04) |
| P-38 | Invoices list and GST invoice download | S | 2 | 15 | Defer to after pilot | invoices API; GST fields |
| P-39 | Notification settings (email) | S | 2 | 15 | Defer to after pilot | Notification API (G-FE-19) |
| P-40 | Accessibility remediation on platform screens | M | 4 | 16 | v1 | P-25 |
| P-41 | White-label theming spike: token loader and contrast validation | S | 2 | 16 | Later | Scope Gap G-FE-08 |
| P-42 | White-label settings screen and per-tenant domain | M | 4 | Later | Later | Scope Gap G-FE-08 |

### 5.2 FE#1: content operations (owner: Frontend Engineer #1)

Epics: E-C1 Foundation (C-01 to C-04); E-C2 Command Centre (C-05, C-06, C-41, C-42, C-22); E-C3 Campaigns and calendar (C-07 to C-10, C-15, C-21); E-C4 Draft editor and previews (C-11 to C-14, C-30, C-13); E-C5 Publishing (C-16 to C-20, C-23); E-C6 Approvals (C-19, C-24 to C-29); E-C7 Creative Studio (C-31 to C-34); E-C8 Autonomy and audit (C-35 to C-39, C-40); E-C9 Inbox (C-43 to C-45, conditional); E-C10 Hardening (C-46 to C-49); E-C11 Later (C-50 to C-54).


| ID | Story | Size | Days | Weeks | Scope | Depends on |
|---|---|---|---|---|---|---|
| C-01 | Design tokens (CSS custom properties), shadcn base primitives customised, Storybook | M | 4 | 1-2 | v1 | UX design tokens (G-FE-18) |
| C-02 | Shared state primitives: ResourceState with Loading, Success, Empty, Error, Offline/Disconnected variants | M | 4 | 2 | v1 | C-01 |
| C-03 | Typed API client pipeline: OpenAPI to openapi-typescript and openapi-fetch; drift check in CI | S | 2 | 1-2 | v1 | OpenAPI spec published (Gap G-FE-09) |
| C-04 | MSW mock handlers and persona fixtures for every resource | S | 2 | 2 | v1 | C-03 |
| C-05 | Command Centre shell with module-aware sections and next-best-action card | M | 4 | 5 | v1 | Dashboard summary endpoint (Gap G-FE-10) |
| C-06 | Command Centre: upcoming posts and drafts-to-review widgets | S | 2 | 6 | v1 | /calendar |
| C-07 | Campaign list and create wizard (goals, audience, offers, dates) | M | 4 | 5 | v1 | /campaigns |
| C-08 | Content pillars editor | S | 2 | 5 | v1 | /campaigns |
| C-09 | Campaign detail: brief, pillars, linked content, calendar slice | M | 4 | 6 | v1 | /campaigns/:id |
| C-10 | Calendar: month, week and list views, read-only, filters | L | 8 | 5-6 | v1 | /calendar, /content-items |
| C-11 | Draft editor: per-platform variants, character limits, hashtags, autosave | L | 8 | 5-6 | v1 | /content-items, /content-versions |
| C-12 | Platform previews: Instagram feed and Facebook post (labelled illustrative) | M | 4 | 6 | v1 | C-11 |
| C-13 | Save conflict handling (version check, reload prompt) | S | 2 | 6 | v1 | BE versioning (Blueprint §6) |
| C-14 | AI provenance and quality-check panel (brand, policy, claim results) | M | 4 | 6 | v1 | Quality Agent output schema (G-FE-31) |
| C-15 | Schedule from calendar: slot picker, posting windows, quiet-hours warnings | M | 4 | 8 | v1 | /publish-jobs, policy API |
| C-16 | Publish queue list: states, filters, visible retries | M | 4 | 8 | v1 | /publish-jobs |
| C-17 | Job status timeline and job detail page | M | 4 | 8 | v1 | Job state model (Gap G-FE-11) |
| C-18 | Emergency pause: global and scoped control, banner | M | 4 | 8 | v1 | Pause API (not in §7; Gap G-FE-12) |
| C-19 | Minimal approval gate: approve or reject a single post (pulled forward from Weeks 10-11) | M | 4 | 8-9 | v1 | /approvals (minimal) |
| C-20 | Retry and cancel with confirmation and idempotency messaging | S | 2 | 9 | v1 | C-17 |
| C-21 | Calendar reschedule: drag plus keyboard-accessible menu (WCAG 2.5.7) | M | 4 | 9 | v1 | C-15 |
| C-22 | Failed items and disconnected accounts widget | S | 2 | 9 | v1 | P-21 |
| C-23 | Published post detail with lifecycle and metrics placeholder | S | 2 | 9 | v1 | /published-posts |
| C-24 | Approval queue: role-filtered, due-soon, batch view | M | 4 | 10 | v1 | /approvals |
| C-25 | Approval detail with diff against last approved version | L | 8 | 10-11 | v1 | /approval-events, content_versions |
| C-26 | Comments, request changes, approve or reject with reason | M | 4 | 11 | v1 | /approval-events |
| C-27 | External approver page (/a/:token): scoped, expiring, one-tap decisions | M | 4 | 11 | v1 | Magic-link approvals (Proposed, UX F1; Gap G-FE-13) |
| C-28 | Phone-first approval layout and one-tap decisions | M | 4 | 11 | v1 | C-24, C-26 |
| C-29 | Approval policies and approver rules (read and simple edit) | M | 4 | 11 | v1, reduced M to S | /policies |
| C-30 | Version history and restore | M | 4 | 10 | v1 | content_versions |
| C-31 | Creative brief form linked to campaign | M | 4 | 10 | v1, reduced M to S | /creative-briefs |
| C-32 | Media library: resumable upload, search, tags | L | 8 | 10-11 | v1 | /assets, signed upload URLs (DevOps) |
| C-33 | Asset detail and format preview (1:1, 4:5, 9:16 view only) | M | 4 | 11 | v1, reduced M to S | /assets, asset_variants |
| C-34 | Template picker (no generation) | S | 2 | 11 | Defer to after pilot | Templates API (G-FE-24) |
| C-35 | Autonomy matrix: workspace, channel, content type, action; three modes with plain labels | L | 8 | 10-11 | v1, reduced L to M | /policies (autonomy scope not in §7; Gap G-FE-14) |
| C-36 | Policy decision explainer ('why was this held or blocked') | S | 2 | 11 | v1 | policy_decisions |
| C-37 | Pause scope management and pause history link | S | 2 | 11 | v1 | C-18, audit API |
| C-38 | Audit trail: list and filters (actor, action, resource, date) | M | 4 | 11 | v1 | /audit-events (not in §7; Gap G-FE-15) |
| C-39 | Audit event detail with before and after diff, linked policy decision | S | 2 | 11 | v1 | C-38 |
| C-40 | Audit export (CSV) for admins | S | 2 | 15 | Defer to after pilot | C-38 |
| C-41 | Command Centre: approvals-waiting widget | S | 2 | 11 | v1 | C-24 |
| C-42 | Command Centre: performance widget | M | 4 | 13 | Defer to after pilot | P-26 |
| C-43 | Social inbox: thread list, filters, assignment | M | 4 | 12 | v1, conditional | Meta comment permission (G-FE-23) |
| C-44 | Social inbox: thread view, suggested reply editor, escalation banner | L | 8 | 12-13 | v1, conditional | Reply permission; Engagement Agent (AI seat) |
| C-45 | Social inbox: real-time new-message updates | S | 2 | 13 | v1, conditional | P-09 |
| C-46 | Pilot E2E journey in Playwright: onboarding to approve to publish | M | 4 | 15-16 | v1 | C-19, P-16 |
| C-47 | Accessibility remediation on content and approval screens | M | 4 | 16 | v1 | C-02 |
| C-48 | Performance tuning: lazy-load editor, virtualise calendar | S | 2 | 16 | v1 | C-10, C-11 |
| C-49 | Pilot support hooks: copy job ID, diagnostics bundle | S | 2 | 16 | v1 | C-17 |
| C-50 | Trends and insights screens | L | 8 | Later | Later | Trend Intelligence scope (Gap G-FE-16) |
| C-51 | Recommendations screen | M | 4 | Later | Later | Analytics Agent (Gap) |
| C-52 | Image generation UI and video brief/generation UI | L | 8 | Later | Later | Creative provider decision (Gap G-FE-17) |
| C-53 | Controlled Autopilot permissions UI | M | 4 | Later | Later | Gated on pilot evidence (Blueprint §4) |
| C-54 | Lead capture and enquiry attribution screens | M | 4 | Later | Later | Lead capture design (G-FE-25) |

### 5.3 Totals

| Owner | v1 core (days) | Inbox, conditional (days) | Later (days) |
|---|---|---|---|
| FE#1 | 172 | 14 | 28 |
| FE#2 | 144 | 0 | 6 |
| Total | 316 | 14 | 34 |

---

## 6. Gap register

Each gap names an owner and a close date. Week numbers count from kick-off. If a gap is not closed by its date, the stories that depend on it move in the schedule and the phase exit criteria in §2 are at risk.

| ID | Gap | Owner | Close by | Blocks |
|---|---|---|---|---|
| G-FE-01 | Realtime event stream endpoint and event schema | Architect | Week 2 | P-09, P-21, C-45 |
| G-FE-02 | Entitlements, flags and platform limits fields (character limits, carousel size) | Architect, BE | Week 2 | P-17, C-06, C-11 |
| G-FE-03 | Session model (cookie), CSRF, MFA scope for v1 | Architect, Security | Week 1 (ADR) | P-03, P-04, ST-04 |
| G-FE-04 | Billing provider, plan limits, overage model, GST invoicing, margin view | Product, Finance | Week 12 | P-35, P-36, P-37, P-38 |
| G-FE-05 | Role matrix | Product, Security | Week 2 | P-32, P-33 |
| G-FE-06 | Brand profile, extraction and ingestion job shape, provenance and confidence fields | AI seat, BE | Week 3 | P-12, P-15, P-16 |
| G-FE-07 | Metric availability per account permission (Meta Standard vs Advanced) | Integrations seat | Week 8 | P-26, P-27 |
| G-FE-08 | White-label scope and tier | Product | Week 8 | P-41, P-42 |
| G-FE-09 | OpenAPI spec published and versioned from the backend | BE lead | Week 1 | C-03, all API-backed stories |
| G-FE-10 | Dashboard summary endpoint for Command Centre | BE | Week 5 | C-05 |
| G-FE-11 | Publish job state machine (state names, transitions) | BE | Week 6 | C-16, C-17, P-23 |
| G-FE-12 | Pause API and events (scopes: tenant, workspace, channel, campaign) | BE | Week 7 | C-18, C-37 |
| G-FE-13 | External approver token model (scope, expiry, rate limit, audit) | Product, Security | Week 8 | C-27, APR external |
| G-FE-14 | Autonomy modes, scopes and policy API; plain labels (decision Q-003) | Product, BE | Week 6 | C-35, C-36, ON-06 |
| G-FE-15 | Audit events API (read, filters, export) | BE | Week 9 | C-38, C-39, C-40 |
| G-FE-16 | Trends and insights scope (in nav, in no roadmap phase) | Product | Week 4 | Later items C-50 |
| G-FE-17 | Creative generation provider and cost | Product, AI seat | Week 8 | C-52 |
| G-FE-18 | UX designs and design tokens (per screen, states, copy) | UX seat | Week 2 (tokens); Week 4 (brand, onboarding); each phase thereafter | C-01, all screens |
| G-FE-19 | Notification channels for approvals and failures | Product | Week 8 | P-39, SH-08 |
| G-FE-20 | Onboarding progress and resume resource | BE | Week 3 | P-10, ON-01 to ON-07 |
| G-FE-21 | First-run milestone: AI brand profile review in Week 2 or Week 4 (blueprint §20 vs §10) | Product, Engineering lead | Week 1 | P-10, P-11, P-12 |
| G-FE-22 | Data-request endpoint (access, correction, deletion) | BE, Legal | Week 14 | P-34 |
| G-FE-23 | Meta permissions and Advanced Access timeline (publish and comments) | Integrations seat, business | Week 0 start; status checked Week 7 | P-19, C-43 to C-45 |
| G-FE-24 | Templates API | BE | Week 10 | C-34 |
| G-FE-25 | Lead capture screens in v1 or later | Product | Week 4 | LT-01 |
| G-FE-26 | Media rights and consent flag (for client home photos, persona P1) | Product, Legal | Week 9 | STU-04, C-33 |
| G-FE-27 | CloudFront behaviour for streaming (SSE) responses and origin timeouts | DevOps | Week 3 | P-09 |
| G-FE-28 | Web push on iOS home-screen web apps and Android Chrome | FE#1 spike | Week 10 | Notification decision (§10 architecture) |
| G-FE-29 | Calendar library spike (custom vs react-big-calendar) | FE#1 | Week 4 | C-10 |
| G-FE-30 | Whether AI drafts may mix Hindi, Telugu and English (UX finding F4) | Product | Week 6 | C-11, C-14 |
| G-FE-31 | Quality Agent output schema (check names, statuses, reasons) | AI seat | Week 5 | C-14 |
| G-FE-32 | Frontend headcount for v1 (see D-FE-01) | Business, Product | Week 0 | All |

---

## 7. Dependencies on other seats

| Seat or party | What FE needs | By when | Stories affected |
|---|---|---|---|
| Architect and BE lead | OpenAPI spec (G-FE-09) with the resources in G-FE-01, 02, 10, 11, 12, 14, 15, 20, 22, 24 | Week 2 (core), Week 6 (job, pause, policy) | Most FE#2 and FE#1 stories |
| UX | Tokens (Week 2), brand and onboarding screens (Week 4), approval and calendar designs (Week 5 and Week 9), capability copy (Week 6) | Per row | C-01, P-10, P-12, C-10, C-24, P-18 |
| Integrations | Capability matrix as data, permission status, metric availability | Week 7; Week 8 | P-17 to P-22, P-26 |
| AI seat | Brand extraction output, Quality Agent schema, draft generation contract | Week 3; Week 5 | P-12, C-14, C-11 |
| DevOps | CloudFront streaming behaviour, S3 signed URLs with expiry, environments | Week 3; Week 10 | P-09, C-32 |
| QA | Test harness, canary fixtures, staging with Meta test app, E2E ownership split | Week 2 (harness), Week 6 (isolation), Week 15 (pilot E2E) | P-24, C-46 |
| Product | Decisions in §9; role matrix; plan limits; autonomy labels | Per row | Most |

Blueprint §5 and §11 are clear about the channel plan. Meta is the only channel that the frontend builds for v1. LinkedIn, YouTube, Google Business and WhatsApp are capability-state rows only, never publish buttons, until their permissions are approved (integrations matrix).

---

## 8. Risks

| # | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R-FE-01 | Capacity: two engineers cannot deliver the v1 scope in 16 weeks | High (see §3) | High | D-FE-01 decision; cut list §4; pilot-minimum scope | Product, Engineering lead |
| R-FE-02 | Approval gate arrives after publishing, so the pilot publishes unapproved posts or waits | High if roadmap unchanged | High | C-19 pulled into Weeks 8 to 9 | Engineering lead |
| R-FE-03 | Designs do not arrive on time, so FE builds on assumptions and rework follows | High | Medium | Tokens and primitives first; screen designs gated by phase (G-FE-18) | UX seat |
| R-FE-04 | Meta permissions delay the connect flow, so the pilot cannot connect its accounts | Medium | High | Pending and manual states are built in (P-19, CapabilityBadge); start app review in Week 0 | Integrations seat |
| R-FE-05 | Cross-tenant data leakage through caches or stale scopes | Low (with controls) | Severe | Scoped keys, no persistence, canary tests in CI (architecture §5) | FE#2 |
| R-FE-06 | Real-time events are unreliable behind CloudFront, so job status goes stale | Medium | Medium | SSE with polling fallback; verify streaming early (G-FE-27) | FE#2, DevOps |
| R-FE-07 | Calendar and editor take longer than estimated (L items) | High | Medium | Calendar spike in Week 4 (G-FE-29); split L items before Week 5 | FE#1 |
| R-FE-08 | Accessibility fixes pile up for Week 16 | Medium | Medium | Axe in CI from Week 2; accessibility story per phase; manual screen-reader pass in Week 15 | Both |
| R-FE-09 | Phone approvals fail on low-end devices and poor networks | Medium | High | Budgets in architecture §12; external approver entry under 60 KB; test on a mid-range Android | FE#1 |
| R-FE-10 | Inbox screens are built before permission exists and then unused | Medium | Low | Inbox conditional; build only after G-FE-23 is closed | Engineering lead |
| R-FE-11 | i18n retrofit later costs more than planned | Low | Medium | ICU keys and formatters from Week 1; pseudo-locale in Storybook | Both |

---

## 9. Decisions needed

| ID | Decision | Options | Recommendation | Owner | Needed by |
|---|---|---|---|---|---|
| D-FE-01 | Frontend capacity for v1 | A: add two engineers. B: narrow pilot scope. C: move the pilot. D: add one engineer plus contractor | A or D (§3.3); B if neither | Business, Product | Week 0 |
| D-FE-02 | Approval gate timing | Keep Weeks 10 to 11, or pull a minimal gate into Weeks 8 to 9 | Pull minimal gate forward (C-19) | Product, Engineering lead | Week 1 |
| D-FE-03 | First-run milestone (blueprint §20 vs §10) | Brand review in Week 2, or milestone moved to Week 4 | Move to Week 4 unless the pilot needs it earlier | Product | Week 1 |
| D-FE-04 | Inbox in v1 | In v1 for pilot, or conditional and out of pilot scope | Conditional and out of pilot scope (Meta comments need Advanced Access) | Product, Integrations | Week 1 |
| D-FE-05 | Command Centre nav placement of publishing, autonomy and audit (blueprint §9 has 10 items) | As in screen inventory §1.1, or add nav items | As in screen inventory §1.1 | Product, UX | Week 2 |
| D-FE-06 | Mobile strategy | Responsive web v1 (recommended), or native app in v1 | Responsive web v1; revisit after pilot (architecture §10) | Product | Week 2 |
| D-FE-07 | Session model | Cookie session (recommended), or bearer tokens | Cookie session (G-FE-03) | Architect | Week 1 |
| D-FE-08 | Autonomy mode labels in UI | Blueprint names, or plain labels (screen inventory R5) | Plain labels, with blueprint names internal | Product, UX | Week 6 |
| D-FE-09 | Brand profile owner (FE#2 or FE#1) | Brand onboarding and profile to FE#2 (as in this breakdown), or to FE#1 since it feeds content | FE#2 owns the profile; FE#1 consumes brand rules | Engineering lead | Week 1 |

---

## 10. Working agreements

- **Story size rule.** No L story starts without a split into S and M stories, from Week 5 on.
- **Definition of done** (every story): five states covered through primitives; tests (unit or component, plus one E2E path for flows); axe passes; copy reviewed by UX; no direct server-state calls outside the API client; scope keys lint clean; feature flag set where incomplete.
- **Shared code** in `packages/ui` needs both FEs to review.
- **Demo cadence:** Friday demos against staging, with the phase exit criteria in §2 as the checklist.
- **Weekly capacity check:** Engineering lead compares actuals with §3.2 each Friday. If FE#1 is more than one week behind, cut candidates in §4 are applied in order before any scope is added.
