# BrandPilot AI: Governed v1 backlog

**Owner:** Engineering lead (build pack) · **Date:** 2026-12-13 · **Status:** Proposed. First-pass sizing; the backend part was never sized before (review X-14, gap G-R1). Confirm in week 1.

**Sources:** `docs/02-report/DISCOVERY-REPORT.md` §4-§5 (scope and phases) and `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` (these win over seat documents). Story IDs `P-xx` and `C-xx` come from `docs/01-discovery/frontend/fe-work-breakdown.md`. Scenario IDs `S01.1` to `S22.3` come from `docs/01-discovery/qa/acceptance-criteria.md`. FR and NFR IDs are defined in `PRD.md`. Gates and DoR/DoD are in `DEFINITION-OF-DONE.md`.

**Legend.** **Decided** = in the report, blueprint or acceptance criteria. **Proposed** = team design, not yet agreed. **Gap** = blocked on an open item (ID given).

---

## 1. Conventions

| Item | Rule |
|---|---|
| Size | S = 2 ideal engineer-days, M = 4, L = 8. No L remains: every L is split (FE rule, fe-work-breakdown §10). Accuracy about ±30%. |
| Capacity | 4 productive days per FTE per week. 16 weeks = 64 days per FTE. |
| Weeks | Week numbers count from kick-off (report §5). Week 0 items are external and count as weeks 1-2 for capacity. |
| Owner | `FE#1` content operations, `FE#2` platform (fe-work-breakdown). `BE` backend core (auth, tenancy, approvals, audit, pause, content API). `AI` gateway, generation, quality, eval, policy engine. `INT` Meta connector, publishing, scheduling, webhooks, metrics, data. `UX`, `QA`, `OPS` (DevOps). `BE`, `AI` and `INT` are drawn from the two Backend/AI engineers (seat docs); the week-1 allocation names people. |
| IDs | `P-xx`, `C-xx` reused from the FE breakdown. Splits keep the parent ID with a letter (`C-10a`, `C-10b`). New backend, AI, integration, UX, QA and DevOps IDs are new in this file. Seat-doc ticket IDs (`POL-001` to `POL-003` in policy-engine §11) are reused where they match; other seat-doc tickets are superseded. |
| Scope | Governed v1 only (report §4). Items outside v1 are in `PRD.md` section 9 (Later), not here. |

---

## 2. Totals by owner

| Owner | Stories | Days | FTE over 16 weeks (days ÷ 64) |
|---|---:|---:|---:|
| BE | 28 | 94 | 1.47 |
| AI | 23 | 80 | 1.25 |
| INT | 24 | 82 | 1.28 |
| FE#1 | 49 | 160 | 2.50 |
| FE#2 | 33 | 112 | 1.75 |
| UX | 16 | 50 | 0.78 |
| QA | 18 | 56 | 0.88 |
| OPS | 15 | 46 | 0.72 |
| **Backend, AI and integrations (BE + AI + INT)** | **75** | **256** | **4.00** |
| **Frontend (FE#1 + FE#2)** | **82** | **272** | **4.25** |
| **All seats** | **206** | **680** | **10.62** |

Backend total for the report's open gap G-R1: **256 days** (BE 94, AI 80, INT 82). Architect and engineering-lead time is not counted (not in the report's capacity table).

---

## 3. Epics and stories

Week windows are planning windows. Where a story's window ends later than its phase in report §5, the note says why.

### E0 Pre-build (weeks 0-2)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| INT-000 | Create Meta developer app; file business verification; publish privacy, terms and data-deletion URLs | INT | S | 2 | 0-2 | B-03 decision | FR-121, FR-088 | Decided | Verification filed by week 2; three URLs live. Verification duration is Gap G-R2. |
| UX-008 | Claim-wording review with Product and counsel (B-06) | UX | S | 2 | 1-2 | None | FR-026 | Gap (counsel) | Customer-facing claim and AI-label copy signed off by week 2. |
| UX-009a | Design-partner research: recruit and run 6 SME and 3 agency interviews (split from UX-009); incentive budget | UX | M | 4 | 0-3 | B-09 budget | FR-060, FR-044 | Decided | Nine interviews completed by week 3 (ux-research-plan). |
| UX-009b | Design-partner research: synthesis, personas validated or replaced, readout to Product (split from UX-009) | UX | M | 4 | 3-4 | UX-009a | FR-060, FR-044 | Decided | Readout by week 4; pricing questions go to UX-013. |
| | **Epic total** | | | **12** | | | | | |

### E1 Foundation and identity (weeks 1-3)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| OPS-001 | CI/CD: lint, typecheck, tests, container build; merge to main deploys to staging; dev, staging, prod | OPS | M | 4 | 1-2 | None | NFR-AVL-01 | Decided | G1: merge to main reaches staging with no manual step. |
| OPS-002a | AWS Mumbai (ap-south-1) network, ECS Fargate, RDS PostgreSQL, infrastructure as code; decide pooler mode (D6) | OPS | M | 4 | 1-2 | B-05 (DevOps FTE) | NFR-RES-01 | Decided | Staging rebuilds from code; RLS verified through the chosen pooler mode (D6 closed). |
| OPS-002b | Redis, private S3 buckets with tenant-namespaced keys, CloudFront with SSE-safe timeouts | OPS | M | 4 | 2-3 | OPS-002a; G-FE-27 | NFR-RES-01 | Proposed | A test SSE stream stays open through CloudFront in staging (G-FE-27). |
| OPS-003 | Secrets: cloud secret manager, per-worker service identities, rotation runbook, CI secret scanning | OPS | M | 4 | 2-4 | OPS-002a | FR-123 | Gap (G-A06 rotation window, wk4) | Canary secrets seeded in staging are absent from DB, logs and traces (S09.2). |
| OPS-004 | Observability: OpenTelemetry to Grafana Cloud, Sentry, PII scrubber before export, correlation IDs | OPS | M | 4 | 2-3 | OPS-001 | FR-122 | Decided | A test user's email returns zero hits in logs after masking (S09.3). |
| OPS-013 | Feature-flag configuration and release checklist | OPS | S | 2 | 2-3 | OPS-001 | NFR-AVL-01 | Proposed | Incomplete capabilities off by default; checklist used at G1. |
| OPS-009 | Penetration test: select vendor, book for weeks 14-15, budget approval (B-08); remediation support later | OPS | S | 2 | 2-3 (and 14-16) | B-08 | NFR-SEC-01, NFR-SEC-02 | Gap (G-R5 cost) | Vendor booked by week 3; findings triage in week 16 (G5). |
| BE-001 | Service skeleton: /api/v1, error envelope, correlation IDs, OpenAPI 3.1 published from CI | BE | S | 2 | 1 | B-12 language decision (decided, D-013: NestJS); scaffolding gate closed 2026-12-14 (D-018 to D-020) | FR-122, NFR-OBS-01 | Decided | OpenAPI published from CI; every error code documented (G-FE-09). |
| BE-002 | Auth: sign-up, email verification, password policy, login, cookie session, logout-all, failed-login rate limit | BE | M | 4 | 1-2 | G-FE-03 session ADR (wk1) | FR-001, FR-002, FR-006 | Proposed. I-3: sign-in cut to BE-002a (I3-D2) (see "I-3 first product journey") | S01.1 and S01.6 pass. MFA scope is Gap G-A02 (FR-006). |
| BE-004 | Tenancy and RLS: tenants, workspaces, memberships; FORCE RLS on every tenant table; tenant context per transaction | BE | M | 4 | 1-3 | OPS-002a | FR-009, NFR-ISO-01 | Decided | G1: RLS forced on all tenant tables; cross-tenant read and write return zero rows or denial (S09.1 layers L2-L3). |
| BE-003 | Invitations: single-use, 7-day expiry, bound to invitee email, no tenant name on invalid link | BE | M | 4 | 2-3 | BE-002, BE-004 | FR-003 | Decided | S01.2, S01.4 and S01.5 pass. |
| BE-005 | Authorisation matrix engine; denied attempts written to audit | BE | M | 4 | 2-3 | G-A01 role set (wk2) | FR-004 | Gap (G-A01) | S01.3 and S05.7 pass against the confirmed matrix. |
| BE-007 | Idempotency-Key middleware; 202 job resource at /jobs/{id}; idempotency_conflict (409) | BE | M | 4 | 2-4 | BE-001 | NFR-IDEM-02 | Proposed | Same key with a different body returns 409 idempotency_conflict. |
| BE-010 | Event stream: SSE endpoint and versioned event schema; polling contract for job states | BE | M | 4 | 2-3 | OPS-002b | FR-081 | Gap (api-contracts A2 says no SSE in v1) | Stream reconnects; polling returns the same states as the stream. |
| P-01 | Scaffold web app: Vite, React, TypeScript strict, Tailwind, shadcn; lint, typecheck, unit test in CI | FE#2 | S | 2 | 1 | None | NFR-PERF-02 | Decided | CI green on the empty app (blueprint stack). |
| P-02 | App shell: routing, layouts, route guards, 404 and 500 pages, workspace-scoped URLs | FE#2 | M | 4 | 1-2 | P-01 | FR-009 | Decided | Unauthenticated access redirects to login; unknown routes show 404. |
| P-03 | Auth screens: sign up, log in, verify email, forgot and reset password | FE#2 | M | 4 | 1-2 | BE-002 | FR-001, FR-002 | Decided. I-3: cut to P-03a (see "I-3 first product journey") | S01.1 and S01.6 visible in the UI. |
| P-04 | Session handling: cookie session, 401 and 403 handling, CSRF header, logout clears all cached state | FE#2 | M | 4 | 2 | BE-002 | FR-009 | Gap (G-FE-03) | Logout clears every cached query (test). |
| P-05 | Invitation acceptance page /invite/:token | FE#2 | S | 2 | 2-3 | BE-003 | FR-003 | Decided | S01.2, S01.4 and S01.5 shown as the right states. |
| P-06 | i18n scaffold (English, ICU keys); en-IN number and date formats; INR and IST | FE#2 | S | 2 | 2 | None | NFR-TIME-01 | Decided | Amounts use lakh grouping; times show IST. |
| P-07 | Tenant and workspace context: membership-checked scope, scoped query keys, cache reset | FE#2 | M | 4 | 2 | BE-004 | FR-009 | Decided | Cache-leak canary test passes (S09.1 layer L4). |
| P-25 | CI gates: bundle budget, Lighthouse CI, axe on shared primitives | FE#2 | S | 2 | 2-3 | C-02 | NFR-PERF-02, NFR-A11Y-01 | Decided | Build fails above 180 KB gzip app shell JS (frontend-architecture section 12). |
| C-01 | Design tokens (CSS custom properties), shadcn primitives customised, Storybook | FE#1 | M | 4 | 1-2 | G-FE-18 tokens (wk2) | NFR-A11Y-01 | Gap (G-FE-18) | Tokens consumed by every primitive; contrast checked. |
| C-02 | Shared state primitives: ResourceState with Loading, Success, Empty, Error, Offline | FE#1 | M | 4 | 2 | C-01 | NFR-A11Y-01 | Decided. I-3: cut to C-02a (see "I-3 first product journey") | Every screen uses these five states (five-state rule). |
| C-03 | Typed API client: OpenAPI to openapi-typescript and openapi-fetch; drift check in CI | FE#1 | S | 2 | 1-2 | BE-001 OpenAPI (G-FE-09) | NFR-AVL-01 | Decided | CI fails when the spec and client disagree. |
| C-04 | MSW mock handlers and persona fixtures for every resource | FE#1 | S | 2 | 2 | C-03 | NFR-A11Y-01 | Decided | Each screen runs offline against fixtures. |
| UX-001 | Visual spec for tokens and the five-state primitives (copy, colour, focus, motion) | UX | M | 4 | 1-2 | None | NFR-A11Y-01 | Decided | Spec reviewed by QA for WCAG 2.2 AA contrast; feeds C-01. |
| QA-001 | Test strategy and harness: Playwright, persona fixtures, canary secrets | QA | M | 4 | 1-2 | OPS-001 | NFR-ISO-01 | Decided. I-3: I-3 harness cut to QA-001a (see "I-3 first product journey") | Canary secrets seeded; a sample test runs on merge. |
| QA-002 | Isolation suite skeleton: layers L1-L10 entries; CI fails a new tenant-scoped resource with no suite entry (S13.1) | QA | M | 4 | 2-3 | BE-004 | NFR-ISO-01 | Decided. I-3: I-3 entries cut to QA-002a (see "I-3 first product journey") | Suite runs on every PR that touches a tenant-scoped table, route, worker or cache. |
| QA-007a | Acceptance automation: S01 registration, invitations, roles | QA | S | 2 | 2-3 | BE-002, BE-003 | FR-001, FR-003, FR-004 | Decided | S01.1 to S01.5 automated. |
| | **Epic total** | | | **100** | | | | | |

### E2 Brand and AI core (weeks 3-5)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| BE-006 | Audit: append-only audit_events; REVOKE UPDATE and DELETE plus trigger; per-tenant hash chain; writer and filtered read API | BE | M | 4 | 3-5 | BE-004 | FR-046, FR-047 | Decided. I-3: audit writer cut to BE-006a (see "I-3 first product journey") | S05.5 and S05.8 pass. |
| BE-008 | Onboarding progress resource and first-run milestone | BE | S | 2 | 3-4 | G-FE-20, G-FE-21 (D-FE-03) | FR-017 | Gap (G-FE-21) | Resume after refresh returns the last completed step. |
| BE-011 | Brand profile model: structured fields, provenance references, versions, restore as new version, ETag and If-Match | BE | M | 4 | 3-4 | G-FE-06 shape (wk3) | FR-010, FR-012 | Decided. I-3: M1 part cut to BE-011a (see "I-3 first product journey") | S02.2, S02.3 and S02.7 pass. |
| BE-012 | Brand rules and prohibited-claims API (versioned) | BE | S | 2 | 4 | BE-011 | FR-013 | Decided | A rule edit creates a new version; the old version stays readable. |
| BE-013 | Knowledge sources: file and URL registration; SSRF guard; robots.txt honoured; ingestion status | BE | M | 4 | 3-4 | BE-004 | FR-014, FR-016 | Decided. I-3: URL part cut to BE-013a (see "I-3 first product journey") | S02.6 passes (private and metadata addresses refused). |
| BE-014 | Media: signed upload URLs (expiring, tenant-namespaced), MIME and size checks, SHA-256, provenance tag required at attach | BE | M | 4 | 4-6 | OPS-002b (S3) | FR-029, FR-030 | Decided | An upload with no provenance tag cannot attach (422). |
| AI-001a | Model gateway core: Haiku and Sonnet adapters, fallback, timeouts, cost ledger per call in INR | AI | M | 4 | 2-4 | BE-001 | NFR-AI-02, FR-107 | Decided. I-3: reduced for I-3; fallback moved to AI-001c (see "I-3 first product journey") | Every call writes one llm_calls row with cost (gate: week 5). |
| AI-001b | Prompt registry: versioned prompts; prompt version stored on every call | AI | M | 4 | 3-5 | AI-001a | FR-025 | Decided | A prompt change creates a new version; the call ledger stores it. |
| AI-003a | Usage metering: reserve, commit, release; idempotent usage events; quota check before any provider call | AI | M | 4 | 4-5 | AI-001a, BE-004 | FR-101, FR-104, FR-105, FR-106, FR-107 | Decided. I-3: delivered by AI-003a.1 and AI-003a.2 (see "I-3 first product journey") | S08.1, S08.4, S08.5, S08.6 and S15.1 pass; mock provider count is zero after exhaustion. |
| AI-002 | Prompt caching in the gateway (batching deferred to Later) | AI | S | 2 | 5 | AI-001a | NFR-AI-02 | Proposed | Cached prompts show lower input cost in the ledger. |
| AI-011 | Eval harness and golden set: ZenStudios fixture brand, seeded-error set; week-4 baseline for R1-R11 | AI | M | 4 | 3-4 | B-10 real brand material (wk3) | NFR-AI-01 | Gap (B-10). I-3: interim set cut to AI-011s (see "I-3 first product journey") | Baseline recorded in week 4; CI runs the eval on prompt changes. |
| AI-004a | Brand extraction job: user URLs and typed input to structured fields with excerpt references | AI | M | 4 | 3-4 | BE-013, G-FE-06 | FR-010 | Proposed. I-3: in I-3 (M3) (see "I-3 first product journey") | S02.1 passes on fixtures; field F1 at or above 0.85 (R8). |
| AI-004b | Provenance enforcement: a field without a source is stored as needs-confirmation, not fact | AI | M | 4 | 4-5 | AI-004a | FR-011 | Decided | S02.4 passes against the fixture site without the claimed fact. |
| AI-005 | Untrusted-content isolation: delimited prompt inputs, instruction-like text detector, flag on the source | AI | M | 4 | 4-5 | AI-001b | FR-015 | Proposed. I-3: page isolation cut to AI-005a (see "I-3 first product journey") | S02.5 passes; flagged page has no effect on output. |
| AI-010 | Quality Agent output schema: check names, status, reasons (G-FE-31) | AI | S | 2 | 4-5 | AI-001b | FR-027 | Gap (G-FE-31) | Schema validated in contract tests (H1). |
| POL-001 | Policy tables: policy_modes, policy_rules, pause_flags (versioned); policy_decisions (append-only, prev_hash) | AI | M | 4 | 4-5 | BE-004, BE-006 | FR-061, FR-062 | Decided. I-3: pause part cut to POL-001a.1 and POL-001a.2 (see "I-3 first product journey") | Decision and pause rows cannot be updated or deleted by the app role (policy-engine POL-001). |
| UX-002 | Brand profile and onboarding designs (steps 1-3; review and provenance markers) | UX | M | 4 | 2-4 | UX-001 | FR-010, FR-011, FR-017 | Decided. I-3: I-3 screens cut to UX-I3 (see "I-3 first product journey") | G-FE-18 brand and onboarding designs by week 4. |
| UX-004 | Calendar, draft editor and platform preview designs | UX | M | 4 | 4-5 | UX-002 | FR-022, FR-023, FR-028 | Decided. I-3: I-3 screens cut to UX-I3 (see "I-3 first product journey") | Designs for each state signed off before C-10 and C-11 start. |
| UX-014 | Design QA: reviews of built screens each phase | UX | M | 4 | 3-15 | All design stories | NFR-A11Y-01 | Decided | Each phase exit has a signed design review. |
| P-09 | Realtime client: SSE with polling fallback, reconnect, shared across tabs | FE#2 | M | 4 | 3 | BE-010 | FR-081 | Gap (SSE vs api-contracts) | Status updates appear without reload; polling fallback when SSE fails. |
| P-10 | Onboarding wizard shell with stepper, resume, save per step; steps 1-2 | FE#2 | M | 4 | 3 | BE-008 | FR-017 | Decided | Resume after refresh lands on the last step. |
| P-11 | Brand overview: profile completeness and next action (single brand, no list; reduced from M) | FE#2 | S | 2 | 3 | BE-011 | FR-010 | Decided. I-3: cut to P-11a (see "I-3 first product journey") | Shows completeness and one next action. |
| P-12a | Brand profile review and edit: AI-extracted fields (split from P-12) | FE#2 | M | 4 | 3-4 | AI-004a, BE-011 | FR-010, FR-012 | Gap (G-FE-06). I-3: in I-3 (M3) (see "I-3 first product journey") | S02.1 fields shown; S02.2 edit creates a version. |
| P-12b | Source and needs-confirmation markers on each field (split from P-12) | FE#2 | M | 4 | 4 | P-12a, AI-004b | FR-011 | Decided | S02.4: unsourced field shows needs confirmation. |
| P-13 | Brand profile version history and restore | FE#2 | M | 4 | 4 | BE-011 | FR-012 | Decided | S02.2 and S02.3 shown in the UI. |
| P-14 | Brand rules editor: do and don't, prohibited claims, examples | FE#2 | M | 4 | 4 | BE-012 | FR-013 | Decided | A prohibited claim saved here is applied in S04.5. |
| P-15 | Knowledge sources: file and URL add with status (reduced from M) | FE#2 | S | 2 | 4 | BE-013 | FR-014 | Decided. I-3: URL part cut to P-15a (see "I-3 first product journey") | S02.6 error shown in plain words. |
| P-16 | Onboarding step 3: brand import with live progress | FE#2 | M | 4 | 4 | P-09, AI-004a | FR-010, FR-017 | Decided | S02.1 progress visible. |
| | **Epic total** | | | **100** | | | | | |

### E3 Plan, drafts, approvals, pause, audit (weeks 5-8)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| UX-013 | Pricing and copy tests in design-partner interviews (B-11) | UX | S | 2 | 5-6 | UX-009 | FR-060 | Gap (B-11) | Results logged for Professional price test. |
| BE-009 | Dashboard summary endpoint for the Command Centre (G-FE-10) | BE | S | 2 | 5 | BE-006 | FR-018 | Gap (G-FE-10) | Returns counts for drafts to review, approvals waiting, failed items, next action. |
| BE-015a | Campaigns, content items and immutable content versions (content_hash, unique version) | BE | M | 4 | 5 | BE-004 | FR-020, FR-023 | Decided | An edit creates a new version; the prior version is unchanged. |
| BE-015b | Calendar API in tenant timezone; posting windows configuration | BE | M | 4 | 5-6 | BE-015a | FR-022, FR-032, FR-067 | Decided | S16.1 passes. |
| BE-016a | Approval requests and decisions: submit, approve, reject, request changes; state machine | BE | M | 4 | 5-6 | BE-015a, BE-005 | FR-040 | Decided. I-3: partly delivered by BE-016-I3 (see "I-3 first product journey") | S05.1 to S05.3 pass. |
| BE-016b | Version binding (version_seen), stale-approval reset, self-approval refusal, policy snapshot in approval event | BE | M | 4 | 6-7 | BE-016a, POL-001 | FR-041, FR-042 | Decided. I-3: version binding and the fixed self-approval rule delivered by BE-016-I3 (see "I-3 first product journey") | S05.2, S05.4 and S05.6 pass. |
| BE-019 | Pause API at tenant, workspace, channel and campaign scope; DB source of truth; Redis cache fails closed | BE | M | 4 | 6-7 | POL-001, BE-006 | FR-062, FR-064, FR-065, NFR-PAUSE-01, NFR-PAUSE-02 | Decided | S11.1 to S11.3, S11.5 and S11.6 pass; dispatch stops within 5 s (G-FE-12 wk7). |
| BE-023 | Members API: list, invite, remove, change role | BE | S | 2 | 5-6 | BE-003, BE-005 | FR-005, FR-008 | Decided. I-3: `listMembers` cut to BE-023a (see "I-3 first product journey") | Removal revokes API access within 60 s (S01.7). |
| BE-024 | Roles read endpoint: the authorisation matrix as data | BE | S | 2 | 6 | BE-005 | FR-004 | Gap (G-A01) | Matrix served; matches the BE-005 table. |
| BE-017 | Notifications by email: approval requests, failures, pause events | BE | M | 4 | 6-8 | BE-016a, BE-019 | FR-040, FR-085, FR-062 | Gap (G-FE-19) | Approver is notified; delivery and failure are logged without personal data. |
| BE-025 | Audit export: CSV with filters, admin only (pulled forward from week 15 for G2) | BE | S | 2 | 7-8 | BE-006 | FR-048 | Decided | Audit trail exports to CSV by week 8 (report section 5 G2). |
| BE-018 | External approver links: one approval request, expiring, rate limited, audited, one-tap decision, no login | BE | M | 4 | 8-9 | BE-016a, G-FE-13 | FR-044 | Gap (G-FE-13) | Link works once; expired or reused link is refused and audited. |
| AI-006a | Campaign brief and 30-day plan: pillars, calendar of 30 or more items in tenant timezone, bounded retries, generation_failed | AI | M | 4 | 5-6 | AI-001b, BE-015a | FR-020, FR-025, NFR-ISO-02 | Decided. I-3: in I-3, reduced per I3-D10 (see "I-3 first product journey") | S04.1 and S04.4 pass; canary strings from other tenants absent (H5). |
| AI-006b | Draft variants for Instagram and Facebook: platform constraints, schema validation, bounded retries | AI | M | 4 | 6-7 | AI-006a | FR-023, FR-025, NFR-PERF-03 | Decided | S04.2 and S04.4 pass; batch p95 under 30 s. |
| AI-007 | Draft provenance: brand rules and knowledge chunks used, stored per draft | AI | S | 2 | 6-7 | AI-006b | FR-024 | Decided | S04.3 passes. |
| AI-008 | Rule-based checks: prohibited phrases, price not in offers, testimonial and name detection, PII patterns | AI | M | 4 | 6-7 | AI-006b, BE-012 | FR-026 | Decided | S04.5 (exact phrase), S04.7 and S04.8 pass; S04.6 rule part passes. |
| AI-009 | LLM rubric claim checker (Haiku) for paraphrases; feeds the H2 gate | AI | M | 4 | 7-8 | AI-008 | FR-026 | Proposed | S04.5 paraphrase set and S18.1 pass; H2 = 0. |
| AI-012 | Red-team suite build: indirect injection from pages and PDFs, SSRF cases, tool-call restriction | AI | M | 4 | 5-7 | AI-005 | FR-015 | Decided | Suite runs in CI; R9 pass rate reported. |
| AI-013 | Festival and event calendar, India and Hyderabad, curated seed feeding the planner | AI | S | 2 | 5-6 | AI-006a | FR-034 | Decided | Planner proposes greeting items labelled calendar suggestion. |
| AI-015 | Render-not-finished rule: a draft cannot present a render as a finished project; provenance checked | AI | S | 2 | 8-9 | BE-014, AI-008 | FR-029 | Decided | A draft that calls a render a completed project is blocked (H2). |
| AI-003b | Budgets: per-run and per-tenant AI budget; 80% warning and one admin notice; 100% blocks generation only | AI | M | 4 | 5-6 | AI-003a | FR-102, FR-103 | Decided | S08.2 and S08.3 pass; viewing and publishing approved items still work. |
| POL-002a | Policy evaluate endpoint, stages 1-5 (status, role, connection and capability, plan, budget), deny-first, reasons list | AI | M | 4 | 6-7 | POL-001, BE-005 | FR-061 | Decided | A pause or role denial returns deny with reasons and writes a decision row. |
| POL-002b | Policy evaluate stages 6-10: quiet hours and frequency, safety, approval_required, pause re-check, valid_until 5 min | AI | M | 4 | 7-8 | POL-002a, AI-008 | FR-061, FR-067 | Decided | S19.3 and S16.2 pass. |
| QA-005 | Pilot draft quality: 30 fixture drafts rated by two trained reviewers (S04.9) | QA | M | 4 | 6-8 | AI-006b | FR-023 | Gap (rater pool) | At least 90% rated usable with light edits or better. |
| QA-006 | Red-team execution against the injection and SSRF suite; release block on any failure (S21.1) | QA | S | 2 | 7-8 | AI-012 | FR-015 | Decided | S21.1 passes; H4 and H8 = 0. |
| QA-007b | Acceptance automation: S02 and S04 brand and drafts | QA | M | 4 | 5-7 | AI-006b, BE-011 | FR-010, FR-012, FR-026 | Decided | S02.1 to S02.7 and S04.1 to S04.8 automated. |
| OPS-006 | Backups with point-in-time recovery; RPO and RTO set (G-T12, week 4); restore scripts | OPS | M | 4 | 4-6 | OPS-002a | FR-124, NFR-DR-01 | Gap (G-T12) | RPO and RTO written down by week 4. |
| P-24 | Tenant-isolation E2E suite: cross-workspace and cross-client cache leak tests | FE#2 | M | 4 | 6 | P-07 | FR-009 | Decided | Cache-leak canary fails the build on any cross-tenant hit. |
| P-32 | Members: list, invite, remove, change role (moved from week 14 so approvers exist by week 6) | FE#2 | M | 4 | 6-7 | BE-023 | FR-008 | Decided | S01.2 and S01.7 visible in the UI. |
| P-33 | Roles: read-only permission matrix | FE#2 | S | 2 | 7 | BE-024 | FR-004 | Gap (G-FE-05) | Matrix shown as the server returns it. |
| C-05 | Command Centre shell with next-best-action card | FE#1 | M | 4 | 5 | BE-009 | FR-018 | Decided | Pending approvals are listed first. |
| C-06 | Command Centre widgets: upcoming posts and drafts to review | FE#1 | S | 2 | 6 | BE-015b | FR-018 | Decided | Both widgets show all five states. |
| C-07 | Campaign list and create wizard: goal, audience, offers, dates | FE#1 | M | 4 | 5 | BE-015a | FR-020 | Decided. I-3: brief form cut to C-07a (see "I-3 first product journey") | S04.1 inputs captured. |
| C-08 | Content pillars editor | FE#1 | S | 2 | 5 | BE-015a | FR-021 | Decided | Two pillars minimum enforced in the UI. |
| C-09 | Campaign detail: brief, pillars, linked content, calendar slice | FE#1 | M | 4 | 6 | C-07 | FR-020 | Decided | Brief shows objective, audience, pillars and offers used. |
| C-10a | Calendar: month and list views, read-only, filters (split from C-10) | FE#1 | M | 4 | 5-6 | BE-015b, UX-004 | FR-022 | Decided | Dates display in IST for the tenant timezone. |
| C-10b | Calendar: week view and keyboard navigation (split from C-10) | FE#1 | M | 4 | 6 | C-10a | FR-022 | Proposed | Week view has keyboard navigation to each item. |
| C-11a | Draft editor: per-platform variants, autosave (1.5 s debounce) (split from C-11) | FE#1 | M | 4 | 5-6 | BE-015a, UX-004 | FR-023 | Decided. I-3: cut to C-11s (see "I-3 first product journey") | Autosave shows 'Saved' with time; never autosaves approvals. |
| C-11b | Draft editor: character limits, hashtags, validation messages (split from C-11) | FE#1 | M | 4 | 6 | C-11a, AI-006b | FR-023 | Decided | S04.2 limits enforced before save. |
| C-12 | Platform previews: Instagram feed and Facebook post, labelled illustrative | FE#1 | M | 4 | 6 | C-11a | FR-028 | Decided | Preview labelled illustrative on every view. |
| C-13 | Save conflict handling: version check and reload prompt | FE#1 | S | 2 | 6 | BE-015a | FR-023 | Decided | A stale save shows reload prompt, never silent overwrite. |
| C-14 | Provenance and quality-check panel: brand, policy and claim results | FE#1 | M | 4 | 6 | AI-008, AI-007 | FR-024, FR-026, FR-027 | Gap (G-FE-31) | S04.6 and S04.8 flags shown with reason. |
| C-38 | Audit trail: list and filters (actor, action, resource, date); pulled forward from week 11 for G2 | FE#1 | M | 4 | 7-8 | BE-006 | FR-046, FR-048 | Decided | Audit list shows every item event in order (S05.5). |
| C-40 | Audit export (CSV, admins); pulled forward from week 15 for G2 | FE#1 | S | 2 | 7-8 | BE-025 | FR-048 | Decided | CSV downloads with the same filters. |
| C-18 | Emergency pause: global and scoped control, banner | FE#1 | M | 4 | 7-8 | BE-019 | FR-062 | Decided | S11.1 pause control visible at each scope. |
| C-19 | Minimal approval gate: approve or reject a single post (pulled forward from weeks 10-11) | FE#1 | M | 4 | 8-9 | BE-016a | FR-040 | Decided | G2: approve a single post end to end. |
| UX-003 | Command Centre, pause and audit designs | UX | M | 4 | 6-8 | UX-004 | FR-018, FR-062, FR-046 | Decided | Designs signed before C-05 and C-18 build. |
| UX-005 | Approval designs, phone first, and external approver page | UX | M | 4 | 6-8 | UX-003 | FR-043, FR-044 | Decided. I-3: I-3 screens cut to UX-I3 (see "I-3 first product journey") | Approval completes in one tap on a phone (J1, P5). |
| UX-006 | Capability and workspace-mode plain-language copy (Draft only, Ask before posting) | UX | S | 2 | 5-6 | UX-001 | FR-060, FR-071 | Proposed | Copy reviewed against autonomy-and-trust-ux section 1 (D-FE-08). |
| QA-007c | Acceptance automation: S05 approvals and S06 publish (started in E3) | QA | M | 4 | 7-10 | BE-016b, INT-005a | FR-040, FR-041, FR-075 | Decided | S05.1 to S05.8 automated. |
| | **Epic total** | | | **170** | | | | | |

### E4 Meta connector and publishing (weeks 4-10)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| INT-001 | Meta app configuration per environment; OAuth start and callback; state check; scope allowlist (422 scope_not_approved) | INT | M | 4 | 3-4 | INT-000 | FR-070 | Gap (G-FE-23, Meta app) | S03.1 and S03.5 pass on the Meta test app. |
| INT-002 | Connections, connected accounts, capability snapshot model; static matrix seed; tokens only as vault refs | INT | M | 4 | 4-5 | INT-001, OPS-003 | FR-071, FR-123 | Decided | S03.3 scan: no token-shaped value in any table. |
| INT-003 | Capability probe for Instagram Professional and Facebook Page: permissions, account type; personal account refused | INT | M | 4 | 5-6 | INT-002 | FR-071, FR-073, FR-074 | Gap (G-T13) | S03.1, S03.2, S03.6 and S03.7 pass. |
| INT-017 | Scheduling engine: UTC storage, IST display, quiet hours, DST gap and ambiguity rules, timezone-change preview | INT | M | 4 | 5-6 | BE-015b | FR-032, FR-067 | Decided | S16.1 to S16.5 pass (critical-risk-tests section 8). |
| INT-005a | Publish job state machine; job key (tenant, version, account, slot); unique constraints | INT | M | 4 | 6-7 | BE-015a, G-FE-11 (wk6) | FR-075 | Gap (G-FE-11) | S06.5 passes: second request returns existing job. |
| INT-010 | Meta webhooks and callbacks: raw-body signature check, GET handshake, replay window, dedupe table, deauthorise and data-deletion callbacks | INT | M | 4 | 6-8 | INT-001 | FR-088, NFR-IDEM-03 | Decided | S20.1 to S20.4 pass; data-deletion callback live for App Review. |
| INT-005b | Dispatcher: outbox, BullMQ workers on Redis, per-account rate windows, due-job claim with lag metric | INT | M | 4 | 7-8 | INT-005a, POL-002b | FR-075, FR-079, NFR-TIME-02 | Decided | Publish lag p95 within target in staging (S2). |
| INT-008 | Token vault adapter and refresh job: single-flight lock, 7-day expiry alert, refresh failure to needs_reauth | INT | M | 4 | 7-8 | OPS-003, INT-002 | FR-085 | Decided | S14.1 passes: reconnect notice seven days ahead. |
| INT-011 | Assisted publish kit: pinned post package, media download, deep link, URL and handle validation, assisted platform post record | INT | M | 4 | 7-8 | INT-002, BE-015a | FR-083, FR-084 | Decided | Pilot can publish end to end without Meta (Option B). |
| INT-019 | Adapter boundary lint and capability gate: no platform name outside adapters/; publish validates against snapshot | INT | S | 2 | 8 | INT-002 | FR-071 | Proposed | CI fails if a platform name appears outside adapters/. |
| INT-007 | Retry, backoff with jitter, 429 handling, permanent-error classes; Meta error table versioned | INT | M | 4 | 8-9 | INT-005b | FR-076, FR-077, FR-078 | Decided | S06.2, S06.6 and S06.7 pass. |
| INT-004a | Publish a single image: Instagram container then publish; Facebook photo; media by signed URL with hash check | INT | M | 4 | 8-9 | INT-005b, BE-014 | FR-075 | Gap (sandbox idempotency G3) | S06.1 passes on the Meta test account; post appears once. |
| INT-006a | Attempt intent recording and reconciliation job (every 15 min): match by job key, caption and media hash | INT | M | 4 | 8-9 | INT-004a | FR-075 | Decided | S06.3 passes; K3 to K5 reconcile without re-post. |
| INT-015 | Contract tests: recorded cassettes, fake that enforces idempotency, error-mapping coverage | INT | M | 4 | 8-9 | INT-007 | NFR-IDEM-01 | Decided | Contract suite green on every PR. |
| INT-016 | Kill-point harness K1-K6 and the 200-run sandbox runner with forced timeouts | INT | M | 4 | 8-10 | INT-006a | FR-075, NFR-IDEM-01 | Decided | G3: 200 sandbox runs, zero duplicates (S12.1). |
| POL-003 | Publish worker re-evaluates policy at dequeue and before the platform call | AI | S | 2 | 9 | POL-002b, INT-005b | FR-061 | Decided | No platform call when re-evaluation denies (mock counter). |
| AI-014 | Image generation: one provider behind the gateway; AI-generated tag forced; metered | AI | M | 4 | 9-10 | AI-003a, G-FE-17 (wk8) | FR-030 | Gap (G-FE-17) | Generated image is tagged AI-generated and counted in usage. |
| INT-006b | Unknown outcome becomes a human task (unknown_needs_review) with reason in the UI | INT | S | 2 | 9-10 | INT-006a | FR-075 | Decided | A reconcile miss creates a task, never a re-post. |
| INT-009 | Health checks: revoke detection (interval G-A08, wk8), disconnected state, blocked_reauth, resume with original keys | INT | M | 4 | 9-10 | INT-008 | FR-086, FR-087 | Gap (G-A08) | S14.2 and S14.3 pass. |
| INT-004b | Carousel (Instagram) and Facebook page post; format limits from the snapshot | INT | M | 4 | 9-10 | INT-004a, INT-003 | FR-071, FR-075 | Decided | Carousel offered only when the snapshot shows it available. |
| INT-018 | Read publish limit at runtime (content_publishing_limit) and schedule within it | INT | S | 2 | 9-10 | INT-007 | FR-077 | Gap (G5 100 vs 50) | Limit read at runtime; not hard-coded. |
| P-17 | Capability gating: CapabilityBadge, reason copy, flag hooks | FE#2 | M | 4 | 7 | INT-003 | FR-071 | Gap (G-FE-02) | Unavailable capabilities show a reason, never a fake action. |
| P-18 | Connected channels list with connection health | FE#2 | M | 4 | 7 | INT-002 | FR-072 | Decided | Non-Meta channels show 'not yet available' (S03.4). |
| P-19 | Connect flow: OAuth return, what you granted, pending or manual state | FE#2 | M | 4 | 7-8 | INT-001, INT-003 | FR-070, FR-071, FR-089 | Gap (G-FE-23 status) | S03.1 and S03.2 pass in UI. |
| P-20 | Channel detail: permissions, capability matrix, token expiry, reconnect | FE#2 | M | 4 | 8 | INT-008 | FR-085 | Decided | Expiry date shown with reconnect action. |
| P-22 | Onboarding step 4: connect first account | FE#2 | S | 2 | 8 | P-19 | FR-017 | Decided | Step completes on successful connect. |
| P-21 | Connection health events and app-wide token-expiry banner | FE#2 | S | 2 | 9 | P-09, INT-009 | FR-085 | Decided | Banner shows the reconnect-by date (S14.1). |
| P-23 | Onboarding step 7: first approved post confirmation and lifecycle | FE#2 | S | 2 | 9 | C-17, C-19 | FR-017 | Decided | Shows approved, scheduled, published states. |
| C-15 | Schedule from calendar: slot picker, posting windows, quiet-hours warning | FE#1 | M | 4 | 8 | INT-017, BE-015b | FR-032 | Decided | Quiet-hours deferral shown before save (S16.2). |
| C-16 | Publish queue list: states, filters, visible retries | FE#1 | M | 4 | 8 | INT-005b | FR-081 | Gap (G-FE-11) | Every job state from the state model is shown. |
| C-17 | Job status timeline and job detail page | FE#1 | M | 4 | 8 | INT-005a, BE-010 | FR-081, FR-063 | Gap (G-FE-11) | scheduled, publishing, published shows with platform link; submitted-before-pause shows platform ID. |
| C-20 | Retry and cancel with confirmation and idempotency message | FE#1 | S | 2 | 9 | C-17, BE-007 | FR-082 | Decided | Cancel is refused once sending (409 not_cancellable). |
| C-21 | Calendar reschedule: drag plus keyboard menu (WCAG 2.5.7) | FE#1 | M | 4 | 9 | C-15 | FR-033 | Proposed | Every reschedule has a keyboard path. |
| C-22 | Failed items and disconnected accounts widget | FE#1 | S | 2 | 9 | P-21 | FR-018 | Decided | Each failed item shows a plain next step. |
| C-23 | Published post detail with lifecycle and metrics placeholder | FE#1 | S | 2 | 9 | INT-004a | FR-090 | Decided | Lifecycle shown; metrics show not available until granted. |
| C-52r | Image request from a draft: one provider, AI-generated tag (reduced from C-52; conflicts with FE Later list) | FE#1 | M | 4 | 9-10 | AI-014, G-FE-17 | FR-030 | Gap (scope: C-52 is Later in FE breakdown) | Requested image shows provenance tag and usage. |
| QA-004 | Publish kill-point matrix K1-K6, double submission, 429 and platform duplicates: design and execution | QA | M | 4 | 7-10 | INT-016 | FR-075, NFR-IDEM-01 | Decided | G3: zero duplicates across 200 runs. |
| QA-009a | Load: week-9 publish-path soak against test-strategy section 8 targets | QA | M | 4 | 9 | OPS-007, INT-005b | NFR-PERF-01 | Decided | Soak results recorded against section 8 targets. |
| OPS-005 | Critical alert set (S09.5) wired to on-call; fault injection in staging | OPS | M | 4 | 4-8 | OPS-004 | FR-125 | Decided | Each alert fires on fault injection and reaches a human within 5 min. |
| OPS-007 | Environments and test accounts: Meta test app in development mode, test users, sandbox LLM keys with monthly cap | OPS | S | 2 | 6-7 | INT-001 | NFR-SEC-01 | Gap (G-R3 Option A) | Staging connects to the Meta test app; spend cap set. |
| UX-007 | Publish failure copy: plain-language reasons with the next step (S10.2) | UX | S | 2 | 7-9 | INT-007 | FR-078, FR-081 | Decided | Every platform error class has copy and a next step. |
| UX-015 | AI labelling and claims disclosure copy (legal review) | UX | S | 2 | 9-10 | UX-008 | FR-026 | Gap (counsel) | Counsel-reviewed text in the product. |
| | **Epic total** | | | **142** | | | | | |

### E5 Approvals, pilot and metering (weeks 9-14)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| C-24 | Approval queue: role-filtered, due-soon, batch view | FE#1 | M | 4 | 10 | C-19 | FR-043 | Decided | Approver sees own queue first. |
| C-25a | Approval detail with diff against last approved version (split from C-25) | FE#1 | M | 4 | 10-11 | C-24, BE-016b | FR-045 | Decided | Diff shows what changed since last approval. |
| C-25b | Diff history and compare with an older version (split from C-25) | FE#1 | M | 4 | 11 | C-25a | FR-045 | Proposed | Any two versions can be compared. |
| C-26 | Comments, request changes, approve or reject with reason | FE#1 | M | 4 | 11 | C-25a | FR-040 | Decided | S05.3 reject reason visible to the editor. |
| C-27 | External approver page /a/:token: scoped, expiring, one-tap decisions | FE#1 | M | 4 | 11 | BE-018, UX-005 | FR-044 | Gap (G-FE-13) | Page loads without login; under 60 KB JS (EXT-01). |
| C-28 | Phone-first approval layout and one-tap decisions | FE#1 | M | 4 | 11 | C-24, C-26 | FR-043 | Decided | Approve completes in one tap on a mid-range Android. |
| C-29 | Approval policies and approver rules: read and simple edit (reduced from M) | FE#1 | S | 2 | 11 | BE-016b | FR-049 | Decided | Default is approval required for every post. |
| C-30 | Version history and restore | FE#1 | M | 4 | 9-10 | BE-015a | FR-041 | Decided | Restore creates a new version (S05.4). |
| C-31 | Creative brief form linked to campaign (reduced from M) | FE#1 | S | 2 | 10 | BE-015a | FR-031 | Proposed | Brief fields reduced to the pilot's brief. |
| C-32a | Media library: upload with provenance tag (split from C-32) | FE#1 | M | 4 | 10-11 | BE-014 | FR-029, FR-030 | Decided | Upload with no tag is blocked in the UI. |
| C-32b | Media search and tags (split from C-32) | FE#1 | M | 4 | 11 | C-32a | FR-029 | Proposed | Search by tag returns the same assets as the API. |
| C-33 | Asset detail and format preview (1:1, 4:5, 9:16, view only; reduced from M) | FE#1 | S | 2 | 11 | C-32a | FR-029 | Decided | Provenance tag shown on the asset. |
| C-35 | Workspace mode: Draft only and Ask before posting (reduced from autonomy matrix L) | FE#1 | M | 4 | 10-11 | POL-001, UX-006 | FR-060 | Decided | One mode per workspace; the active label explained in one sentence. |
| C-36 | Policy decision explainer: why a post was held or blocked | FE#1 | S | 2 | 11 | POL-002b | FR-066 | Proposed | Each denied decision shows its reason in plain words. |
| C-37 | Pause scope management and pause history link | FE#1 | S | 2 | 11 | C-18, BE-006 | FR-062, FR-065 | Decided | Pause and resume each appear in history. |
| C-39 | Audit event detail with before and after diff, linked policy decision | FE#1 | S | 2 | 11 | C-38 | FR-046 | Decided | Diff and decision link shown per event. |
| C-41 | Command Centre: approvals-waiting widget | FE#1 | S | 2 | 11 | C-24 | FR-018 | Decided | Count and link to queue. |
| P-26 | Analytics overview: KPI tiles, date range, channel filter, permission-limited states (reduced from L) | FE#2 | M | 4 | 12-13 | INT-012 | FR-091 | Gap (G-FE-07) | Metric not granted shows 'not available', never zero (S07.2). |
| P-27 | Post performance table with sort and CSV export | FE#2 | M | 4 | 13 | INT-013 | FR-093 | Decided | CSV matches on-screen values. |
| P-35 | Plans and entitlements display; upgrade gate | FE#2 | M | 4 | 11-12 | BE-020 | FR-100 | Gap (Q-004 plan limits) | Limit reached shows upgrade path (S08.7). |
| P-36 | Usage meters: AI generation, connected accounts, seats; overage in INR | FE#2 | M | 4 | 12-13 | AI-003b, BE-020 | FR-101, FR-102 | Gap (G-A04) | Meter equals usage events (S08.1). |
| BE-020 | Entitlements: channels, seats, AI credits, images; enforced at point of use with upgrade payload | BE | M | 4 | 10-11 | BE-004, POL-002a | FR-100, FR-109 | Decided | S08.7 passes; upgrade path in error payload. |
| BE-021 | Data-request endpoint: access export, correction, deletion job; audit without personal data | BE | M | 4 | 12-14 | G-FE-22 (wk14) | FR-120, NFR-DPDP-01 | Gap (G-FE-22, counsel) | Deletion completes with audit record and no personal data in audit. |
| BE-022 | Settings and sessions: organisation settings, list and revoke sessions | BE | S | 2 | 12-13 | BE-002 | FR-002, FR-120 | Decided | Revoking a session ends it within 60 s. |
| BE-030 | Enquiry source tagging for B2 (UTM links, 'how did you hear' field) | BE | S | 2 | 12-14 | G-FE-25 lead-capture decision (wk4) | FR-090 | Gap (B2 method not designed) | Enquiries show a source for each post (B2). Scope not yet decided. |
| INT-012 | Metrics ingestion: insights where granted; post_metrics idempotent; availability states; no zero for missing data | INT | M | 4 | 11-12 | INT-004a, G-FE-07 | FR-091, FR-092 | Gap (G-A03, G-FE-07) | S07.1 to S07.3 pass. |
| INT-014 | Daily reconciliation of published posts: exists on platform within 24 h, alert if missing | INT | S | 2 | 11-12 | INT-006a | FR-080 | Decided | S06.9 passes. |
| INT-013 | Post performance API and CSV export backend; snapshot time; repeatable reports | INT | S | 2 | 12-13 | INT-012 | FR-093, FR-094 | Decided | S07.4 passes. |
| INT-022 | Data deletion for disconnects: purge webhook payloads; destroy vault secrets | INT | S | 2 | 12-13 | INT-010, OPS-003 | FR-120, FR-123 | Decided | Vault entry destroyed, not unlinked; purge job audited. |
| OPS-008 | Load and soak harness (k6); week-9 and week-13 soaks; full pre-release run | OPS | M | 4 | 8-13 | OPS-007 | NFR-PERF-01 | Decided | Scripts run nightly (short) and on demand (full). |
| OPS-012 | Log sampling and observability cost guard against the INR 400 per tenant target (X-02) | OPS | S | 2 | 12-14 | OPS-004 | NFR-OBS-01 | Gap (X-02 re-estimate) | Projected log spend per tenant reported against target. |
| QA-007d | Acceptance automation: S08 metering, S11 pause, S16 timezone | QA | M | 4 | 8-12 | BE-019, POL-002b, INT-017 | FR-062, FR-100, FR-102, FR-067 | Decided | S08, S11 and S16 scenarios automated. |
| QA-008 | E2E harness: Playwright pilot journey setup and data reset | QA | S | 2 | 12-13 | C-19, P-16 | NFR-ISO-01 | Decided | Pilot journey runs on staging on demand. |
| QA-011 | AI evaluation runs R1-R11 weekly from week 4; baseline and regression reports | QA | M | 4 | 4-16 | AI-011 | NFR-AI-01 | Decided | Baseline by week 4; R1 and R9 gates block release. |
| QA-015 | Pilot support log: track 'how do I fix' tickets and engineering interventions (S10.1, S10.2) | QA | S | 2 | 10-14 | Pilot start (wk10) | FR-081 | Gap (G-A07 definition) | Intervention count recorded daily during pilot. |
| UX-010 | Usability tests: approval on a phone (P5) and owner approval (P1) | UX | M | 4 | 10-11 | C-28, C-27 | FR-043, FR-044 | Decided | Each tester approves a post in one session without help. |
| UX-011 | Pilot training guide and in-app help for ZenStudios | UX | S | 2 | 10-12 | C-19 | FR-017 | Decided | Guide reviewed by pilot user; no engineer on call needed (S10.1). |
| UX-012 | Accessibility spec for approval and calendar; screen-reader script | UX | S | 2 | 12-14 | UX-005 | NFR-A11Y-01 | Decided | Script ready for the week-15 manual pass. |
| OPS-015 | Manual GST invoice template and issue runbook; CA review before first invoice (B-08) | OPS | S | 2 | 12-14 | B-08 CA engagement | FR-108 | Gap (B-08 CA) | CA has reviewed the template; runbook dry-run once (report section 5, phase 6). |
| | **Epic total** | | | **120** | | | | | |

### E6 Hardening and release (weeks 14-16)

| ID | Story | Owner | Size | Days | Weeks | Depends on | FR / NFR | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| P-34 | Settings: organisation, security (sessions), data-request form (DPDP) | FE#2 | M | 4 | 14 | BE-021, BE-022 | FR-120 | Gap (G-FE-22) | Access, correction and deletion requests can be raised from the UI. |
| C-46 | Pilot E2E journey in Playwright: onboarding, approve, publish | FE#1 | M | 4 | 15-16 | C-19, P-16, QA-008 | FR-081, FR-043 | Decided | Journey passes on staging with the Meta test app. |
| C-47 | Accessibility remediation on content and approval screens | FE#1 | M | 4 | 16 | C-02, UX-012 | NFR-A11Y-01 | Decided | axe clean in all five states; manual VoiceOver and TalkBack pass. |
| C-48 | Performance tuning: lazy-load editor, virtualise calendar | FE#1 | S | 2 | 16 | C-10b, C-11b | NFR-PERF-02 | Decided | Per-route budget met (80 KB gzip). |
| C-49 | Pilot support hooks: copy job ID, diagnostics bundle | FE#1 | S | 2 | 16 | C-17 | FR-081 | Decided | Support can reproduce a job from the bundle. |
| P-40 | Accessibility remediation on platform screens | FE#2 | M | 4 | 16 | P-25 | NFR-A11Y-01 | Decided | axe clean; keyboard path to every action. |
| OPS-010 | Runbooks: publish failure, pause, token expiry, incident response, CERT-In 6-hour path | OPS | S | 2 | 13-15 | INT-009, BE-019 | FR-127 | Gap (counsel, CERT-In) | Each runbook dry-run once. |
| OPS-011 | Release rollback rehearsal (S22.3); RTO for rollback (G-A10) | OPS | S | 2 | 15-16 | OPS-001 | FR-126 | Gap (G-A10) | Rollback to prior release rehearsed within the target. |
| QA-009b | Load and failure runs: week-13 soak, full pre-release run on realistic mix (section 8) | QA | M | 4 | 13-16 | OPS-008, QA-009a | NFR-PERF-01 | Decided | Section 8 targets met; results attached to G5. |
| QA-010 | Restore-drill verification: isolation and integrity checks after restore (S09.4) | QA | S | 2 | 13-14 | OPS-006 | FR-124 | Gap (G-T12) | Restored data passes isolation and integrity checks. |
| QA-012 | Accessibility: manual screen-reader pass on approval and external approver flow | QA | S | 2 | 15 | UX-012, C-47 | NFR-A11Y-01 | Decided | Pass recorded in week 15. |
| QA-013 | Pilot UAT and release checklist sign-off | QA | S | 2 | 14-16 | QA-006, QA-007d | NFR-AVL-01 | Decided | Checklist signed at G4 and G5. |
| QA-014 | Pen-test liaison and finding verification | QA | S | 2 | 14-16 | OPS-009 | NFR-SEC-01 | Gap (G-R5 cost) | High and critical findings verified closed. |
| | **Epic total** | | | **36** | | | | | |


### ARC-001 obligations: contract conformance owed by later stories (owner rulings B1-L1, B1-L2, 2026-12-15)

Added 2026-12-15 by the delivery lead, so the obligations in `docs/DECISIONS.md` B1-L1 and B1-L2 have IDs, owners and
acceptance criteria. L-1 and L-2 exempt some contract locations from generated zod validation, so these tests are what
checks them instead. **Owner** is the seat that writes the test. The implementing story's PR must include it, or it
must merge before that PR. A story in **Depends on** cannot be marked done until its row here passes. Operations and
header values are those of `docs/03-build-pack/contracts/openapi.yaml` (sha256 `749d4cd1…341d`). These rows are
**not yet in the §2 totals**: 14 days, all QA, added to QA's load at G-CAL.

| ID | Story | Owner | Size | Days | Weeks | Depends on | Ruling | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| QA-016 | Response-header conformance: `X-Correlation-Id` (L-1) | QA | S | 2 | with ARC-001-B3 | ARC-001-B3; BE-001 | B1-L1 | Decided | On every operation's responses, including errors, 401/403, 422, 429 and a forced 500, `X-Correlation-Id` is a valid UUID. A valid inbound id is echoed; an invalid or missing one is replaced by a new UUID. Never a non-UUID. This covers every response: the contract's own conventions say "Every response carries `X-Correlation-Id`" (`openapi.yaml` line 27), and spec §2.5.4 and AC-28 cover the error envelope. The per-response declarations omit it on several 2xx responses, `GET /events` and `/webhooks/{provider}`. That is a contract gap to raise with the architect, not a reason to skip the test. |
| QA-017 | Response-header conformance: `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` (L-1) | QA | S | 2 | with the rate-limit story | **Gap G-ARC-RL: no story in this backlog implements these headers**, which the contract declares on 113 to 114 operations. Owner to assign (BE) | B1-L1 | Gap (G-ARC-RL) | Where the contract declares them, the values are non-negative integers. `Remaining` never exceeds `Limit` and goes down on consecutive requests. Every 429 carries a valid `Retry-After`, and so does the `POST /webhooks/{provider}` 429. |
| QA-018 | Response-header conformance: `ETag` and `Location` (L-1) | QA | S | 2 | with each story | BE-011 (brand profile), BE-007 (jobs), and each story that ships an operation declaring them (9 `ETag`, 18 `Location`) | B1-L1 | Decided | Each operation declaring `ETag` returns one that changes when the resource changes and stays the same when it does not, and a stale `If-Match` gets `409 version_changed`, as the contract's conventions state. Each declaring `Location` returns a `uri-reference` to the created resource, or `/api/v1/jobs/{id}` for a 202, and a GET on it succeeds for the same caller. The `GET /social/oauth/callback` 302 `Location` stays inside the app. |
| QA-019 | Response-header conformance: `Set-Cookie` on `POST /auth/otp/verify` (L-1) | QA | S | 2 | with BE-002 | BE-002 | B1-L1 | Decided | The session cookie has `HttpOnly`, `Secure`, `SameSite=Lax` and `Path=/api`, and no `Domain` wider than the API host. A failed verify sets no cookie. (The contract declares no `Set-Cookie` on sign-out, `DELETE /auth/session`, so how sign-out clears the cookie is BE-002's to specify, and is not tested here.) |
| QA-020 | Response-header conformance: `Cache-Control` on `GET /external-approvals/{token}` (L-1) | QA | S | 2 | with BE-018 | BE-018 | B1-L1 | Decided | The 200 response has exactly `Cache-Control: no-store`, the contract's `const`. Expired, used and invalid tokens never return a cacheable response. |
| QA-021 | SSE conformance for `GET /events` (L-2) | QA | S | 2 | with BE-010 | BE-010. If v1 ships polling only (§5.3, "SSE deferred"), this row moves with it | B1-L2 | Decided | `text/event-stream` with correct framing. Each event matches its versioned envelope. Replay with `Last-Event-ID` is gap-free and has no duplicates. A client never receives another tenant's or workspace's events. No event payload carries secrets, tokens or personal data beyond the contract. The `events.md` catalogue is **not** approved by L-2 (ARC-002). |
| QA-022 | Webhook verification challenge `GET /webhooks/{provider}` (L-2) | QA | S | 2 | with INT-010 | INT-010 | B1-L2 | Decided | A valid verify token gets 200 `text/plain` and an exact echo of the challenge, and nothing else. An invalid or missing token gets 403 and no echo. The token comparison is constant-time, checked by code review plus a test that the comparison uses a timing-safe function. |

**ARC-001 pipeline follow-ups (bp-reviewer, final review of PR #15, 2026-12-15).** These are not L-1 or L-2 obligations.
They are tracked here at the owner's request. ARC-004 and ARC-005 fail closed (too strict). ARC-006 and ARC-007 are narrow gaps where a change is not caught (fail open); neither occurs in today's contract. ARC-008 is message text only.

| ID | Story | Owner | Size | Days | Weeks | Depends on | Ruling | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| ARC-004 | `contracts:lint` wrongly rejects a schema property literally named `$ref` (`unsupported.ts`, `refDiscipline`) | bp-architect | S | 1 | after B1 | ARC-001 B1 merged | — | Proposed | `properties: { $ref: { type: string } }` passes lint and generate. Every existing misplaced-`$ref` test still fails closed. |
| ARC-005 | Wrong error text for a lowercase `x-` name in a non-schema `components` map ("orval does not export it" is true only for schemas) | bp-architect | S | 1 | after B1 | ARC-001 B1 merged | — | Proposed | The message names the real reason for each components map. It is still rejected. |
| ARC-006 | Fingerprint: a security scheme named `description`, `summary`, `example`, `examples` or `externalDocs` loses its scope list in a security requirement (`lint-baseline.ts` `withoutAnnotations`) (reviewer N-1) | bp-architect | S | 1 | after B1 | ARC-001 B1 merged | — | Proposed | Either requirement objects are treated as name maps (changing such a scheme's scopes fires the trigger), or those scheme names are rejected by the gate. A test covers it. |
| ARC-007 | `jsonSchemaDialect` is neither in the fingerprint nor rejected by the gate (reviewer N-2; no effect on generated output today) | bp-architect | S | 1 | after B1 | ARC-001 B1 merged | — | Proposed | A non-default `jsonSchemaDialect` fails `contracts:lint` with a clear message. A test covers it. |
| ARC-008 | The review-trigger message names only "<scope> or a component it references", even when an implicit input changed (`lint-baseline.ts` message and comment) (reviewer N-3) | bp-architect | S | 1 | after B1 | ARC-001 B1 merged | — | Proposed | The message names what changed (scope, a referenced component or an implicit input). The test asserts the text. |

**ARC-001 B2 follow-ups (bp-reviewer, final review of PR #19, 2026-12-16).** None blocked the merge. ARC-009 and ARC-010 are cases the ownership checker accepts but should reject (fail open).

| ID | Story | Owner | Size | Days | Weeks | Depends on | Ruling | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| ARC-009 | `check-ownership` does not validate owner names: `bp-qa/bp-architect` is accepted as one owner | bp-devops | S | 1 | after B2 | ARC-001 B2 merged | — | Proposed | An owner value that is not a known `bp-*` agent, `owner` or `delivery-lead` fails the check with the key named. A test covers a slash-joined name. |
| ARC-010 | A directory key that loses its trailing `/` silently becomes a file key and stops matching the files under it | bp-devops | S | 1 | after B2 | ARC-001 B2 merged | — | Proposed | A key without `/` that names a tracked directory fails the check with a "did you mean `<key>/`" message. |
| ARC-011 | AC-45's wording omits that phase 3 of the fresh-checkout script needs `git` | bp-architect | S | 0.5 | after B2 | ARC-001 B2 merged | — | Proposed | The spec's AC-45 text lists every tool each phase needs. Docs only. |
| ARC-012 | Fresh checkout: phase 1's network access is not limited to the npm registry | bp-devops | S | 1 | after B2 | ARC-001 B2 merged | — | Proposed | Phase 1 can reach only the registry. A test or a CI log shows another host refused. |
| ARC-013 | "History read-only" (`docs/00-inputs/`, `01-discovery/`, `02-report/`) and "`evidence/` new files only" are `CLAUDE.md` rules that no checker enforces (`DECISIONS.md` O-DOCS) | bp-devops | S | 1 | after B2 | ARC-001 B2 merged | — | Proposed | The ownership job fails a PR that modifies or deletes an existing file under those paths, unless the PR carries an owner-approved exception line. |

**ARC-001 B3 follow-ups (bp-reviewer and bp-security, reviews of PR #20, 2026-12-16).** None blocked the merge. ARC-014 is a narrow evasion that the old word-search missed too.

| ID | Story | Owner | Size | Days | Weeks | Depends on | Ruling | Status | Acceptance |
|---|---|---|---|---:|---|---|---|---|---|
| ARC-014 | AC-49 does not catch a dynamic `import()` whose module name is built at run time (`import('orv'+'al')`); `require` already has this check | bp-qa | S | 0.5 | after B3 | ARC-001 B3 merged | — | Proposed | A non-literal `import(` argument in a server build fails AC-49. The minified web bundle's own `import()` calls stay allowed, by a stated rule. A planted negative test covers it. |
| ARC-015 | `boundary-faults.spec.ts` checks that the violations counter did not move, but not that `contract_boundary_faults_total{reason}` went up by one; `invalid_envelope` has no test | bp-qa | S | 0.5 | after B3 | ARC-001 B3 merged | DECISIONS A-13b | Proposed | Each of the three reasons has a test that the faults counter rises by exactly one with that label. |
| ARC-016 | `send.ts` sends the generic 500 without checking it against `Error`, so a future contract change could make it invalid unnoticed | bp-qa | S | 0.5 | after B3 | ARC-001 B3 merged | — | Proposed | A test asserts the generic 500 body conforms to the generated `Error` schema. |
| ARC-017 | Express parses the body before routing: malformed JSON or bad percent-encoding sent to an unknown route gets 422, not 404 (no input is echoed) | bp-backend | S | 1 | after B3 | ARC-001 B3 merged | — | Proposed | An unknown route returns 404 `not_found` whatever its body or encoding, or the spec records 422 as the intended order. |
| ARC-018 | The registry's startup check sees only route layers; a future `app.use('/path', …)` mount would bypass it | bp-backend | S | 1 | after B3 | ARC-001 B3 merged | — | Proposed | Startup fails closed when any mounted handler under `/api/v1` is not a bound operation. A test mounts one. |
| ARC-019 | The release value in boundary logs depends on deployment setting `BP_RELEASE_SHA` | bp-devops | S | 0.5 | with OPS-004 | OPS-004 | — | Proposed | Every deployed environment sets `BP_RELEASE_SHA`; a deploy without it fails. |
| ARC-020 | The API's server timeouts (`headersTimeout` 10 s, `requestTimeout` 30 s) must be aligned with the deployment proxy's | bp-devops | S | 0.5 | with OPS-004 | OPS-004 | — | Proposed | The proxy's timeouts are recorded next to the API's, and each is at most the API's. |
| ARC-021 | Redaction writes map keys as `*` (B3 ambiguity #6). This is stricter than §2.5.3, which mentions only array indexes | bp-architect | S | 0.5 | after B3 | ARC-001 B3 merged | — | Proposed | §2.5.3 states the map-key rule. Docs only. |

---

### I-3 first product journey (owner rulings I3-D1 and I3-D11, 2026-12-17)

Added 2026-12-17 by the delivery lead under I3-D11. Source: the approved plan,
`docs/04-delivery/plans/I-3-FIRST-JOURNEY-PROPOSAL.md` (PR #29, `96040ee`), §4 to §6 and §10; the owner's rulings are in
`docs/DECISIONS.md`, "I-3 first journey: owner decision register" (PR #30, `927cb65`). Where a ruling and the plan
differ, the ruling wins.

**Rules for these rows.**
- **Seat** is the single writer; every story's write set is inside that seat's `CLAUDE.md` §3 paths (plan §7.2).
- **Depends on** lists what must be **merged** first, and the owner decisions the story needs: ✔ decided,
  **(pending)** not yet decided. A story with a pending decision is not Ready (DoR DR1). A story's QA part is not a
  dependency: under I3-D14 it is frozen first and lands in the same merge (`SPRINT-PLAYBOOK.md` §2.1).
- **Risk H** means `CLAUDE.md` §5 (security review and line-by-line human review).
- **Sizes are estimates** (S = 2, M = 4 ideal days, §1): planning hypotheses, not commitments, recalibrated at G-CAL
  (I3-D1 ruling).
- **Existing rows** (BE-004, BE-007, BE-015a, P-02, P-04, P-07, C-19, AI-001a, AI-001b, AI-004a, AI-006a, AI-006b, P-12a)
  keep their place in their epic; they are listed here so the journey is complete, and are not counted twice.
- **Status after merge (I3-D5 ruling).** A story whose required CI checks and Docker-backed local integration and
  acceptance tests pass is **"Locally complete (staging pending)"**. That is not Done under `DEFINITION-OF-DONE.md`
  §2: D7 (deployed to staging through the pipeline and demonstrated against the gate checklist) stays outstanding until
  OPS-002a provides staging **and** the staging checks actually pass. Only then is the story Done.

#### Shared foundations

| ID | Story | Seat | Size | Days | Milestone · wave | Risk | Depends on (merged first; decisions) | Parent | FR / NFR | Acceptance | Status |
|---|---|---|---|---:|---|---|---|---|---|---|---|
| UX-I3 | Screens for the whole I-3 journey, including the pause control: five states, copy, desktop and 375 px. Functional styling only (no tokens, G-FE-18) | bp-ux | M | 4 | Shared · W0 | — | — | Cut of UX-002, UX-004, UX-005 | FR-010, FR-022, FR-023, FR-040, FR-061 | Files under `design/` cover every I-3 screen in all five states at desktop and 375 px (DoR DR8) | Not started |
| QA-001a | Playwright harness, Docker Postgres with migrations, SYNTHETIC seed of **2 tenants with 2 users each** (one editor and one distinct approver per tenant, I3-D18), canary strings. Test infrastructure only: no test in it is red on `main` | bp-qa | M | 4 | Shared · before OPS-e2e (W2) | — | — | Cut of QA-001 | NFR-ISO-01 | A sample test runs in CI; the seed has two tenants and two distinct users in each; canary strings are seeded | Not started |
| QA-002a | Isolation-suite entries for every new I-3 route and table, delivered as QA parts: the first lands with BE-004, each later story's part carries its own entries. Written from the contract and migrations, not from code | bp-qa | S | 2 | Shared · from W0 | H | — (first part lands with BE-004) | Cut of QA-002 | NFR-ISO-01 | A second SYNTHETIC tenant gets 404 on every new id; every new I-3 route and table has an entry | Not started |

#### M1: the governed loop without AI generation

Sign in → workspace → typed brand profile → campaign brief → draft editing → submit → human approval by a distinct
person. M1 does not include AI generation (I3-D1).

| ID | Story | Seat | Size | Days | Milestone · wave | Risk | Depends on (merged first; decisions) | Parent | FR / NFR | Acceptance | Status |
|---|---|---|---|---:|---|---|---|---|---|---|---|
| C-I3p | M1 contract PR: (1) closes the brand profile `content` (`openapi.yaml:3674, 3691`) as a closed schema with exactly the seven I3-D12a fields, proposing each field's type, length limit and required/optional semantics for the owner's ruling on this PR; `field_provenance` keys limited to those fields. (2) `approveRequest` refuses self-approval with `403 forbidden` (I3-D18). D-4 structural review | bp-architect | M | 4 | M1 · W0 | H | I3-D12a ✔, I3-D18 ✔ | New | FR-010, FR-012, FR-042 | Contract tests (Q-I3-3): an unrecognised profile field is refused 422; exactly the seven fields; the 403 is documented on `approveRequest`. D-4 review; owner rules on the field details and merges | Not started |
| S-I3n | Spec amendment, `CONTRACT-PIPELINE-SPEC.md` §2.8 (`:632`): the typed offline error the web client raises for a genuine transport failure, and what `client.ts` exports | bp-architect | S | 2 | M1 · W0 | — | I3-D9 ✔ | New (B4 follow-up, PR #28) | NFR-A11Y-01 | The spec defines the error and its export; HTTP 4xx/5xx responses, validation failures and intentional cancellation are explicitly **not** offline (I3-D9) | Not started |
| BE-004 | Existing row (E1): `pg` pool; each request a transaction with `app.tenant_id`; cross-tenant ids 404 | bp-backend | M | 4 | M1 · W0 | H | ARC-001 B3 (merged). OPS-002a waived for local Postgres only: staging remains pending (I3-D5) | Existing | FR-009, NFR-ISO-01 | The existing row's acceptance, plus Q-I3-1 and QA-002a's first part | Not started |
| BE-007 | Existing row (E1): `Idempotency-Key` replay and `409 idempotency_conflict` | bp-backend | M | 4 | M1 · W0 | — | BE-004 | Existing | NFR-IDEM-02 | Same key and body replays; different body 409; missing key 422 (Q-I3-1) | Not started |
| BE-006a | Audit writer only (DoD B3) | bp-backend | S | 2 | M1 · W1 | H | BE-004 | Split of BE-006 | FR-046 | One audit row per mutation with actor, tenant and correlation id (Q-I3-1) | Not started |
| BE-002a | Sign-in per I3-D2; cookie session, CSRF, `getMe`, `signOut` | bp-backend | M | 4 | M1 · W1 | H | BE-004; **I3-D2 (pending)** | Split of BE-002 | FR-001, FR-002, FR-006 | Q-I3-2 as I3-D2 is ruled; QA-019 cookie attributes | Not started |
| BE-011a | `createBrand`, profile versions with `If-Match`/ETag against the closed M1 schema; provenance stored as sent | bp-backend | M | 4 | M1 · W1 | — | BE-004, BE-007, C-I3p | Cut of BE-011 | FR-010, FR-012 | S02.2, S02.3; a field outside the M1 schema 422; stale `If-Match` 409; QA-018 `ETag` (Q-I3-3) | Not started |
| BE-023a | `listMembers` only, so a reviewer can be named | bp-backend | S | 2 | M1 · W2 | — | BE-004 | Cut of BE-023 | FR-005 | Lists only the caller's workspace members; a second-tenant caller gets 404 | Not started |
| BE-015a | Existing row (E3): campaigns (brief stored), content items, immutable versions with `content_hash` | bp-backend | M | 4 | M1 · W2 | — | BE-004, BE-007, BE-006a | Existing | FR-020, FR-023 | The existing row's acceptance; `content_hash` = sha256; caption over 2,200 characters 422 (Q-I3-3) | Not started |
| BE-016-I3 | Submit, list, get, approve; approval bound to the exact version (`version_seen`); I3-D3 interim role rule; self-approval refused as a fixed I-3 rule (I3-D18); scope per I3-D17 | bp-backend | M | 4 | M1 · W2 | H | BE-015a, BE-023a, C-I3p ✔, C-I3s; I3-D18 ✔; I3-W0-3, I3-W0-4 (PR #40); **I3-D3, I3-D4, I3-D17 (pending)** | Cut of BE-016a and BE-016b (§4.5 below) | FR-040, FR-041, FR-042 | S05.1 (submit, approve), S05.2, S05.6 as the fixed rule: the submitter and the author of the approved version each get `403 forbidden` even with the approver or owner role, the request stays pending and no decision row is written; wrong `version_seen` 409. The author of an AI-generated version is the human requester (I3-W0-3); a missing `requested_by` is refused with 403 (I3-W0-4); a submitter who lists themselves as a reviewer is refused (Wave 0 security follow-up, PR #39). **Not claimed:** S05.3, S05.4 | Not started |
| P-02 | Existing row (E1): router, layouts, auth guard, 404 and 500 pages | bp-frontend-platform | M | 4 | M1 · W1 | — | ARC-001 B4 (merged) | Existing | FR-009 | The existing row's acceptance | Not started |
| P-NET | `apps/web/src/app/api/`: map genuine `fetch` transport failures to S-I3n's typed offline error, so no raw `TypeError` reaches a screen | bp-frontend-platform | S | 2 | M1 · W1 | — | S-I3n | New (B4 follow-up) | NFR-A11Y-01 | Q-I3-4: a genuine network failure gives the typed offline error; HTTP 4xx/5xx, validation failures and intentional cancellation do not (I3-D9) | Not started |
| P-03a | Sign-in screen for I3-D2 | bp-frontend-platform | S | 2 | M1 · W1 | H | P-02; **I3-D2 (pending)** | Cut of P-03 | FR-001 | Q-I3-2 (UI part) | Not started |
| P-04 | Existing row (E1): CSRF from `verifyOtp`; 401 to sign-in; logout clears every cache | bp-frontend-platform | M | 4 | M1 · W1 | H | P-03a | Existing | FR-009 | Logout clears every cached query (Q-I3-4) | Not started |
| P-07 | Existing row (E1): workspace from `/me`; workspace-scoped query keys | bp-frontend-platform | M | 4 | M1 · W1 | — | P-04 | Existing | FR-009 | Query keys carry the workspace (Q-I3-4) | Not started |
| P-11a | Brand profile: create and edit the seven M1 fields; save makes a version | bp-frontend-platform | M | 4 | M1 · W2 | — | P-07, C-I3p | Cut of P-11 and P-12a | FR-010, FR-012 | S02.2 edit creates a version; five states | Not started |
| C-02a | `ResourceState` with the five states, without tokens; Offline driven only by P-NET's typed error | bp-frontend-content | S | 2 | M1 · W2 | — | UX-I3, P-NET | Split of C-02 | NFR-A11Y-01 | Five states on every I-3 screen; Offline shown for the typed error and not for server or application errors (Q-I3-4) | Not started |
| C-07a | Campaign brief form (name, goal, audience, offers, dates; `name` added from UX-I3 Q4, PR #36) | bp-frontend-content | S | 2 | M1 · W2 | — | C-02a, P-07 | Cut of C-07 | FR-020 | Brief fields captured and saved; five states | Not started |
| C-11s | Draft editor (2,200-character caption), "My posts", "Send for approval" with a reviewer picker | bp-frontend-content | M | 4 | M1 · W2 | — | C-02a, P-07 | Cut of C-11a | FR-023, FR-040 | Caption limit enforced; sending names a distinct reviewer; five states | Not started |
| C-19 | Existing row (E3): approver's pending list and the exact version; one-tap Approve at 375 px | bp-frontend-content | M | 4 | M1 · W2 | H | C-02a, P-07 | Existing | FR-040 | One-tap approve at 375×812; Approve sends the displayed version id; axe clean (Q-I3-4) | Not started |
| OPS-e2e | CI job that runs the journey test | bp-devops | S | 2 | M1 · W2 | — | QA-001a | New | — | Q-I3-E2E's M1 part runs in CI against the real API and database | Not started |

#### M2: AI drafts through the governed gateway, with quota and a working pause

| ID | Story | Seat | Size | Days | Milestone · wave | Risk | Depends on (merged first; decisions) | Parent | FR / NFR | Acceptance | Status |
|---|---|---|---|---:|---|---|---|---|---|---|---|
| C-I3a | M2 contract PR: generation operation (202 + job), its `Job.kind`, typed `generation_failed`, `409 paused` and `quota_exceeded` refusals; pause semantics per I3-D15 in `createPause`, `resumePause`, `Pause` (unsupported scopes `409 capability_unavailable`). D-4 review | bp-architect | M | 4 | M2 · W1 | H | **I3-D6, I3-D15 (pending)** | New | FR-020, FR-061, FR-104 | Contract tests (Q-I3-6); D-4 review; owner merge | Not started |
| M-I3a | Migration: model-call ledger and prompt registry tables, RLS forced | bp-architect | S | 2 | M2 · W1 | H | **I3-D6 (pending)** | New | NFR-AI-02, FR-025 | Tables exist with RLS forced; `database suite` passes; isolation entries (QA-002a) | Not started |
| AI-001a | Existing row (E2), **reduced for I-3 (I3-D16):** provider interface, deterministic mock provider for CI, one real adapter with the model configurable, timeouts, one ledger row per call in INR. No automatic fallback: moved to AI-001c | bp-ai-engineer | M | 4 | M2 · W2 | H | M-I3a; **I3-D7, I3-D16 (pending)** | Existing, reduced | NFR-AI-02, FR-107 | One ledger row per call with model, prompt version, tokens and INR (DoD A1); a provider failure is a typed failure (Q-I3-5) | Not started |
| AI-001b | Existing row (E2): prompt registry; prompt version on every call | bp-ai-engineer | M | 4 | M2 · W2 | H | AI-001a | Existing | FR-025 | The existing row's acceptance | Not started |
| AI-003a.1 | `modules/metering`: reserve, commit, release over `usage_ledger` and `usage_counters`; idempotent usage events; typed quota refusal; one service interface | bp-backend | M | 4 | M2 · W3 | H | BE-004, BE-007; **I3-D13 (pending)** | Split of AI-003a | FR-101, FR-104, FR-105, FR-106 | S08.1, S08.4, S08.5, S15.1 (with AI-003a.2) | Not started |
| AI-003a.2 | `modules/gateway`: reserve before any provider call, commit or release after | bp-ai-engineer | S | 2 | M2 · W3 | H | AI-001a, AI-003a.1 | Split of AI-003a | FR-107 | S08.6: the mock provider's call count stays 0 when the quota is exhausted (DoD A3) | Not started |
| POL-001a.1 | `modules/policy`: `createPause`, `listPauses`, `resumePause` for the I3-D15 scopes; reason required; audit rows for set and lift; one read interface "is this scope paused" | bp-backend | M | 4 | M2 · W3 | H | BE-004, BE-007, BE-006a, C-I3a; **I3-D13, I3-D15 (pending)** | Cut of POL-001 | FR-061 | Q-I3-5: reason required; audit rows for set and lift; only the I3-D15 roles can set or lift; unsupported scopes 409 `capability_unavailable` | Not started |
| POL-001a.2 | `modules/generation`: pause check before generation; a paused scope gets the typed refusal and no provider call | bp-ai-engineer | S | 2 | M2 · W3 | H | AI-001a, POL-001a.1, C-I3a | Cut of POL-001 | FR-061 | A paused scope makes no provider call and gets `409 paused`; submit and approve still work (Q-I3-5) | Not started |
| C-PAUSE | `features/pause`: pause and resume with a reason, active-pause banner, refusal in plain words | bp-frontend-content | S | 2 | M2 · W3 | H | POL-001a.1, C-02a | Cut of UX-I3's pause screens | FR-061 | Set and lift from the UI with a reason; banner shown; five states | Not started |
| AI-006a | Existing row (E3), reduced per I3-D10: brief to a small plan | bp-ai-engineer | M | 4 | M2 · W3 | H | C-I3a, AI-001b, AI-003a.2, POL-001a.2, BE-015a; **I3-D10 (pending)** | Existing, reduced | FR-020, FR-025 | S04.4; plan size as I3-D10 rules (S04.1's 30 items stays a G2 gate if the plan is small) | Not started |
| AI-006b | Existing row (E3): Instagram and Facebook variants, schema-validated, bounded retries | bp-ai-engineer | M | 4 | M2 · W3 | H | AI-006a | Existing | FR-023, FR-025 | S04.2, S04.4; each draft is a new version with `generated_by: agent` (Q-I3-6) | Not started |
| AI-011s | Interim SYNTHETIC golden set and eval run in CI, labelled interim | bp-ai-engineer | S | 2 | M2 · W3 | — | AI-001b; **I3-D8 (pending)** | Interim cut of AI-011 | NFR-AI-01 | Eval runs in CI on prompt changes; DoD A4 marked interim on each AI story | Not started |
| C-11g | "Generate drafts" in the brief; job progress by polling `getJob`; drafts open in the editor | bp-frontend-content | M | 4 | M2 · W3 | — | C-I3a, C-11s | New | FR-020, FR-023 | Drafts appear in the editor after the job; `paused` and `quota_exceeded` shown in plain words; five states | Not started |

#### M3: URL knowledge source and AI brand-profile extraction (completes I-3)

| ID | Story | Seat | Size | Days | Milestone · wave | Risk | Depends on (merged first; decisions) | Parent | FR / NFR | Acceptance | Status |
|---|---|---|---|---:|---|---|---|---|---|---|---|
| C-I3b | Contract PR completing G-FE-06: extraction job kind and trigger, and any further profile fields I3-D12b adds, all optional (§7.1). D-4 review | bp-architect | M | 4 | M3 · W3 | H | C-I3p; **I3-D6, I3-D12b (pending)** | New | FR-010 | Additive optional only; an M1 profile version still validates (Q-I3-7); D-4 review; owner merge | Not started |
| BE-013a | Knowledge sources for **URLs only**: SSRF guard (public addresses, redirects re-checked), `robots.txt`, ingestion status | bp-backend | M | 4 | M3 · W3 | H | BE-004, BE-007; **I3-D13 (pending)** | Cut of BE-013 | FR-014, FR-016 | S02.6 (private and metadata addresses, and redirects to them, refused); `robots.txt` honoured | Not started |
| INT-ING | `knowledge_ingest` worker: claim by job id (D-016), fetch through BE-013a's guard, chunk, store | bp-integrations | M | 4 | M3 · W4 | H | BE-013a | New | FR-014 | Chunks stored per tenant; isolation entries (QA-002a) | Not started |
| AI-005a | Untrusted-content isolation for fetched pages (DoD A6) | bp-ai-engineer | M | 4 | M3 · W4 | H | AI-001b | Cut of AI-005 | FR-015 | S02.5: injected instructions in a page have no effect | Not started |
| AI-004a | Existing row (E2): extraction from URL content and typed input to profile fields, with excerpt references and `FieldProvenance` | bp-ai-engineer | M | 4 | M3 · W4 | H | C-I3b, INT-ING, AI-005a | Existing | FR-010 | S02.1 (every field has `FieldProvenance`); S02.4 (unsourced field marked needs-confirmation) | Not started |
| P-12a | Existing row (E2): review AI-extracted fields with source and needs-confirmation markers; edit saves a version | bp-frontend-platform | M | 4 | M3 · W4 | — | AI-004a, P-11a | Existing | FR-010, FR-012 | S02.1 fields shown; S02.2 edit creates a version | Not started |
| P-15a | Add a website URL and see ingestion status | bp-frontend-platform | S | 2 | M3 · W4 | — | BE-013a | Cut of P-15 | FR-014 | S02.6 error shown in plain words | Not started |

File uploads (BE-014, S3 via OPS-002b) stay out of I-3.

**Follow-ups from the Wave 0 reviews (2026-12-17/18).** The reviews of BE-004 (PR #38), C-I3p (PR #39) and UX-I3
(PR #36) raised these. Each is a story of its own, with its QA part first where it has tests. Sizes are estimates.

| ID | Story | Seat | Size | Days | Wave | Risk | Depends on | Source | Status |
|---|---|---|---|---:|---|---|---|---|---|
| C-I3s | External-approval links cannot bypass the self-approval rule. Refuse link creation (or the external decision) when the link creator is the submitter or the author of the version, with `403 forbidden`; the contract text and its QA part. **Must merge before BE-016-I3** | bp-architect, then bp-backend in BE-016-I3 | S | 2 | M1 · W1 | H | C-I3p ✔ | bp-security on PR #39 (Medium) | Not started |
| C-I3r | The self-approval 403 carries `error.details.reason` as a closed enum: `approver_is_submitter`, `approver_is_author`, `missing_role`; no user IDs or names | bp-architect | S | 1 | M1 · W2 | M | C-I3p ✔; I3-W0-5 (PR #40) | Owner ruling I3-W0-5 | Not started |
| C-I3f | Bound `FieldProvenance.source_ref` (`maxLength` about 253, a host or identifier, never a full URL) and validate it on the server before anything is fetched. bp-qa widens or retires the C-I3p scope test (`tests/contracts/ci3p.test.ts`) in the same story | bp-architect | S | 1 | M3, before C-I3b | M | C-I3p ✔ | bp-security and bp-reviewer on PR #39 (Low) | Not started |
| SEC-DB1 | Database transport and pool safety: `sslmode=verify-full` required outside development; pool `connectionTimeoutMillis` and `statement_timeout`; rate limiting on session lookup, since any cookie value costs one query | bp-backend (bp-devops for the environment) | M | 3 | M1 · W2 | H | BE-004 ✔ | bp-security on PR #38 (F1, F2) | Not started |
| SEC-SES2 | Refuse sessions for suspended or closed tenants and for disabled users | bp-backend | S | 2 | M1 · W2 | H | BE-004 ✔, BE-002a | bp-security on PR #38 (F4) | Not started |
| SEC-POOL | A lint or ownership rule allowing `PG_POOL` only inside `apps/api/src/platform/database`, so no module can bypass the tenant transaction | bp-devops | S | 1 | M1 · W1 | M | BE-004 ✔ | bp-security on PR #38 (F6) | Not started |
| QA-I3o | Tests owed by bp-qa from Wave 0. Repositories raise without a tenant context (L2). A tenant change inside a transaction is refused. `WITH CHECK`, `UPDATE` and `DELETE` coverage on tables beyond `workspaces`. The fresh-checkout skip refused when `GITHUB_ACTIONS=true`. The ETag test sets `updated_at`. AC-48 counts bindings across the repo and strips comments. The test title at `apps/api/test/contract/requests.spec.ts:256` | bp-qa | S | 2 | M1 · W1 | M | BE-004 ✔, C-I3p ✔ | bp-reviewer on PRs #34, #35, #37, #39 | Not started |

Two security follow-ups are acceptance criteria of existing stories, not stories of their own:
- **BE-016-I3:** the reviewer self-listing refusal (above).
- **M2 AI stories (AI-005a and every story that puts brand-profile text into a prompt):** `name`, `story`,
  `audience`, `products`, `tone`, `prohibited_topics` and `source_ref` are untrusted text. They stay in data position,
  never instruction position (DoD A5, A6). `prohibited_topics` carries the most risk, because it is used as a
  constraint.

BE-002a's session-token safeguards are owner ruling I3-W0-9 (PR #40), and are part of BE-002a's acceptance.

**Deferred out of I-3:**

| ID | Story | Seat | Size | Days | Depends on | Status |
|---|---|---|---|---:|---|---|
| AI-001c | Automatic provider fallback, moved out of AI-001a (I3-D16). The one record of the deferred fallback | bp-ai-engineer | S | 2 | AI-001a | Not in I-3 |

#### I-3 totals (estimated story size, plan §4.4)

| | M1 | M2 | M3 | Shared | Total |
|---|---:|---:|---:|---:|---:|
| Stories | 21 | 13 | 7 | 3 | **44** |
| Estimated size, ideal days | 68 | 42 | 26 | 10 | **146** |
| Risk H stories | 8 | 11 | 5 | 1 | **25** |

QA parts (about 21 ideal days) are on top and land inside their stories' merges. These I-3 rows are not yet folded
into the §2 totals: the new IDs replace parts of existing rows, and the reconciliation is done at G-CAL.

#### Milestones and their dependencies

| Milestone | Stories | Needs before it can finish | Decisions still pending for it (needed by) | Exit (plan §10.3) |
|---|---|---|---|---|
| **M1** | Shared, plus the M1 table | Waves W0 to W2 merged | I3-D2 (BE-002a, P-03a, W1); I3-D3, I3-D4, I3-D17 (BE-016-I3, W2) | Q-I3-E2E's M1 part passes in CI against the real API and database; a field outside the M1 schema is refused; a submitter cannot approve their own post; with the network off, screens show Offline; the owner clicks through it once and accepts it |
| **M2** | The M2 table | M1 accepted; W3 merged | I3-D6, I3-D15 (C-I3a, M-I3a, W1); I3-D7, I3-D16 (AI-001a, W2); I3-D13 (AI-003a.1, POL-001a.1, W3); I3-D8, I3-D10 (AI-011s, AI-006a, W3) | Drafts go through the gateway (mock in CI, a real provider in the owner's dev environment); ledger, usage and audit rows exist; a workspace pause set from the UI refuses generation with no provider call while approval still works, and lifting it with a reason restores generation; an exhausted quota refuses with no provider call |
| **M3 (I-3 complete)** | The M3 table | M2 accepted; W4 merged | I3-D12b (C-I3b, W3); I3-D13 (BE-013a, W3) | The adopted I-3 definition (plan §1) is met, including S02.1, S02.4, S02.5 and S02.6; an M1 profile version still validates; the owner accepts. An M1 or M2 demonstration is **not** completion of I-3 (I3-D1) |

#### Traceability of split and cut stories (plan §4.5)

Each child keeps its parent's ID. The parent rows in the epics above carry an "I-3:" note pointing here.

| Child | Takes from the parent | Stays with the parent (deferred out of I-3) |
|---|---|---|
| BE-016-I3 | BE-016a (FR-040): submit, list, get, approve. BE-016b (FR-041): version binding by `version_seen`. BE-016b (FR-042): self-approval refusal as a **fixed** I-3 rule (I3-D18 ✔), not yet a policy setting. Its own interim role check (I3-D3) in place of BE-005. **Acceptance in I-3:** S05.1 for submit and approve only; S05.2; S05.6 for the fixed rule. S05.3 and S05.4 are not claimed | BE-016a: reject and request changes unless I3-D17 brings them in; the full state machine. BE-016b: stale-approval reset (S05.4), the policy-driven separate-approver rule, the policy snapshot (needs POL-001). When BE-005 lands, BE-016-I3's interim check is replaced, not extended |
| AI-001a | Provider interface, mock provider, one real adapter with the model configurable, timeouts, per-call ledger (DoD A1) | Automatic provider fallback, moved to **AI-001c** (above) |
| AI-003a.1, AI-003a.2 | All of AI-003a (S08.1, S08.4, S08.5, S08.6, S15.1), split by module owner | Nothing: both children together close AI-003a |
| POL-001a.1, POL-001a.2 | From POL-001: the `pauses` table in use, the pause read path, set and lift through the contract's operations, for the I3-D15 scopes | `policy_modes`, `policy_rules`, versioned pause flags, append-only `policy_decisions` with `prev_hash` (I3-D4). Tenant and channel scopes, and the pause's effect on publishing, arrive with publishing (E3) |
| BE-011a | BE-011 for the seven M1 fields: versions, ETag, If-Match (S02.2, S02.3) | Restore as a new version (S02.7), and the M3 fields |
| BE-013a | BE-013 for URLs | Files (S3) |
| BE-006a | BE-006's audit writer (DoD B3) | The per-tenant hash chain and the filtered read API (S05.5, S05.8) |
| BE-002a | BE-002's sign-in, cookie session and sign-out, in the form I3-D2 rules | Sign-up, email verification, logout-all, failed-login rate limit; the password wording is superseded for I-3 only if I3-D2 (a) |
| BE-023a | `listMembers` | Invite, remove, change role (S01.7) |
| P-03a, P-11a, P-15a | The I-3 sign-in screen; create and edit the M1 profile; add a URL with status | Sign-up and password screens; completeness and next action; file upload |
| C-02a, C-07a, C-11s | `ResourceState` without tokens; the brief form; the editor with a 2,200-character caption and send-for-approval | Token styling (G-FE-18); campaign list and wizard; per-platform variants and autosave |
| UX-I3, C-PAUSE | Functional journey and pause screens | Brand and onboarding design, calendar and preview designs, external approver page |
| QA-001a, QA-002a | The harness and seed; the I-3 isolation entries | Persona fixtures beyond the seed; the CI guard that fails a new tenant resource with no entry (S13.1) |
| AI-005a, AI-011s | Untrusted-content isolation for fetched pages; an interim SYNTHETIC golden set | The instruction-like text detector beyond pages; the real ZenStudios golden set (B-10) |
| S-I3n, P-NET | The B4 review's open item: network failures not mapped to `ApiError` (PR #28) | — |

## 4. Frontend reconciliation with the FE breakdown

Stories from `fe-work-breakdown.md` §5 that are **not** in Governed v1 (listed here for traceability only; their scope is in `PRD.md` section 9):

| IDs | Reason |
|---|---|
| P-08 | Workspace switcher and create-workspace (one workspace per customer) |
| P-28 | Baseline report builder (CSV from P-27 covers the pilot) |
| P-29, P-30, P-31 | Agency clients, client switcher, per-client usage (agencies in v1.1) |
| P-37, P-38, P-39 | Self-serve billing, invoice list, notification settings (manual GST invoices, email defaults) |
| P-41, P-42 | White-label spike and settings (Later, G-FE-08) |
| C-34 | Template picker (defer) |
| C-42 | Command Centre performance widget (defer) |
| C-43, C-44, C-45 | Social inbox (v2, X-05) |
| C-50, C-51, C-53, C-54 | Trends, recommendations, Controlled Autopilot, lead capture screens (Later) |

Changes against the FE breakdown:

- **Split for the L-story rule:** C-10, C-11, C-25, C-32 and P-12 are split (sizes unchanged in total).
- **Reduced to S:** P-15, C-29, C-31, C-33 (FE §4 cut list) and P-11 (single brand, no list; not on the FE cut list).
- **Pulled forward for gate G2 (week 8):** C-38 audit list (from week 11), C-40 audit export (from week 15), because report §5 requires the audit trail to export by week 8. C-19 (from weeks 10-11) and C-18 are also needed by G2.
- **Moved earlier:** P-32 members (from week 14), because approvers must exist by week 6.
- **Added:** C-52r, a reduced image request from a draft (the FE breakdown lists C-52 as Later, but report §4 includes one image-generation provider in v1). Status Gap until the scope is confirmed.
- **Scope decision:** P-08 workspace switcher excluded (report §4: one workspace per customer).
- **Placeholder only:** B2 enquiry attribution (BE-030, 2 days) is sized as a Gap until the method is decided (G-FE-25). The lead-capture screens (C-54) stay Later.

---

## 5. Capacity and verdict

Capacity assumes 16 weeks at 4 productive days per FTE per week. The table compares total required days with total available days. Shortfalls are shown as negative numbers.

### 5.1 Per seat, as planned

| Seat or pool | Required days | Available days | Balance | Verdict |
|---|---:|---:|---:|---|
| Backend, AI and integrations (2 FTE) | 256 | 128 | -128 | **Overloaded.** Needs 4.0 FTE. |
| &nbsp;&nbsp;BE (backend core) | 94 | (shared) | | 1.5 FTE needed |
| &nbsp;&nbsp;AI (gateway, generation, quality, policy) | 80 | (shared) | | 1.2 FTE needed |
| &nbsp;&nbsp;INT (connector, publishing, data) | 82 | (shared) | | 1.3 FTE needed |
| Frontend, B-04 as approved (2 FTE + 1 FE from week 3 + contractor weeks 5-12) | 272 | 216 | -56 | **Overloaded.** Report §9 says the recommendation closes the gap; it does not (see 5.3). |
| &nbsp;&nbsp;FE#1 (content) | 160 | (shared) | | 2.5 FTE needed |
| &nbsp;&nbsp;FE#2 (platform) | 112 | (shared) | | 1.8 FTE needed |
| UX (1 FTE) | 50 | 64 | +14 | Fits in total. Peak by week 8: 34 days due vs 32 available. Tight. |
| QA (1 FTE) | 56 | 64 | +8 | Fits without the contractor. Almost no slack; a QA contractor from week 9 (report §9) is the buffer. |
| DevOps (1 FTE from week 1) | 46 | 64 | +18 | Fits. Excludes on-call. |

### 5.2 Load against gates (week by week)

Each row counts the days of stories whose window ends by that week, against the capacity available up to that week. A positive gap means the plan is behind at that gate.

| By week | BE+AI+INT due | BE+AI+INT capacity (2 FTE) | Capacity with +3 from wk3 | FE due | FE capacity (B-04) | UX due | UX capacity | QA due | QA capacity | OPS due | OPS capacity |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 24 | 24 | 36 | 46 | 28 | 10 | 12 | 10 | 12 | 18 | 12 |
| 5 | 94 | 40 | 76 | 78 | 56 | 22 | 20 | 10 | 20 | 22 | 20 |
| 8 | 190 | 64 | 136 | 160 | 104 | 34 | 32 | 20 | 32 | 32 | 32 |
| 10 | 234 | 80 | 176 | 192 | 136 | 38 | 40 | 32 | 40 | 32 | 40 |
| 14 | 256 | 112 | 256 | 256 | 192 | 46 | 56 | 42 | 56 | 40 | 56 |
| 16 | 256 | 128 | 296 | 272 | 216 | 50 | 64 | 56 | 64 | 46 | 64 |

Reading the table: the plan is front-loaded. Backend, AI and integrations have 190 days due by week 8 (gate G2) against 64 available with two engineers. Re-sequence the windows in week 1 planning; do not start stories that end after their phase.

### 5.3 Scenarios

Cut lists (applied in B-E) are below. Every cut is reversible after the pilot.

| Backend cut | Effect (days) |
|---|---|
| BE-010: Polling only for v1; SSE deferred (api-contracts A2) | -4 |
| BE-017: Email only, no digests (4 to 2) | -2 |
| BE-024: Role matrix as static client data (2 to 0) | -2 |
| AI-002: Prompt caching deferred | -2 |
| BE-022: Session list deferred; logout-all stays | -2 |
| **Total backend cut** | **-12** |

| Frontend cut | Effect (days) |
|---|---|
| C-10b: Week view deferred | -4 |
| C-32b: Media search and tags deferred | -4 |
| C-25b: Diff history deferred | -4 |
| C-21: Drag reschedule dropped; keyboard menu only (4 to 2) | -2 |
| C-30: Version restore kept, history list only (4 to 2) | -2 |
| P-13: Version list without diff (4 to 2) | -2 |
| P-20: Channel detail reduced (4 to 2) | -2 |
| P-16: Onboarding step 3 without live progress (4 to 2) | -2 |
| P-34: Settings reduced to DPDP request (4 to 2) | -2 |
| P-36: Usage meter reduced to AI only (4 to 2) | -2 |
| P-18: Channel list reduced (4 to 2) | -2 |
| C-05: Command Centre shell reduced (4 to 2) | -2 |
| C-24: Approval queue without batch view (4 to 2) | -2 |
| **Total frontend cut** | **-32** |

| Scenario | Backend, AI and integrations: need / have / balance | Frontend: need / have / balance |
|---|---|---|
| A. As planned (2 BE/AI/INT; FE with B-04) | 256 / 128 / -128 | 272 / 216 / -56 |
| B. Cut lists only | 244 / 128 / -116 | 240 / 216 / -24 |
| C. Cut lists + 2 BE/AI/INT from week 3 | 244 / 240 / -4 | 240 / 216 / -24 |
| D. Cut lists + 3 BE/AI/INT from week 3 | 244 / 296 / +52 | 240 / 216 / -24 |
| E. Cut lists, +3 BE/AI/INT from week 3, and +1 FE beyond B-04 (recommended) | 244 / 296 / +52 | 240 / 272 / +32 |

### 5.4 Verdict

- **Backend, AI and integrations (BE, AI, INT): not feasible at 2 FTE.** The first-pass need is 256 days (about 4.0 FTE over 16 weeks), roughly double the 128 days available. The estimate error (±30%) does not change this: the low case is 179 days, still above 128. Cut lists remove 12 days and do not close it.
- **Backend needs three more engineers from week 3** (scenario D: 296 available against 244 after cuts, about 18% slack). Two more (scenario C) gives 240 available against 244 needed: a 4-day shortfall, not recommended. This is the binding constraint: the pilot cannot run on Option A or B without it.
- **Frontend: the B-04 decision does not fit.** One engineer from week 3 plus a contractor gives 216 days against 272 needed, a shortfall of 56 days. Cut lists remove 32 days and leave a shortfall of 24. Scenario E (one more engineer from week 3, with the cut lists) fits with about 32 days of slack. Option D in the FE breakdown (one engineer plus contractor) is therefore not enough; the FE breakdown's own pilot-minimum (282 days) is also above B-04.
- **UX, QA and DevOps fit in total** and are not the constraint. UX is 2 days over at week 8 (34 due, 32 available), and QA has 8 days of slack.
- **Recommended staffing for Governed v1 on this sizing:** three backend, AI or integration engineers from week 3 (or the equivalent in contractors), two FE engineers from week 3 plus the week 5-12 contractor, and the cut lists in 5.3. That is about 9.9 FTE-equivalents of delivery work after cuts, against 7 delivery seats (7.5-8 planned including the architect). Without the backend hires, 244 days at 8 productive days per week finish around week 31, so the pilot cannot run in weeks 10-14.
- **Assumption check:** the first-pass sizing is ±30%. Before committing staff, the engineering lead re-sizes the top 30 backend and integration stories in week 1 (G-R1).

Architect and engineering-lead time is excluded from every row. Add it before the GO decision.

