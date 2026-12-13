# BrandPilot AI: Definition of Ready, Definition of Done and phase gates (Governed v1)

**Owner:** Engineering lead (build pack) · **Date:** 2026-12-13 · **Status:** Proposed. Applies to every story in `BACKLOG.md` and every gate in report §5.
**Legend.** **Decided** = in the report, blueprint or acceptance criteria. **Proposed** = team process, to be ratified in week 1. **Gap** = needs a named owner (ID given).

---

## 1. Definition of Ready (story level)

A story starts only when all of these hold. The engineering lead checks the list at week planning; a story that fails is returned to the backlog, not started.

| # | Check | Status |
|---|---|---|
| R1 | Size is S or M. Any L is split first (FE rule, from week 5). | Decided |
| R2 | Has an ID, owner seat, FR or NFR link, and the acceptance scenario IDs (S-IDs) or a written Given/When/Then. | Decided |
| R3 | Every dependency is either done, stubbed with a fixture, or listed as a Gap with an owner and close date. | Decided |
| R4 | If the story has UI: the five states (Loading, Success, Empty, Error, Offline) are designed, and copy is reviewed by UX. Shared primitives only, no bespoke states (five-state rule). | Decided |
| R5 | If the story touches a tenant-scoped table, route, worker or cache: the isolation-suite entry is named (`critical-risk-tests.md` §2, layers L1 to L10). | Decided |
| R6 | If the story creates a job or a post: the idempotency key, the job state transitions and the reconciliation path are written down (connector §6). | Decided |
| R7 | If the story calls a model: the prompt version, schema, eval gate (R-gates) and cost ledger field are named. | Decided |
| R8 | If the story is a feature flag candidate: the flag name and its default (off) are set. | Proposed |
| R9 | Any Gap it depends on has a close date that is no later than the story's start week. | Decided |
| R10 | For Meta-touching work: runs on the Meta test app or sandbox only. No live customer data. | Decided |

---

## 2. Definition of Done (every story)

A story is done only when every applicable check passes in the main branch and on staging. "Applicable" means the story has the relevant surface (UI, API, job, model or tenant data).

### 2.1 All stories

| # | Check | Status |
|---|---|---|
| D1 | Each named acceptance scenario (S-ID) passes in CI, or on staging for integration work. A scenario that is not automated has a manual test script with a name and a date. | Decided |
| D2 | One peer review approved. Two reviews are needed for shared packages (`packages/ui`), RLS or policy changes, and publish-path changes. | Decided |
| D3 | Unit and integration tests exist for the new logic. A negative case ([NEG]) exists for each security or policy rule in the story. | Decided |
| D4 | Lint, typecheck and build pass. Bundle size is within budget (NFR-PERF-02). | Decided |
| D5 | Logs and traces contain no personal data and no tokens. Correlation ID on every request (FR-122, FR-123). A log-search test covers the new code path. | Decided |
| D6 | Feature flag is set. An incomplete capability is off by default and shows the reason copy, never a fake action. | Proposed |
| D7 | Deployed to staging by the pipeline (no manual step). Shown at the Friday demo against the gate checklist in §4. | Decided |
| D8 | Runbook entry added for any new alert, job or manual step. | Decided |

### 2.2 Backend and API stories

| # | Check | Status |
|---|---|---|
| B1 | OpenAPI updated; typed client regenerated; drift check green (C-03). Every new error code is documented and exercised by a contract test (`api-contracts.md` §8). | Decided |
| B2 | Every tenant-scoped table has `tenant_id NOT NULL`, RLS `ENABLE` and `FORCE`, and a policy. The app role has no BYPASSRLS. The tenant column leads each common index (`data-model.md` §2, §5). | Decided |
| B3 | Every mutation writes an audit event (actor, tenant, entity, correlation ID) through the audit writer. The app role cannot update or delete it (S05.8). | Decided |
| B4 | Every POST that creates a job or post takes an `Idempotency-Key`. Replay returns the original result; the same key with a different body returns 409 (NFR-IDEM-02). | Proposed |
| B5 | Authorisation is checked at the route and again in the service. Denied attempts are audited (S05.7). | Decided |
| B6 | Long-running work returns 202 with a job resource (`/jobs/{id}`). | Decided |

### 2.3 Publishing and integration stories (Meta, workers, webhooks)

| # | Check | Status |
|---|---|---|
| P1 | Policy is re-evaluated at dequeue and immediately before the platform call (POL-003). Pause is re-read at the same point (FR-062). | Decided |
| P2 | The attempt intent is recorded before the platform write (`publish_attempts`, state `sending`). | Decided |
| P3 | Every unknown outcome reconciles before any retry. A test injects a timeout at each of K1 to K6 (`critical-risk-tests.md` §1.2). | Decided |
| P4 | Errors are mapped through the adapter's versioned table into the taxonomy: retryable, rate-limited, terminal, needs re-auth, unknown, permission, policy. | Decided |
| P5 | Webhooks: signature checked on the raw body before parsing; replay window enforced; duplicate event processed once (S20.1 to S20.4). | Decided |
| P6 | Tokens are read only from the vault by reference. A canary token seeded in the test account is absent from DB, logs and traces (S09.2). | Decided |
| P7 | Contract test (recorded cassette) passes for each endpoint the story uses. | Decided |

### 2.4 AI stories

| # | Check | Status |
|---|---|---|
| A1 | The call goes through the gateway. Model, prompt version, tokens and cost in INR are written to the ledger (NFR-AI-02). | Decided |
| A2 | Output is validated against the schema. Invalid output is retried within the bound, then marked `generation_failed` (H1, S04.4). | Decided |
| A3 | Quota is checked before the provider call; reservation is committed or released (FR-104 to FR-107; H6). | Decided |
| A4 | The eval gate runs on the change: H1 to H8 at zero; R1 to R11 with no regression beyond the threshold in `ai-quality-gates.md` §2-3. | Decided |
| A5 | Prompt context is built only from the requesting tenant (NFR-ISO-02, canary strings). | Decided |
| A6 | Untrusted text (pages, PDFs, comments) is delimited and flagged; no tool outside the agent's permitted list is reachable (H4, H8). | Decided |

### 2.5 Frontend stories

| # | Check | Status |
|---|---|---|
| F1 | Five states rendered through shared primitives. Screenshot or Storybook state for each. | Decided |
| F2 | axe clean on each state in CI. Keyboard path to every action; target size at least 24 px (WCAG 2.2 AA). | Decided |
| F3 | Phone layout checked at 375 px for every approval, pause and status screen. | Decided |
| F4 | No direct server-state calls outside the typed client; query keys scoped to the active tenant (P-07). | Decided |
| F5 | Copy is functional: says what the thing is and does. No marketing taglines. Labels for AI modes use the plain names (D-FE-08). | Decided |
| F6 | Date, time and money use en-IN formats, IST and INR (NFR-TIME-01). | Decided |
| F7 | Pass on the lowest-end target device in the phone matrix for approval (R-FE-09). | Proposed |

### 2.6 Design, QA and DevOps stories

| # | Check | Status |
|---|---|---|
| Q1 | Design stories: each screen design covers the five states, the copy, and the phone layout. Signed off by the phase gate, not after build. | Decided |
| Q2 | QA stories: the test is run on staging against the named scenario IDs; results attached to the gate checklist. | Decided |
| O1 | DevOps stories: IaC change reviewed; rollback path written down; alert or runbook added where relevant. | Decided |

---

## 3. Phase gates

Report §5 defines G1, G2, G3 and G5. It does **not** define G4, so this file defines it (week 14, from `roadmap-critique.md` §7.1, G4). A gate passes only when every line is checked. A failed line names an owner and a date, and the gate is re-run; a gate is never waived silently. Gate evidence is attached to the gate ticket.

Capacity check at each gate: compare due-by-week against delivered, using the load table in `BACKLOG.md` §5.2. If delivered is more than one week behind plan, apply the cut lists in order before adding scope (FE §10).

### G1: Foundation (week 3)

| # | Check | Status |
|---|---|---|
| G1.1 | RLS forced on every tenant table; the cross-tenant suite passes on the schema (BE-004, QA-002). | Decided |
| G1.2 | Merge to main deploys to staging with no manual step (OPS-001). | Decided |
| G1.3 | Sign-up, email verification and invitation work end to end on staging (S01.1, S01.2, S01.4, S01.5). | Decided |
| G1.4 | OpenAPI is published from CI and the typed client drift check is green (BE-001, C-03; G-FE-09). | Decided |
| G1.5 | Decisions recorded: backend language and framework (B-12, week 1), session model (G-FE-03), role matrix (G-A01, by week 2). | Decided |
| G1.6 | Staffing decision B-04 and backend staffing (§4 of this file, and `BACKLOG.md` §5) approved by the business. | Gap (business, week 0) |
| G1.7 | Real brand material for the pilot received (B-10). Eval golden set started (AI-011). | Gap (B-10) |

### G2: Approvals, pause and audit (week 8)

| # | Check | Status |
|---|---|---|
| G2.1 | A 30-day ZenStudios plan is drafted and approved in the product (S04.1, S05.1 to S05.3). | Decided |
| G2.2 | An edit after approval resets approval; the old version cannot be scheduled (S05.4). | Decided |
| G2.3 | Pause stops dispatch of 50 queued jobs within 5 s, at tenant, workspace, channel and campaign scope (S11.1 to S11.3, NFR-PAUSE-01). | Decided |
| G2.4 | Pause fails closed when the pause state is unreadable (S11.5). | Proposed |
| G2.5 | The audit trail exports to CSV, and the audit table refuses UPDATE and DELETE from the app role (S05.8; G2 wording in report §5). | Decided |
| G2.6 | Every side effect in the demo has a policy decision row; a publish path without a decision fails (S19.3). | Decided |
| G2.7 | Gateway records cost per call; usage reservation and commit tests pass (S08.4 to S08.6). | Decided |
| G2.8 | Load table in `BACKLOG.md` §5.2 reviewed; any BE, AI or INT stories due by week 8 and not done have a re-plan. | Decided |

### G3: Publish (week 10)

| # | Check | Status |
|---|---|---|
| G3.1 | 200 sandbox publishes with zero duplicates, including forced timeouts at K1 to K6 (S12.1, S06.3, S06.5; NFR-IDEM-01). | Decided |
| G3.2 | Reconciliation verified for K3 to K5; no re-post on reconcile (FR-075). | Decided |
| G3.3 | 429 waits and permanent errors behave as specified (S06.6, S06.7). | Decided |
| G3.4 | Publish kit (Option B) works end to end, including URL and handle validation (FR-083, FR-084). | Decided |
| G3.5 | Contract suite green; webhook signature and replay tests pass (S20.1 to S20.4). | Decided |
| G3.6 | Publish re-evaluates policy at dequeue and before the call (POL-003). | Decided |
| G3.7 | Pilot path recorded: Option A (Meta roles, if G-R3 confirms) or Option B. | Gap (G-R3) |

### G4: Pilot readiness (week 14)

Defined in this file (see the note above). Pilot runs on Option A or B by this gate.

| # | Check | Status |
|---|---|---|
| G4.1 | Restore drill passed; restored data passes isolation and integrity checks (S09.4; QA-010). Timed against the RTO. | Gap (G-T12) |
| G4.2 | Pen-test findings triaged, each with an owner and a date (QA-014). | Decided |
| G4.3 | Runbooks written: publish failure, pause, token expiry, incident response, CERT-In path (OPS-010). | Gap (counsel for CERT-In) |
| G4.4 | Isolation suite runs in CI on every PR, and a new tenant-scoped resource with no entry fails CI (S13.1). | Decided |
| G4.5 | Caps enforced on every AI path: a grep of gateway call sites finds none outside the gateway, and an uncapped path fails CI (report §5 phase 6). | Decided |
| G4.6 | CA has reviewed the GST invoice template (OPS-015, B-08). | Gap (B-08) |
| G4.7 | Pilot UAT signed (QA-013). Pilot support log live (QA-015). | Decided |
| G4.8 | Pilot publishing live on Option A or B; B1 measurement started (report §5). | Decided |

### G5: Release (week 16)

| # | Check | Status |
|---|---|---|
| G5.1 | Penetration test: no open high-severity finding (NFR-SEC-02; report §5 G5). | Decided |
| G5.2 | Load test on a realistic mix passes the targets in `test-strategy.md` §8 (QA-009b; NFR-PERF-01). | Decided |
| G5.3 | Restore drill passed again on the release candidate (S09.4). | Gap (G-T12) |
| G5.4 | Rollback to the previous release rehearsed within the target (S22.3; OPS-011; G-A10). | Gap (G-A10) |
| G5.5 | Accessibility: axe clean in all five states on core screens; manual VoiceOver and TalkBack pass on approval and external approver (NFR-A11Y-01; QA-012). | Decided |
| G5.6 | AI gates: H1 to H8 at zero; R-gates with no regression beyond threshold (NFR-AI-01; QA-011). | Decided |
| G5.7 | Counsel sign-off: privacy notice, DPA, DPDP roles, AI-labelling copy (FR-121; UX-015; NFR-DPDP-01). | Gap (counsel, B-08) |
| G5.8 | Go or no-go signed. Business Go (B-01) recorded. Meta Advanced Access status known, with a date (B5, week 18). | Gap (B-01, G-R2) |

---

## 4. Staffing and capacity conditions for the gates

These are conditions, not story checks. Gates G1 and G2 depend on them.

| Condition | Needed by | Status |
|---|---|---|
| Three backend, AI or integration engineers (or equivalent contractors) from week 3, per `BACKLOG.md` §5.4 scenario D | Week 3 | Gap (business, week 0) |
| Two frontend engineers from week 3 plus the contractor from week 5 to 12 (scenario E) | Week 3 | Gap (business, week 0) |
| DevOps at 1 FTE from week 1 (B-05) | Week 1 | Decided (report §11) |
| QA contractor from week 9 (optional: QA fits at 56 of 64 days, but has 8 days of slack) | Week 9 | Proposed |
| Engineering lead re-sizes the top 30 backend and integration stories | Week 1 | Gap (G-R1) |

---

## 5. Change control for these definitions

- Changes to a DoD or gate line need the engineering lead and the product owner. Record them in `docs/DECISIONS.md` with a date.
- A gate line can be waived only by the business owner in writing, with the risk note attached. The gate ticket records the waiver.
- Stop conditions in report §5 and PRD §7.3 (cross-tenant data, duplicate or wrong-account post, Meta rejects the use case, two periods of margin below 35%) apply at every gate and override any checklist.
