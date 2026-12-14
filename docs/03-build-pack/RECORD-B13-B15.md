# Record for B-13, B-14, B-15 and the agent model assignments (story BP-B13-15)

- **Decisions:** D-014 (B-13), D-015 (B-14), D-016 (B-15) and D-017 (agent models) in `docs/DECISIONS.md`, decided by
  the **product owner** on 2026-12-13. The architect (`bp-architect`) recorded them and edited the build pack; it did
  not make them.
- **What the owner accepted:** the three Proposed items of P-009 (zod, Vitest everywhere, ADR-0002 job identity and
  claiming). P-009 is kept and marked accepted and superseded.
- **Where the owner went further than P-009:** zod covers API boundaries, configuration, model outputs, webhooks and
  inter-service messages (P-009 named only model output). B-15 adds **tenant-ownership verification** and the
  **account-state re-check** to the claim rule.
- **Not approved by these decisions:** application scaffolding. `apps/` stays blocked on B-01, B-04 and D-01.
- **Base:** this branch was cut from `bp/B-12-typescript-reconciliation` (PR #1, commit `1379e4d`). PR #1 merged into
  `main` (`b8c8b26`) while this story was in progress, with an identical tree, so this PR targets `main`. The files
  below are exactly `git diff --stat bp/B-12-typescript-reconciliation...HEAD`, which equals the diff against `main`.

## 1. Files changed

| File | What changed | Why |
|---|---|---|
| `.claude/agents/bp-architect.md` | `model: opus` added; `description` value double-quoted (round 1). | D-017; R2. |
| `.claude/agents/bp-security.md` | `model: opus` added; `description` value double-quoted (round 1). | D-017; R2. |
| `.claude/agents/bp-reviewer.md` | `model: opus` added; `description` value double-quoted (round 1). | D-017; R2. |
| `.claude/agents/bp-backend.md` | `model: sonnet` added; `description` value double-quoted (round 1); its unquoted value contained `": "` and did not parse as YAML on `main`. | D-017 (implementation agent); R2. |
| `.claude/agents/bp-ai-engineer.md` | `model: sonnet` added; `description` value double-quoted (round 1). | D-017 (implementation agent); R2. |
| `.claude/agents/bp-integrations.md` | `model: sonnet` added; `description` value double-quoted (round 1). | D-017 (implementation agent); R2. |
| `.claude/agents/bp-frontend-content.md` | `model: sonnet` added; `description` value double-quoted (round 1); its unquoted value contained `": "` and did not parse as YAML on `main`. | D-017 (implementation agent); R2. |
| `.claude/agents/bp-frontend-platform.md` | `model: sonnet` added; `description` value double-quoted (round 1); its unquoted value contained `": "` and did not parse as YAML on `main`. | D-017 (implementation agent); R2. |
| `.claude/agents/bp-qa.md` | `model: sonnet` added; `description` value double-quoted (round 1). | D-017; R2. |
| `.claude/agents/bp-devops.md` | `model: sonnet` added; `description` value double-quoted (round 1). | D-017; R2. |
| `.claude/agents/bp-ux.md` | `model: sonnet` added; `description` value double-quoted (round 1). | D-017; R2. |
| `CLAUDE.md` | §2: P-009 "Proposed" sentence replaced by B-13, B-14, B-15 as Decided (D-014 to D-016), with a line that they do not approve scaffolding; D-013 test line notes the narrowing to Vitest; new **Models (D-017)** rule (assignments, Haiku only for explicitly delegated low-risk mechanical tasks and never for architecture, security, review, contracts, tenancy, publishing, policy or prompts, the agent `model` field is authoritative). The scaffolding block is unchanged. | Agents read `CLAUDE.md` first; it must state what is decided. |
| `docs/DECISIONS.md` | Decided rows D-014 (B-13), D-015 (B-14), D-016 (B-15), each with the owner's wording verbatim, and D-017 (models). D-013 stack test row notes the narrowing. P-009 marked accepted and superseded, not deleted. Scaffolding note restates that B-01, B-04 and D-01 still block and that these decisions are not scaffolding approval. New section "Gaps raised by D-016" with G-B15-1 to G-B15-3. Round 1: D-017 quotes the owner verbatim with the expansion outside the quote; G-B15-4 to G-B15-8 added; "G-B15-1 Proposed resolution" (the security reviewer's recommended design) added; the gaps point at BP-SCHEMA-B15. Round 2: G-B15-9 to G-B15-12; the round-1 "no new column" note corrected; the reconciler gets a fixed `claim_reconcile_job`. Round 3: G-B15-10 interim replaced, G-B15-11 ceiling rule, G-B15-12 narrowed to `:resolve-unknown`, G-B15-13 and G-B15-14 added. | Record the owner's decisions and the gaps they expose. R4, S1, S4, S7, G-B15-1. |
| `docs/03-build-pack/adr/0001-backend-language-and-framework.md` | Decision notes B-13 and B-14. Test runner section is Decided (B-14) instead of Proposed (P-009); the Jest fallback now needs an owner decision. Consequences: job claiming Decided by B-15; zod Decided by B-13 across all boundaries. Revisit trigger and links updated. | The ADR called these Proposed. |
| `docs/03-build-pack/adr/0002-workflow-orchestration.md` | "Job identity and claiming" marked Decided (B-15) instead of Proposed. Adds that tenant and workspace are never taken from the payload, a bullet on tenant-ownership verification and the account-state re-check (principle only), and both checks in the list of steps an implementation must not skip, pointing at `connector-interface.md` §5.5. Notes Gap G-B15-1. Consequences and links updated. The executor choice stays Proposed. Round 1: the claim respects `scheduled_for` and uses a nonce; a tenant mismatch quarantines; clean-reconcile retry rule; lease sizing and renewal; generic `jobs` kinds that call out run the full pre-call checks. Round 2: lease anchored to the attempt's call deadline; late `Published` always recorded; `jobs` has no lease yet (G-B15-9). Round 3: no automatic re-send in v1. | B-15 is broader than P-009. The procedure itself stays in the contract and is not restated. R1, S1, S2, S4, S5. |
| `docs/03-build-pack/adr/0003-multi-tenancy-and-isolation.md` | Item 6 said jobs carry `tenant_id` and `workspace_id` in the payload. Now: jobs carry only the ID (B-15); the worker resolves the tenant through a `SECURITY DEFINER` claim function, sets context, and verifies ownership before acting. Link to D-016 added. Round 1: a failed ownership check quarantines the job (not `held`); points at the Proposed G-B15-1 design. | It contradicted B-15. S1, G-B15-1. |
| `docs/03-build-pack/adr/0004-model-gateway-and-provider-strategy.md` | Structured output: zod is Decided (B-13) instead of Proposed (P-009). Link added. | The ADR called it Proposed. |
| `docs/03-build-pack/adr/0006-publish-idempotency-and-reconciliation.md` | Procedure step 1 notes that B-15 makes the claim by ID and adds tenant-ownership, idempotency and account-state checks, normative in `connector-interface.md` §5.5. Round 1: step 1 notes `scheduled_for`, the lease rule and quarantine; the "confirmed not found" retry rule is mapped to the clean reconcile. Round 2: a successful "not found" wins over the window; the marker is dated by search start; lease set to call deadline plus margin. Round 3: a "not found" never re-sends on its own in v1; the marker is target behaviour. | Its claim step predates B-15. R1, S1, S2. |
| `docs/03-build-pack/adr/0007-policy-autonomy-engine.md` | Round 1: line 77, pause takes effect within 5 seconds, not 60. | S3; `CLAUDE.md` §4.8, A-11. |
| `docs/03-build-pack/adr/0017-modular-monolith-and-api-contract.md` | API contract: runtime validation at the API boundary (and configuration, webhooks, inter-service messages) uses zod (B-13); OpenAPI stays the contract. Link added. | B-13 names API boundaries. |
| `docs/03-build-pack/adr/README.md` | ADR-0002 index row: job identity and claiming Decided (B-15). | Index matches the ADR. |
| `docs/03-build-pack/PRD.md` | Round 2: NFR-PAUSE-01 (line 214) and conflict 6 (line 341) marked resolved to 5 s, noting `openapi.yaml` is Gap G-B15-8. | Reviewer round 2: they still said "conflict open". |
| `docs/03-build-pack/contracts/connector-interface.md` | §5.2: new rules for the account-state re-check and tenant ownership, pointing at §5.5. §5.3: `queued` → `sending` guard now lists the §5.5 checks; new guard rows for `queued` → `paused`, `held`, `needs_reauth`, `assisted_pending`, `rate_limited`, with the schema columns that trigger them. New **§5.5 Dispatch procedure** (normative): ID-only payload, atomic by-ID claim, tenant set and ownership confirmed, idempotency verified under the lease, reconcile before retry, policy/pause/account-state re-check, intent written with the re-check in one transaction, outcome. §9: G-B15-1 to G-B15-3. Round 1: clean-reconcile retry rule (§5.1–§5.3, §5.5), quarantine for a tenant mismatch, new §5.6 lease and call duration with `maxCallSeconds` added to the §3 interface, 5 s pause in §5.4, `scheduled_for` in the claim and step 7, new §5.7 for the generic `jobs` table, null-expiry and logging rules, §9 G7 and G-B15-4 to G-B15-8. Round 2: §5.1 call deadline and judge time, marker dated by search start with an interim trust rule; §5.2/§5.3/diagram window and `NotFound` guards made mutually exclusive; late-`Published` edges; `:retry`/`:resolve-unknown` refuse `failed_terminal`; step 3 invisible-row rule; step 7 deadline handshake and budget; §5.6 rewritten with the bound; §5.7 lists all 13 kinds and the no-lease interim; §9 G-B15-9 to G-B15-12. Round 3: interim marker trust rule deleted; v1 has no automatic re-send after an attempt (human resolution only, recorded in `audit_events`); `unknown_needs_review` → `cancelled`; new §5.8 holds the marker as target behaviour; ceiling only increases; `jobs` completion write fenced; G7 note; §9 G-B15-13, G-B15-14. | B-15 elements missing from §5: tenant ownership, idempotency verification under the lease, and the account/connection state re-check (connection and account active, token reference usable, capability `available`) had edges in the diagram but no guards or order. R1, R3, S1–S6. |
| `docs/03-build-pack/contracts/events.md` | Round 1: `pause.created` row, 5 s dispatch stop instead of the 60 s propagation SLO. | S3. |
| `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` | §2: one line on the model policy (D-017). | Where agents are introduced. |
| `docs/04-delivery/SPRINT-PLAYBOOK.md` | §2 Dispatch: one line that agents run on their definition's `model` and Haiku only as `CLAUDE.md` allows. | Where agents are dispatched. |
| `docs/04-delivery/STATUS.md` | Blocker table: B-13/B-14/B-15 and the model assignments shown as decided, noting they do not unblock scaffolding. Round 1: "Follow-up stories" table with BP-SCHEMA-B15. Round 2: BP-SCHEMA-B15 lists G-B15-9 to G-B15-12. Round 3: BP-SCHEMA-B15 lists G-B15-13 and G-B15-14. | Decisions are listed there. The schema Gaps need a story. |
| `docs/03-build-pack/RECORD-B13-B15.md` | This record; §4, §5 and §6 map review rounds 1, 2 and 3. | Story deliverable. |

`docs/03-build-pack/contracts/openapi.yaml` and `docs/03-build-pack/contracts/schema.sql` are **byte-identical** to
`main` (and to `bp/B-12-typescript-reconciliation`), checked again after review round 1. Every column, state and function named in §5.5 was checked against `schema.sql`; the one state that is not there, `quarantined`, is Gap G-B15-4.

## 2. Gaps raised

These need a schema change, which this story does not make. Each is in `docs/DECISIONS.md` and in
`connector-interface.md` §9. §5.5 says what the worker does until each closes (fail closed).

| ID | Gap | Interim behaviour |
|---|---|---|
| G-B15-1 | No by-ID claim function. Under forced RLS and `NOBYPASSRLS` on `brandpilot_worker`, a worker cannot read a job from an ID-only payload. Only `lease_due_publish_jobs` (batch) exists; none for `jobs` or `approval_requests`. ADR-0002 also names `workflow_runs`, which `schema.sql` does not define. | Publish workers call `lease_due_publish_jobs` and treat the BullMQ message as a wake-up. No worker reads without RLS. |
| G-B15-2 | `escalation_events.reason_code` has no value for a tenant-ownership mismatch. | Job moves to `failed_terminal` with `last_error.code = 'tenant_mismatch'` (never `held`), escalation `dead_letter` with the audit row carrying the reason, no adapter call, on-call paged (`CLAUDE.md` §7). See `connector-interface.md` §5.3. |
| G-B15-3 | `publish_jobs.format` allows `video`, but §6 has no `publish.video` capability key. | A `video` job fails the capability check and goes to `assisted_pending`. |
| G-B15-4 | No `quarantined` state in `schema.sql` or `openapi.yaml` (round 1, S1). | Tenant mismatch → `failed_terminal`, `last_error.code = 'tenant_mismatch'`, audit row, escalation, on-call page; no release. |
| G-B15-5 | `lease_due_publish_jobs` ignores `scheduled_for` (round 1, R3/S4). | The worker checks `scheduled_for` after step 3 and releases the lease. |
| G-B15-6 | Definer functions' `search_path` does not end with `pg_temp` (round 1, S7). | No worker code exists yet; fixed in BP-SCHEMA-B15. |
| G-B15-7 | Lookup role has `UPDATE` on all of `publish_jobs`; app and worker can create temp tables (round 1, S7). | As G-B15-6. |
| G-B15-8 | `openapi.yaml` line 1447 says the pause target is under 60 seconds (round 1, S3). | The 5 s rule governs; the OpenAPI text is descriptive only. |
| G-B15-9 | `jobs` has no lease columns, so `claim_job` and a `jobs` lease are impossible (round 2, N1). | Claim by conditional `queued` → `running`; a `running` job is never re-run automatically; no `jobs` worker before BP-SCHEMA-B15. |
| G-B15-10 | `reconciliation_events` and `publish_attempts` are mutable by app and worker (round 2, M1). | No marker is trusted: no automatic re-send after an attempt; a `NotFound` goes to `unknown_needs_review` and a person resolves it (round 3). |
| G-B15-11 | No per-attempt `call_deadline_at` (round 2, M3). | Deadlines use `MAX_CALL_SECONDS_CEILING` (900 s Proposed). |
| G-B15-12 | No database guard on leaving `failed_terminal` or `quarantined`; `openapi.yaml` `:resolve-unknown` documents no `409` for them (`:retry` already has `409 conflict`) (round 2, L1). With G-B15-14: no trigger audits or blocks a change to a `tenant_mismatch` job. | API returns `409 conflict`; app-level alert plus a periodic audit query (`DECISIONS.md` G-B15-12, G-B15-14). **Database half closed by BP-SCHEMA-B15** (transition trigger, `BP005` lock, watch trigger); the `409` text is P-010 item 3. |
| G-B15-13 | `openapi.yaml` `:cancel` refuses `unknown_needs_review`; `:retry` says not found "returns to `queued`" (round 3). | Only a platform operator cancels from `unknown_needs_review`, through the runbook. |
| G-B15-14 | No trigger for the `tenant_mismatch` alert (round 3, L-b). | App-level alert plus a periodic audit query against `audit_events`. |

All fourteen are closed by one follow-up story, **BP-SCHEMA-B15** (`docs/04-delivery/STATUS.md`), which merges before any
worker story. The R1 marker itself needs no new column, but making it trustworthy does (G-B15-10, G-B15-11), and
`jobs` needs lease columns (G-B15-9).

## 3. Not changed

- `docs/01-discovery/` and `docs/02-report/`: historical.
- `docs/03-build-pack/RECONCILIATION-B12.md`: the B-12 record; it correctly describes P-009 as Proposed at that time.

## 4. Review round 1

PR #2 had two "request changes" reviews: `bp-reviewer` (R1–R4) and `bp-security` (S1–S7 and a recommended design for
G-B15-1). All were addressed in one new commit on this branch. `schema.sql` and `openapi.yaml` were not edited; every
finding that needs them is a Gap closed by BP-SCHEMA-B15. The file list in §1 is unchanged by this round: with the follow-up
pause commit it gains ADR-0007 and `events.md`, and equals `git diff --stat origin/main...HEAD` (27 files).

| Finding | Resolution | Where |
|---|---|---|
| R1 (retry path dead: `queued` → `sending` required `attempt_count = 0`) | **Fixed.** A *clean reconcile* (a `reconciliation_events` row `missing_on_platform` for the latest attempt, fresh, and taken after that attempt's call could have finished) allows exactly one more send from `queued`, through the same step 6 and 7 re-checks as a first send. The send writes a new attempt, which consumes the marker. `:resolve-unknown` `not_published` writes the same marker. No new column, and no `reconciling` → `sending` edge, so the reconciler never sends. | `connector-interface.md` §5.1, §5.2, diagram, §5.3, §5.5 steps 4, 5, 7; ADR-0002; ADR-0006 (superseded in round 3, §6) |
| R2 (three agent files' frontmatter not valid YAML) | **Fixed.** `description` double-quoted in all 11 `.claude/agents/bp-*.md`. All 11 frontmatter blocks parse with `js-yaml` (3 failed on `main`); each parsed description equals the original text; `model` is `opus` for bp-architect, bp-security, bp-reviewer and `sonnet` for the other 8. | `.claude/agents/` |
| R3 (`scheduled_for` never checked) | **Fixed** in the docs (claim condition in step 2, step 7 guard, §5.3 guard). **Gap G-B15-5** for `lease_due_publish_jobs`, with an interim worker check. | §5.2, §5.3, §5.5 steps 2, 7 |
| R4 (D-017 quote not verbatim) | **Fixed.** Quoted exactly; the expansion of "implementation agents" is outside the quote. | `docs/DECISIONS.md` D-017 |
| S1 (tenant mismatch parked in re-queueable `held`) | **Fixed, with Gap.** New `quarantined` state: no adapter call or vault read, no retry, operator-only release, audit row, escalation `tenant_mismatch`, on-call page, no other tenant's IDs written. No existing state has operator-only exits (`unknown_needs_review` is left by a tenant user; `failed_terminal` has no exit), so `quarantined` is **Gap G-B15-4**; the interim is `failed_terminal` with `last_error.code = 'tenant_mismatch'`. The caveat that the check mostly catches workspace or RLS bugs is stated. | §5.2, diagram, §5.3, §5.5 step 3; ADR-0002; ADR-0003; ADR-0006 |
| S2 (no lease-length rule) | **Fixed.** New §5.6: adapter `maxCallSeconds` hard timeout (added to the §3 interface), `lease_seconds >= maxCallSeconds + margin`, lease extended in the step 7 transaction, heartbeat renewal during the send, abort before any platform sub-call if the lease cannot be confirmed, the reconciler waits for `started_at + maxCallSeconds + propagation delay`, and `lease_owner` is a per-claim nonce. It explains why this prevents a lease-expiry double post. | §3, §5.5 steps 2, 7, §5.6; ADR-0002; ADR-0006 |
| S3 (pause SLO 60 s) | **Fixed, with Gap.** §5.4 requires at most 5 s from the pause commit to the last new `sending` transition, with a test. Follow-up commit in this round: ADR-0007 line 77 and `events.md` line 80 (`pause.created`) changed from 60 s to 5 s. `openapi.yaml` line 1447 still says 60 s and is **Gap G-B15-8**. Not changed: `docs/01-discovery/ai/policy-engine.md` lines 97 and 167 (historical discovery), and `PRD.md` lines 214 and 341, which already require 5 s and only cite the 60 s proposal as the conflict. | §5.4; ADR-0007; `events.md` |
| S4 (`scheduled_for`) | As R3. | |
| S5 (generic `jobs` follow steps 1–3 only) | **Fixed.** New §5.7: steps 1–4 for every kind, and the full pre-call checks for every kind that calls an external service (`capability_probe`, `connection_disconnect`, `webhook_resubscribe`, `knowledge_ingest`, and `asset_scan` when the scanner is external), in a table per kind. | §5.7; ADR-0002 |
| S6 (null expiry, logging) | **Fixed.** A null expiry means unknown: validate with the platform (`discoverCapabilities`) or fail closed to `needs_reauth`. Never log tokens, vault paths, `vault_path` values or token-bearing URLs. Rejected payloads log keys and size only. | §5.3, §5.5 steps 1, 6 |
| S7 (definer `search_path`, lookup grants) | **Gaps G-B15-6 and G-B15-7.** | `docs/DECISIONS.md`; §9 |
| G-B15-1 (claim design) | **Recorded as Proposed** in `docs/DECISIONS.md` "G-B15-1 Proposed resolution": one narrow definer claim function per table, EXECUTE for the worker only, pinned `search_path`, a single conditional `UPDATE`, returning only `(job_id, tenant_id, workspace_id)` or zero rows that look the same for forged IDs; `job_index` and a BYPASSRLS role rejected. Built in BP-SCHEMA-B15. | `docs/DECISIONS.md`; ADR-0003 |

## 5. Review round 2

Both reviewers requested changes on `0ce6872`. All findings are addressed in one new commit. `schema.sql` and
`openapi.yaml` are still byte-identical to `main`; anything that needs them is a new Gap (G-B15-9 to G-B15-12), added to
BP-SCHEMA-B15 in `docs/04-delivery/STATUS.md` and to `docs/DECISIONS.md`. With `PRD.md` added, the §1 table equals
`git diff --stat origin/main...HEAD` (28 files).

| Finding | Resolution | Where |
|---|---|---|
| N1 (reviewer, must fix): §5.7 and `claim_job` need lease columns `jobs` lacks | **Gap G-B15-9.** §5.7 says no `jobs` worker can rely on a lease; interim: claim by conditional `queued` → `running`, a `running` job is never re-run automatically, and no `jobs` worker merges before BP-SCHEMA-B15. `claim_job` marked as needing the columns. | §5.7, §9; ADR-0002; `DECISIONS.md` |
| Reviewer 2: window and `NotFound` guards can both match | **Fixed.** A successful search (started at or after the judge time) wins over the window; `unknown_needs_review` requires that no such search completed, or an untrusted marker. Stated in §5.2, the diagram and §5.3, and ADR-0006. | §5.2, diagram, §5.3; ADR-0006 (superseded in round 3, §6) |
| Reviewer 3: RECORD line 59 said `held`; lines 32 and 41 stopped at G-B15-7 | **Fixed.** | §1, §2 of this record |
| Reviewer nit: PRD "conflict open" | **Fixed.** `PRD.md` lines 214 and 341 marked resolved to 5 s, noting `openapi.yaml` is G-B15-8. | `PRD.md` |
| M1 (security): marker dated by row write, and mutable | **Fixed + Gap G-B15-10.** `checked_at` is now the search **start** (`clock_timestamp()` read before `find_post`, written explicitly) and must satisfy `J <= checked_at <= now()`. Insert-only `reconciliation_events`, restricted writers of `missing_on_platform` and an immutable `started_at` are G-B15-10. Interim fail-safe trust rule: an untrusted marker sends the job to `unknown_needs_review`. | §5.1, §5.3; `DECISIONS.md` |
| M2 (security): `started_at` precedes commit | **Fixed.** The call deadline `D = started_at + maxCallSeconds` is anchored on the earlier value, so it can only shorten the call's window. Step 7 returns the time left to `D`, the worker starts its local timer before the statement (local deadline ≤ `D`), sets `lease_until = D + margin`, and has a 2 s budget. Stated bound: all of attempt *n*'s platform activity lies in `[started_at_n, D_n]`, and attempt *n + 1* cannot start before `D_n + propagation delay`. | §5.1, §5.5 step 7, §5.6 |
| M3 (security): `maxCallSeconds` not per attempt | **Gap G-B15-11** (`publish_attempts.call_deadline_at`). Interim: every deadline uses the fixed `MAX_CALL_SECONDS_CEILING` (900 s Proposed); an adapter above it refuses to start. The "no new column needed" note in `DECISIONS.md` and `STATUS.md` is corrected. | §5.1, §5.6; `DECISIONS.md`; `STATUS.md` |
| L1 (security): interim `failed_terminal` unguarded | **Gap G-B15-12** (transition trigger; `409` documented on `:retry` and `:resolve-unknown`). Interim: the API returns `409 conflict` for `failed_terminal` and `quarantined`, and an alert fires on any state change of a `tenant_mismatch` job. | §5.3; `DECISIONS.md` |
| L2 (security): invisible job row can't be quarantined | **Fixed.** Step 3: no update, no tenant row written, a security event and metric carrying only the job ID, an on-call page deduplicated on the job ID; an operator moves the job. | §5.5 step 3 |
| L3 (security): late `Published` | **Fixed.** New §5.3 row and diagram edges: a late `Published` is recorded by attempt ID from `reconciling`, `unknown_needs_review` or `failed_terminal`; a quarantined job records the post but keeps its state; a conflicting second post row is a stop condition. Step 8 and §5.2 say so. | §5.2, diagram, §5.3, §5.5 step 8; ADR-0002; ADR-0006 |
| L4 (security): §5.7 missing kinds | **Fixed.** §5.7 now has one row for each of the 13 `jobs.kind` values, marking which call out (`capability_probe`, `connection_disconnect`, `webhook_resubscribe`, `knowledge_ingest`, `asset_scan` if external) and the checks for each. `data_request_erasure` never calls a platform itself; it enqueues `connection_disconnect`. | §5.7 |
| L5 (security): caller-chosen reconciler state set | **Fixed.** The Proposed design now has a fixed `claim_reconcile_job` (only `reconciling`, and `sending` with an expired lease); state sets are never a caller parameter. | `DECISIONS.md` G-B15-1 Proposed resolution |

## 6. Review round 3

Both reviewers requested changes on `3617d29`. Both must-fixes were in the round-2 interim marker trust rule. The
delivery lead chose the fail-safe option: **the interim trust rule is deleted**. All findings are addressed in one new
commit. `schema.sql` and `openapi.yaml` are still byte-identical to `main`. The new Gaps are G-B15-13 and G-B15-14. The
§1 file table is unchanged by this round and equals `git diff --stat origin/main...HEAD` (28 files).

| Finding | Resolution | Where |
|---|---|---|
| Security R3-M1 (must fix): the trust rule accepts a marker changed by `UPDATE`/`DELETE` | **Fixed by removal.** v1 has no automatic re-send after an attempt. A `NotFound` from a search started at or after `J` goes to `unknown_needs_review` whatever `attempt_count`. A person resolves: (a) `published` with the post reference; (b) `not_published`, which authorises exactly one re-send through the full §5.5 checks (lease, policy, pause, account, schedule, `attempt_count` + 1, intent row), recorded in append-only, hash-chained `audit_events` and consumed by the new attempt; (c) cancel. A first attempt sends normally. A search started before `J` writes no row. The clean-reconcile marker is kept as **target behaviour, not active in v1** (new §5.8). G-B15-10 is its precondition, not its activation, which is a separate owner decision (v1 has no automatic re-send). | §5.1, §5.2, diagram, §5.3, §5.5 steps 4, 5, 7, §5.6 item 3, §5.8; ADR-0002; ADR-0006; `DECISIONS.md` G-B15-10 |
| Reviewer must-fix: the trust rule rejects the human `not_published` marker (a `needs_human` row exists), so the job is stranded | **Fixed by removal** (as above). The human resolution no longer depends on `reconciliation_events`; it is the `audit_events` authorisation. | §5.1, §5.3 |
| Lead: `unknown_needs_review` needs a cancel exit | **Fixed + Gap G-B15-13.** Edge `unknown_needs_review` → `cancelled` (operator or tenant admin) added to the diagram, §5.3 and §5.2. `schema.sql` already allows both states and has no transition table; `openapi.yaml` `:cancel` refuses the state, so G-B15-13 covers the API (and `:retry`'s "returns to `queued`" text). Interim: only a platform operator cancels it, through the runbook. | diagram, §5.2, §5.3; `DECISIONS.md`; `STATUS.md` |
| L-b: the `tenant_mismatch` alert is unenforceable without a trigger | **Gap G-B15-14.** Interim: an app-level alert in the code path, plus a periodic audit query comparing append-only `audit_events` (`reason: tenant_mismatch`) with each job's current `state` and `last_error`. | §5.3; `DECISIONS.md` |
| L-c: the ceiling may only increase | **Fixed.** 900 s is a floor; a configured value below it is ignored; G-B15-11's migration backfills `call_deadline_at`. | §5.1; `DECISIONS.md` G-B15-11 |
| N1 (security note): a swept `running` job can still finish | **Fixed.** The completion write is conditional on `state = 'running' AND version = <claimed version>`; zero rows discards the result. A sweep ceiling for each kind is defined. | §5.7 |
| Nit (a): untrusted-marker exclusions | **Resolved by removal.** v1 has a single `reconciling` → `unknown_needs_review` row for every non-`Found` outcome after `J`; §5.8 keeps the target rows mutually exclusive. | §5.3, §5.8 |
| Nit (b): window vs 900 s ceiling | **Fixed.** Added to G7: tune the window with the ceiling; it must never be shorter than `J - started_at`. | §5.2, §9 G7 |
| Nit (c): `:retry` already documents `409` | **Fixed.** G-B15-12 now names only `:resolve-unknown`. | §9; `DECISIONS.md` |
| Nit (d): RECORD line 47 named only round 1 | **Fixed.** | §1 of this record |

