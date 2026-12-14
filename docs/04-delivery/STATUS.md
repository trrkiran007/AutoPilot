# Delivery status

The delivery lead (the main Claude Code session) keeps this file current. It shows one sprint at
a time and records every story's state.

**States:** Ready → TestsFirst → Building → AgentReview → HumanReview → Done, or Blocked
(see `SPRINT-PLAYBOOK.md` §2).

## Current state: Sprint 0 authorised (on merge of the gates PR)

The owner gave the business Go on 2026-12-14: Governed v1 (B-01 → D-018), delivery option D (B-04 → D-019) and the
human tech lead at 0.5 FTE, 20 hours a week (D-01 → D-020). Human review at 0.5 FTE is about 3–5 PRs a day and sets
the schedule; week numbers are re-forecast at G-CAL. B-02 still blocks the Meta business verification filing, not
scaffolding.

| Blocker | Decision | Owner |
|---|---|---|
| ~~Go on Governed v1 and delivery option D~~ **Decided** 2026-12-14 | B-01, B-04 → D-018, D-019 | — |
| ~~Human tech lead named, with time committed~~ **Decided:** founder and product owner, 0.5 FTE | D-01 → D-020 | — |
| Product name, before Meta verification is filed | B-02 | Product owner + counsel |
| ~~Private GitHub repo~~ **Done:** `trrkiran007/AutoPilot` (private) | D-03 → D-012 | — |
| ~~Backend language~~ **Decided:** TypeScript / NestJS | B-12 → D-013 | — |
| ~~Runtime validation, test runner, job payloads~~ **Decided:** zod, Vitest, ID-only job payloads (does not unblock scaffolding) | B-13, B-14, B-15 → D-014, D-015, D-016 | — |
| ~~Agent model assignments~~ **Decided:** Opus for architect, security, reviewer; Sonnet for the rest | D-017 | — |

## Follow-up stories

| Story | Owner | Risk | Reviews | State | Scope |
|---|---|---|---|---|---|
| BP-SCHEMA-B15 | bp-architect | risk:high | `bp-security` and line-by-line human review | **Done: merged 2026-12-14 (PR #3, `7503e4e`); suite 119/119 re-run on `main`.** At review: `bp-security` (D-5, D-6 and D-7 met at `4c53b1a`) and `bp-reviewer` approve; suite 119/119. Accepted residuals: B15-F7 (superuser and database owner can remove the audit; migrator can add spurious records), N2 nonce exposure (B15-R9, worker-story requirement), F5 `WITH HOLD` cursors, F-4 dual logins forbidden. Open follow-ups: B15-F4L, B15-F5, B15-F6a to F6e, B15-F8, B15-F9 (self-check schemas), B15-F10 (item 13 tripwire), P-010 (`openapi.yaml`). Merges before any worker story | Closes every schema and API contract Gap from PR #2 (BP-B13-15), listed in `docs/DECISIONS.md` "Gaps raised by D-016": **G-B15-1** by-ID `SECURITY DEFINER` claim functions (`claim_publish_job`, `claim_job`, reconciler claim; Proposed design in `docs/DECISIONS.md`) and the `workflow_runs` decision; **G-B15-2** `escalation_events.reason_code` gains `tenant_mismatch`; **G-B15-3** `publish.video` capability key or drop `video`; **G-B15-4** `quarantined` state in `publish_jobs.state` and `PublishJobState` (operator-only exits); **G-B15-5** `scheduled_for` check in `lease_due_publish_jobs`; **G-B15-6** `search_path` ending in `pg_temp` on every `SECURITY DEFINER` function, enforced by the RLS self-check; **G-B15-7** lookup role `UPDATE` narrowed to the claim columns and `TEMP` revoked from app and worker; **G-B15-8** `openapi.yaml` pause description says 5 s, not 60; **G-B15-9** lease columns (`lease_owner`, `lease_until`, `next_attempt_at`, `scheduled_for`) on `jobs` for `claim_job`; **G-B15-10** `reconciliation_events` insert-only with restricted writers of `missing_on_platform`, and `publish_attempts.started_at` immutable; **G-B15-11** `publish_attempts.call_deadline_at` column; **G-B15-12** transition trigger blocking exits from `failed_terminal`/`quarantined` except the operator path and late `Published`, and `409` documented on `:resolve-unknown`; **G-B15-13** `openapi.yaml` `:cancel` accepts `unknown_needs_review` (operators and tenant admins) and `:retry`/`:resolve-unknown` describe the v1 human-gated retry; **G-B15-14** trigger that audits and alerts on any change to a `tenant_mismatch` job. New columns are needed (G-B15-9, G-B15-11). G-B15-10 does **not** activate automatic re-send: it is the precondition for the clean-reconcile re-send (connector-interface §5.8), and activating that is a separate owner decision and contract change. Automatic re-send stays off in v1. **Phase A** spec `docs/03-build-pack/SCHEMA-B15-SPEC.md`; **phase B** migrations in `db/migrations/` (0001 baseline, 0002 up/validate/down), `schema.sql` updated, decisions B15-D-1 to D-12 Decided 2026-12-14 (D-5 and D-7 conditions verified at `4c53b1a`), `openapi.yaml` changes in a separate contract PR (P-010). QA tests in `db/tests/`, merged into `bp/SCHEMA-B15`. Deferred items are tracked as follow-ups B15-F5, B15-F6a to F6e, B15-F2w and B15-F4L in `docs/DECISIONS.md`. |

## Sprint 0: set-up (planned)

| Story | Agent | State | Depends on |
|---|---|---|---|
| Monorepo scaffold, tooling, CI skeleton | bp-devops | Ready | — (gate closed: D-018 to D-020) |
| Contract and codegen pipeline from openapi.yaml | bp-architect | Ready (after its dependency) | Scaffold |
| Migrations from schema.sql, plus the RLS self-check in CI | bp-architect | Ready (after its dependency) | Scaffold |
| Isolation suite skeleton (tests first) | bp-qa | Ready (after its dependency) | Migrations |
| Meta business verification, app, test accounts | **Human** | Not started | B-02 |

## G-CAL measurements (filled in at the end of week 2)

| Metric | Value |
|---|---|
| PRs merged per human-review hour | — |
| Rework rate | — |
| Escaped defects | — |
| Cost per merged story | — |
