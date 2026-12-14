# BrandPilot AI: Product requirements, Governed v1

**Owner:** Engineering lead (build pack) · **Date:** 2026-12-13 · **Status:** Proposed. Developers build from this after business Go (B-01).
**Working name:** BrandPilot AI. Name decision B-02 must close before Meta business verification is filed (report §2).
**Sources (override order):** `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md`, then `docs/02-report/DISCOVERY-REPORT.md`, then the seat documents. Acceptance scenario IDs (S01.1 to S22.3) are from `docs/01-discovery/qa/acceptance-criteria.md`.

**Legend.** **Decided** = in the report, blueprint or acceptance criteria. **Proposed** = team design, to be ratified. **Gap** = open; the ID and owner are named in §10.

---

## 1. Problem

Indian SMEs such as ZenStudios Interiors (Hyderabad, residential interiors) post when they can, and gaps of three to six weeks are common (`ux/personas-and-jobs.md` P1). Content that does go out is hard to approve: approvals happen by WhatsApp screenshot, nobody can say who approved what, and AI-written text can make a price, a timeline or a claim the business never agreed to.

Governed v1 gives one brand a working loop: plan, draft, approve, schedule, publish and report, with an emergency pause and an audit trail from the first publishing feature. It does not try to be a fully autonomous marketing department on day one (report §2).

**Launch claim (Proposed, B-06):** *"AI plans and drafts your social media, you approve, and every step is recorded."* Do not use "autonomous" until the pilot proves it.

## 2. Users

v1 users are three people. Agency personas are out of v1 (§9).

| Persona (composite, to be validated in interviews) | v1 role | What they do in v1 | Source |
|---|---|---|---|
| P1 **Lakshmi**, studio owner (Android phone) | Owner and approver | Approves each post on her phone, pauses publishing from the phone, reads what went live | `ux/personas-and-jobs.md` P1, F3 |
| P2 **Arjun**, in-house marketer (laptop plus phone) | Creator | Drafts the campaign, the 30-day plan and posts; submits for approval; reads the audit trail | P2, F1 |
| P5 **Meera**, client approver (phone only, no login wanted) | External approver | Approves or asks for change through a one-use, expiring link (FR-044) | P5, F1 |

Roles (Gap G-A01): the report names three roles, **owner, approver, creator**. The acceptance criteria use five (**Owner, Admin, Editor, Approver, Viewer**, S01.3), and `api-contracts.md` uses seven. This PRD uses the report's three plus **Viewer** (read-only, needed for the external view) and marks Admin as a Gap. The matrix must be confirmed by week 2.

Who buys: owner or marketer (Gap, interviews B-09).

## 3. Goals and non-goals

### 3.1 Goals (v1)

| # | Goal | Measured by |
|---|---|---|
| G1 | One brand runs the loop: plan to publish to report, with no engineer in the path | Pilot S10.1 (zero engineering interventions) |
| G2 | No post goes out without an approval record | H7 = 0 (`qa/ai-quality-gates.md`) |
| G3 | No duplicate or wrong-account post | Zero in 200 sandbox runs and the pilot (G3, S12.1) |
| G4 | An owner can stop publishing from a phone in seconds | Pause stops dispatch within 5 s (NFR-PAUSE-01) |
| G5 | AI spend cannot exceed the plan allowance | Hard stop on generation at 100% (FR-103); B3 margin |
| G6 | Every step is in an audit trail that a customer can export | FR-046, FR-048 |

### 3.2 Non-goals (v1)

- Autonomous posting. Every post needs approval (`Ask before posting`). "Post on its own within rules" is v1.1 and needs earned evidence (`ai/policy-engine.md` §7).
- Social inbox, comment or DM replies, and escalation (v2; needs separate Meta permissions and reviews; X-05).
- Agency workspaces and multi-client access (v1.1; one tenant per client in v1).
- Platforms other than Instagram and Facebook. No LinkedIn, YouTube, WhatsApp, X or TikTok (TikTok banned in India).
- Video, multi-language generation, trend monitoring (festival calendar only).
- Self-serve billing or payment gateway. Manual GST invoices only (`pricing-and-unit-economics.md`).
- Crawling social profiles. Brand input is user-supplied URLs and typed text (report §4).

## 4. Scope line

**Line test (report §4):** if the ZenStudios 30-day pilot does not need a feature to meet its success measures (§7), the feature is out of v1.

**In v1:** the functional requirements in §5, the non-functional requirements in §6, and the Later list in §9. Scope changes against the FE breakdown are in `BACKLOG.md` §4.

## 5. Functional requirements

Each requirement has a status and links to acceptance scenarios (`S-IDs`) in `qa/acceptance-criteria.md`. Where no scenario exists, the requirement says so and points to the source.

### 5.1 Identity, onboarding and Command Centre

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-001 | A visitor registers with email and password, verifies the email, and lands on onboarding with one organisation and one workspace. The creator is owner. | S01.1 | Decided |
| FR-002 | Logging in is rate limited after repeated failures; failures are audited. Users can log out of all sessions and list and revoke sessions. | S01.6 | Proposed |
| FR-003 | An owner invites a member by a single-use link valid for seven days, bound to the invitee's email. An invalid, used or wrong-user link reveals no tenant name. | S01.2, S01.4, S01.5 | Decided |
| FR-004 | Each role has the permissions in one authorisation matrix, enforced on every action. Denied attempts are audited. | S01.3, S05.7 | Gap (G-A01) |
| FR-005 | Removing a member revokes access on every API within 60 s. | S01.7 | Proposed |
| FR-006 | Owners and approvers must use multi-factor authentication. | S01.8 | Gap (G-A02) |
| FR-007 | One organisation and one workspace per customer in v1. Multiple workspaces and agency clients are out of v1. | (scope) | Decided |
| FR-008 | Owners list, invite, remove and change the role of members, within the FR-004 matrix. | S01.2, S01.7 | Decided |
| FR-009 | Every screen, query, cache key and worker runs in the active tenant's context. No cache entry or prompt is shared across tenants. | S09.1, S02.7 | Decided |
| FR-017 | Onboarding is a stepper that saves each step and resumes where the user left off. The first-run milestone (AI brand profile review) is due by week 4. | S10.1 | Decided (D-FE-03 Proposed) |
| FR-018 | The Command Centre shows the next best action, drafts to review, approvals waiting, and failed or disconnected items, each with a plain next step. | (none; UX) | Proposed |

### 5.2 Brand profile and knowledge

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-010 | An owner creates a brand profile from typed input and user-supplied URLs. Extraction proposes fields (voice, audience, offers, products, prohibited claims), each with a source reference. | S02.1 | Decided |
| FR-011 | A field with no source is not saved as fact; it is shown as *needs confirmation*. | S02.4 | Decided |
| FR-012 | The profile is versioned. Each edit creates a version and an audit event with the diff. Restoring an old version creates a new version. | S02.2, S02.3, S02.7 | Decided |
| FR-013 | Brand rules: do and don't, prohibited claims, examples. Versioned. A correction to a fact applies to the next generation. | S04.5, S10.3 | Decided |
| FR-014 | Knowledge sources: upload files or add URLs. A URL pointing at a private, loopback or metadata address is refused. | S02.6 | Decided |
| FR-015 | Text from websites, PDFs and comments is untrusted data. Instruction-like text is flagged on the source and has no effect on output or tools. | S02.5, S21.1 | Decided (rule); Proposed (mechanism) |
| FR-016 | Only user-supplied URLs and typed input feed the brand profile. No social-profile scraping. | (scope) | Decided |

### 5.3 Plan, drafts and assets

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-020 | A campaign has a goal, audience, offers and dates. The system produces a brief and a calendar of at least 30 items dated in the tenant's timezone. | S04.1 | Decided |
| FR-021 | Content pillars: an editor; at least two per campaign. | S04.1 | Decided |
| FR-022 | Calendar: month and list views (read-only); week view with keyboard navigation; filters. Dates in tenant timezone. | S04.1, S16.1 | Decided (week view Proposed) |
| FR-023 | Drafts for Instagram and Facebook with each platform's constraints (caption length, hashtag count, aspect brief). Each edit creates a new content version. | S04.2, S04.9 | Decided |
| FR-024 | Each draft records the brand rules and knowledge chunks it used. | S04.3 | Decided |
| FR-025 | Model output must pass schema validation. After bounded retries, an item is `generation_failed`; a partial draft is never saved. | S04.4 | Decided |
| FR-026 | Claim, brand and PII checks run before approval can be requested. A hard-blocked claim never reaches `pending_approval`. | S04.5, S04.6, S04.7, S04.8, S18.1, S18.2 | Decided (criteria); thresholds Proposed |
| FR-027 | The editor shows each check and its reason (quality panel). | S04.6, S04.8 | Proposed |
| FR-028 | Platform previews are labelled *illustrative*. | S04.2 | Proposed |
| FR-029 | Every image has a provenance tag: *real photo*, *render* or *AI-generated*. A render cannot be presented as a finished project. | (report §4, R6) | Decided |
| FR-030 | Images come from uploads and from one image-generation provider. Generated images are tagged *AI-generated* and metered. | (report §4) | Decided; provider Gap (G-FE-17) |
| FR-031 | A creative brief is linked to a campaign (fields reduced to the pilot's brief). | (report §4) | Proposed |
| FR-032 | An approved item is scheduled into a posting window. A quiet-hours deferral is shown before save. | S16.2 | Decided |
| FR-033 | Reschedule by drag or by a keyboard-accessible menu. | (WCAG 2.5.7) | Proposed |
| FR-034 | Festival and event calendar suggestions for India and Hyderabad feed the plan, labelled *calendar suggestion*. Not trend monitoring. | (report X-06) | Decided |

### 5.4 Approvals and audit

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-040 | Submit a draft for approval; approve; reject with a reason; request changes. Approvers are notified. | S05.1, S05.2, S05.3 | Decided |
| FR-041 | An approval is bound to one content version. Any edit resets the approval; the previously approved version cannot be scheduled. | S05.2, S05.4, J3 | Decided |
| FR-042 | Where policy requires a separate approver, the requester cannot approve their own item. | S05.6 | Decided |
| FR-043 | The approval queue works on a phone, with one-tap decisions. | (report §8; UX J1) | Proposed |
| FR-044 | An approver can decide without an account, through a link that is single-request, expiring, rate limited and audited. | (report §8, F1; Gap G-FE-13) | Proposed |
| FR-045 | The approval screen shows what changed since the last approved version. | (FE C-25) | Proposed |
| FR-046 | Each item has an audit trail in order: generation, edits, submissions, decisions, scheduling, publish attempts and outcome. Each event has actor, tenant and correlation ID. | S05.5 | Decided |
| FR-047 | Audit events are append-only. The application role cannot update or delete them. | S05.8 | Decided |
| FR-048 | Admins can filter the audit trail and export it to CSV. Export is in v1 (report §5, gate G2). | (report G2) | Decided |
| FR-049 | Approval policy v1: approval required for every post by default; one approver or two steps. | (report §4) | Decided |

### 5.5 Policy, mode and emergency pause

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-060 | Each workspace has one mode in v1: **Draft only** or **Ask before posting** (plain labels; blueprint names stay internal). | S19.1 | Decided (labels Proposed, D-FE-08) |
| FR-061 | Every side effect (generate, edit, approve, publish, spend) calls policy evaluation first. Denied decisions are recorded. | S19.3 | Decided |
| FR-062 | Emergency pause at tenant, workspace, channel and campaign levels. | S11.1, S11.2, S11.3 | Decided |
| FR-063 | A job already submitted to the platform is not recalled. The UI shows *submitted before pause* with the platform ID. | S11.4 | Decided |
| FR-064 | The pause check fails closed: if the pause state cannot be read, nothing dispatches. | S11.5 | Proposed |
| FR-065 | Pause and resume are audited. Resume does not dispatch missed jobs without a visible review step. | S11.6 | Proposed |
| FR-066 | Every blocked or deferred action shows its reason in plain words. | (C-36) | Proposed |
| FR-067 | Time rules: store UTC; display the tenant timezone (IST default); DST gap and ambiguity rules are stated and shown; a timezone change is previewed before save. | S16.1, S16.3, S16.4, S16.5 | Decided (rules Proposed) |

### 5.6 Connections and publishing

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-070 | Connect an Instagram Professional account or a Facebook Page through the official OAuth flow. The `state` parameter is checked. Only scopes approved for the app can be requested. | S03.1, S03.5 | Decided |
| FR-071 | Show each granted permission and each capability as available or unavailable. Never show a capability that was not granted. | S03.1, S03.2 | Decided |
| FR-072 | Non-Meta channels show *not yet available*. There is no connect flow and no API call. | S03.4 | Decided |
| FR-073 | A personal Instagram account cannot be used for publishing; the user is told why. | S03.6 | Proposed (Gap G-T13) |
| FR-074 | If the app is not available to the account (development mode), the user sees a specific message. | S03.7 | Decided |
| FR-075 | Each publish intent has one job key. A job reaches `published` once, with the platform post ID. Reconciliation runs before any retry. No duplicate platform post. | S06.1, S06.3, S06.5, S12.1 | Decided |
| FR-076 | Transient platform errors retry with backoff; the retry count is shown. | S06.2 | Decided |
| FR-077 | Rate-limited jobs wait and show *waiting for platform limit* with the expected time. | S06.6 | Decided |
| FR-078 | Permanent platform errors fail without retry, with a plain-language reason and a next step. | S06.7, S10.2 | Decided |
| FR-079 | At dispatch, a job is blocked if the item is unapproved, was edited after scheduling, or the account is disconnected. | S06.8 | Decided |
| FR-080 | A daily check confirms each published post exists on the platform within 24 h; a missing post raises an alert. | S06.9 | Decided |
| FR-081 | Job status shows *scheduled, publishing, published* with the platform link. Failure states show a next step. | S06.1, S10.2 | Decided |
| FR-082 | A failed job can be retried or cancelled, with confirmation. Manual re-queue creates a new attempt under the same job key. Cancel is refused once sending (`not_cancellable`). | S06.4 | Decided |
| FR-083 | **Assisted publish kit:** a version-pinned post package (caption, media, schedule) that a person publishes in the native app. Required in v1 as the fallback. | (report §6 Option B) | Decided |
| FR-084 | Recording a kit publish validates the URL host and account handle, then creates a platform-post record with `source = assisted`. | (api-contracts §3.2) | Proposed |
| FR-085 | Seven days before a token expires, the admin sees a *reconnect by* date and is notified. | S14.1 | Decided |
| FR-086 | When a token expires, scheduled posts move to `blocked_reauth`, not `failed`. After reconnect they dispatch once, with their original keys. | S14.2 | Decided |
| FR-087 | A revoked grant moves the connection to *disconnected* within the health-check interval; jobs do not dispatch. | S14.3 | Proposed (Gap G-A08) |
| FR-088 | Meta webhooks and callbacks: signature checked on the raw body; duplicates ignored; the data-deletion and deauthorisation callbacks are live. | S20.1, S20.2, S20.3, S20.4 | Decided |
| FR-089 | The product states which access level (Standard or Advanced) applies to each connected account. | (report §6; G-R3) | Gap (G-R3) |

### 5.7 Reporting

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-090 | Published posts list and detail, with lifecycle. Each post shows its source (automated or assisted). | (FE C-23, P-27) | Decided |
| FR-091 | Metrics are shown only where the connection is granted them. A missing metric shows *not available with current permissions*, never zero. | S07.2, S07.3 | Decided |
| FR-092 | Baseline metrics match the platform value within the tolerance defined for each metric. | S07.1 | Gap (G-A03) |
| FR-093 | Post performance table with sort and CSV export. | (report §4) | Decided |
| FR-094 | Reports record a snapshot time. A re-run with no new data gives identical numbers. | S07.4 | Decided |

### 5.8 Plans, usage and invoices

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-100 | Entitlements (connected accounts, seats, AI credits, generated images) are enforced at the point of use. An upgrade path is shown when a limit is hit. | S08.7 | Decided |
| FR-101 | The AI usage meter equals the sum of usage events; each event carries the gateway call ID. | S08.1 | Decided |
| FR-102 | At 80% of the AI allowance: a warning to the user, and one notice to the admin. | S08.2 | Decided |
| FR-103 | At 100%: generation is blocked with a clear message. Viewing, approving and publishing approved content still work. | S08.3, S15.1 | Decided (QA proposal; Gap G-A04) |
| FR-104 | Concurrent generation cannot exceed the allowance by more than one maximum-size call (reserve, then commit). | S08.4 | Decided |
| FR-105 | A failed provider call releases its reservation; the tenant is not charged. | S08.5 | Decided |
| FR-106 | A retried worker call records usage once. | S08.6 | Decided |
| FR-107 | The gateway refuses calls once quota is exhausted, before any provider call. | S15.1; H6 | Decided |
| FR-108 | Manual GST invoices issued outside the product in v1. The invoice template is reviewed by a CA before first use. | (report §10, §5 phase 6) | Decided |
| FR-109 | Timing of a plan downgrade. | S08.8 | Gap (G-A05) |

### 5.9 Compliance and operations

| ID | Requirement | Acceptance | Status |
|---|---|---|---|
| FR-120 | Data-principal requests (access export, correction, deletion) through a job with an audited completion record that holds no personal data. | (DPDP; `data-model.md` §7.3) | Decided (law); Gap (timelines, G-FE-22) |
| FR-121 | Privacy notice, terms and data-deletion URL are live before any customer data is accepted. | (report §5 phase 0) | Decided |
| FR-122 | Logs and traces mask personal data before export. Every request carries a correlation ID. | S09.3 | Decided |
| FR-123 | Secrets live only in the vault. No token appears in a database row, log, trace or error payload. | S03.3, S09.2, S14.4 | Decided |
| FR-124 | Backups with point-in-time recovery. A timed restore drill runs into a clean environment and passes isolation and integrity checks. | S09.4 | Gap (G-T12 RPO and RTO) |
| FR-125 | Each critical alert fires in staging when its fault is injected and reaches a human channel within 5 minutes. | S09.5 | Decided |
| FR-126 | Rollback to the previous release is rehearsed in staging within the stated target. | S22.3 | Gap (G-A10) |
| FR-127 | Incident handling supports the CERT-In six-hour report and 180-day log retention. | (report §10) | Gap (counsel) |

## 6. Non-functional requirements

| ID | Requirement | Target | Source | Status |
|---|---|---|---|---|
| NFR-ISO-01 | Tenant isolation: RLS forced on every tenant table; the app role has no BYPASSRLS; the 10-layer isolation suite runs on every PR that touches tenant-scoped code. | Zero findings (S09.1); a new tenant-scoped resource with no suite entry fails CI (S13.1) | `critical-risk-tests.md` §2 | Decided |
| NFR-ISO-02 | AI context is built only from the requesting tenant's rows; no cross-tenant few-shot examples. | Canary-string leaks = 0 (H5) | `ai-quality-gates.md`; L9 | Decided |
| NFR-IDEM-01 | Exactly-once publish per job key, including timeouts and double submission. Unique constraints on `(tenant, account, idempotency_key)` and `(account, platform_post_ref)`. | 0 duplicates in 200 sandbox runs with forced timeouts (G3) | `critical-risk-tests.md` §1; connector §6 | Decided (target); Proposed (mechanism) |
| NFR-IDEM-02 | Every POST that creates a job or post takes an `Idempotency-Key`. Same key with a different body returns 409 `idempotency_conflict`. | Contract test | `api-contracts.md` §5 | Proposed |
| NFR-IDEM-03 | A duplicate webhook event is processed once. | S20.1 | connector §8 | Proposed |
| NFR-PAUSE-01 | Queued jobs stop dispatching within 5 s of a pause request. **Conflict resolved to 5 s** (`CLAUDE.md` §4.8, acceptance A-11 S11.1, `connector-interface.md` §5.4); `policy-engine.md` §6's under 60 s is superseded. `openapi.yaml`'s pause description still says 60 s (Gap G-B15-8). | S11.1 | Acceptance criteria | Proposed (conflict resolved: 5 s) |
| NFR-PAUSE-02 | Pause is fail-closed: unreadable pause state means no dispatch. | S11.5 | `critical-risk-tests.md` §6 | Proposed |
| NFR-TIME-01 | All timestamps stored in UTC; displayed in the tenant's timezone (default Asia/Kolkata); en-IN number format; INR. | S16.1 | Report §5; FE P-06 | Decided |
| NFR-TIME-02 | Publish lag from due time to submission: pilot p95 ≤ 2 min; GA p95 ≤ 60 s, p99 ≤ 180 s. Webhook lag p95 ≤ 60 s. | Observability SLIs S2, S7; test-strategy §8 | `observability-and-slos.md` §4 | Proposed |
| NFR-PERF-01 | API reads p95 < 400 ms at pilot scale. Soak runs in weeks 9 and 13; full pre-release run in week 16. | `test-strategy.md` §8 | Proposed |
| NFR-PERF-02 | Frontend budgets: LCP p75 ≤ 2.5 s on a phone; INP p75 ≤ 200 ms; app shell JS ≤ 180 KB gzip; route chunk ≤ 80 KB gzip; external approver entry ≤ 60 KB gzip. | `frontend-architecture.md` §12 | Proposed |
| NFR-PERF-03 | Draft generation: p95 under 30 s for one campaign batch; per-item timeout enforced. | `test-strategy.md` §8 | Proposed |
| NFR-A11Y-01 | WCAG 2.2 AA on every v1 screen, in each of the five states. Manual screen-reader pass (VoiceOver and TalkBack) on approval and external approver before week 15 pilot. | axe in CI; `frontend-architecture.md` §11 | Decided |
| NFR-AVL-01 | API availability 99.5% monthly in the pilot; 99.9% at GA. Every merge reaches staging. | Observability S12; report §5 | Proposed |
| NFR-RES-01 | Primary data in AWS Mumbai (ap-south-1); DR in Hyderabad (ap-south-2). Personal data and uploads in S3. Cloudflare R2 only for regenerable public assets. | Report §8, X-12 | Decided |
| NFR-SEC-01 | Secrets in vault only; secret scanning in CI; rotation window per G-A06 (week 4). | Blueprint §14 | Decided (rotation window Gap) |
| NFR-SEC-02 | External penetration test: no open high-severity finding at G5. | Report §5 phase 7 | Decided |
| NFR-OBS-01 | OpenTelemetry to Grafana Cloud; Sentry; correlation IDs; SLIs S1 to S13 measured; log spend per tenant tracked against INR 400 target (X-02). | Observability §4; X-02 | Proposed |
| NFR-DPDP-01 | DPDP: notice, purpose limitation, data-principal requests (FR-120), retention classes. No retention numbers until counsel confirms. Rules transition date (about 13 May 2027) to be confirmed from the gazette. | `data-model.md` §7 | Gap (counsel, D2, D3) |
| NFR-DR-01 | Backups with PITR; RPO and RTO set by week 4; restore drill before G4. | G-T12 | Gap (G-T12) |
| NFR-AI-01 | Quality gates: H1 to H8 are zero-tolerance; R1 to R11 regressions are measured against the week-4 baseline. | `ai-quality-gates.md` §2-3 | Decided |
| NFR-AI-02 | Every model call writes a ledger row with model, prompt version, tokens and cost in INR. No AI path without a cap. LLM cost per approved post in the range ₹4 to ₹8 (B3). | Report §5; `ai-cost-model.md` | Decided |

## 7. Success metrics

### 7.1 Pilot (ZenStudios, 30 days, Option A or B)

| Metric | Target | Source |
|---|---|---|
| Planned posts approved and published, or handed to the publish kit, by week 14 | ≥ 90% | B1 |
| Failed-job rate | < 2% | B1 |
| Duplicate or wrong-account posts | 0 (stop condition) | Report §5 |
| Engineering interventions for normal operation | 0 | S10.1 (definition: G-A07) |
| Draft quality, two trained raters | ≥ 90% *usable with light edits* or better (30 drafts) | S04.9 |
| Draft usefulness (human rating 1 to 5) | mean ≥ 3.8 | R6 |
| Unsupported factual claims in drafts | ≤ 3% of drafts | R5 |
| Time to approve a post | Measured against the pilot baseline (target to agree with ZenStudios) | B2 |
| Enquiries traced to their source | Tracked for every post (method is Gap, BE-030) | B2 |

### 7.2 Business gates (report §5)

| Gate | Week | Go when |
|---|---|---|
| B3 | 18 | Gross margin ≥ 55%; LLM cost per approved post ₹4 to ₹8 |
| B4 | 18 | At least three paid design-partner agreements |
| B5 | 18 | Meta Advanced Access status known, with a date |
| B6 | 20 | Public launch (B1 to B5 met, or risks accepted in writing) |

### 7.3 Stop conditions (any time, report §5)

- Any data crosses between tenants.
- Any duplicate or wrong-account post goes out.
- Meta rejects the core use case.
- Blended margin stays below 35% for two periods in a row.

## 8. Acceptance traceability

Every S-ID from `qa/acceptance-criteria.md` maps to one or more FR or NFR. Scenarios outside v1 are marked.

| Scenario | Requirement | Scenario | Requirement |
|---|---|---|---|
| S01.1 | FR-001 | S10.1 | FR-017 (plus pilot measure §7.1) |
| S01.2, S01.4, S01.5 | FR-003 | S10.2 | FR-078, FR-081 |
| S01.3, S05.7 | FR-004 | S10.3 | FR-013 |
| S01.6 | FR-002 | S11.1 to S11.3 | FR-062, NFR-PAUSE-01 |
| S01.7 | FR-005, FR-008 | S11.4 | FR-063 |
| S01.8 | FR-006 | S11.5 | FR-064, NFR-PAUSE-02 |
| S02.1 | FR-010 | S11.6 | FR-065 |
| S02.2, S02.3, S02.7 | FR-012, FR-009 | S12.1 | FR-075, NFR-IDEM-01 |
| S02.4 | FR-011 | S13.1 | NFR-ISO-01 |
| S02.5, S21.1 | FR-015 | S14.1 | FR-085 |
| S02.6 | FR-014 | S14.2 | FR-086 |
| S03.1, S03.2 | FR-070, FR-071 | S14.3 | FR-087 |
| S03.3 | FR-123 | S14.4 | FR-123 |
| S03.4 | FR-072 | S15.1 | FR-107 |
| S03.5 | FR-070 | S16.1, S16.3 to S16.5 | FR-067, FR-022 |
| S03.6 | FR-073 | S16.2 | FR-032 |
| S03.7 | FR-074 | S18.1, S18.2 | FR-026 |
| S04.1 | FR-020, FR-021, FR-022 | S19.1 | FR-060 |
| S04.2 | FR-023 | S19.3 | FR-061 |
| S04.3 | FR-024 | S20.1 to S20.4 | FR-088, NFR-IDEM-03 |
| S04.4 | FR-025 | S21.1 | FR-015 |
| S04.5 | FR-013, FR-026 | S22.1 | NFR-PERF-01, NFR-AVL-01 |
| S04.6, S04.8 | FR-026, FR-027 | S22.2 | NFR-SEC-02 |
| S04.7 | FR-026 | S22.3 | FR-126 |
| S04.9 | FR-023 (QA-005) | S05.1 to S05.3 | FR-040 |
| S05.4 | FR-041 | S05.5 | FR-046 |
| S05.6 | FR-042 | S05.8 | FR-047 |
| S06.1, S06.5 | FR-075 | S06.2 | FR-076 |
| S06.3 | FR-075 | S06.4 | FR-082 |
| S06.6 | FR-077 | S06.7 | FR-078 |
| S06.8 | FR-079 | S06.9 | FR-080 |
| S07.1 | FR-092 | S07.2, S07.3 | FR-091 |
| S07.4 | FR-094 | S08.1 | FR-101 |
| S08.2 | FR-102 | S08.3 | FR-103 |
| S08.4 | FR-104 | S08.5 | FR-105 |
| S08.6 | FR-106 | S08.7 | FR-100 |
| S08.8 | FR-109 | S09.1 | NFR-ISO-01 |
| S09.2 | FR-123 | S09.3 | FR-122 |
| S09.4 | FR-124 | S09.5 | FR-125 |
| S09.6 | NFR-SEC-01 | S17.1 | Later (no inbox in v1) |
| S19.2 | Later (no replies in v1) | | |

## 9. Later (outside Governed v1)

Items here are not in the backlog, except as Gap placeholders (for example BE-030 enquiry attribution).

| Later item | Target | Why not in v1 |
|---|---|---|
| Social inbox, reply suggestions, escalation (C-43 to C-45; S17.1; S19.2) | v2 | Needs comment and DM permissions with separate reviews (X-05) |
| Trend feeds and trend monitoring | v2 | Permitted sources only. v1 has the festival calendar (FR-034) |
| Controlled Autopilot ("Post on its own within rules") | v1.1 | Needs 40 approved items and 30 days of evidence per class (`policy-engine.md` §7) |
| Agency workspaces, client switcher, per-client usage (P-29 to P-31) | v1.1 | Riskiest permission model; one tenant per client in v1; ADR-0009 |
| Self-serve billing, UPI AutoPay, invoice list, notification settings (P-37 to P-39) | v1.1 | Mandate constraints need a spike (ADR-0010); manual GST invoices in v1 |
| LinkedIn organisation pages, YouTube, Google Business Profile | v1.1 | Each needs its own review; LinkedIn dev tier capped at 500 calls a day |
| WhatsApp Business | Separate product | Messaging product with templates and opt-in (blueprint §11) |
| Video generation and video briefs (C-52 video part) | v2 | Cost and complexity |
| Multi-language generation; Hindi and Telugu drafts by input only | v2 | Prompts and evals are per language (F4) |
| Analytics learning loops, recommendations (C-51) | v2 | Insight permissions and data volume |
| White-label theming and domains (P-41, P-42) | v2 | Tier decision G-FE-08 |
| Template picker (C-34), performance widget (C-42), baseline report builder (P-28) | v1.1 | Pilot uses briefs and the CSV export |
| Lead capture screens (C-54) | Later | Method for B2 attribution is Gap (BE-030 holds the minimum) |

## 10. Conflicts and gaps that change this PRD

| # | Conflict or gap | Sources | Position taken here | Owner and date |
|---|---|---|---|---|
| 1 | Frontend capacity. The report says B-04 (one engineer plus a contractor) closes the gap to about 264 days. The FE backlog needs 272 days for the v1 scope. B-04 gives 216. | Report §9, X-01; FE §3 | 272 days needed; B-04 insufficient. Needs two engineers from week 3 plus the contractor, or the cut list plus one more engineer | Business, week 0 |
| 2 | Backend was never sized (X-14). First pass: 256 days for backend, AI and integrations against 128 available. | Report §9; `BACKLOG.md` §5 | Backend is the binding constraint. Three more engineers from week 3, with cuts | Engineering lead, week 1 (G-R1) |
| 3 | Audit export. Gate G2 (week 8) requires the trail to export. The FE breakdown defers C-40 to week 15. | Report §5 G2; FE §4 | C-40 and C-38 pulled into weeks 7 to 8 | Product, week 1 |
| 4 | Gate G4 is not defined in report §5 (only G1, G2, G3, G5). | Report §5; `roadmap-critique.md` §7.1 | G4 = pilot readiness, week 14 (`DEFINITION-OF-DONE.md`) | Engineering lead, week 1 |
| 5 | Realtime. Report §8 proposes SSE with polling fallback. `api-contracts.md` §4 excludes SSE from v1. FE P-09 depends on it. | Report §8; api-contracts §4; FE G-FE-01 | Polling first; SSE behind a flag; decide in week 2 | Architect, week 2 |
| 6 | Pause latency. Acceptance S11.1 requires 5 s; the policy design proposed under 60 s. **Resolved: 5 s** (`CLAUDE.md` §4.8, A-11, ADR-0007, `connector-interface.md` §5.4); `openapi.yaml` text is Gap G-B15-8. | Acceptance S11.1; `policy-engine.md` §6 | 5 s (NFR-PAUSE-01) | Resolved 2026-12-13 |
| 7 | Roles. Report: three roles. Acceptance: five. API contracts: seven. | Report §4; acceptance S01.3; api-contracts §1 | Three plus Viewer; Admin Gap | Product, week 2 (G-A01) |
| 8 | Pilot start. Report X-09 says weeks 10 to 11; the phase table says 10 to 14; roadmap critique says 11 to 15. | Report §5; roadmap §5 | Start week 10 on Option B; Option A if G-R3 confirms by week 3 | Product, week 3 |
| 9 | Image generation. Report §4 includes one provider in v1. The FE breakdown lists C-52 as Later. | Report §4; FE C-52 | C-52r added (M). Gap until confirmed | Product, week 4 (G-FE-17) |
| 10 | Workspace switcher. FE P-08 is v1; report §4 says one workspace. | FE P-08; report §4 | P-08 excluded | Product, week 1 |
| 11 | Member management. FE P-32 is week 14; approvers need it by week 6. | FE P-32 | Moved to weeks 6 to 7 | Engineering lead, week 1 |
| 12 | B2 enquiry tracking is a week-16 gate, but lead capture is Later (G-FE-25). | Report §5 B2; FE G-FE-25 | BE-030 placeholder (Gap). Decide method by week 4 | Product, week 4 |
| 13 | Meta access for the pilot (Option A) is unconfirmed. | Report §6 G-R3 | Option B always built; Option A if G-R3 confirms | Integrations, week 3 |
| 14 | Meta verification duration and App Review cycle time. | Report §6; G-R2 | Gate B5 at week 18 | Integrations, week 2 |
| 15 | Rater pool for the 30-draft review (S04.9). | Acceptance S04.9 | Two trained raters; name them | Product, week 5 |
| 16 | Name (B-02). | Report §2; Q-001 | Working name BrandPilot AI; decide before Meta filing | Business and counsel, week 0 to 2 |
| 17 | DPDP transition date and CERT-In retention and reporting. | `data-model.md` §7.1; report §10 | Proposed values only; no retention numbers until counsel confirms | Counsel, week 2 (B-08) |
| 18 | Backend language. Was open (Q-007, B-12); D-009 listed FastAPI as blueprint-decided. | `DECISIONS.md` D-009, D-013; ADR-0001 | **Decided 2026-12-13 by the product owner (D-013): TypeScript with NestJS.** ADR-0001 Accepted. Backlog BE-001 (service skeleton) is no longer blocked by B-12, and the scaffolding gate closed on 2026-12-14 (B-01, B-04 and D-01 Decided as D-018 to D-020), so it is Ready for sprint 0 | Product owner, 2026-12-13 (reconciliation authored by the architect) |
| 19 | Hosting. ADR-0008 leaves AWS against GCP open (decision D-1, week 1). The report and this backlog assume AWS Mumbai. | ADR-0008; report §8 | AWS Mumbai assumed (OPS-002a). A switch re-plans OPS-002a to OPS-003 | DevOps, week 1 |
| 20 | Version control state. The two governing documents have uncommitted edits in the working tree; this PRD reads the working-tree versions. | `git status` | Re-check against the committed versions before the Go decision | Product, week 0 |

---

## 11. Assumptions

- The Meta app is in development mode until App Review. Pilot publishing runs on Standard Access through app roles (Option A) or on the publish kit (Option B). Option B is always built.
- Brand material for ZenStudios is supplied by the client (B-10, week 3).
- There is one brand per customer in v1. Agency clients are one tenant each.
- Prices and plan limits are hypotheses (Q-004). Entitlement mechanics are built regardless.
