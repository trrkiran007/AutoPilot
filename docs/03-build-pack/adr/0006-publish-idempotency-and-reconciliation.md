# ADR-0006: Publish idempotency and reconciliation

- **Status:** Proposed. Gate G3 (report §5) is the acceptance test. The Meta behaviour that decides the reconciliation
  design (Gap G-A3) is still open and is due in the week-4 sandbox.
- **Date:** 2026-12-13
- **Owner:** Backend/AI engineer #2 (integrations), with QA (kill-point matrix).

## Context

A duplicate or wrong-account post is a stop condition (report §5). The Meta publish is a multi-call sequence: create a
media container, then publish it. A timeout after the first call is ambiguous, because the post may or may not exist.
Discovery assumes Meta's publish is probably not idempotent. This is unverified (connector design G3).

## Decision drivers

1. Zero duplicate posts, including on worker crash, timeout, lost response and double submission (report R4).
2. Reconcile before any retry after an ambiguous outcome.
3. A database that refuses a second row even if the worker misbehaves.
4. A state machine simple enough to read in a support case.

## Options considered

### A. Retry blindly on timeout
- **Cons:** this is the duplicate-post failure. Rejected.

### B. Stable job key, unique constraint, and reconcile-before-retry (chosen)
- **Pros:** the only option that stays correct without knowing Meta's idempotency behaviour.
- **Cons:** the reconciler is real code that must be tested with kill points. It can mark a job `needs_human` where a
  clean retry would have been correct.

### C. No retries; manual re-publish
- **Pros:** simplest, no duplicates by construction.
- **Cons:** poor reliability for the pilot. Used only as the human fallback for ambiguous cases.

## Decision

Option **B**, with these rules.

**Job key.** `idempotency_key = hash(tenant_id, content_item_version_id, connected_account_id, platform_action)`.
- The scheduled time is **not** in the key. Rescheduling an approved version updates `scheduled_for` on the existing job.
  It does not create a second job. This differs from connector design §6, which includes the slot, and the difference is
  deliberate: including the slot would allow two posts of one version.
- A new approved version gets a new key.

**Uniqueness.** `publish_jobs` has `UNIQUE (tenant_id, connected_account_id, idempotency_key)`. `platform_posts` has a
unique constraint on the same key, so the database refuses a second post row.

**States.** These names unify the ADR candidates, the data model and the connector design. The mapping is shown.

| Job state | Meaning | Maps from |
|---|---|---|
| `queued` | Approved and scheduled, not yet claimed | `queued` |
| `dispatching` | Claimed; policy re-check running | `dispatching` |
| `awaiting_platform` | Attempt row `sending` written, platform call made | `sending` (attempt) |
| `published` | Platform ref stored | `published` |
| `failed_retryable` | Safe to retry: the platform rejected with a clear transient error and no post exists | `failed-retryable` |
| `failed_terminal` | Will never succeed as sent. Human task created. | `failed_terminal` |
| `needs_reconciliation` | Outcome unknown. No retry until reconciled. | `needs-reconciliation`, `unknown` |
| `needs_human` | Reconciliation found nothing or ambiguous data after the window, or `NotFound` from a search that started at or after `J` (v1) | `unknown_needs_review` |
| `paused` | Pause flag set; job not dispatched | (ADR-0007) |

Attempt rows use the data-model statuses: `sending`, `accepted`, `published`, `failed`, `unknown`.

**Procedure.**
1. Claim the job with `SKIP LOCKED`. Re-read its state. Re-run the policy check (ADR-0007, dispatch checkpoint).
   Decided by B-15 (D-016) and normative in `contracts/connector-interface.md` §5.5: the claim is by job ID, and the
   worker also verifies tenant ownership, idempotency and account state before step 2. The claim respects
   `scheduled_for`, the lease is set to the attempt's call deadline plus a margin so it outlives the call (§5.6), and a
   tenant mismatch quarantines the job (§5.3).
2. Write the attempt row `sending` **before** the platform call. This is the intent record.
3. Call the platform. Pass the key where the platform supports one.
4. On success, write `published` and the platform ref in one transaction, with the outbox row for the notification.
5. On an ambiguous outcome (timeout, 5xx after send, lost response, worker crash), set `needs_reconciliation`. Do **not**
   retry.

**Reconciliation.** Runs every 15 minutes for `sending` or `unknown` attempts older than 5 minutes.
- If the platform supports lookup by external reference, use `find_by_job_key` (Gap G-A3).
- If not, search the account's recent posts by caption hash, media hash and a time window (connector design §6).
- Found: write `published` with the platform ref. No successful search by the end of the window: `needs_human` and a
  human task. A late `Published` reply is always recorded.
- **v1: a "not found" never re-sends on its own** (review round 3, delivery-lead decision). Until Gap G-B15-10 makes
  `reconciliation_events` insert-only and reconciler-written, a confirmed "not found" (a search that started at or
  after the attempt's judge time) also goes to `needs_human` (`unknown_needs_review`). A person then resolves it:
  published (with the post reference), not published (which authorises exactly one re-send, through the same pre-call
  checks as a first send), or cancel. See `contracts/connector-interface.md` §5.1–§5.3.
- **Target (not active in v1):** a confirmed "not found" could become a **clean reconcile** marker that allows exactly
  one automatic re-send (`contracts/connector-interface.md` §5.8). **v1 has no automatic re-send.** G-B15-10, closed by
  BP-SCHEMA-B15, is only the precondition; activating the marker is a separate owner decision and contract change.
- Reconciliation results go to `reconciliation_events` (matched, missing_on_platform, drift, resolved, needs_human).

**Alarms.** Any duplicate (S3 greater than zero) is SEV-1 and pages a human (observability §4, §7).

## Consequences

- Each publish has at least one extra write and one reconciliation path. Latency is slightly higher. S2 targets (p95 two minutes) still hold.
- The kill-point matrix (critical-risk-tests §1.2, K1 to K6) is the acceptance test. The fast version runs on every PR that
  touches publishing, and the nightly version uses real kill and real Redis and Postgres. The release gate is 100
  randomised runs with one post per job. Report G3 adds 200 sandbox publishes including forced timeouts.
- A user double-click or client retry is absorbed by the same key (frontend §3.3: `Idempotency-Key` on publish).
- If Meta does not support lookup by reference, reconciliation relies on the weaker content-hash search. That increases `needs_human` cases. Expect to tune the window.

## Revisit triggers

- G-A3 result from the sandbox (week 4): if Meta supports a client-side idempotency key or a container lookup, simplify the reconciler.
- Any duplicate in staging or production: stop publishing for the tenant and revisit the procedure.
- The `needs_human` rate exceeds the B1 gate (fewer than 2% of jobs failing) during the pilot.
- A second platform is added in v1.1. Its behaviour must be tested against this procedure before it ships.

## Links

- [Connector adapter design §6 (idempotency), §7 (reconciliation)](../../01-discovery/integrations/connector-adapter-design.md)
- [Architecture §4.3 (idempotency), §5](../../01-discovery/product/architecture.md)
- [Critical risk tests §1 (duplicate publishing, kill points K1 to K6)](../../01-discovery/qa/critical-risk-tests.md)
- [Observability §4 (S1 to S3), §7 (SEV-1)](../../01-discovery/devops/observability-and-slos.md)
- [Data model §3 (publish tables), §4 (unique keys)](../../01-discovery/integrations/data-model.md)
- [Discovery report §5 (G3), §6, R4](../../02-report/DISCOVERY-REPORT.md)
- [ADR candidates ADR-010](../../01-discovery/product/adr-candidates.md)
