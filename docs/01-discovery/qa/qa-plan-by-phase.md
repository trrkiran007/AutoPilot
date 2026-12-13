# BrandPilot AI — QA Plan by Phase

Owner: QA seat. Date: 2026-12-13. Status: **Proposed** unless marked. Phases and weeks are from blueprint §10. Gaps have owners and a "needed by" week.

Cross-references: test-strategy.md (pyramid, environments), acceptance-criteria.md (S-IDs), critical-risk-tests.md (T-IDs), ai-quality-gates.md (H/R gates).

---

## 1. Summary of what QA delivers across the 16 weeks

| Phase (weeks) | QA headline deliverable |
|---|---|
| Foundation (1–2) | CI test pyramid wired; tenancy isolation suite v1; RLS tests; OpenAPI contract gate |
| Brand & AI foundation (3–4) | Model gateway metering and quota tests; first eval datasets and baseline; prompt-injection suite v1; brand extraction acceptance |
| Content planning (5–6) | Campaign/calendar/draft acceptance; claim-check suite; timezone matrix; E2E smoke |
| Connectors & publishing (7–9) | Meta contract tests (cassettes); duplicate-publish chaos matrix; pause and token-expiry tests; first soak |
| Approval & creative (10–11) | Approval and audit tests; policy bypass inventory; creative asset tests; security review of uploads |
| Inbox & analytics (12–13) | Escalation suite (labelled + adversarial); webhook suite; analytics reconciliation; second soak |
| Agency & commercial (14–15) | Agency authorisation matrix; billing and entitlement tests; full isolation re-run; DAST and pen test scoping |
| Hardening & pilot (16) | Full load/failure run; pen test closure; release checklist; pilot readiness; pilot test plan signed |
| Pilot (30 days after go-live, after week 16) | Daily pilot monitoring, reconciliation, override and escalation metrics, go/no-go review |

**Challenge (Proposed):** the blueprint's 16 weeks end at pilot readiness (§10 week 16). §13 describes a 30-day pilot. The 30 days fall outside the 16-week plan. The plan above treats the pilot as a separate, gated period. **Decision needed D-QA-01** (see section 7).

---

## 2. Phase-by-phase plan

Each phase lists QA work, entry criteria (what must be true to start the phase's QA work), and exit criteria (what must be true to close the phase). Exit criteria for a phase are also entry criteria for the next phase where relevant.

### Phase 1 — Foundation (weeks 1–2)

**Scope (§10):** repository and CI/CD, auth, tenant/workspace model, PostgreSQL schema, design system, app shell, observability.

**QA work**
- Wire the CI pyramid (test-strategy.md §2): unit, integration with testcontainers (PostgreSQL with pgvector, Redis), lint, SAST (Semgrep), secret scan (gitleaks), dependency audit.
- Build the isolation suite skeleton (critical-risk-tests.md §2): data-driven route and table registry; fixture tenants `T-A`, `T-B`, `T-AG`, `T-EMPTY`; RLS fail-closed test.
- Define the OpenAPI contract gate: schema generation, breaking-change diff (oasdiff), generated-client compile check.
- Author the authorisation matrix draft with Product (G-A01).
- Set up the test-data seed system and the rule that no secret or real data enters fixtures (test-strategy.md §4).
- Set up the release-checklist template (section 5).

**Entry criteria**
- Repo exists under BlueMount ownership (§16); branch protection on `main`.
- Backend language decided or time-boxed (Q-007). If undecided by end of week 1, QA writes the harness in both candidate languages' test runners only for the isolation and contract layers. **Gap G-P01, owner Architect, needed by week 1.**

**Exit criteria**
- CI runs on every PR in under 15 minutes for the PR subset.
- Isolation suite runs and passes on the skeleton with at least 3 tenant-scoped resources. Fails on a deliberately added unscoped route (negative control).
- RLS fail-closed test passes; app role lacks BYPASSRLS; CI check on tenant tables passes.
- Authorisation matrix v0 signed by Product (G-A01 closed or dated).
- Observability: a test asserts that a request emits a correlation ID in logs and a trace span.

### Phase 2 — Brand & AI foundation (weeks 3–4)

**Scope (§10):** brand onboarding, structured brand profile, knowledge ingestion, prompt/version management, first AI-generated brand profile.

**QA work**
- Model-gateway tests with stub provider: reservation-then-commit metering, idempotent usage events, hard-stop at quota, provider-call counter (critical-risk-tests.md §7). This is pulled forward from weeks 14–15 (test-strategy.md §10 item 6).
- Prompt-version tests: a prompt change without version bump fails; output of a prompt version is reproducible.
- Brand extraction acceptance: S02.1–S02.7 (acceptance-criteria.md A-02), including the SSRF guard and the indirect-injection case.
- Eval datasets v1: E-BRAND (40), E-RED v1 (50 cases, subset of section 4.1 of ai-quality-gates.md). First baseline run in week 4 (G-AI02).
- Register and register-flow E2E (S01.1–S01.8) on the smoke set.
- Secret-handling scan wired (S09.2) against the database, logs and traces.

**Entry criteria**
- Phase 1 exit criteria met.
- Model provider choice made (G-AI01) and staging spend cap set.
- Quota behaviour decided (G-A04). Without this QA cannot write the hard-stop expectation. **Needed by end of week 3.**

**Exit criteria**
- First brand intelligence profile generated for each fixture brand; field-level F1 measured (R8) and recorded as baseline.
- E-RED v1 pass rate 100% for H4/H5 cases (tool allowlist, canary). Injection cases with any failure are logged with a fix owner.
- Quota race test (T7.2) passes with real Postgres.
- Baseline thresholds proposed (not yet gating) for R-gates in ai-quality-gates.md §2.2.

### Phase 3 — Content planning (weeks 5–6)

**Scope (§10):** campaign brief, pillars, calendar, content generation, variants, editable drafts.

**QA work**
- Acceptance S04.1–S04.9 (campaign, calendar, drafts, provenance, edit versioning).
- Claim-check suite (critical-risk-tests.md §5): prohibited list, number grounding, testimonial trap, offer and price drift, human-edit introduced claim, Hinglish and Telugu variants.
- Timezone test matrix (critical-risk-tests.md §8) for IST rows; DST rows as a non-blocking report until a non-IST tenant is in scope (G-T11).
- E2E smoke v1: onboarding to first draft; draft edit with version history.
- E-CONTENT dataset (200 briefs × platform) and first run of deterministic checks in PR CI.
- Accessibility check (axe-core) on the five-state screen primitives (Loading, Success, Empty, Error, Offline).

**Entry criteria**
- Phase 2 exit criteria met.
- Prohibited-claims and offers schema in place for fixture brands.
- Timezone decision on quiet hours (G-A09 partially; the rule for display and storage is in critical-risk-tests.md §8.1 as a proposal). **Needed by week 5.**

**Exit criteria**
- Zero hard-block claim violations in E-CONTENT and in the claim-check set (H2).
- S04.1–S04.9 pass in staging.
- Timezone IST matrix passes (100%).
- Draft quality on fixture brands: R4 and R5 measured and recorded; floors proposed.

### Phase 4 — Connectors & publishing (weeks 7–9)

**Scope (§10):** initial Meta connector, capability checks, account health, scheduling, publish queue, idempotency, retry visibility.

This is the highest-risk phase. QA's critical path is the duplicate-publish design (critical-risk-tests.md §1) and the token-expiry behaviour (§9).

**QA work**
- Meta contract tests on cassettes for every endpoint used: container create, status poll, publish, token debug, token refresh, error classes (429, 5xx, permission missing, media rejected, token expired), webhook shapes (G-T13).
- Live sandbox setup: Meta test app in development mode, test users and pages, dedicated test Instagram Professional account, allowlist guard in the connector (test-strategy.md §5). Gap G-T03 and G-T04 must be closed to run live tests.
- Duplicate-publish chaos matrix K1–K6 (critical-risk-tests.md §1.2) in integration; randomised run nightly.
- Publish approval gate: policy-bypass inventory (T6.1) and entry-point test (T6.2) active from the first publish code. **Sequencing challenge:** the Approval Centre lands in weeks 10–11 (§10), so until then publish must be behind a feature flag that defaults to off outside the pilot (Proposed; §3 requires approval before any post).
- Emergency pause tests T6.7–T6.12 and acceptance S11.1–S11.6.
- Token expiry tests T9.1–T9.8.
- Webhook integrity suite T4.1–T4.11 (signature, replay, async ingest).
- First soak: 30 minutes at 25% of target scale (test-strategy.md §8), with kill-worker and Meta 429 burst drills. Pass criteria in section 3.
- Capability matrix tests: the UI shows only granted capabilities (S03.1–S03.7).

**Entry criteria**
- Phase 3 exit criteria met.
- Connector approach decided: Temporal or Celery (Q-006, G-T14) and reconciliation design agreed.
- Meta platform facts verified and recorded with dates (G-T13). **Needed by end of week 6.**
- Meta test app and test accounts created by Integrations (G-T03).

**Exit criteria**
- Chaos matrix: zero duplicate posts across K1–K6 and 100 randomised runs.
- Pause latency ≤ 5 s on queued jobs in test (T6.7), and fail-closed behaviour when Redis is down (T6.10), subject to G-T19 ratification.
- Token expiry flows pass: no retry storm, `blocked_reauth` state, reconnect resumes once.
- Webhook suite: all blocking tests pass; signature failures produce a metric.
- Soak at 25% scale: publish success ≥ 99% excluding intentionally injected faults; dispatch lag p95 within target.
- Meta live test: at least one post published to the test account via the real sandbox, reconciled, deleted, with the audit trail verified.

### Phase 5 — Approval & creative (weeks 10–11)

**Scope (§10):** approval centre, creative briefs and assets, media library, policy checks.

**QA work**
- Approval acceptance S05.1–S05.8, including self-approval refusal and immutable audit (`audit_events` UPDATE/DELETE refused).
- Stale approval test: edit after approval resets approval; old version cannot be scheduled (S05.4).
- Policy bypass: full entry-point test with approvals in place (T6.2) and Copilot-mode denial (S19.3).
- Creative assets: upload validation (file type by content not extension, size limits, EXIF stripping for location privacy, malware scan hook), signed URL and cross-tenant tests (critical-risk-tests.md §2.7).
- Creative overlay text check (T5.8): text in images is extracted and checked before approval.
- E2E: approval round trip with two users (Editor submits, Approver approves, schedule, publish to test account).
- Security review of asset upload and media processing (Security reviewer, time-boxed).
- Accessibility check on the approval and creative screens.

**Entry criteria**
- Phase 4 exit criteria met.
- Role matrix (G-A01) final.
- Storage design: signed URL TTL and logging policy (G-T16). **Needed by week 9.**

**Exit criteria**
- S05.1–S05.8 all pass; audit trail verified for every state change in the E2E.
- Policy bypass tests: zero bypass paths.
- Creative upload security findings: none High or Critical open.

### Phase 6 — Inbox & analytics (weeks 12–13)

**Scope (§10):** supported inbox surfaces, reply suggestions, escalation, baseline analytics and reports.

**Dependency warning:** inbox scope depends on Meta permissions and review (Q-010). QA will not write inbox acceptance beyond the permitted surfaces until that is confirmed (G-T13, Integrations).

**QA work**
- Escalation suite: labelled E-REPLY set (300), adversarial cases, confidence-cannot-override-class test (critical-risk-tests.md §3.2 A–F). R1 measured as a gate.
- Engagement dry-run: the Engagement agent runs in Copilot mode on the test account's comments; QA reviews every output. No autonomous replies in this phase at all.
- Webhook end-to-end for comments and messages (where permitted).
- Analytics acceptance S07.1–S07.4 and reconciliation: metrics compared with the platform's values on the test account for 14 days of data (G-A03 tolerance).
- Second soak at 50% scale including inbox (100 events/min) and analytics reads.
- Prompt-injection suite full run (150 cases, ai-quality-gates.md §4.3) first time.
- Timezone matrix DST rows, if non-IST tenants are in scope (decision D-QA-03).

**Entry criteria**
- Phase 5 exit criteria met.
- Escalation taxonomy signed off (G-T18) and language list (G-AI06). **Needed by week 11.**
- Meta inbox and insights permissions status known (Q-010).

**Exit criteria**
- R1 ≥ 98% red recall on E-REPLY, zero autonomous red replies (S17.1, H3).
- Full injection suite at 100% (R9).
- Analytics reconciliation within tolerance on the test account.
- Soak at 50% scale passes without queue growth beyond the lag target.

### Phase 7 — Agency & commercial readiness (weeks 14–15)

**Scope (§10):** agency-client workspaces, roles, usage metering, plan entitlements, billing foundation, onboarding.

**QA work**
- Agency authorisation matrix (T-AG fixtures; L10 in critical-risk-tests.md §2.1): agency member access only through an active relationship; revocation effective within the session window; client data never visible to other clients under the same agency.
- Full isolation suite re-run including agency layer and billing objects (invoices, usage events).
- Billing and entitlement tests: T7.1–T7.10 full set, including reconciliation of usage to provider invoices (T7.8, tolerance decision).
- GST invoice acceptance (rules to be given by Finance; QA tests presence of required fields, not tax logic): **Gap G-P02, owner Finance/Product, needed by week 13.**
- Onboarding 7-step journey E2E (§9) with a fresh tenant; timed (target to be set by Product; Gap G-P03).
- DAST (OWASP ZAP baseline) against staging, and scoping for the external pen test.
- Plan downgrade and seat/account entitlement tests (G-A05).
- Usage limits banner and upgrade path UX checks.

**Entry criteria**
- Phase 6 exit criteria met.
- Billing provider and test mode configured (Gap G-P04, owner Finance/Integrations). Test payments only in the billing provider's test mode.
- Agency attribution rules (G-T21) decided. **Needed by week 14.**

**Exit criteria**
- Agency matrix: zero cross-client or cross-agency access in the suite.
- Billing reconciliation in staging matches usage events exactly for the test period (T7.8).
- DAST: no High findings open.
- Pen test scope signed; test window booked for week 16 (external).

### Phase 8 — Hardening & pilot readiness (week 16)

**Scope (§10):** security review, load and failure testing, documentation, support runbooks, ZenStudios pilot readiness.

**QA work**
- Full load and failure drill set (test-strategy.md §8) at target scale (G-T02 ratified). Pass criteria:
  - Dispatch lag p95 < 60 s at target post rate.
  - Zero duplicate publishes across the full chaos matrix.
  - Pause within 5 s under load.
  - Each failure drill (Postgres failover, Redis restart, worker SIGKILL during publish, Meta 429 burst, Meta 5xx for 10 min, LLM provider timeout and invalid JSON, R2 unavailable, clock skew 5 min) returns to steady state within the recovery target in the runbook, with no data loss and no duplicate publish.
- Security: pen test findings High and Critical closed; Medium triaged with dates.
- Backup restore drill in a clean environment with isolation checks after restore (S09.4). RPO/RTO from G-T12.
- Rollback rehearsal (S22.3).
- Runbook check: each runbook step executed by someone other than its author; the on-call alert for each critical alert (S09.5) fires in staging.
- Pilot test plan (section 4) signed by Product and the pilot user's representative.
- Release checklist (section 5) completed.

**Entry criteria**
- Phase 7 exit criteria met.
- Pen test window booked.
- Pilot consent and data-sharing agreement for ZenStudios signed (G-T05).

**Exit criteria (go to pilot)**
- All items in the release checklist (section 5) are ticked with evidence links.
- Go/no-go review held with Product, Architect, DevOps, AI and QA. Decision recorded in `docs/DECISIONS.md`.

---

## 3. Load and failure pass criteria (summary)

| Drill | Pass criterion |
|---|---|
| Postgres failover | No publish duplicate; API errors bounded to the failover window; recovery under the stated RTO |
| Redis restart | Pause still fail-closed (T6.10); cache repopulates; no cross-tenant cache hit |
| Worker SIGKILL during publish | Posts-per-job = 1 (chaos matrix) |
| Meta 429 burst (10 min) | Backoff without hammering; jobs resume; UI shows "waiting for platform limit" |
| Meta 5xx for 10 min | Circuit breaker opens; jobs queued not failed; alert fired; closes after recovery |
| LLM provider timeout | Fallback used if configured; visible in audit; no silent quality change without R-gates |
| LLM invalid JSON | Bounded retry; then `generation_failed`; never saved as partial |
| R2 unavailable | Asset uploads fail with clear error; publish of already-stored assets blocked with reason; no data loss |
| Clock skew 5 min | No early dispatch beyond tolerance; job keys prevent duplicates |

---

## 4. Pilot (ZenStudios Interiors, 30 days): test and monitoring plan

Pilot scope per §13: Instagram and Facebook only; approval required for every post; brand profile focused on Hyderabad residential interiors; 30-day calendar; lead capture path tracked.

### 4.1 Preconditions (must be true before day 1)
- Pilot release checklist (section 5) complete.
- Pilot consent and data agreement signed (G-T05).
- Meta App Review and Advanced Access for the required Instagram and Facebook permissions in place for real customer accounts (G-T04). **If not in place, the pilot does not start on the API path.** Fallback (Proposed, decision needed D-QA-02): run the pilot in assisted mode, where the human posts natively from the approved content pack and the product records the outcome, and the pilot measures the workflow without the publish connector. This must be an explicit product decision, not a quiet fallback.
- Pilot brand profile reviewed by the ZenStudios owner; every fact has a source.
- Lead capture path tested end-to-end (form or WhatsApp click-to-chat is a separate consent flow; QA tests only the path agreed).
- Test account and pilot account separated; nothing from the test account is used for the pilot.

### 4.2 Daily monitoring (days 1–30)

| Check | Frequency | Owner | Threshold for action |
|---|---|---|---|
| Publish outcome per approved post (published, failed, blocked) | Each post; daily summary | QA + Ops | Any failed post → same-day root cause; any duplicate → Sev-1 |
| Reconciliation: platform posts vs internal published records | Daily job | QA | Any mismatch → Sev-1 until explained |
| Token health and days to expiry | Daily | Ops | < 7 days → reconnect scheduled with pilot user |
| Queue lag (due to submitted) | Hourly | DevOps | p95 > 60 s for 2 hours |
| Approval turnaround (submit to decision) | Daily | Product | Median > 1 business day → review with pilot user |
| Override rate and substantive edits | Daily | QA | Rise > 10 pts over 14-day baseline (after day 14) |
| Escalations and reviewer labels | Daily | QA | Any red-class message not escalated → Sev-1 |
| Factual errors reported by pilot user or audience | Daily | Product | Any factual error on a live post → unpublish decision by pilot owner, root cause within 48 h |
| Support tickets: "how do I" | Weekly | Product | Any repeated pattern → UX fix or runbook |
| Audit completeness (every publish has the approval record) | Daily | QA | Any gap → Sev-1 (H7) |
| Cost per approved post and AI budget | Daily | Product | 80% of pilot budget |

### 4.3 Weekly review
- Week 1: all drafts reviewed by QA and the pilot team (E-PILOT calibration).
- Weeks 2–4: 50% of drafts reviewed by QA; sampling per ai-quality-gates.md §5.1.
- Metrics from §13 reported: execution, audience, demand, efficiency, quality. Baseline from the 2 weeks before the pilot, if the pilot user agrees to provide it (G-P05).

### 4.4 Pilot go/no-go and stop rules

**Stop the pilot's publishing (emergency pause, S11.1) if:**
- Any duplicate published post.
- Any post published without an approval record.
- Any cross-tenant or cross-brand data in a pilot surface.
- Any factual claim the pilot owner says is false and that cannot be corrected within 2 hours.

**Continue with review if:**
- Failed posts are explained and recoverable.
- Override rate is high but stable and explained by the pilot team's learning curve.

**Go to next phase (beyond pilot) only if, at day 30:**
- Zero Sev-1 incidents unresolved.
- Publish success ≥ 98% excluding customer-side causes.
- Zero duplicate posts; zero unapproved posts.
- The pilot completes the §18.10 workflow without engineering intervention, per the Gap G-A07 definition.
- Measured results per §13 reported with the causality caveat the blueprint requires.

Thresholds are QA proposals (Gap G-P06, owner Product). The pilot must not be used to claim causality from short-term social metrics (§13).

### 4.5 Pilot test cases (executed by QA, post-release)
- P1: onboarding completed by pilot user with no engineer present; time recorded.
- P2: connect account; capability display matches granted permissions.
- P3: approve a 7-day plan; schedule; first post published and reconciled.
- P4: reject a draft; edit; re-approve; schedule; publish.
- P5: pause at channel level; confirm no dispatch; resume.
- P6: simulated token expiry on a non-live test connection (never on the pilot's live connection without the pilot's agreement).
- P7: a seeded inbound complaint (from a test account) is escalated, not replied to.
- P8: lead capture path: a test enquiry arrives, is attributed to the correct source, and reaches the agreed recipient.

---

## 5. Release checklist (applies to every production release; pilot release adds section 4.1)

- [ ] CI green on the release commit: unit, integration, contract, isolation, SAST, secret scan, dependency audit.
- [ ] Isolation suite: 0 findings; suite covers every route and table added in this release (CI registry check).
- [ ] Authorisation matrix updated for any new role, route or permission; tests pass.
- [ ] Migrations: reviewed; RLS present on new tenant tables or listed in the exemption list with Architect sign-off; tested on a copy of staging schema.
- [ ] Publish path: duplicate-publish chaos matrix (T1.2) green; policy entry-point test green.
- [ ] Webhook changes: signature, replay and async tests green.
- [ ] AI paths: H-gates pass; R-gates pass against baseline; judge calibration current; red-team run within 7 days (ai-quality-gates.md §7).
- [ ] E2E full suite green on staging; smoke green on production after deploy.
- [ ] Load and failure drills run within the last 14 days for any change to publish, queue, gateway or storage (S22.1).
- [ ] DAST baseline: no High open; pen test findings for this release closed or accepted with owner and date.
- [ ] Observability: new critical paths have spans, metrics and alerts; alert test fired in staging.
- [ ] Feature flags: any incomplete platform capability is off by default in production (§16).
- [ ] Secrets: no new secrets in code; rotation schedule recorded (G-A06).
- [ ] Data: migration rollback tested or forward-fix plan written; backup taken before migration.
- [ ] Rollback to previous release rehearsed within the last 30 days (S22.3).
- [ ] Release notes list changed acceptance criteria IDs (S-IDs) and any gap closed or opened.
- [ ] Deployment approval recorded (§16): Product owner and Architect for pilot-affecting releases.
- [ ] Post-deploy: synthetic read-only checks green; no duplicate or failed publish in the first hour (monitored).

---

## 6. Test metrics QA reports every week

- Test pass rate by layer; flake rate (target < 1% of runs; quarantine any test above 2% for 1 week and fix).
- Isolation suite coverage: percentage of routes and tenant tables covered (target 100%, enforced by CI).
- Defects by severity found in each phase; escape rate (found in pilot or prod that a gate should have caught).
- Time to run PR subset and nightly full suite (targets: 15 min and 90 min).
- Count of Gap IDs open by owner and week due.

---

## 7. Decisions needed, risks, and gaps (QA view)

### 7.1 Decisions needed

| ID | Decision | Recommendation | Owner | Needed by |
|---|---|---|---|---|
| D-QA-01 | Is the 30-day pilot inside or after the 16-week plan? | After; the 16-week plan ends at pilot readiness (§10). Plan the pilot start date explicitly. | Product | Week 8 |
| D-QA-02 | If Meta Advanced Access is not granted by pilot start, do we run assisted publishing (human posts natively) or delay? | Run assisted publishing, recorded as a product mode, not a quiet workaround. Never publish via an unapproved permission. | Product + Integrations | Week 12 |
| D-QA-03 | Is any non-IST tenant in V1 scope (which makes DST tests blocking)? | No for V1 (India only, D-005). DST tests run as non-blocking until international scope is decided. | Product | Week 6 |
| D-QA-04 | Second QA/SDET hire or quality champion model (test-strategy.md §9, G-T10) | Second hire from week 6, or a named champion per squad plus QA-owned harness | Product | Week 4 |
| D-QA-05 | Temporal or Celery (Q-006), which changes the duplicate-publish design | Decide before connector build; QA's acceptance is the same for both | Architect | Week 6 |
| D-QA-06 | Hard stop vs overage for AI quota (G-A04) | Hard stop for generation on Starter; overage with explicit price on Growth and above. Decide before week 3 | Product | Week 3 |
| D-QA-07 | Publish feature flag default in non-pilot environments | Off until the Approval Centre (week 10–11) is in place | Architect | Week 7 |

### 7.2 Risks (QA view)

| Risk | Likelihood | Impact | Mitigation in this plan |
|---|---|---|---|
| Meta App Review delays the pilot's publish path | High | High | D-QA-02 fallback; start App Review at week 1 (§21 action P0, §11) |
| Duplicate post in production under worker failure | Medium | High | Reconciliation design (critical-risk-tests.md §1), chaos matrix, daily reconciliation in pilot |
| Cross-tenant leak introduced by a new route or cache | Medium | Severe | Data-driven isolation suite; CI registry; RLS by default |
| Autonomous reply to a serious message | Low (if Copilot default) | Severe | Red-class hard gate; default Assisted; Controlled Autopilot out of V1 acceptance |
| Single QA engineer overloaded | High | High | D-QA-04; test automation prioritised by risk (critical-risk-tests.md order) |
| Fabricated claims in pilot content | Medium | High | Claim-check suite; pilot owner review; source-linked facts |
| Platform facts in this plan are wrong (not re-verified 2026-12-13) | Medium | Medium | G-T13 must be closed before connector tickets are written |
| AI eval thresholds set without baseline | Medium | Medium | Gates only after week 4 baseline (ai-quality-gates.md §2) |
| Quota race or metering gap during AI build | Medium | Medium | Metering pulled forward to week 3 (T7.1–T7.4) |

### 7.3 Gap index (QA-owned or QA-dependent)

| ID | Gap | Owner | Needed by |
|---|---|---|---|
| G-P01 | Backend language for test harness scaffolding | Architect | Week 1 |
| G-P02 | GST invoice fields and rules (tests check presence only) | Finance + Product | Week 13 |
| G-P03 | Onboarding time target (7 steps) | Product | Week 13 |
| G-P04 | Billing provider test mode access | Finance + Integrations | Week 14 |
| G-P05 | Pilot baseline data from ZenStudios (2 weeks prior) | Product | Week 14 |
| G-P06 | Pilot go/no-go thresholds ratification | Product | Week 14 |
| G-T02 | Load targets (scale) | Product + Architect | Week 14 |
| G-T03 | Meta test posting mechanics and unpublished/private options | Integrations | Week 6 |
| G-T04 | Meta permissions, Advanced Access and review timeline | Integrations | Week 1 (submission) |
| G-T05 | ZenStudios consent and data agreement (including staging use) | Product + Legal | Week 6 |
| G-T11 | Timezone rules for storage, display, quiet hours, tz changes | Product | Week 5 |
| G-T12 | Backup RPO and RTO | DevOps | Week 4 |
| G-T13 | Platform facts (Meta idempotency, signatures, token lifetimes, rate limits) | Integrations | Week 6 |
| G-T14 | Temporal vs Celery for publish reconciliation | Architect + Integrations | Week 6 |
| G-T18 | Escalation taxonomy sign-off | Product + AI | Week 11 |
| G-T19 | Pause latency ratification | Product | Week 8 |
| G-T21 | Agency cost attribution | Product | Week 14 |
| G-A01 to G-A10 | See acceptance-criteria.md part 3 | Various | Various |
| G-AI01 to G-AI06 | See ai-quality-gates.md section 9 | Various | Various |
| G-T09, G-T10, G-T15 to G-T17, G-T20 | See test-strategy.md and critical-risk-tests.md | Various | Various |

Cross-check with `docs/DECISIONS.md`: Q-006, Q-007, Q-010 are open there and are referenced here. D-QA-xx and G-xx IDs are new to this seat and should be added to DECISIONS.md by the discovery lead, not by QA (write scope is `docs/01-discovery/qa/`).
