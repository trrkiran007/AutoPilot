# BP-SCHEMA-B15: acceptance criteria and database interface

**Status:** Proposed (phase A of BP-SCHEMA-B15, 2026-12-13). Owner: `bp-architect`. Review: `bp-security` and a
line-by-line human review (`CLAUDE.md` §5: tenancy, RLS, migrations, publishing, approvals, audit).

**What this document is.** It is the contract for phase B. QA writes the tests in `db/tests/` from this file alone,
without seeing the SQL. The architect writes `db/migrations/` and the updated `contracts/schema.sql` against the
same file. If the SQL and this file disagree, the SQL is wrong until this file is changed by a reviewed PR.

**What it is not.** It does not change `schema.sql`, `openapi.yaml`, `connector-interface.md`, an ADR or
`DECISIONS.md`. It does not activate the clean-reconcile marker (`connector-interface.md` §5.8). In v1, after any
attempt, only a person's decision allows another send, and this story keeps that rule. It hardens the records that
rule depends on, and enforces the rule in the database.

**Sources.** `docs/DECISIONS.md` "Gaps raised by D-016" (G-B15-1 to G-B15-14 and the G-B15-1 Proposed resolution),
`docs/04-delivery/STATUS.md` row BP-SCHEMA-B15, `contracts/schema.sql` and `contracts/connector-interface.md` §5 at
`e1030a6`, and PR #2's review comments (bp-reviewer round 4 nits, bp-security round 4 findings L-1 to L-4 and nit,
and the delivery lead's "ready for human merge" comment).

The owner's priorities, in order, are: (1) atomic, tenant-safe job claiming; (2) database-enforced integrity of retry
and approval records; (3) safe state transitions and no forged publishing state; (4) concurrency and isolation tests;
(5) the migration and rollback strategy. The ACs in §3 follow that order.

---

## 0. Conventions used in this spec

- **Roles.** Existing roles: `brandpilot_app` (API), `brandpilot_worker` (workers, reconciler, scheduler),
  `brandpilot_lookup` (`NOLOGIN BYPASSRLS`; owns the pre-tenant functions), `brandpilot_migrator` (owns the tables;
  runs migrations). New roles (§2.1): `brandpilot_guard` and `brandpilot_operator`.
- **Caller class.** A trigger decides who is writing from `current_user`, through `bp_caller_class()` (§2.2). Inside
  a `SECURITY DEFINER` function, `current_user` is the function's owner, so a guard-owned function is recognised as
  `guard`, and the app cannot pretend to be it. Every trigger function that makes this decision is
  `SECURITY INVOKER`. Making one `SECURITY DEFINER` would set `current_user` to its owner and break the check.
- **Transition path.** A guard-owned function names the edge it is taking by setting the transaction-local setting
  `brandpilot.transition_path`. Any role can set that setting, so a trigger trusts it **only** when the caller class
  is `guard`.
- **Tenant context.** `app.tenant_id`, read through `app_tenant_id()`, set with `SET LOCAL` per transaction. "Under
  tenant T" means `app.tenant_id = T` for the statement.
- **Time.** `now()` is the transaction start time. Every function in this spec uses `now()` unless it says
  `clock_timestamp()`. Callers run a claim as the first statement of a fresh transaction.
- **SQLSTATEs.** The `BP` class is ours (PostgreSQL uses no `BP` class). The message text starts with the label in
  the table, so tests can match either the code or the prefix.

| SQLSTATE | Label (message prefix) | Meaning |
|---|---|---|
| `BP001` | `illegal_transition` | The (from, to) pair is not an edge of the state machine, or an inserted row starts in a state rows cannot start in. |
| `BP002` | `transition_not_permitted` | The edge exists, but this caller class or path may not take it. Also: any guarded write by an ambiguous caller. |
| `BP003` | `transition_guard_failed` | The edge and caller are allowed, but a condition the database can check failed (lease, schedule, attempt count, authorisation, post). |
| `BP004` | `immutable_column` | A column that may not change, or may be set only once, was changed. |
| `BP005` | `tenant_mismatch_locked` | Any write to a `publish_jobs` row whose `last_error->>'code' = 'tenant_mismatch'`, except the operator paths in §2.6. |
| `BP006` | `forged_record` | A protected record was written in a shape only a guard function may write (reserved audit type, `actor_kind` or `actor_ref` not allowed for the caller, `automated` post written by the app). |
| `BP007` | `worker_context_violation` | Round 7 (§2.12): in a worker session, a write or guard call with no execution context, outside the bound job, or while `app.tenant_id` differs from the bound tenant; or a second claim or bind in a bound transaction. |
| `BP008` | `rollback_audit_immutable` | Round 7 (§2.13): an `UPDATE`, `DELETE` or `TRUNCATE` of `bp_audit.schema_rollback_events`. |
| `BP403` | `actor_not_authorised` | A guard function was called on behalf of a user who does not hold the required role. |
| `BP409` | `state_conflict` | A guard function found the job in a state, or at an attempt count, other than the one required. |
| `BP900` | `down_refused` | The down migration would lose or misrepresent data (§5.5). |
| `BP901` | `security_self_check_failed` | `security_self_check()` found a violation (§2.10). |
| `22023` | (standard `invalid_parameter_value`) | A function argument is null or out of range. |
| `23514` / `23502` / `23505` | (standard) | A CHECK, NOT NULL or unique constraint failed. |
| `42501` | (standard `insufficient_privilege`) | The privilege is not granted, or an existing `forbid_mutation` trigger fired. |

**Round 7:** for a worker caller, the §2.12.5 context checks (`BP007`) come first, and the lease-ownership check
(`BP003 … lease held by another claim`) comes right after `BP005`.
When more than one rule fails, the trigger reports the first in this order: `BP004`, `BP005`, `BP001`, `BP002`,
`BP003`. Tests may rely on that order.

---

## 1. Gap map

"Phase B" is the implementation PR of this story: migration, `schema.sql`, the QA tests, and the document fixes
listed. "Contract PR" is a separate, earlier or parallel PR that edits `openapi.yaml` only (§7), as `CLAUDE.md`'s
architect rules require.

### 1.1 Recorded gaps G-B15-1 to G-B15-14

| Gap | Change that resolves it | Interface | ACs | State |
|---|---|---|---|---|
| G-B15-1 by-ID claim | `claim_publish_job`, `claim_reconcile_job`, `claim_job` (lookup-owned definers, fixed state sets, `(id, tenant, workspace)` or zero rows). Scheduler support: `due_reconcile_job_ids`, `sweep_expired_job_leases`. | §2.4 | AC-1 to AC-17 | Resolved in phase B |
| G-B15-1 `approval_requests` by-ID claim | **Deferred.** No v1 worker kind acts on an `approval_requests` row by ID. Approval waits are rows (ADR-0002), and decisions are made through the API under tenant context. A future expiry or reminder worker gets its own `jobs.kind` and claims the `jobs` row. | — | — | Deferred (reason given) |
| G-B15-1 `workflow_runs` | **Not defined in v1.** The generic `jobs` table carries all v1 background work. Phase B edits ADR-0002 to drop `workflow_runs` from the v1 state list, and it comes back with the orchestrator story (AI-002), with its own claim function. Decision D-1. | — | — | Decision D-1 |
| G-B15-2 `tenant_mismatch` reason | `escalation_events_reason_code_ck` adds `tenant_mismatch`. Phase B also adds it to `events.md`'s `escalation.opened` reasons. | §2.5.6 | AC-48 | Resolved in phase B |
| G-B15-3 `video` key | Recommended: add `publish.video` to the v1 capability keys (`connector-interface.md` §6.1) and keep `format = 'video'`. That keeps `openapi.yaml`'s format enum (line 4181) unchanged. The database gets `capability_snapshots_keys_ck` so that only known keys are stored. Decision D-2 chooses between this and dropping `video`. | §2.5.7 | AC-49 | Decision D-2 (recommendation given) |
| G-B15-4 `quarantined` | `publish_jobs_state_ck` adds `quarantined`. Entry requires `last_error.code = 'tenant_mismatch'`. The only exits are the operator functions. `publish_jobs_queue_idx` needs no change, because its predicate is a list of open states and `quarantined` is not in it. `PublishJobState` is the contract PR (§7, P-2). The operator runbook belongs to `bp-devops`. | §2.5.1, §2.6, §2.8 | AC-33 to AC-35 | DB in phase B; API in contract PR |
| G-B15-5 `scheduled_for` | `lease_due_publish_jobs` and every claim check `scheduled_for IS NULL OR scheduled_for <= now()`. The `queued → sending` edge checks it again. | §2.4 | AC-3, AC-16, AC-39, AC-45 | Resolved in phase B |
| G-B15-6 `search_path` | Every `SECURITY DEFINER` function, old and new, is `SET search_path = pg_catalog, public, pg_temp`. `security_self_check()` fails on any that is not, any that `PUBLIC` can execute, and any owned by a role other than `brandpilot_lookup` or `brandpilot_guard`. Round 6: every other function in `public` except `app_tenant_id()` is pinned too, and self-check item 10 asserts it. | §2.10 | AC-18, AC-19, AC-64 | Resolved in phase B |
| G-B15-7 grants | `brandpilot_lookup` gets column-level `UPDATE` only. `TEMPORARY` is revoked on the database from `PUBLIC`, which is where app and worker get it from. Revoking it from the two roles alone would do nothing. | §2.9 | AC-20, AC-21 | Resolved in phase B |
| G-B15-8 pause 60 s | `openapi.yaml` text only. | §7 P-1 | — | Contract PR |
| G-B15-9 `jobs` lease | Columns `lease_owner`, `lease_until`, `next_attempt_at` and `scheduled_for`, with `jobs_lease_ck`. `claim_job`, `sweep_expired_job_leases` and `jobs_transition_guard`. | §2.5.3, §2.4, §2.7 | AC-11 to AC-14, AC-47 | Resolved in phase B |
| G-B15-10 append-only retry records | `reconciliation_events` is insert-only through guard functions (`record_reconcile_event`, `resolve_unknown_publish_job`), with no-mutation and no-truncate triggers. `publish_attempts` gets `publish_attempts_guard`: `started_at` is set by the database and immutable, as are `call_deadline_at`, `attempt_no` and `publish_job_id`, and the status only moves forward. The §5.8 marker **stays inactive**: no database object reads `missing_on_platform` to permit a send (AC-40). | §2.5.4, §2.5.5, §2.8 | AC-23, AC-28, AC-40, AC-46 | Resolved in phase B; marker not activated |
| G-B15-11 `call_deadline_at` | `publish_attempts.call_deadline_at timestamptz NOT NULL`, with `call_deadline_at > started_at` and `call_deadline_at <= started_at + 900 s`, immutable. Existing rows are backfilled with `started_at + 900 s`. | §2.5.4 | AC-29 | Resolved in phase B |
| G-B15-12 transition trigger | `publish_jobs_transition_guard` enforces the edge table in §2.6, for every caller, including the table owner. `failed_terminal` is left only by a late `Published` (never when the job is `tenant_mismatch`), and, when it is `tenant_mismatch`, only by the operator release E23 (D-6, round 7). `quarantined` is left only by the operator. `unknown_needs_review → cancelled` is allowed only on the tenant-admin and operator paths (L-4). The `409` on `:resolve-unknown` is the contract PR (§7, P-3). | §2.6, §2.8 | AC-31 to AC-39 | DB in phase B; API in contract PR |
| G-B15-13 cancel and retry wording | The database side is `cancel_unknown_publish_job` (tenant admin) and `operator_cancel_publish_job`. The `:cancel`, `:retry` and `:resolve-unknown` text is the contract PR (§7, P-4). | §2.8 | AC-37 | DB in phase B; API in contract PR |
| G-B15-14 `tenant_mismatch` trigger | A permitted change (operator path, or entry into quarantine) writes the audit row `publish_job.tenant_mismatch_changed` and a `pg_notify('bp_security_alert', …)`, from `publish_jobs_tenant_mismatch_watch`. A refused change raises a `WARNING` that begins `BP_SECURITY_ALERT tenant_mismatch_change`. A warning reaches the server log even when the transaction rolls back, so a blocked attempt still leaves a trace. | §2.7 | AC-34 to AC-36 | Resolved in phase B |

### 1.2 Security findings from PR #2 (bp-security round 4)

| Finding | Change that resolves it | Interface | ACs | State |
|---|---|---|---|---|
| L-1: the authorisation can be forged by INSERT | The human re-send authorisation (`publish_job.unknown_resolved`) and six other reserved event types can be written **only** by guard functions (`audit_events_authz`, caller class `guard`). `occurred_at` is always set by the database, for every writer. `actor_kind` is limited by caller class, and `actor_kind = 'user'` requires an active member of the tenant as `actor_ref`. The `queued → sending` edge accepts only an authorisation in the reserved shape, so a forged row cannot authorise a send. **Deviation:** app and worker keep `INSERT` on `audit_events` for ordinary events; the trigger, not the grant, stops forging. Decision D-8. | §2.5.8, §2.8 | AC-25, AC-41 to AC-43 | Resolved in phase B (D-8 confirms the deviation) |
| L-2: resolve-unknown role and conditional guard | `resolve_unknown_publish_job` locks the row and requires `state = 'unknown_needs_review'`, `attempt_count = p_expected_attempt_count` and no `tenant_mismatch`, or raises `BP409`. The actor must hold a resolver role in the job's workspace or be the tenant owner, or it raises `BP403`. `detail.publish_attempt_id` is derived in the function, never passed in. Which roles resolve is decision D-3. | §2.8 | AC-41 to AC-44 | Resolved in phase B (D-3 names the roles) |
| L-3: late `Published` while `queued` | `record_late_published` records the post from every non-terminal state, `queued` included (edge E22). The `queued → sending` edge refuses when a `platform_posts` row exists for the job, which re-checks `platform_posts` at step 7 inside the database. | §2.6, §2.8 | AC-39, AC-50 | Resolved in phase B |
| L-4: trigger must allow `unknown_needs_review → cancelled` | Edge E17, allowed for the guard paths `cancel_unknown` (tenant admin, through the app) and `operator_cancel` only. | §2.6 | AC-37 | Resolved in phase B |
| Security nit: "unconsumed" | Phase B edits `connector-interface.md` §5.3 (`:358`) and §5.5 step 5 (`:446`) to say "an authorisation that refers to the latest attempt". The database keeps no "consumed" flag: AC-42 checks that none exists. | — | AC-42 | Phase B doc fix |

### 1.3 Reviewer nits (bp-reviewer round 4, and the delivery lead's list)

| Nit | Resolution | State |
|---|---|---|
| 1. `RECORD-B13-B15.md:70`: stale G-B15-12 row | Phase B rewrites the row to match `DECISIONS.md` G-B15-12 and G-B15-14, and marks it closed by this story. | Phase B doc fix |
| 2. Authorisation forgeable by INSERT | Same as L-1. | Resolved (L-1) |
| 3. `STATUS.md:28` says G-B15-10 "activates" re-send | `STATUS.md` belongs to the delivery lead (`CLAUDE.md` §3), so the architect does not edit it. Suggested wording: "G-B15-10 is the precondition for automatic re-send (§5.8); activating it is a separate owner decision and contract change." | Delivery lead |
| 4. ADR-0006 `:59`: the `needs_human` row is incomplete for v1 | Phase B adds "or `NotFound` from a search that started at or after `J` (v1)" to the row. | Phase B doc fix |
| 5. `RECORD-B13-B15.md:92` and `:115` still say "Fixed" | Phase B adds "(superseded in round 3, §6)" to both rows. | Phase B doc fix |
| 6. Late `Published` while `queued` | Same as L-3. | Resolved (L-3) |

### 1.4 Findings raised while writing this spec

| ID | Finding | Proposal | State |
|---|---|---|---|
| F-1 | `audit_events.seq` is `GENERATED ALWAYS AS IDENTITY`, and any role with `INSERT` can write `INSERT … OVERRIDING SYSTEM VALUE`, choosing its own `seq`. That would let a writer reorder the hash chain. | Phase B adds a probe test. If PostgreSQL 16 lets a `BEFORE INSERT` trigger reassign an identity column, `audit_events_authz` sets `NEW.seq` from the identity sequence. If it does not, the finding is recorded as a Gap for the chain verifier (nightly job, already a Gap) and is not fixed in this story. | **Resolved in phase B:** the probe showed it works, and `audit_events_authz` sets `NEW.seq` from the identity sequence on every insert. |
| F-2 | On PostgreSQL 15 and later, `ALTER FUNCTION … OWNER TO r` by a non-superuser requires `r` to have `CREATE` on the schema, and `public` no longer grants `CREATE` to `PUBLIC`. The baseline's `OWNER TO brandpilot_lookup`, run as `brandpilot_migrator`, may therefore fail. | The migration grants `CREATE ON SCHEMA public` to `brandpilot_lookup` and `brandpilot_guard` only for its ownership statements, and revokes it before commit. Ownership persists after the revoke. `security_self_check()` fails if either role still holds `CREATE` on `public`. The harness does the same around the baseline (§4.3). | Resolved in phase B |
| F-3 | Revoking `TEMP` from `brandpilot_app` and `brandpilot_worker` has no effect while `PUBLIC` holds it, and `PUBLIC` holds it by default. | Revoke from `PUBLIC` (see G-B15-7). | Resolved in phase B |
| F-4 | A login role that is a member of both `brandpilot_app` and `brandpilot_worker` would blur the caller class. | `bp_caller_class()` returns `ambiguous` for any such role, and every guarded write by it raises `BP002`. The DevOps runbook gives each login role exactly one of the app, worker and operator roles. | Resolved in phase B |

### 1.5 Explicitly out of scope

- Activating §5.8 (automatic re-send after a clean reconcile). It stays inactive, and AC-40 proves it.
- Any change to `openapi.yaml`. Proposed changes are in §7, for a separate contract PR.
- Application code, `apps/`, `package.json`, NestJS. The harness is shell plus `psql` (§4).
- Binding the resolving user to a live session (`auth_sessions`) inside the guard function. The function trusts the
  user ID the app passes and checks only that it is an active member with the right role. **Deferred**: the API's
  session check stays the primary control, and adding a session argument later is a non-breaking change.
- Retention and `DELETE` on `jobs` (unchanged from baseline).

---

## 2. Interface

Every object below is in `contracts/schema.sql` (post-migration) and in the migration. Names are exact.

### 2.1 Roles

| Role | Attributes | Purpose | Members |
|---|---|---|---|
| `brandpilot_guard` (new) | `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE` | Owns the tenant-context `SECURITY DEFINER` writers in §2.8 and the definer trigger function in §2.7. These functions run **under RLS** with the caller's `app.tenant_id`, so they cannot reach another tenant's rows. | None. `brandpilot_migrator` is granted membership only so that it can run `ALTER … OWNER TO` (F-2). |
| `brandpilot_operator` (new) | `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE` | Platform on-call. Holds `USAGE` on `public` and `EXECUTE` on the three operator functions, and no table privileges. | Named staff login roles, created by DevOps. Decision D-4. |
| `brandpilot_lookup` (existing) | unchanged (`NOLOGIN BYPASSRLS`) | Pre-tenant reads and the claim functions. Grants narrowed (§2.9). | `brandpilot_migrator`, for ownership only. |
| `brandpilot_app`, `brandpilot_worker` (existing) | unchanged (`NOLOGIN NOBYPASSRLS`) | Grants narrowed (§2.9). | One login role each (F-4). |

The migration creates the two new roles with `IF NOT EXISTS` logic, like the baseline does. Roles are cluster-wide,
so the down migration does **not** drop them. It removes every privilege and ownership they hold in this database
(§5.5).

### 2.2 Helper functions (not `SECURITY DEFINER`)

| Signature | Behaviour | EXECUTE |
|---|---|---|
| `bp_caller_class() RETURNS text`, `LANGUAGE sql STABLE` | Checks, in this order: `current_user = 'brandpilot_guard'` → `'guard'`; `current_user = 'brandpilot_lookup'` → `'lookup'`. Then it counts membership (`pg_has_role(current_user, r, 'MEMBER')`) in `brandpilot_app`, `brandpilot_worker` and `brandpilot_operator`. More than one → `'ambiguous'`; exactly one → `'app'`, `'worker'` or `'operator'`; none → `'other'` (the migrator, the table owner and outsiders). A superuser is a member of every role, so it is `'ambiguous'`. | `PUBLIC` (it reads only the catalog) |
| `bp_publish_propagation_delay() RETURNS interval`, `LANGUAGE sql IMMUTABLE` | Returns `interval '60 seconds'`, the Proposed value (G-A3, G7). Changing it is a migration. The judge time of an attempt is `J = call_deadline_at + bp_publish_propagation_delay()`. | `PUBLIC` |
| `bp_capability_keys_known(p_capabilities jsonb) RETURNS boolean`, `LANGUAGE sql IMMUTABLE` | True if every top-level key of `p_capabilities` is one of: `publish.image`, `publish.carousel`, `publish.reel`, `publish.story`, `publish.video`, `publish.text`, `comments.read`, `comments.reply`, `dm.read`, `insights.read` (every key `openapi.yaml` lists, plus `publish.video`; round 5). True for `'{}'`. False for a non-object value. | `PUBLIC` |

### 2.3 Settings read by triggers

| Setting | Set by | Trusted when |
|---|---|---|
| `app.tenant_id` | the caller, `SET LOCAL` | for app, operator and migrator sessions: it only narrows what RLS shows. **Round 7 (§2.12):** never in a worker session, where the claim-established context governs and a differing value makes guarded writes raise `BP007`. |
| `brandpilot.transition_path` | guard functions only, with `set_config('brandpilot.transition_path', <path>, true)` as their first statement, and reset to `''` before they return | only when `bp_caller_class() = 'guard'`. Paths: `resolve_published`, `resolve_not_published`, `cancel_unknown`, `late_published`, `operator_release`, `operator_cancel`. |

### 2.4 Claim and scheduler functions (owner `brandpilot_lookup`)

All the functions in this section are `LANGUAGE plpgsql VOLATILE SECURITY DEFINER`, `SET search_path = pg_catalog,
public, pg_temp`, `REVOKE ALL … FROM PUBLIC`, and `GRANT EXECUTE … TO brandpilot_worker` **only**. The API never
claims. None of them reads or sets `app.tenant_id`. None emits a `NOTICE` or `WARNING`. The state sets are fixed in
the function body and are never a parameter (review round 2, L5).

**Argument checks, common to all of them.** Each is done before any table is read, so the error is the same whether
or not the ID exists. Every failure raises `22023`.
- `p_owner` must match `^[A-Za-z0-9_-]{22,128}$`. That is at least 22 base64url characters, or 128 bits; callers
  pass a fresh random nonce per claim.
- `p_lease_seconds` must be between 30 and 600 inclusive.
- `p_limit` must be between 1 and 500 inclusive (1 and 100 for `lease_due_publish_jobs`).
- No argument may be null.

**Zero rows.** A claim returns zero rows when the ID does not exist, is not in a claimable state, is not yet due,
holds a live lease, is row-locked by another transaction (`FOR UPDATE SKIP LOCKED`; it does not wait), or belongs to
any tenant and fails any of these tests. Zero rows look identical in every case: no error, no message, and the row is
not changed.

**Guessed IDs.** A guessed ID that matches a *due* job of any tenant claims it and returns that job's tenant. This is
by design: the worker has only the ID (D-016), so the claim cannot be scoped to a tenant. The job is then dispatched
exactly as its own tenant's worker would have dispatched it. Decision D-5 confirms that reading of the owner's AC.
**Round 7:** the owner's condition on D-5 adds a database-held execution context, set by the claim in the same
statement and confined to that job and tenant (§2.12).

#### 2.4.1 `claim_publish_job(p_job_id uuid, p_owner text, p_lease_seconds integer) RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)`

- **Claimable** when all of these hold:
  - `state IN ('queued', 'rate_limited', 'failed_retryable')`
  - for `failed_retryable`, also `attempt_count < max_attempts`
  - `next_attempt_at IS NULL OR next_attempt_at <= now()`
  - `scheduled_for IS NULL OR scheduled_for <= now()`
  - `lease_until IS NULL OR lease_until < now()`
  - `coalesce(last_error->>'code', '') <> 'tenant_mismatch'` (round 5, §2.11): a locked row gives zero rows, with no
    message, like every other non-claimable row (AC-3, D-5)
- **Effect:** one `UPDATE` sets `lease_owner = bp_lease_digest(p_owner)` and `lease_until = now() + p_lease_seconds`, and sets
  `state = 'queued'`. If the state changed (`rate_limited` or `failed_retryable` → `queued`, edge E06), it also sets
  `version = version + 1`.
- **Returns** one row: `(job_id, tenant_id, workspace_id)` of the claimed job.

#### 2.4.2 `claim_reconcile_job(p_job_id uuid, p_owner text, p_lease_seconds integer) RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)`

- **Claimable** when either of these holds:
  - `state = 'reconciling' AND (lease_until IS NULL OR lease_until < now()) AND (next_attempt_at IS NULL OR next_attempt_at <= now())`
  - `state = 'sending' AND lease_until < now()`. A `sending` lease is `D + margin` (§5.6), so it has expired only
    after the call deadline has passed.
- **Effect:** sets the lease. A `sending` row moves to `reconciling` (edge E11) with `version + 1`.
- **Returns** as in §2.4.1.

#### 2.4.3 `claim_job(p_job_id text, p_owner text, p_lease_seconds integer) RETURNS TABLE (job_id text, tenant_id uuid, workspace_id uuid, kind text, claimed_version integer)`

- **Claimable:** `state = 'queued'`, with `next_attempt_at` and `scheduled_for` both null or due, and no live lease.
  A `running` job is never claimable, even when its lease has expired. It is swept instead (§2.4.5), as in
  `connector-interface.md` §5.7.
- **Effect:** `state = 'running'`, `started_at = now()`, the lease is set, and `version = version + 1` (edge J1).
- **Returns** `claimed_version`, which is the new `version`. The worker uses it to fence its completion write
  (§2.7, AC-13).
- `p_job_id` must also match `^job_[0-9A-Za-z]{10,40}$`, or the function raises `22023`.

#### 2.4.4 `lease_due_publish_jobs(p_limit integer, p_owner text, p_lease_seconds integer) RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)` (existing; changed)

- The same claimable predicate and the same effect as `claim_publish_job`, applied to up to `p_limit` rows in the
  order `scheduled_for NULLS FIRST, created_at`, with `FOR UPDATE SKIP LOCKED`.
- **Changes from the baseline:**
  - it checks `scheduled_for` (G-B15-5);
  - it excludes exhausted `failed_retryable` rows;
  - it moves claimed rows to `queued`;
  - it checks its arguments;
  - it pins `search_path`;
  - it is executable by `brandpilot_worker` only. The baseline also let `brandpilot_app` execute it;
  - it skips due rows with `last_error->>'code' = 'tenant_mismatch'`, and raises
    `WARNING 'BP_SECURITY_ALERT tenant_mismatch_due_skipped job=% tenant=%'` for each (up to 10 per call), never an
    error, so one locked row cannot stop the sweep for other tenants (round 5, §2.11).
- It stays as the scheduler's safety-net sweep. Deprecating it in favour of by-ID claims is a later decision, not
  part of this story.

#### 2.4.5 `sweep_expired_job_leases(p_limit integer) RETURNS TABLE (job_id text, tenant_id uuid)`

- **Selects** `jobs` rows with `state = 'running' AND lease_until < now()`, up to `p_limit`, with `SKIP LOCKED`.
- **Effect** on each one:
  - `state = 'failed'` and `error = '{"code": "interrupted"}'`;
  - `finished_at = now()`;
  - `lease_owner` and `lease_until` set to null;
  - `version = version + 1` (edge J2, by `lookup`).
- **Returns** the swept rows.
- Running rows with a null lease (legacy interim rows) are not touched. The interim sweep in §5.7 still covers them.

#### 2.4.6 `due_reconcile_job_ids(p_limit integer) RETURNS SETOF uuid`

- Returns, with no lock and no side effect, the IDs of up to `p_limit` rows that `claim_reconcile_job` would accept
  at that moment, oldest `lease_until` first.
- It returns IDs only: no tenant and no state. The scheduler enqueues them by ID, and the reconciler claims each one.
- It exists because a crashed `sending` job produces no BullMQ message, so nothing else would find it.

### 2.5 Tables: new and changed columns, constraints and indexes

Constraints are named explicitly, so that `schema.sql` and the migration produce the same names (§5.6).

#### 2.5.1 `publish_jobs`

- **`publish_jobs_state_ck`** replaces the inline `publish_jobs_state_check`. It allows the 13 baseline values plus
  `quarantined`, 14 in all.
- **New index** `publish_jobs_reconcile_due_idx ON publish_jobs (lease_until) WHERE state IN ('sending',
  'reconciling')`.
- `publish_jobs_queue_idx`: no change (see G-B15-4).
- No new columns.

#### 2.5.2 Immutable and restricted columns of `publish_jobs`

These rules are enforced by `publish_jobs_transition_guard` for every caller class.
- **Never change (`BP004`):** `id`, `tenant_id`, `workspace_id`, `publish_request_id`, `content_item_id`,
  `content_version_id`, `content_hash`, `approval_request_id`, `connected_account_id`, `format`,
  `idempotency_key`, `max_attempts`, `scheduled_for`, `created_at`. Making `scheduled_for` immutable is decision D-9.
- **`attempt_count`:** changes only on edge E01, by exactly +1. Any other change is `BP004`.
- **`platform_post_id`:** goes from null to a value only on an edge into `published`. Any other change is `BP004`.
- **`updated_at`:** maintained by the existing `publish_jobs_touch_updated_at` trigger. That trigger fires before
  `publish_jobs_transition_guard` because the names sort that way, and the guard ignores `updated_at`.
- **Insert:** a new row must have `state IN ('queued', 'assisted_pending')`, or the insert fails with `BP001`. It
  must also have `attempt_count = 0`, a null lease, a null `platform_post_id` and a null `last_error`, or it fails
  with `BP003`. Writers: `app` and `worker`.

#### 2.5.3 `jobs`

New columns, appended in this order:

| Column | Type | Default | Backfill |
|---|---|---|---|
| `lease_owner` | `text` | null | none |
| `lease_until` | `timestamptz` | null | none |
| `next_attempt_at` | `timestamptz` | null | none |
| `scheduled_for` | `timestamptz` | null | none |

Constraints and indexes:
- `jobs_lease_ck CHECK ((lease_owner IS NULL) = (lease_until IS NULL))`
- `jobs_due_idx ON jobs (scheduled_for, next_attempt_at) WHERE state = 'queued'`
- `jobs_running_lease_idx ON jobs (lease_until) WHERE state = 'running'`

#### 2.5.4 `publish_attempts`

- **New column** `call_deadline_at timestamptz NOT NULL`, appended. Existing rows are backfilled with
  `started_at + interval '900 seconds'`, the ceiling in force (G-B15-11).
- **New constraint** `publish_attempts_call_deadline_ck CHECK (call_deadline_at > started_at AND call_deadline_at
  <= started_at + interval '900 seconds')`. Raising the ceiling is a migration that widens this constraint. The
  ceiling never decreases while attempts started under it can still be judged (§5.1).
- **On insert,** `publish_attempts_guard` sets `NEW.started_at := now()`, whatever value was supplied. The worker
  writes `call_deadline_at = now() + make_interval(secs => maxCallSeconds)` in the same statement, so both use the
  same `now()`.

#### 2.5.5 `reconciliation_events`

- No column changes.
- Becomes insert-only: triggers `reconciliation_events_no_mutation` (`BEFORE UPDATE OR DELETE`) and
  `reconciliation_events_no_truncate` (`BEFORE TRUNCATE`), both using the existing `forbid_mutation()`.
- `app` and `worker` lose `INSERT`, `UPDATE` and `DELETE`, and keep `SELECT`.
- Only `brandpilot_guard` inserts, through §2.8.

#### 2.5.6 `escalation_events`

- **`escalation_events_reason_code_ck`** replaces the inline `escalation_events_reason_code_check`. It allows the six
  baseline values plus `tenant_mismatch`.

#### 2.5.7 `capability_snapshots`

- **`capability_snapshots_keys_ck CHECK (bp_capability_keys_known(capabilities))`**, added `NOT VALID` and then
  validated (§5.3).
- If decision D-2 instead drops `video`: the constraint's key list drops `publish.video`, and
  `publish_jobs_format_ck` replaces the inline format check without `video`. AC-49 has a variant for each choice.

#### 2.5.8 `audit_events`, `approval_events`, `approval_requests`, `platform_posts`

- No column changes. The triggers are in §2.7 and the grants in §2.9.
- Add `approval_events_no_truncate` (`BEFORE TRUNCATE`, `forbid_mutation()`).

### 2.6 `publish_jobs` state machine, as enforced

Caller classes: **W** = `worker`, **A** = `app`, **L** = `lookup` (the claim functions only), **G:path** = `guard`
with that `brandpilot.transition_path`.

| Edge | From | To | Allowed callers | Conditions checked by the database (failure → `BP003` unless stated) |
|---|---|---|---|---|
| E01 | `queued` | `sending` | W | `OLD.lease_owner IS NOT NULL` and `OLD.lease_until > clock_timestamp()` (not `now()`: round 5); the lease columns unchanged (`NEW` = `OLD`; the attempt row sets the call lease, §2.11); `scheduled_for IS NULL OR <= now()`; `NEW.attempt_count = OLD.attempt_count + 1` and `<= max_attempts`; `OLD.platform_post_id IS NULL` and no `platform_posts` row has `publish_job_id = id` (L-3); if `OLD.attempt_count > 0`, a **re-send authorisation** exists (below). Checked at commit by `publish_jobs_sending_has_intent`: a `publish_attempts` row with `attempt_no = NEW.attempt_count`, `status = 'sending'`, and `started_at = now()` (the same transaction). |
| E02 | `queued` | `reconciling` | W | `attempt_count > 0`. |
| E03 | `queued`, `reconciling` | `quarantined` | W | `NEW.last_error->>'code' = 'tenant_mismatch'`; the lease is cleared. |
| E04 | `queued` | `paused`, `held`, `rate_limited`, `needs_reauth`, `assisted_pending` | A, W | The lease is cleared. |
| E05 | `paused`, `held`, `needs_reauth` | `queued` | A, W | none |
| E06 | `rate_limited`, `failed_retryable` | `queued` | L, W | For `failed_retryable`: `attempt_count < max_attempts`. For W: `next_attempt_at IS NULL OR <= now()` (round 5). |
| E07 | `held` | `assisted_pending` | A, W | none |
| E08 | `queued`, `paused`, `held`, `rate_limited`, `needs_reauth` | `cancelled` | A, W | The lease is cleared. |
| E09 | `sending` | `published` | W, G:`late_published` | Post rule P, with source `automated`. |
| E10 | `sending` | `failed_retryable`, `rate_limited`, `failed_terminal`, `needs_reauth`, `assisted_pending` | W | none |
| E11 | `sending` | `reconciling` | W, L | For L: `OLD.lease_until < now()`. |
| E12 | `reconciling` | `published` | W, G:`late_published` | Post rule P, `automated`. |
| E13 | `reconciling` | `unknown_needs_review` | W | `attempt_count > 0`. |
| E14 | `failed_retryable` | `failed_terminal` | W | none |
| E15 | `unknown_needs_review` | `published` | G:`resolve_published`, G:`late_published` | Post rule P, `automated`. |
| E16 | `unknown_needs_review` | `queued` | G:`resolve_not_published` | `attempt_count < max_attempts`. |
| E17 | `unknown_needs_review` | `cancelled` | G:`cancel_unknown`, G:`operator_cancel` | none (L-4) |
| E18 | `failed_terminal` | `published` | G:`late_published` | Post rule P. Refused with `BP005` if the job is `tenant_mismatch`. |
| E19 | `quarantined` | `queued`, `cancelled` | G:`operator_release` (to `queued`), G:`operator_cancel` (to `cancelled`) | To `queued`: `NEW.last_error` is null (cleared on release). |
| E20 | `assisted_pending` | `published` | A | Post rule P, with source `assisted`. |
| E21 | `assisted_pending` | `cancelled` | A, W | none |
| E22 | `queued`, `paused`, `held`, `rate_limited`, `needs_reauth`, `failed_retryable` | `published` | G:`late_published` | Post rule P, `automated` (L-3). |
| E23 (round 7, D-6) | `failed_terminal` with `last_error->>'code' = 'tenant_mismatch'` | `queued` | G:`operator_release` | `NEW.last_error` is null. The owner's D-6 decision: "Permanent stop unless explicitly released by authorised platform staff." Exempt from the `BP005` lock, like E19. |

**Any other (from, to) pair is `BP001`.** That covers every pair of the 14 states not listed above, including every
edge out of `published` and `cancelled`, and every other edge out of `failed_terminal` and `quarantined`.

An allowed edge taken by a caller not listed in its row is `BP002`. So is any write at all by `ambiguous`, `other` or
`operator` callers. Operators act only through guard functions.

**Same-state updates** (`OLD.state = NEW.state`):
- **Open states:** allowed for A, W and L, subject to the column rules in §2.5.2 and the grants. L may change only
  `lease_owner` and `lease_until`. A and W may not change the lease columns (`BP002`), nor set a reserved
  `last_error` code (`BP006`, §2.11). G:`call_lease` may change only `lease_until` of a `sending` job (§2.11).
- **`published`, `cancelled`, `failed_terminal`, `quarantined`:** refused with `BP002` for every caller class, or
  with `BP005` when the job is `tenant_mismatch`.

**Tenant-mismatch lock (`BP005`).** If `OLD.last_error->>'code' = 'tenant_mismatch'`, every `UPDATE` is refused,
except E19 by G:`operator_release` or G:`operator_cancel` from `quarantined`, and E23 by G:`operator_release` from
`failed_terminal` (D-6, decided 2026-12-14). That includes updates by the table owner and by every other guard path.
An interim `failed_terminal` row with `tenant_mismatch` is therefore a permanent stop for every caller except
authorised platform staff, through `operator_release_quarantined_job` (AC-87). Before raising `BP005`, the trigger
issues the warning described in §2.7.

**Re-send authorisation (E01).** An `audit_events` row, visible under the job's tenant, with all of these:
- `event_type = 'publish_job.unknown_resolved'`, `entity_type = 'publish_job'` and `entity_id` = the job;
- `detail->>'outcome' = 'not_published'`;
- `(detail->>'publish_attempt_id')::uuid` = the `id` of the job's attempt whose `attempt_no = OLD.attempt_count`;
- `occurred_at >= ` that attempt's judge time `J = call_deadline_at + bp_publish_propagation_delay()`, as
  `connector-interface.md` §5.1 requires (spec change in phase B: the database cannot prove that E13 ran after `J`,
  so E01 checks `J` itself).

`audit_events_authz` lets only `guard` write this event type, so a row of this shape was written by
`resolve_unknown_publish_job`. That function writes it only from `unknown_needs_review`, which is entered only after
the judge time `J`. The authorisation counts only while it refers to the latest attempt. E01 makes a new latest
attempt, so one authorisation permits at most one send. Nothing is flagged or updated to "consume" it.
**No `reconciliation_events` row of any result can satisfy E01.** That is how the §5.8 marker stays inactive.

**Post rule P.** `NEW.platform_post_id IS NOT NULL`, and a `platform_posts` row exists, visible under the tenant, with
`id = NEW.platform_post_id`, `publish_job_id = NEW.id`, `tenant_id = NEW.tenant_id` and the required `source`. The
post must be inserted earlier in the same transaction. The deferred foreign key alone is not enough.

### 2.7 Triggers

| Trigger (on table) | Timing | Function (security) | Behaviour |
|---|---|---|---|
| `publish_jobs_transition_guard` (`publish_jobs`) | `BEFORE INSERT OR UPDATE`, for each row | `publish_jobs_transition_guard()` (invoker) | §2.5.2 and §2.6. |
| `publish_jobs_sending_has_intent` (`publish_jobs`) | `CONSTRAINT TRIGGER AFTER UPDATE DEFERRABLE INITIALLY DEFERRED`, for each row, `WHEN (NEW.state = 'sending' AND OLD.state <> 'sending')` | `publish_jobs_sending_has_intent()` (invoker) | The commit-time part of E01. Failure: `BP003` at `COMMIT`. |
| `publish_jobs_tenant_mismatch_watch` (`publish_jobs`) | `AFTER UPDATE`, for each row, when `state` or `last_error` changed and either the old or the new `last_error->>'code'` is `tenant_mismatch` | `publish_jobs_tenant_mismatch_watch()` (**definer**, owner `brandpilot_guard`, pinned `search_path`, no `PUBLIC` execute) | Inserts an `audit_events` row: `event_type = 'publish_job.tenant_mismatch_changed'`, `actor_kind = 'system'`, `entity_type = 'publish_job'`, `entity_id` = the job, and `detail` = `{old_state, new_state, old_error_code, new_error_code, path, db_session_user}`. Then calls `pg_notify('bp_security_alert', json)` with `{kind: "tenant_mismatch_change", job_id, tenant_id, old_state, new_state, path}`: IDs and states only. It runs under the caller's `app.tenant_id`. If that does not match the job's tenant, the insert fails RLS and the whole update rolls back (fail closed). |
| (inside `publish_jobs_transition_guard`) | — | — | On any refusal under the tenant-mismatch lock, it first runs `RAISE WARNING 'BP_SECURITY_ALERT tenant_mismatch_change job=% tenant=% caller=% attempted_state=%'`, then raises `BP005`. |
| `publish_attempts_guard` (`publish_attempts`) | `BEFORE INSERT OR UPDATE` | invoker | **Insert** (W only, else `BP002`): sets `started_at := now()`; requires `status = 'sending'` and a null `finished_at`; requires that the job is visible, in `sending`, with `attempt_count = NEW.attempt_no`, else `BP003`. **Update** (W, or `guard`): `id`, `tenant_id`, `publish_job_id`, `attempt_no`, `started_at` and `call_deadline_at` never change, and `request_fingerprint` and `finished_at` are set once (`BP004`). The status moves forward only: `sending` → `accepted`, `published`, `failed` or `unknown`; `accepted` → `published`, `failed` or `unknown`; `unknown` or `failed` → `published` (late); `published` is final. Anything else is `BP001`. |
| `publish_attempts_no_delete` (`publish_attempts`) | `BEFORE DELETE` | `forbid_mutation()` | `42501` |
| `publish_attempts_no_truncate` (`publish_attempts`) | `BEFORE TRUNCATE` | `forbid_mutation()` | `42501` |
| `reconciliation_events_no_mutation`, `reconciliation_events_no_truncate` | `BEFORE UPDATE OR DELETE`; `BEFORE TRUNCATE` | `forbid_mutation()` | `42501` |
| `platform_posts_guard` (`platform_posts`) | `BEFORE INSERT OR UPDATE` | invoker | **Insert:** `source = 'automated'` only by W or `guard`; `source = 'assisted'` only by A. Otherwise `BP006`. **Update:** `tenant_id`, `workspace_id`, `connected_account_id`, `publish_job_id`, `content_version_id`, `source` and `published_at` never change, and `platform_post_ref` is set once (`BP004`). |
| `audit_events_authz` (`audit_events`) | `BEFORE INSERT`. Its name sorts before `audit_events_chain`, so it fires first and the hash covers the forced values. | invoker | Always sets `occurred_at := now()`. **Reserved `event_type`s**, writable only by `guard`, otherwise `BP006`: `publish_job.unknown_resolved`, `publish_job.unknown_cancelled`, `publish_job.late_published`, `publish_job.operator_released`, `publish_job.operator_cancelled`, `publish_job.tenant_mismatch_changed`, `publish_job.duplicate_post_detected`. **`actor_kind` by caller class:** `app` may write `user`, `system` or `external`; `worker` may write `agent` or `system`; `guard` may write any. Anything else is `BP006`. `actor_kind = 'user'` from `app` requires `actor_ref` to be a `users` row with `status = 'active'` that has an unrevoked `memberships` row in `NEW.tenant_id`, else `BP006`. Callers of class `other` or `ambiguous` get `BP006`. |
| `approval_events_authz` (`approval_events`) | `BEFORE INSERT` | invoker | Sets `occurred_at := now()`. **Only `app` inserts**: `worker` has no grant, and every other class gets `BP006`. `actor_kind = 'user'` requires `actor_ref` to be an active member of the tenant (`BP006`). `actor_kind = 'external'` requires `external_link_id` to name an `external_approval_links` row of the same `approval_request_id` (`BP006`). |
| `approval_events_no_truncate` (`approval_events`) | `BEFORE TRUNCATE` | `forbid_mutation()` | `42501` |
| `approval_requests_guard` (`approval_requests`) | `BEFORE UPDATE` | invoker | `tenant_id`, `workspace_id`, `content_item_id`, `content_version_id`, `content_hash`, `requested_at` and `requested_by` never change (`BP004`). The status may change: `pending` → any other value; `approved` → `superseded` or `withdrawn`. Anything else, including any change out of `rejected`, `changes_requested`, `superseded`, `withdrawn` or `expired`, is `BP001`. |
| `jobs_transition_guard` (`jobs`) | `BEFORE INSERT OR UPDATE` | invoker | See below. |

**`jobs_transition_guard` in detail.**
- **Insert** (A, W): `state = 'queued'` or `BP001`. A null lease, null `started_at`, null `finished_at` and
  `version = 1`, or `BP003`.
- **Edges:**
  - J1 `queued` → `running`: L only. The lease must be set and `started_at` must be `now()`.
  - J2 `running` → `succeeded`, `failed`, `partially_succeeded` or `cancelled`: W, and L for `failed` only. `NEW`
    must have a null lease (`BP003`).
  - J3 `queued` → `cancelled`: A or W.
  - Every other pair is `BP001`. The terminal states are `succeeded`, `failed`, `cancelled` and
    `partially_succeeded`.
- **Version:** if the state changes, `NEW.version` must equal `OLD.version + 1`. If it does not, `NEW.version` must
  equal `OLD.version`. Either failure is `BP003`.
- **Columns that never change (`BP004`):** `id`, `tenant_id`, `workspace_id`, `kind`, `created_by_kind`,
  `created_by_ref`, `correlation_id`, `created_at`, `expires_at` and `scheduled_for`. `started_at` changes only on J1.
- **Same-state updates while `running`:** W may change `progress_done`, `progress_total`, `result` and `error`. W may
  change `lease_until` only if `lease_owner` is unchanged and not null.

### 2.8 Guard functions (owner `brandpilot_guard`)

All of them are `LANGUAGE plpgsql VOLATILE SECURITY DEFINER`, `SET search_path = pg_catalog, public, pg_temp`, with
`REVOKE ALL … FROM PUBLIC`. Each one:
- sets `brandpilot.transition_path` first and resets it before returning;
- runs under the caller's `app.tenant_id` with RLS, because `brandpilot_guard` is `NOBYPASSRLS`;
- returns **zero rows** when the job or attempt is not visible under the current context, including when no context
  is set (the API maps that to `404`);
- locks the job row (`FOR UPDATE`) before it checks state;
- writes the outbox row `publish_job.state_changed` (`events.md`) for every state change it makes.

| Function | EXECUTE | Required context |
|---|---|---|
| `resolve_unknown_publish_job` | `brandpilot_app` | `app.tenant_id` = the job's tenant |
| `cancel_unknown_publish_job` | `brandpilot_app` | same |
| `record_reconcile_event` | `brandpilot_worker` | round 7: the bound execution context for that job and nonce (§2.12.5) |
| `record_late_published` | `brandpilot_worker` | round 7: an execution context bound to the attempt's tenant (§2.12.5) |
| `operator_release_quarantined_job`, `operator_cancel_publish_job` | `brandpilot_operator` | same, found with `operator_locate_publish_job` (§2.8.7) |

#### 2.8.1 `resolve_unknown_publish_job(p_job_id uuid, p_expected_attempt_count integer, p_actor_user_id uuid, p_outcome text, p_platform_post_url text, p_note text) RETURNS TABLE (job_id uuid, state text, publish_attempt_id uuid, audit_event_id uuid)`

This is the resolve-unknown authorisation writer (L-1, L-2).

- **Arguments (`22023`):**
  - `p_outcome IN ('published', 'not_published')`;
  - `p_note` is 3 to 1000 characters (matching `UnknownOutcomeResolution`);
  - for `published`, `p_platform_post_url` is required, at most 2048 characters, and starts with `https://`;
  - for `not_published`, it must be null;
  - every other argument is non-null.
- **Conflicts (`BP409`):**
  - the job's `state <> 'unknown_needs_review'`;
  - or `attempt_count <> p_expected_attempt_count`;
  - or `last_error->>'code' = 'tenant_mismatch'`;
  - or the outcome is `not_published` and `attempt_count >= max_attempts`.
- **Actor (`BP403`):** `p_actor_user_id` must be an active `users` row, with an unrevoked membership in the job's
  tenant that is either `tenant_owner` or a role in the **resolver set** on the job's workspace. The recommended
  resolver set is `workspace_admin` and `approver` (decision D-3).
- **Effect when the outcome is `not_published`** (path `resolve_not_published`):
  - an `audit_events` row: `event_type = 'publish_job.unknown_resolved'`, `actor_kind = 'user'`,
    `actor_ref = p_actor_user_id`, `workspace_id`, `entity_type = 'publish_job'`, `entity_id` = the job, and
    `detail = {outcome, publish_attempt_id, attempt_no, note}`. `publish_attempt_id` is derived here as the attempt
    with `attempt_no = attempt_count`;
  - a `reconciliation_events` row with `result = 'resolved'` for that attempt;
  - every open `unknown_outcome` or `dead_letter` escalation for the job set to `resolved`, with `resolved_by` = the
    actor;
  - the job moves to `queued` (E16), with the lease and `next_attempt_at` cleared.
- **Effect when the outcome is `published`** (path `resolve_published`): the same audit row, reconciliation row and
  escalation updates, plus:
  - a `platform_posts` row with `source = 'automated'`, `platform_url = p_platform_post_url`, and `published_at` =
    the latest attempt's `started_at`;
  - the latest attempt's status set to `published`;
  - the job moves to `published` (E15), with `platform_post_id` set.
- **Returns** one row, or zero rows if the job is not visible.

#### 2.8.2 `cancel_unknown_publish_job(p_job_id uuid, p_expected_attempt_count integer, p_actor_user_id uuid, p_reason text) RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)`

Outcome (c) of a human resolution, by a tenant admin (L-4).

- **Arguments:** `p_reason` is 3 to 500 characters (`22023`).
- **Conflicts:** the same state and attempt-count `BP409` rules as §2.8.1.
- **Actor (`BP403`):** `tenant_owner`, or `workspace_admin` of the job's workspace (decision D-3).
- **Effect** (path `cancel_unknown`):
  - an audit row `publish_job.unknown_cancelled` (`actor_kind = 'user'`, with the reason);
  - the open escalations resolved;
  - the job moves to `cancelled` (E17).
- The API does not call this function until the contract PR lets `:cancel` accept `unknown_needs_review` (§7, P-4).

#### 2.8.3 `record_reconcile_event(p_job_id uuid, p_owner text, p_result text, p_search_started_at timestamptz, p_platform_post_id uuid, p_detail jsonb) RETURNS TABLE (reconciliation_event_id uuid, checked_at timestamptz)`

The reconciler's only way to write `reconciliation_events` (G-B15-10).

- **Arguments (`22023`):**
  - `p_result IN ('matched', 'missing_on_platform', 'drift', 'needs_human')`. The value `resolved` is reserved for
    §2.8.1;
  - `p_detail` is a JSON object of at most 4096 bytes;
  - `p_owner` has the nonce format from §2.4.
- **Zero rows** unless the job is visible, `state = 'reconciling'`, `lease_owner = bp_lease_digest(p_owner)` and `lease_until > now()`.
- **Attempt:** always the latest attempt (`attempt_no = attempt_count`), derived in the function.
- **`missing_on_platform`:** `p_search_started_at` must be non-null and satisfy `call_deadline_at +
  bp_publish_propagation_delay() <= p_search_started_at <= clock_timestamp()`, or the function raises `22023` with
  the message prefix `search started before judge time` or `search start in the future`. The row's `checked_at` is
  `p_search_started_at`.
- **Other results:** `checked_at = now()`, and `p_search_started_at` is ignored.
- **`matched` and `drift`:** `p_platform_post_id` must name a visible `platform_posts` row of this job (`22023`).
- **Writes nothing else.** It moves no state. The worker takes E12 or E13 itself. No object reads a
  `missing_on_platform` row to permit a send.

#### 2.8.4 `record_late_published(p_attempt_id uuid, p_platform_post_ref text, p_platform_url text) RETURNS TABLE (job_id uuid, outcome text, platform_post_id uuid)`

Records a late `Published` (round 2, L3, and L-3).

- **Arguments:** `p_platform_post_ref` is required (`22023`).
- **Zero rows** if the attempt is not visible.
- **Outcomes** (path `late_published` in every case):

| Job at the time | `outcome` | What it writes |
|---|---|---|
| Already `published`, with this `platform_post_ref` | `already_recorded` | No change. |
| Already has a post with a different ref | `duplicate_post` | An audit row `publish_job.duplicate_post_detected` (both refs in `detail`), a `dead_letter` escalation, and `RAISE WARNING 'BP_SECURITY_ALERT duplicate_post job=%'`. This is a `CLAUDE.md` §7 stop condition. |
| `quarantined`, or any job that is `tenant_mismatch`, or `cancelled` | `recorded_state_kept` | A `platform_posts` row (`automated`), the attempt set to `published`, and an audit row `publish_job.late_published`. **The `publish_jobs` row is not updated.** For `tenant_mismatch` jobs it also raises the warning from §2.7 (`BP_SECURITY_ALERT late_published_on_mismatch`). |
| Any other state | `published` | The post, the attempt set to `published`, the job moved to `published` by E09, E12, E15, E18 or E22 with `platform_post_id` set, open `unknown_outcome` and `dead_letter` escalations resolved, and the audit row. |

#### 2.8.5 `operator_release_quarantined_job(p_job_id uuid, p_operator_ref text, p_reason text) RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)`

- **Arguments (`22023`):** `p_operator_ref` is 2 to 128 characters; `p_reason` is 3 to 500 characters.
- **Conflict:** `BP409` unless the job is `quarantined`, or (round 7, D-6) `failed_terminal` with
  `last_error->>'code' = 'tenant_mismatch'` (edge E23). The audit row's `detail` also records `previous_state` and
  the cleared `last_error`. `operator_cancel_publish_job` still refuses such a row (`BP409`), because it is already
  stopped.
- **Effect** (path `operator_release`):
  - the job moves to `queued` (E19), with `last_error`, the lease and `next_attempt_at` cleared;
  - an audit row `publish_job.operator_released` (`actor_kind = 'system'`, `actor_ref` null, `detail = {operator_ref,
    reason, db_session_user}`);
  - the watch trigger fires (§2.7).
- A released job runs §5.5 again from step 1. Because `attempt_count > 0` where an attempt exists, it reconciles
  first.

#### 2.8.6 `operator_cancel_publish_job(p_job_id uuid, p_operator_ref text, p_reason text) RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)`

- Same arguments as §2.8.5. `BP409` unless the job is `quarantined` or `unknown_needs_review`.
- **Effect** (path `operator_cancel`): the job moves to `cancelled` (E17 or E19). An audit row
  `publish_job.operator_cancelled`. Open escalations resolved.
- An interim `failed_terminal` row with `tenant_mismatch` is **not** accepted (`BP409`).

#### 2.8.7 `operator_locate_publish_job(p_job_id uuid) RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid, state text)`

- Owner **`brandpilot_lookup`** (it is a pre-tenant read). EXECUTE: `brandpilot_operator` only.
- Returns the row only when `state IN ('quarantined', 'unknown_needs_review', 'failed_terminal')`, and zero rows
  otherwise.
- The operator then runs `SET LOCAL app.tenant_id` to the returned tenant and calls §2.8.5 or §2.8.6.

### 2.9 Grants after the migration

Tables not listed keep their baseline grants. "—" means no privilege.

| Table | `brandpilot_app` | `brandpilot_worker` | `brandpilot_guard` |
|---|---|---|---|
| `publish_jobs` | `SELECT`, `INSERT`, `UPDATE (state, version, next_attempt_at, last_error, policy_decision_id, assisted_task_id, platform_post_id)` | `SELECT`, `INSERT`, `UPDATE (state, version, attempt_count, next_attempt_at, last_error, policy_decision_id, assisted_task_id, platform_post_id)` (no lease columns: round 5) | `SELECT`, `UPDATE (state, version, last_error, lease_owner, lease_until, next_attempt_at, platform_post_id)` |
| `publish_attempts` | `SELECT` | `SELECT`, `INSERT`, `UPDATE (status, error_class, platform_code, finished_at, request_fingerprint)` | `SELECT`, `UPDATE (status, finished_at)` |
| `platform_posts` | `SELECT`, `INSERT` | `SELECT`, `INSERT`, `UPDATE (state, last_reconciled_at, platform_url, platform_post_ref)` | `SELECT`, `INSERT`, `UPDATE (platform_post_ref)` (round 5, F-4) |
| `reconciliation_events` | `SELECT` | `SELECT` | `SELECT`, `INSERT` |
| `audit_events` | `SELECT`, `INSERT` (guarded) | `SELECT`, `INSERT` (guarded) | `SELECT`, `INSERT` |
| `approval_requests` | `SELECT`, `INSERT`, `UPDATE (status, reviewers, decided_at, decided_by, policy_decision_id, version)` | `SELECT` | — |
| `approval_events` | `SELECT`, `INSERT` (guarded) | `SELECT` | — |
| `escalation_events` | `SELECT`, `INSERT`, `UPDATE (state, resolved_at, resolved_by)` | same as app | `SELECT`, `INSERT`, `UPDATE (state, resolved_at, resolved_by)` |
| `jobs` | `SELECT`, `INSERT`, `UPDATE (state, version, error, finished_at)`, `DELETE` | `SELECT`, `INSERT`, `UPDATE (state, version, progress_done, progress_total, result, error, finished_at, lease_owner, lease_until, next_attempt_at)`, `DELETE` | — |
| `outbox_events` | baseline | baseline | `INSERT` |
| `memberships`, `users` | baseline | baseline | `SELECT` |

**Other grants:**
- **`brandpilot_lookup`:** `SELECT` on its baseline tables plus `jobs`. `UPDATE (lease_owner, lease_until, state,
  version, updated_at)` on `publish_jobs`. `UPDATE (lease_owner, lease_until, state, version, started_at,
  finished_at, error)` on `jobs`. No table-level `UPDATE`, and no `INSERT` or `DELETE` anywhere.
- **`brandpilot_operator`:** `USAGE` on schema `public` and `EXECUTE` on the three operator functions. Nothing else.
- **Database:** `REVOKE TEMPORARY ON DATABASE <current database> FROM PUBLIC`. This is run with `format(…,
  current_database())` and needs the database owner (§5.4). No `brandpilot_*` role holds `TEMPORARY`.
- **Sequences:** `brandpilot_guard` gets `USAGE` on the sequences of the tables it inserts into.
- **Removed:** `DELETE` on `publish_jobs`, `publish_attempts`, `platform_posts`, `reconciliation_events`,
  `approval_requests` and `escalation_events` is revoked from app and worker. The table-level `UPDATE` on the tables
  above is replaced by the column lists.

### 2.11 Round 5 changes (PR #3 security and reviewer findings)

Normative. Earlier sections are updated to match; where any text still differs, this section governs.

- **Reserved error codes (security F-1).** `publish_jobs_transition_guard` refuses with `BP006` (`forged_record`) any
  update that makes `last_error->>'code'` become a reserved code (today only `tenant_mismatch`), unless the update is
  E03 by W. This holds for same-state updates too. So the app can never set it, and the only way into the lock is
  quarantine, which the operator functions release or cancel.
- **Locked rows are skipped, not raised (F-1).** `claim_publish_job`, `claim_reconcile_job`, `lease_due_publish_jobs`
  and `due_reconcile_job_ids` exclude rows with `last_error->>'code' = 'tenant_mismatch'`. The by-ID claims return
  zero rows with no message (AC-3). The sweep warns `BP_SECURITY_ALERT tenant_mismatch_due_skipped` for due locked rows.
- **Legacy rows (F-1).** Up step 6b moves every open job that already carries `tenant_mismatch` (the baseline let the
  app set it) to `quarantined`, with an audit row `schema.b15_up_quarantined` (`actor_kind = 'system'`, detail
  `{original_state, last_error, version, db_session_user}`), so an operator can release or cancel it. `failed_terminal`
  rows keep their state (D-6). With these two rules no other operator path is needed.
- **Leases (security F-2).**
  - The worker has no `UPDATE` on `lease_owner` or `lease_until` (`42501`). Only the claim functions start a lease.
  - Every state change by A or W releases the lease (the trigger sets both columns to null), except E01.
  - E01 keeps the claim lease unchanged and checks `OLD.lease_until > clock_timestamp()`.
  - New trigger **`publish_attempts_set_call_lease`** (`AFTER INSERT ON publish_attempts`, `SECURITY DEFINER`, owner
    `brandpilot_guard`, path `call_lease`): sets the job's `lease_until = NEW.call_deadline_at + interval '30 seconds'`
    when the job is `sending` with `attempt_count = NEW.attempt_no` and a lease owner. The 30 s is the Proposed lease
    margin (G7). Like the tenant-mismatch watch, it is a definer trigger and is not in self-check item 9's list.
  - E06 by W requires `next_attempt_at IS NULL OR <= now()`.
  - **Round 6 (security R2-3):** while a job is `rate_limited` or `failed_retryable` with a non-null
    `next_attempt_at`, an A/W update may only move `next_attempt_at` later. Clearing it or moving it earlier raises
    `BP003 transition_guard_failed: next_attempt_at of a waiting job only moves later`, so back-off cannot be skipped
    by two statements.
  - The database cannot tell which worker holds a live lease, so the worker fences every write with
    `WHERE lease_owner = bp_lease_digest(<its nonce>)` (follow-up B15-F2w; digest since round 8, §2.14.3).
- **Late Published after a human `published` resolution (security F-4).** In `record_late_published`, if the job's
  post has a null `platform_post_ref` and the attempt is `published`, the function sets the ref (set once) and
  returns `already_recorded`, with no alert. Any other differing ref is still `duplicate_post`.
- **`platform_post.recorded` (reviewer 6).** `resolve_unknown_publish_job` (`published`) and `record_late_published`
  (outcomes `published` and `recorded_state_kept`) write an outbox row `platform_post.recorded` (`aggregate_type =
  'platform_post'`, payload `{platform_post_id, publish_job_id, connected_account_id, source: 'automated',
  published_at}`) in the same transaction as the post.
- **Operator cancel of an unknown outcome** notifies `bp_security_alert` with `kind = 'operator_cancel_unknown'`
  (D-4 condition).
- **Pinned helpers (security F-6, round 6 R2-5).** `forbid_mutation`, `chain_append_only_row`, `touch_updated_at`,
  `media_assets_lock_provenance` and `chain_policy_decision_row` get `SET search_path = pg_catalog, public, pg_temp`; down resets them.
  `app_tenant_id()` is not pinned (follow-up B15-F6c).
- **Capability keys (reviewer 3).** See §2.2 and P-5.
- **Down (security F-3, round 6 R2-1).** See §5.5 step 1. With tenant data, down needs the acknowledgement in
  **every** mode; map mode only chooses how quarantined rows are mapped and is not an acknowledgement.

New acceptance criteria for these rules:

**AC-59 A locked row never stops the sweep.** With `JA_DUE` given `last_error.code = 'tenant_mismatch'` by the
superuser fixture: `lease_due_publish_jobs` as worker leases `JB_DUE` (tenant B) and not `JA_DUE`, and stderr has
`BP_SECURITY_ALERT tenant_mismatch_due_skipped`; `claim_publish_job(JA_DUE, …)` returns zero rows with an empty stderr.

**AC-60 Nobody but quarantine sets the reserved code.** As app and as worker, a same-state update setting
`last_error = '{"code":"tenant_mismatch"}'` on `JA_DUE` raises `BP006`; E04 setting it raises `BP006`; E03 by the
worker succeeds. Up moves a pre-up open job with that code to `quarantined` and writes `schema.b15_up_quarantined`.

**AC-61 Leases come only from the claim functions.** As worker: `UPDATE publish_jobs SET lease_owner = …` or
`lease_until = …` raises `42501`. After a claim, E01 that changes `lease_until` cannot be written (`42501`); E01 plus
the intent row commits, and the job's `lease_until = call_deadline_at + 30 s`. A claim with a 30 s lease, then
`BEGIN`, a 31 s wait and E01 raises `BP003`. E10 leaves the job with a null lease. E06 by the worker before
`next_attempt_at` raises `BP003`.

**AC-62 A resolved post is not a duplicate.** After `resolve_unknown_publish_job(JA_UNKNOWN, …, 'published', url, …)`,
`record_late_published(<its attempt>, 'ref-X', NULL)` returns `already_recorded` with no warning, and the post's ref
is `ref-X`; a second call with `'ref-Y'` returns `duplicate_post`. Each of the two guard paths that records a post
writes one `platform_post.recorded` outbox row.

**AC-63 Back-off only moves later (round 6).** As worker, on a `failed_retryable` job with `next_attempt_at = now() +
1 h`: `SET next_attempt_at = NULL` and `SET next_attempt_at = now()` each raise `BP003`; `SET next_attempt_at =
next_attempt_at + 1 min` succeeds; E06 then still raises `BP003`.

**AC-64 Every function pins `search_path` (round 6).** After up, every function in `public` that is not an extension
member, except `app_tenant_id()`, has `search_path=pg_catalog, public, pg_temp` in `proconfig`. As owner, `ALTER
FUNCTION chain_policy_decision_row() RESET search_path` then `SELECT security_self_check()` raises `BP901` naming the
function. Roll back.

### 2.12 Worker execution context (D-5 owner condition, round 7)

The owner accepted D-5 in principle on a condition. A guessed ID must not let a worker take arbitrary work. The
database establishes the job's tenant context and its execution authority atomically, and every later operation
stays inside that context. This section is the design; AC-65 to AC-79 test it. Until phase 2 lands, §2.3, §2.4 and
§2.8 describe the current code.

#### 2.12.1 Scope: one context per transaction, renewed from the lease

- **Choice.** A context belongs to one transaction: its top-level `pg_current_xact_id()` and its backend
  (`pg_backend_pid()`).
  - A claim creates the context in the same statement that sets the lease.
  - It ends when that transaction commits or rolls back, and a rolled-back savepoint also removes it.
- **Work that spans transactions** (claim, then a later write-intent transaction, then the result transaction) uses
  the lease as the lasting authority.
  - Each later transaction starts with `bind_publish_job` or `bind_job` (§2.12.4).
  - The bind re-checks, in one statement, that the caller presents the lease's nonce and that the lease is live by
    `clock_timestamp()`. It then creates that transaction's context and locks the job row.
- **Rejected: a context per lease, with a session check.**
  - With a connection pooler, a session-scoped context would carry over to the next client of the same connection.
  - Backend PIDs are reused.
  - A context that outlives its transaction needs cleanup when the worker crashes.
  - A per-transaction context has none of these problems. Rollback removes it automatically, and it matches the
    rule in §0 that a claim is the first statement of a fresh transaction.
- **What a guessed ID gets.**
  - A guessed *due* job ID still claims that job (D-016 payloads carry IDs only). The claim returns only the job's
    own tenant context, and with it only the job's own next step (§2.12.5).
  - It gives no authority over any other job or tenant, and the worker cannot change the context afterwards. That
    is why it is not "arbitrary work".
  - A guessed ID of a job that is already leased gets nothing: binding to it needs the lease's nonce (128 bits or
    more, §2.4).

#### 2.12.2 Table `worker_execution_contexts` (new; `UNLOGGED`)

| Column | Type | Notes |
|---|---|---|
| `xact_id` | `xid8` | Primary key. `pg_current_xact_id()` of the bound transaction, so there is at most one context per transaction. |
| `backend_pid` | `integer NOT NULL` | `pg_backend_pid()` |
| `kind` | `text NOT NULL` | `CHECK (kind IN ('publish_job', 'job'))` |
| `publish_job_id` | `uuid` | Set when `kind = 'publish_job'` |
| `job_id` | `text` | Set when `kind = 'job'`. A CHECK requires exactly one of the two job columns. |
| `tenant_id` | `uuid NOT NULL` | The job's tenant, read by the definer function and never taken from the caller |
| `workspace_id` | `uuid` | The job's workspace |
| `owner_digest` | `text NOT NULL` | `bp_lease_digest` of the claim's `p_owner` (renamed from `owner_nonce` in round 8, §2.14.3) |
| `bound_at` | `timestamptz NOT NULL DEFAULT clock_timestamp()` | |

**Owner and privileges.**
- The owner is `brandpilot_lookup`.
- RLS is enabled and forced, with one deny-all policy `worker_execution_contexts_deny` (`USING (false) WITH CHECK
  (false)`; round 7 phase 2, so that self-check item 1 holds for every table with a `tenant_id`), and there is
  `REVOKE ALL … FROM PUBLIC`. No other role is granted (accepted residual: `brandpilot_migrator`, a member of
  `brandpilot_lookup` for ownership, can reach it too; it is the DDL principal and can already alter policies and
  triggers, and its credentials stay out of every runtime).
- Only the lookup-owned definer functions in §2.12.4 write it.
- `UNLOGGED` is safe here, because no context outlives its transaction.

**Cleanup.** A committed transaction leaves a dead row, which never matches again because its `xact_id` is never
current again.
- Each claim and bind function deletes up to 100 rows with `xact_id < pg_snapshot_xmin(pg_current_snapshot())`,
  which are rows of finished transactions.
- `lease_due_publish_jobs` deletes up to 1000 such rows.
- Down drops the table.

#### 2.12.3 How tenant context is resolved

| Object | Definition | EXECUTE |
|---|---|---|
| `bp_is_worker_session() RETURNS boolean`, `LANGUAGE sql STABLE`, pinned | True when `session_user` is a member of `brandpilot_worker` and is not a superuser. It uses `session_user`, not `current_user`, so it stays true inside every definer function a worker calls. A worker login cannot change `session_user`. A login that is in both `brandpilot_app` and `brandpilot_worker` counts as a worker session (the strict reading). | `PUBLIC` |
| `bp_bound_tenant() RETURNS uuid`, `LANGUAGE sql STABLE SECURITY DEFINER`, owner `brandpilot_lookup`, pinned | The `tenant_id` of the `worker_execution_contexts` row with `xact_id = pg_current_xact_id_if_assigned()` and `backend_pid = pg_backend_pid()`, or null. It reveals only the caller's own transaction's context. | `brandpilot_app`, `brandpilot_worker`, `brandpilot_guard`, `brandpilot_operator`, `brandpilot_migrator` (phase 2: not `PUBLIC`, because self-check item 3 forbids a `PUBLIC` definer). These are the roles whose queries meet the RLS policies; PostgreSQL checks EXECUTE even on a `CASE` branch that is not taken. |
| `bp_assert_worker_context(p_publish_job_id uuid, p_job_id text) RETURNS text`, `LANGUAGE plpgsql STABLE`, invoker, pinned (phase 2) | The §2.12.5 checks 1 to 3, used by the triggers and guard functions. Outside a worker session it returns null and checks nothing. Otherwise it raises `BP007` (GUC mismatch, with the `BP_SECURITY_ALERT worker_context_violation` warning; no context; not the bound job, when an argument is non-null) or returns the bound `owner_digest`. | `PUBLIC` |
| `bp_claim_begin(p_require_worker boolean, p_cleanup integer) RETURNS void`, `SECURITY DEFINER`, owner `brandpilot_lookup`, pinned (phase 2) | The shared start of every claim, bind and sweep: the worker-session check, the "already bound" check, and the cleanup of up to `p_cleanup` finished contexts. | none (called only by the lookup-owned functions) |
| `bp_worker_context() RETURNS TABLE (kind text, publish_job_id uuid, job_id text, tenant_id uuid, workspace_id uuid, owner_digest text)`, same attributes | The same row, in full, or zero rows | `brandpilot_worker`, `brandpilot_guard` |
| `app_tenant_id()` (baseline; **changed**) | `SELECT CASE WHEN bp_is_worker_session() THEN bp_bound_tenant() ELSE <baseline expression over app.tenant_id> END`. It stays `LANGUAGE sql STABLE` and unpinned, so that it can still be inlined (B15-F6c). Phase 2 measures the cost in the claim and sweep plans and records the result in B15-F6c. | baseline |

Consequences:
- **RLS.** Every policy compares `tenant_id = app_tenant_id()`.
  - In a worker session that means the bound tenant. That covers reads, `INSERT … WITH CHECK` and `UPDATE`, on
    every tenant table, including inside guard functions called by the worker.
  - A worker transaction with no context sees no tenant row and can write none.
- **The GUC.** `app.tenant_id` is **ignored** in a worker session.
  - In a worker session, if `app.tenant_id` is non-empty and differs from the bound tenant, or is set when there
    is no context, every guarded write raises `BP007 worker_context_violation: app.tenant_id differs from the
    bound tenant`. A guarded write means any write checked by a §2.7 trigger with caller class W, and any guard
    function called from a worker session.
  - Before that error, it raises `WARNING 'BP_SECURITY_ALERT worker_context_violation …'`.
  - This applies whether the GUC was set with `SET`, `SET LOCAL`, or `set_config(…, true|false)`.
  - Reads stay confined to the bound tenant whatever the GUC says.
  - Setting it to the bound tenant, or to `''`, is harmless.
- **App, operator, migrator.** Unchanged: they keep the GUC model.
  - The app's tenant comes from the authenticated API request. Binding it to the user's session is B15-F5, an
    interface change with its own story.
  - The operator path is audited per call (§2.8.5).
  - Changing either model is not needed for the owner's condition, which is about workers.

#### 2.12.4 Establishing a context

All the functions in this section follow the §2.4 conventions:
- owner `brandpilot_lookup`, `SECURITY DEFINER`, pinned;
- `REVOKE ALL … FROM PUBLIC`, and EXECUTE for `brandpilot_worker` only;
- the same argument checks (`22023`).

Every claim and bind first checks the current transaction:
- **Already bound** (any context) → `BP007 worker_context_violation: transaction already bound`. The check runs
  before any row is read or leased, so a refused claim changes nothing. The one exception is a bind repeated with
  the same `(job, nonce)`, which returns the same row again.
- **Not called from a worker session** → `BP007`.

| Function | Effect on context |
|---|---|
| `claim_publish_job`, `claim_reconcile_job` (§2.4.1, §2.4.2; **changed**) | When the claim returns its row, the same statement inserts a context with `kind = 'publish_job'`, the job's tenant and workspace, and `owner_digest = bp_lease_digest(p_owner)`. Zero rows means no context. |
| `claim_job` (§2.4.3; **changed**) | The same, with `kind = 'job'`. |
| `lease_due_publish_jobs`, `sweep_expired_job_leases`, `due_reconcile_job_ids` (**changed**) | They create no context. They raise `BP007` in a bound transaction, because sweeps run in their own transaction. Rows they lease are later bound with `bind_publish_job`. |
| **`bind_publish_job(p_job_id uuid, p_owner text) RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid, state text)`** (new) | Locks the job row (`FOR NO KEY UPDATE`, waiting at most the session's `lock_timeout`). If `lease_owner = bp_lease_digest(p_owner) AND lease_until > clock_timestamp()`, it inserts the context and returns one row. Otherwise it returns zero rows, creates no context and sends no message, and the result looks the same whatever the reason. While the bound transaction is open, the lock makes every claim of that job return zero rows (`SKIP LOCKED`), so no other worker can take the lease over mid-transaction. |
| **`bind_job(p_job_id text, p_owner text) RETURNS TABLE (job_id text, tenant_id uuid, workspace_id uuid, kind text, version integer)`** (new) | The same, for a `running` `jobs` row. |

#### 2.12.5 What the context permits

In a worker session, these checks are added to the §2.7 triggers and §2.8 guard functions, in this order:
1. GUC mismatch, as in §2.12.3 (`BP007`).
2. No context (`BP007`).
3. Job confinement (`BP007 worker_context_violation: not the bound job`):
   - an `UPDATE` of `publish_jobs` with `id <> publish_job_id`;
   - an `INSERT` or `UPDATE` of `publish_attempts` or `platform_posts` with `publish_job_id <>` the bound job;
   - an `UPDATE` of `jobs` with `id <>` the bound `job_id`;
   - any of these when the context's `kind` is the other kind.
   - `INSERT` of `publish_jobs` and `jobs` rows, and writes to `escalation_events`, `audit_events` and
     `outbox_events`, are confined to the bound tenant by RLS only.
4. Lease ownership: `BP003 transition_guard_failed: lease held by another claim`.
   - Every W edge out of a leased state must satisfy `OLD.lease_owner = owner_digest`. These are the edges out of
     `queued`, `sending` and `reconciling`: E01, E02, E03, E04, E08 from `queued`, E10, E11, E12 and E13.
   - So does every W `jobs` edge out of `running`.
   - E01 also keeps its `clock_timestamp()` check.
   - W edges out of unleased states (E05, E06, E07, E08 from other states, E14, E21) need only job confinement.
     The worker can reach them only on its bound job, in the same transaction as an earlier leased edge.
   - This closes the residual in follow-up B15-F2w: a stale worker can no longer take E01 under another worker's
     lease.

Guard functions called from a worker session:
- **`record_reconcile_event`:** `p_job_id` must be the bound job and `p_owner` the bound nonce, or it raises `BP007`.
  The function's own lease check is unchanged.
- **`record_late_published`:** the transaction must be bound to the attempt's tenant. An attempt of another tenant
  is invisible, so the call returns zero rows. If the context is `kind = 'publish_job'`, the attempt's job must be
  the bound job, or the call raises `BP007`.
  - A late result for a job that has no live lease is recorded from a transaction bound to the generic `jobs` row
    that carries it, for example a webhook job claimed with `claim_job`. That keeps it inside that job's tenant.
  - Which `jobs.kind` may do this is follow-up B15-F8 (`bp-integrations`).
- **Guard functions called by the app or the operator:** unchanged (GUC model).

#### 2.12.6 Lifetime summary

| Event | Context after it |
|---|---|
| A claim or bind returns a row | bound, for this transaction |
| A claim or bind returns zero rows | unchanged; none, if there was none |
| `COMMIT` | gone; the next transaction is unbound until it claims or binds |
| `ROLLBACK`, or `ROLLBACK TO SAVEPOINT` taken before the claim | gone, together with the lease that the claim set |
| A second claim, or a bind of a different job or nonce, in the same transaction | `BP007`; the first context is unchanged |
| `SET` or `set_config` of `app.tenant_id` | unchanged; guarded writes raise `BP007` while the GUC differs |
| The lease expires during the transaction | still bound. E01 raises `BP003`, by `clock_timestamp()`. No other worker can claim the job while the row lock is held. |
| The lease expired between transactions and another worker claimed the job | the stale worker's bind returns zero rows, so it gets no context |
| A pooled connection is handed to another client | new transaction, new `xact_id`; no context carries over |

### 2.13 Permanent rollback audit (D-7 owner condition, round 7)

The owner accepted D-7 in principle on a condition. The acknowledgement must need an explicit, authorised action and
must leave an audit record. It must never become an ordinary application-level way round the database's
protections. Every committed down of `0002` leaves one record that down cannot remove, and app and worker cannot
forge or delete it. AC-80 to AC-86 test this.

#### 2.13.1 A separate, forward-only migration

- **`db/migrations/0001a_rollback_audit.up.sql`** is one transaction with no down file. It is applied after
  `0001_baseline.sql` and before `0002`.
  - Running it a second time raises `BP900 down_refused: 0001a already applied`.
  - `0002_schema_b15.down.sql` raises `BP900 rollback_audit_missing` if it is absent. **Phase 2:** `0002` up does
    not require it. The property that matters, no down without a permanent record, is enforced by down itself,
    and self-check item 12 checks the audit's integrity whenever it is installed.
  - `0002` down never alters, drops or revokes anything in it, and re-up never touches it. Its rows therefore
    survive both down and re-up.
- **Objects it creates:**
  - **Role `brandpilot_audit_owner`:** `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT`, with no
    members. Created with `IF NOT EXISTS` logic, and never dropped.
    - PostgreSQL 16 gives the role that creates it `ADMIN OPTION` on it.
    - In production DevOps therefore runs `0001a` as the bootstrap superuser, so that `brandpilot_migrator` holds no
      `ADMIN` on the owner role.
    - The test harness runs it as `brandpilot_migrator`, and that residual is recorded as B15-F7.
  - **Schema `bp_audit`:** owner `brandpilot_audit_owner`, `REVOKE ALL … FROM PUBLIC`, and `USAGE` for
    `brandpilot_migrator` only.
- The §4.7 `dump` covers schema `public` only, so `0001a` is part of the baseline that `dump` compares down against.
  §4.3 loads it.

#### 2.13.2 Table `bp_audit.schema_rollback_events`

| Column | Type | Value |
|---|---|---|
| `id` | `bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | |
| `recorded_at` | `timestamptz NOT NULL` | `clock_timestamp()` |
| `txn_started_at` | `timestamptz NOT NULL` | `now()` |
| `xact_id` | `xid8 NOT NULL` | `pg_current_xact_id()` of the down transaction |
| `migration` | `text NOT NULL` | `CHECK (migration = '0002_schema_b15')` |
| `database_name` | `text NOT NULL` | `current_database()` |
| `session_user_name` | `text NOT NULL` | `session_user` (the named login) |
| `current_user_name` | `text NOT NULL` | `current_user` |
| `backend_pid` | `integer NOT NULL` | `pg_backend_pid()` |
| `client_addr` | `inet` | `inet_client_addr()` (null over a socket) |
| `application_name` | `text` | `left(current_setting('application_name'), 64)` |
| `mode` | `text NOT NULL` | `CHECK (mode IN ('refuse', 'map'))` |
| `acknowledged` | `boolean NOT NULL` | true when the acknowledgement was set and correct |
| `ack_value` | `text` | the acknowledgement string when `acknowledged`, otherwise null. It is a fixed public phrase, not a secret. |
| `ack_source` | `text` | `'session'` when `acknowledged`. Phase 2: `pg_settings` does not list placeholder settings, so the source is derived. A stored role or database default is refused (step 0 and the writer read `pg_db_role_setting`), which leaves the session's own `SET`, `SET LOCAL` or connection options. |
| `tenant_count`, `publish_attempt_count` | `bigint NOT NULL` | counted by the pre-flight |
| `quarantined_jobs`, `tenant_mismatch_escalations` | `bigint NOT NULL` | counted by the pre-flight (the rows map mode maps) |

- **Nothing secret.** No passwords, no connection string, no settings dump, and no row data.
- **Owner:** `brandpilot_audit_owner`.
- **Privileges:** `SELECT` for `brandpilot_migrator` only, so on-call reads it through DevOps. No `INSERT`, `UPDATE`,
  `DELETE`, `TRUNCATE`, `REFERENCES` or `TRIGGER` privilege for anyone.
- **Triggers.** `schema_rollback_events_immutable` (`BEFORE UPDATE OR DELETE FOR EACH ROW`) and
  `schema_rollback_events_no_truncate` (`BEFORE TRUNCATE FOR EACH STATEMENT`) both run
  `bp_audit.forbid_rollback_audit_change()`.
  - That function is plpgsql, invoker, owned by `brandpilot_audit_owner`, and `SET search_path = pg_catalog,
    bp_audit, pg_temp`.
  - It raises `BP008 rollback_audit_immutable`.
  - Only the owner can disable the triggers, and the owner role cannot log in and has no members.

#### 2.13.3 Writer `bp_audit.record_schema_rollback(p_mode text, p_counts jsonb) RETURNS bigint`

- **Attributes:** `LANGUAGE plpgsql VOLATILE SECURITY DEFINER`, owner `brandpilot_audit_owner`, `SET search_path =
  pg_catalog, bp_audit, pg_temp`, `REVOKE ALL … FROM PUBLIC`, EXECUTE for `brandpilot_migrator` only.
- **Refusals.**
  - EXECUTE is granted to `brandpilot_migrator` only.
  - It raises `BP900 down_refused: rollback not authorised` unless `session_user` is a member of
    `brandpilot_migrator` and of none of `brandpilot_app`, `brandpilot_worker` and `brandpilot_operator`.
    - Phase 2: `brandpilot_guard` is not in the list, because the migrator is a member of it (§2.1).
    - A superuser is a member of every role, so it is refused too: down runs as the migrator.
  - It raises `BP900 … acknowledgement persisted` if `pg_db_role_setting` holds `brandpilot.b15_down_ack` for this
    database or all databases.
  - `current_user_name` records the caller's role: the session's `role` setting, or `session_user` when none is
    set. Inside the definer function, `current_user` is the owner.
- **Argument checks (`22023`):**
  - `p_mode IN ('refuse', 'map')`;
  - `p_counts` is an object with exactly the keys `tenants`, `publish_attempts`, `quarantined_jobs` and
    `tenant_mismatch_escalations`, each a non-negative integer.
- **It reads the acknowledgement itself,** with `current_setting('brandpilot.b15_down_ack', true)`. The caller cannot
  pass it in.
- **Effect.** It inserts one row, then runs `pg_notify('bp_security_alert', json {kind: 'schema_rollback', id,
  database})`, which is delivered only if down commits. It raises `WARNING 'BP_SECURITY_ALERT schema_rollback id=%'`.
- **Returns** the row's `id`.

#### 2.13.4 Down sequence (changes to §5.5)

1. **Step 0, before any other statement.**
   - If `bp_audit.record_schema_rollback` is missing, or not owned by `brandpilot_audit_owner`, down raises
     `BP900 rollback_audit_missing`.
   - If `pg_db_role_setting` holds `brandpilot.b15_down_ack` for this database or for all databases, for any role,
     down raises `BP900 down_refused: acknowledgement persisted`. A stored default is not an explicit act, so this
     check runs even when no acknowledgement is needed. (Phase 2: `pg_settings` does not list placeholders, so
     its `source` cannot be used.)
   - If `session_user` is a member of `brandpilot_app`, `brandpilot_worker` or `brandpilot_operator`, down raises
     `BP900`.
2. **Step 1:** the pre-flight, unchanged. It is the only part that runs before the audit write, and it only reads.
   It needs the transaction-local `NO FORCE ROW LEVEL SECURITY` to count rows across tenants.
   - That change is held under an `ACCESS EXCLUSIVE` lock, so no other session sees it.
   - It is undone by any refusal.
   - It is the one protection change that precedes the audit row.
3. **Step 1b (new):** `SELECT bp_audit.record_schema_rollback(v_mode, <the pre-flight counts>)`.
   - This is down's first write, and it comes before every `DROP`, `REVOKE`, `ALTER FUNCTION`, trigger drop and map
     step.
   - It runs for **every** down that passes the pre-flight, with or without tenant data. `acknowledged` says
     whether the acknowledgement was set.
4. **Steps 2 onward:** unchanged.

Because the row and every later step are in one transaction, a down that commits leaves exactly one row and a down
that fails leaves none (a hand-made record by the migrator is the residual of §2.14.6 N1). A
refused or failed down leaves no row.

**Who can supply the acknowledgement:**
- only a session that can run down's DDL, which needs the database owner, `brandpilot_migrator`;
- in that session only (`SET` or `SET LOCAL`), or from the migrator's own connection options (source `client`);
- never from a stored role or database default, which step 0 refuses;
- never by app or worker: PostgreSQL 15 and later already refuse them `ALTER ROLE … SET` and `ALTER DATABASE … SET`
  of a placeholder (security round 2), and they cannot run down's DDL.

**Out of scope, recorded:**
- **B15-F7:** a superuser, or a migrator holding `ADMIN` on the owner role, can still alter the table. Shipping
  rows outside the database is for `bp-devops` and `bp-security`.

#### 2.13.5 Self-check additions (§2.10)

The up and validate migrations assert these. Down drops `security_self_check()` itself.
- **11.** `worker_execution_contexts` is owned by `brandpilot_lookup`, has forced RLS (deny-all policy), and grants no
  privilege to any other role or `PUBLIC`.
- **12.** `bp_audit.schema_rollback_events` and its two triggers exist and are enabled (`tgenabled = 'O'`). The
  table and writer are owned by `brandpilot_audit_owner`. No role other than `brandpilot_migrator` holds any
  privilege on schema `bp_audit`, the table or the writer.

### 2.14 Round 8: fresh security review of D-5 and D-7 (PR #3 at `7ce71ce`)

This section changes §2.12 and §2.13 where it says so. AC-88 to AC-93 test it. D-5 and D-7 were
later decided by the product owner, with their conditions verified (§6).

#### 2.14.1 F1 (D-7): nobody but a superuser can reach the audit owner

- **`0001a` must be run by a superuser.** Otherwise it raises `BP900 down_refused: 0001a must be installed by a
  superuser`.
  - **Why the migrator cannot run it.** On PostgreSQL 16, a non-superuser that creates a role keeps `ADMIN OPTION` on
    it. That grant is recorded with the bootstrap superuser as grantor, so the creating role cannot revoke it from
    itself. With that `ADMIN`, the migrator could grant itself `SET` and then erase the record.
  - Run as a superuser, `0001a` creates the role, the schema and every object directly as `brandpilot_audit_owner`
    (`SET ROLE`). It grants no membership to anyone.
  - It then revokes every membership in `brandpilot_audit_owner` that already exists, whoever the grantor, with
    `REVOKE … GRANTED BY <grantor>`. That covers a role left behind by an older run.
- **Result:** `pg_auth_members` has no row with `roleid = brandpilot_audit_owner`, so no role reaches it, directly
  or transitively. The migrator cannot `SET ROLE` to it, grant it, alter or drop its objects, disable its triggers,
  or drop the schema.
- **Self-check item 12 (extended).** In addition to the §2.13.5 checks, it fails when:
  - any row of `pg_auth_members` has `roleid = brandpilot_audit_owner`. With no direct member, no role can reach the
    owner transitively;
  - `brandpilot_audit_owner` can log in, is a superuser, or has `BYPASSRLS`, `CREATEROLE` or `CREATEDB`;
  - the third trigger, `schema_rollback_events_only_with_down` (§2.14.2), is missing or not enabled.
- **`contracts/schema.sql` no longer carries the `bp_audit` section.**
  - It is loaded by the migrator (AC-58), and the audit can only be installed by a superuser.
  - `0001a_rollback_audit.up.sql` is the contract for schema `bp_audit`.
  - AC-58 still compares schema `public`.
- **Residual (B15-F7, updated).**
  - A superuser can always alter or erase the record.
  - Mitigations: production superuser credentials are held by DevOps only, outside every runtime; and
    `bp_security_alert` notifications (`kind = 'schema_rollback'`) and the down's `BP_SECURITY_ALERT` warning go to
    an external, append-only log sink, which is the record of truth outside the database. Owner: `bp-devops`.
  - Row `id` gaps are weak evidence only.

#### 2.14.2 F4 (D-7): a record exists only with a completed down

- **New deferred trigger.** `schema_rollback_events_only_with_down` is an `AFTER INSERT` constraint trigger on
  `bp_audit.schema_rollback_events`, `DEFERRABLE INITIALLY DEFERRED`, with function
  `bp_audit.require_completed_down()` (plpgsql, invoker, owner `brandpilot_audit_owner`, pinned).
  - At commit, it raises `BP900 down_refused: a rollback record needs a completed 0002 down in the same transaction`
    unless `0002_schema_b15` is no longer applied in this database. "No longer applied" means that
    `public.publish_attempts` has no `call_deadline_at` column and `public.security_self_check()` does not exist.
- **Effect (corrected in round 9, §2.14.6 N1).** A record written outside a down is rolled back with its
  transaction. Round 9 replaces the name test with OIDs recorded at call time; what a record then proves, and the
  residual, are in §2.14.6.
- **The writer's argument checks are unchanged** (§2.13.3).
- **Residual.** A migrator that really reverses `0002` by hand in the same transaction is performing a rollback, and
  the record is then correct.

#### 2.14.3 F2 (D-5): the lease nonce is never stored

- **`lease_owner` (on `publish_jobs` and `jobs`) now stores `bp_lease_digest(<nonce>)`, never the nonce.**
  - `bp_lease_digest(p_nonce text) RETURNS text` is `LANGUAGE sql IMMUTABLE`, pinned, with EXECUTE for `PUBLIC`.
    It returns `encode(sha256(convert_to(p_nonce, 'UTF8')), 'hex')`: 64 lowercase hex characters.
  - Every claim and sweep writes the digest. These are `claim_publish_job`, `claim_reconcile_job`, `claim_job` and
    `lease_due_publish_jobs`.
  - Every lease comparison compares digests: `bind_publish_job`, `bind_job`, `record_reconcile_event`, and the
    triggers' lease-ownership check (§2.12.5 item 4).
- **The context stores the digest too.** `worker_execution_contexts.owner_nonce` is renamed `owner_digest`.
  - `bp_worker_context()` returns `owner_digest`.
  - `bp_assert_worker_context` returns the bound digest.
- **Binding needs proof of the nonce.** `bind_*(job, p_owner)` succeeds only when `bp_lease_digest(p_owner)` equals
  the stored digest. Reading `lease_owner`, which app and worker still may, gives only the digest. A 128-bit nonce
  cannot be recovered from its SHA-256.
- **Reading the existing ACs.** Wherever an AC says "`lease_owner = nX`" or "`lease_owner` = this claim's nonce",
  read it as `lease_owner = bp_lease_digest(nX)`.
  - Down maps nothing: a down leaves digests in `lease_owner`.
  - This is safe, because down refuses `jobs` rows that hold a lease, and baseline code only compares a lease with
    the value it wrote itself.
- **Job confinement.** A bound worker's writes stay confined to its bound job wherever a job can be identified:
  `publish_jobs`, `publish_attempts`, `platform_posts` and `jobs` (§2.12.5).
  - Writes to `escalation_events`, `audit_events` and `outbox_events` stay confined to the bound tenant only.
  - Reads stay tenant-confined (RLS). The worker legitimately reads its tenant's account, pause and capability rows
    before it sends.

#### 2.14.4 F3 (D-5): worker-executable functions

- **Revoked from `brandpilot_worker`** (the app keeps them): `resolve_session`, `memberships_for_user`,
  `resolve_user_by_email_hash`, `resolve_invitation` and `resolve_external_link`. They are API sign-in and invitation
  lookups, and no worker step uses them.
- **`resolve_connected_account`** stays executable by the worker, because webhook routing needs it before any
  claim. It is changed:
  - in a transaction with an execution context, it raises `BP007 worker_context_violation: resolve_connected_account
    runs before a claim`;
  - it is now `LANGUAGE plpgsql`, with the same signature, result and grants.
- **Inventory of every function `brandpilot_worker` may execute** after up:

| Function | Owner and RLS | Why the worker has it, and how it respects the context |
|---|---|---|
| `claim_publish_job`, `claim_reconcile_job`, `claim_job` | lookup, BYPASSRLS | Create the context (§2.12.4). Refuse in a bound transaction. |
| `bind_publish_job`, `bind_job` | lookup, BYPASSRLS | Create the context from the nonce's digest (§2.14.3). Refuse in a bound transaction. |
| `lease_due_publish_jobs`, `sweep_expired_job_leases`, `due_reconcile_job_ids` | lookup, BYPASSRLS | Scheduler sweeps. They return IDs (and the tenant ID for dispatch) only, and refuse in a bound transaction. |
| `resolve_connected_account` | lookup, BYPASSRLS | Webhook routing before a claim. Refuses in a bound transaction. |
| `bp_bound_tenant`, `bp_worker_context` | lookup, BYPASSRLS | Return only the caller's own transaction's context. |
| `record_reconcile_event`, `record_late_published` | guard, NOBYPASSRLS | Run under the bound tenant, and check the bound job and digest (§2.12.5). |
| invoker helpers (`bp_caller_class`, `bp_is_worker_session`, `bp_assert_worker_context`, `bp_lease_digest`, `bp_publish_propagation_delay`, `bp_capability_keys_known`, `app_tenant_id`, the trigger functions) | caller | Run under RLS as the worker. |

- **Self-check item 13 (new; replaced in round 9 by the exact allowlist of §2.14.6).** It fails if `brandpilot_worker` can execute any `SECURITY DEFINER` function whose
  owner has `BYPASSRLS` or is a superuser, other than the eleven lookup functions in the first five rows. Adding a
  worker grant to such a function needs a spec change and a matching check of the binding.

#### 2.14.5 F5 (D-5): cursors kept across transactions (accepted)

A `WITH HOLD` cursor declared while the transaction is bound keeps returning the rows it read after `COMMIT`, even
when a later transaction is bound to another tenant.
- Those rows were legitimately readable when the cursor was declared, so this is the same as the worker caching
  them in memory. It is not an escape from the context.
- Worker code must not rely on the database to forget rows it has already read.
- Recorded as accepted; no test.

#### 2.14.6 Round 9: final security review of `402f513` (N1 to N4)

This subsection changes §2.13, §2.14.2 and §2.14.4 where it says so. AC-94 to AC-96 test it, and AC-90 and AC-92
are extended.

**N1 (D-7): a record proves that 0002's objects were removed in its transaction.** This replaces the "no longer
applied" test of §2.14.2, which looked only at current names. The migrator owns those names, so it could rename them
away and back.
- **At call time**, the writer `bp_audit.record_schema_rollback` resolves a fixed set of 0002 objects:
  - the fifteen triggers that down drops (§5.5), by name on their tables;
  - the functions `security_self_check()`, `bp_lease_digest(text)`, `bp_claim_begin(boolean, integer)`,
    `claim_publish_job(uuid, text, integer)` and `bind_publish_job(uuid, text)`;
  - the table `worker_execution_contexts`;
  - the column `publish_attempts.call_deadline_at`.

  If any of them is missing, it raises `BP900 down_refused: 0002_schema_b15 is not applied` and writes nothing. That
  closes route B (a record written after a committed down). The check runs after the argument checks, so invalid
  arguments still raise `22023`.
- **The record carries those objects' OIDs.** The new column `b15_objects jsonb NOT NULL` holds the trigger,
  function and relation OIDs, and the column as `[attrelid, attnum]`. Its contents are the evidence for the
  external sink.
- **One record per transaction.** A new unique constraint `schema_rollback_events_xact_uq (xact_id)`.
- **At commit**, the deferred trigger `schema_rollback_events_only_with_down` (§2.14.2) raises `BP900` unless
  **every** recorded object is gone:
  - no `pg_trigger`, `pg_proc` or `pg_class` row has a recorded OID;
  - the recorded column is dropped (`attisdropped`) or its table no longer exists.

  Renaming an object keeps its OID, so route A (rename away, call, rename back) is refused.
- **What now holds.** A committed record means that, inside its transaction:
  - objects with 0002's names and signatures existed when the writer was called. They need not be 0002's own: after
    a real down, the migrator can create stand-ins with those names (security round 9 final check, L1);
  - every recorded object was then dropped in the same transaction. When they were 0002's own objects, that removed
    0002's enforcement; a record does **not** prove that 0002 had been applied.
  - A record is therefore evidence of a teardown attempt by the migrator, never proof of a real rollback, and the
    migrator can add spurious records (including from stand-ins it created) but cannot alter or erase any record
    (§2.14.1, B15-F7).
- **Residual (accepted, Low).**
  - The migrator, as DDL principal, can drop those objects by hand, recreating them (new OIDs) before commit if it
    wants. That transaction did remove 0002's controls, so the record is then not false about a teardown.
  - The four counts are reported by the caller, the down's pre-flight. The audit owner cannot read tenant tables to
    check them, so a hand-made record can carry invented counts.
  - The migrator can add records of this kind, but it cannot alter or erase any record (§2.14.1).
  - AC-86's "if and only if" is read with this residual.

**N3 (D-5): bound means confined, whatever the role.** A transaction with an execution context is confined to its
job's tenant for every `SECURITY DEFINER` function it can reach. That includes functions reached through another
role, as with a dual app-and-worker login, which spec F-4 forbids in production; the database still holds the rule.
- These raise `BP007 worker_context_violation: <function> is not available in a bound transaction` when the calling
  transaction holds an execution context:
  - the six lookups `resolve_session`, `memberships_for_user`, `resolve_user_by_email_hash`, `resolve_invitation`,
    `resolve_external_link` (all of which the app keeps) and `resolve_connected_account` (§2.14.4);
  - `operator_locate_publish_job`;
  - the guard-owned app and operator functions `resolve_unknown_publish_job`, `cancel_unknown_publish_job`,
    `operator_release_quarantined_job` and `operator_cancel_publish_job`.
- The worker's own functions are unchanged (§2.14.4 inventory).

**N4 (D-5): self-check item 13 becomes an exact allowlist.** This replaces the item 13 of §2.14.4.
- **The roles it checks.** `brandpilot_worker`, and every role reachable (`pg_has_role(…, 'MEMBER')`) from a login
  that can open a worker session. That means a non-superuser login that is a member of `brandpilot_worker`.
- **The rule.** Item 13 fails if any of those roles can execute a `SECURITY DEFINER` function, outside `pg_catalog`
  and `information_schema`, **whatever its owner**, unless both of these hold:
  - the function is on the allowlist below;
  - its body refers to the execution context: its source contains `worker_execution_contexts`,
    `bp_worker_context`, `bp_claim_begin` or `bp_assert_worker_context`. `bp_bound_tenant` and
    `bp_worker_context` are the context itself.
- **Allowlist (23 functions).**
  - Worker functions: the eleven of §2.14.4, plus `record_reconcile_event` and `record_late_published`.
  - Refusing while bound: `resolve_session`, `memberships_for_user`, `resolve_user_by_email_hash`,
    `resolve_invitation`, `resolve_external_link`, `operator_locate_publish_job`, `resolve_unknown_publish_job`,
    `cancel_unknown_publish_job`, `operator_release_quarantined_job` and `operator_cancel_publish_job`.
- **Consequence for test harnesses.** A `SECURITY DEFINER` helper granted to a worker login, or to a role such a
  login can reach, fails item 13 whoever owns it. Harness helpers must be granted only to logins that are not
  members of `brandpilot_worker`, or be invoker functions.

**N2 (D-5): binding requirement on the worker story** (recorded in `DECISIONS.md` B15-R9 and
`connector-interface.md` §5.5).
- A lease nonce is sent only as a **bound parameter** (extended protocol), never inside SQL text. It is never logged
  or included in an error, metric or trace.
- Each worker deployment uses its own database login, never shared with the API, the operator tooling or another
  service. DevOps either gives each worker process its own login, or revokes `pg_stat_activity` and
  `pg_stat_get_activity` visibility of other sessions' query text from worker logins.
- **Residual.** A nonce sent as a literal is visible in `pg_stat_activity.query` to other sessions of the same login,
  and in server logs on error. A session that reads it can bind the job within its tenant. The database cannot
  enforce the bound-parameter rule; review of the worker code does.

**B15-F7 residual, extended.** In addition to the superuser:
- the migrator owns the database, so a superuser-assisted `DROP DATABASE … WITH (FORCE)`, or the owner's own
  `DROP DATABASE` from another database, removes the audit along with everything else. The migrator has no
  `CREATEDB`, so it cannot recreate the database. That makes the loss visible, not stealthy;
- the migrator can tear down 0002's controls by hand without calling the writer, so no record is made.

Mitigations: database backups, DDL statement logging (`log_statement = 'ddl'`), and the external append-only log
sink (§2.14.1). Owner: `bp-devops`.

### 2.10 `security_self_check() RETURNS void`

`LANGUAGE plpgsql`, invoker, EXECUTE `brandpilot_migrator` only. It runs at the end of every migration, and the
baseline's forced-RLS `DO` block is folded into it. It raises `BP901`, with a message naming the object, if any of
these is true:

1. A table in `public` with a `tenant_id` column lacks forced RLS or a policy. This is the baseline check.
2. A `SECURITY DEFINER` function in `public` has `proconfig` other than exactly
   `{"search_path=pg_catalog, public, pg_temp"}`.
3. A `SECURITY DEFINER` function in `public` is executable by `PUBLIC`. That includes a null `proacl`, which means
   the default grant.
4. A `SECURITY DEFINER` function in `public` is owned by a role other than `brandpilot_lookup` or `brandpilot_guard`.
5. A `brandpilot_*` role other than `brandpilot_migrator` holds `CREATE` on schema `public`.
6. `PUBLIC` or any `brandpilot_*` role holds `TEMPORARY` on the current database.
7. `brandpilot_app` or `brandpilot_worker` has `BYPASSRLS`, or owns a table in `public`.
8. `brandpilot_guard` or `brandpilot_operator` has `BYPASSRLS`, `LOGIN` or `SUPERUSER`.
9. Any trigger function named in §2.7, other than `publish_jobs_tenant_mismatch_watch`, is `SECURITY DEFINER`.
10. **(Round 6.)** Any function in `public` that is not an extension member, definer, invoker or trigger, other than
    `app_tenant_id()` (kept inlinable, B15-F6c), lacks `search_path=pg_catalog, public, pg_temp` in `proconfig`.

---

## 3. Acceptance criteria

These are plain SQL against PostgreSQL 16 with pgvector, in the harness of §4. Fixture names (`tA`, `JA_DUE` and so
on) are defined in §4.5.
- "As worker" means connected as `bp_test_worker`; "as app" as `bp_test_app`; "as operator" as `bp_test_operator`;
  "as owner" as `brandpilot_migrator`.
- "Unchanged" means the row's full `to_jsonb` value, read as superuser, is equal before and after.
- Unless an AC says otherwise, each AC starts from a fresh test database (§4.4).

### 3.1 Atomic, tenant-safe claiming (priority 1)

**AC-1 Claim a due publish job.**
- **Given** `JA_DUE` (tenant `tA`, `queued`, no schedule, no lease), as worker with no `app.tenant_id`,
- **when** `SELECT * FROM claim_publish_job('<JA_DUE>', '<nonce1>', 60)`,
- **then** exactly one row is returned, `(JA_DUE, tA, wsA1)`, with exactly those three columns. The row then has
  `lease_owner = bp_lease_digest(nonce1)`, `lease_until` within one second of `now() + 60 s`, `state = 'queued'`, and an unchanged
  `version`.

**AC-2 Claimable retry states move to `queued`.**
- **Given** `JA_RATE_DUE` (`rate_limited`, `next_attempt_at` in the past) and `JA_RETRY_DUE` (`failed_retryable`,
  `attempt_count 1 < max_attempts 3`, due),
- **when** each is claimed,
- **then** each returns one row and ends in `state = 'queued'` with `version` + 1.
- **Given** `JA_RETRY_EXHAUSTED` (`failed_retryable`, `attempt_count = max_attempts`), **then** the claim returns zero
  rows and the row is unchanged.

**AC-3 Zero rows are indistinguishable.**
- **Given** each of: a random UUID, `JA_FUTURE` (`scheduled_for = now() + 1 h`), `JA_NOT_DUE` (`rate_limited`,
  `next_attempt_at = now() + 1 h`), `JA_LEASED` (live lease), `JA_SENDING_LIVE`, `JA_UNKNOWN`, `JA_PUBLISHED`,
  `JA_CANCELLED`, `JA_QUARANTINED`, `JA_FT_MISMATCH`, and `JB_FUTURE` (tenant `tB`, not due),
- **when** each is claimed as worker with `client_min_messages = debug5`, with no context and again with
  `app.tenant_id = tA`,
- **then** every call returns zero rows, raises no error, and emits no message (the captured `psql` stderr for those
  statements is empty), and every row is unchanged.

**AC-4 Another tenant's due job, with the wrong context set.**
- **Given** worker with `SET app.tenant_id = tA`,
- **when** `claim_publish_job('<JB_DUE>', …)`,
- **then** one row is returned with `tenant_id = tB`, and `current_setting('app.tenant_id')` is still `tA`
  afterwards. Under `tA`, `SELECT count(*) FROM publish_jobs WHERE id = '<JB_DUE>'` returns 0.

**AC-5 Two sessions claim the same ID: exactly one wins** (concurrency harness, §4.6).
- **Given** `JA_DUE`,
- **when** session S1 runs `BEGIN; SELECT claim_publish_job(JA_DUE, n1, 60);` and records its row count, sleeps 3 s,
  then `COMMIT`s, and session S2 starts 1 s after S1's claim and runs the same claim with `n2`,
- **then** S1 gets one row, and S2 gets zero rows within 500 ms (measured with `clock_timestamp()` around the call),
  without waiting for S1's lock. After both finish, `lease_owner = n1`. A third claim after S1 commits returns zero
  rows, because the lease is live.

**AC-6 Twenty-way race.**
- **Given** `JA_DUE`,
- **when** 20 sessions released together by the advisory-lock barrier (§4.6) each claim it with their own nonce,
- **then** exactly one session reports one row, the other 19 report zero, and the row's `lease_owner` is the
  winner's nonce.
- Repeat the race for `claim_reconcile_job` on `JA_RECONCILING` and for `claim_job` on `GA_QUEUED`: same result.

**AC-7 Expired lease takeover.** **Given** `JA_EXPIRED_LEASE` (`queued`, `lease_until = now() - 1 min`), **when**
it is claimed with `n2`, **then** one row is returned and `lease_owner = n2`.

**AC-8 Argument validation.**
- **When** any claim function is called with `p_lease_seconds` of 29, 601 or null; `p_owner` of `'short'`, 129
  characters, a value containing a space, or null; a null ID; or (for `claim_job`) the ID `'bad'`; or `p_limit` of 0
  or 501 for `due_reconcile_job_ids` and `sweep_expired_job_leases` (or 101 for `lease_due_publish_jobs`),
- **then** each call raises `22023`. The error text for an invalid argument is the same whether the job ID exists or
  not, and no row is changed.

**AC-9 Only the worker claims.**
- **When** `bp_test_app`, `bp_test_operator` or `bp_test_outsider` calls any function in §2.4, **then** `42501`.
- `has_function_privilege('public', '<function oid>', 'EXECUTE')` is false for each.

**AC-10 The reconciler claim's fixed state set.**
- **Given** `JA_RECONCILING`, **when** `claim_reconcile_job`, **then** one row, and the state stays `reconciling`.
- **Given** `JA_SENDING_EXPIRED` (`sending`, lease expired), **then** one row, and the state becomes `reconciling`
  with `version` + 1.
- **Given** `JA_SENDING_LIVE`, `JA_DUE`, `JA_UNKNOWN`, `JA_RATE_DUE` or `JA_RECONCILING_NOT_DUE`
  (`next_attempt_at` in the future), **then** zero rows.

**AC-11 Claim a generic job.**
- **Given** `GA_QUEUED`, **when** `claim_job('<GA_QUEUED>', n1, 120)`, **then** one row
  `(GA_QUEUED, tA, wsA1, 'capability_probe', v+1)`. The row is `running`, with `started_at = now()`, the lease set,
  and `version = v + 1`.
- **Given** `GA_FUTURE` (`scheduled_for` in the future), `GA_BACKOFF` (`next_attempt_at` in the future),
  `GA_RUNNING_LEASED`, `GA_RUNNING_EXPIRED`, `GA_SUCCEEDED` or a random ID, **then** zero rows.

**AC-12 A worker cannot claim `jobs` by a direct update.** As worker under `tA`, `UPDATE jobs SET state = 'running',
version = version + 1 WHERE id = '<GA_QUEUED>'` raises `BP002`.

**AC-13 Conditional completion of a generic job.** After AC-11's claim, as worker under `tA`:
- (a) `UPDATE jobs SET progress_done = 5 WHERE id = …` succeeds, and `version` is unchanged.
- (b) `UPDATE jobs SET state = 'succeeded', result = '{}', finished_at = now(), lease_owner = NULL, lease_until =
  NULL, version = version + 1 WHERE id = … AND state = 'running' AND version = <claimed_version> AND lease_owner =
  '<n1>'` updates one row.
- (c) Repeating (b) updates zero rows.
- (d) On `GA_RUNNING_LEASED`, setting `state = 'succeeded'` (with `version + 1`) while leaving the lease set raises `BP003`.
- (e) A state change with `version = version + 2` raises `BP003`.
- (f) `UPDATE … SET version = version + 1` with no state change raises `BP003`.
- (g) Any state change on `GA_SUCCEEDED` raises `BP001`.

**AC-14 The sweep interrupts expired generic jobs.**
- **Given** `GA_RUNNING_EXPIRED` and `GA_RUNNING_LEASED`, **when** the worker calls `sweep_expired_job_leases(10)`,
  **then** it returns `(GA_RUNNING_EXPIRED, tA)` only. That row is `failed`, with `error->>'code' = 'interrupted'`,
  a null lease and `version` + 1. `GA_RUNNING_LEASED` is unchanged.
- A later completion write fenced on the old `claimed_version` updates zero rows.

**AC-15 Scheduler listing.** **When** the worker calls `due_reconcile_job_ids(100)`, **then** the result set is
exactly `{JA_RECONCILING, JA_RECON_FOR_MARKER, JA_SENDING_EXPIRED, JB_RECONCILING}`, has one column of type `uuid`, and no rows are locked
or changed.

**AC-16 The batch lease respects the schedule.** **When** `lease_due_publish_jobs(100, n, 60)`, **then** the result
contains `JA_DUE`, `JA_RATE_DUE`, `JA_RETRY_DUE`, `JA_EXPIRED_LEASE` and `JB_DUE`, and none of the AC-3 IDs. Every
returned row is now `queued`. `bp_test_app` executing it gets `42501`.

**AC-17 RLS still applies after a claim.**
- After AC-1, as worker in a **new** transaction with no context, `SELECT count(*) FROM publish_jobs` is 0.
- Under `tA`, the worker sees `JA_DUE`. `UPDATE publish_jobs SET version = version WHERE id = '<JB_DUE>'` updates 0
  rows. `SELECT count(*) FROM publish_jobs WHERE tenant_id = tB` is 0.
- `current_setting('app.tenant_id', true)` is the same (null or empty) before and after every claim call.

### 3.2 Hardening: `search_path`, `TEMP` and grants

**AC-18 Every definer function is pinned and private.**
- **When** querying `pg_proc` for `prosecdef` functions in `public`, **then** every one has `proconfig =
  '{"search_path=pg_catalog, public, pg_temp"}'`, an owner in `{brandpilot_lookup, brandpilot_guard}`, and no
  `PUBLIC` EXECUTE.
- The set includes all seven baseline functions (`resolve_user_by_email_hash`, `resolve_session`,
  `memberships_for_user`, `resolve_connected_account`, `resolve_invitation`, `resolve_external_link`,
  `lease_due_publish_jobs`) and every function in §2.4, §2.8 and §2.7's watch function.
- `SELECT security_self_check()` as owner succeeds.
- **Given** an owner transaction that creates `public.bad_fn()` as `SECURITY DEFINER` with no `search_path`,
  **then** `security_self_check()` raises `BP901` with a message containing `bad_fn`. Roll back.

**AC-19 A temporary table cannot shadow a table inside a definer function.**
- **Given** `bp_test_temp_worker` (a member of `brandpilot_worker`, and granted `TEMPORARY` on the test database
  only) creates `TEMP TABLE publish_jobs` and `TEMP TABLE memberships`, shaped like the real ones, holding a due row
  with ID `X` and a membership row making `uA_viewer` a `workspace_admin`,
- **when** it calls `claim_publish_job(X, …)`, **then** zero rows.
- **When** it calls `claim_publish_job(JA_DUE, …)`, **then** the real row is leased (checked as superuser).
- **When** `bp_test_app` (also granted `TEMPORARY` for this AC only) creates the same temp `memberships` and calls
  `cancel_unknown_publish_job(JA_UNKNOWN, 1, uA_viewer, 'reason')` under `tA`, **then** `BP403`.

**AC-20 `TEMP` is revoked.** As `bp_test_app` and as `bp_test_worker`, `CREATE TEMP TABLE t (x int)` raises `42501`.
`has_database_privilege('brandpilot_app', current_database(), 'TEMP')` and the same for `brandpilot_worker` are
false. The database ACL has no `T` privilege for `PUBLIC`.

**AC-21 The lookup role's grants are narrow.**
- `information_schema.column_privileges` shows `brandpilot_lookup` `UPDATE` on `publish_jobs` for exactly `{lease_owner,
  lease_until, state, version, updated_at}`, and on `jobs` for exactly the §2.9 list.
- `has_table_privilege('brandpilot_lookup', t, 'UPDATE')` is false for every table (no table-level `UPDATE`).
- `INSERT` and `DELETE` are false for every table in `public`, **except** `worker_execution_contexts` (round 7,
  §2.12.2), which `brandpilot_lookup` owns. It must be the only table in `public` that `brandpilot_lookup` owns.

**AC-22 The privilege matrix.** For every cell of the §2.9 table, `has_table_privilege` or
`has_column_privilege` returns exactly the specified value, for `brandpilot_app`, `brandpilot_worker`,
`brandpilot_guard`, `brandpilot_operator` and `PUBLIC`. QA builds this as one table-driven test.

### 3.3 Retry, approval and audit record integrity (priority 2)

**AC-23 `reconciliation_events` is insert-only.**
- As app and as worker under `tA`, `INSERT`, `UPDATE` and `DELETE` each raise `42501`.
- As owner, `UPDATE`, `DELETE` and `TRUNCATE` raise `42501` from `forbid_mutation`.

**AC-24 `audit_events` stays append-only.** As app and as worker, `UPDATE` and `DELETE` raise `42501`. As owner,
`UPDATE`, `DELETE` and `TRUNCATE` raise `42501`.

**AC-25 Audit rows cannot be forged.** As app under `tA`:
- (a) An insert with `occurred_at = '2000-01-01'` is stored with `occurred_at = now()`, and its `row_hash` equals the
  chain formula computed, in the same session (the formula casts `occurred_at` to text, which depends on `TimeZone`),
  with the stored `occurred_at` and the previous row's hash.
- (b) `actor_kind = 'agent'` raises `BP006`.
- (c) `actor_kind = 'user'` with `actor_ref` = `uB_admin` (another tenant), `uA_revoked`, or a random UUID raises
  `BP006`.
- (d) `actor_kind = 'user'` with `uA_editor` succeeds.
- (e) Each of the seven reserved `event_type`s raises `BP006`.

As worker: `actor_kind = 'user'` raises `BP006`, and each reserved type raises `BP006`. As owner, a reserved type
raises `BP006`.

**AC-26 Approval events cannot be forged.**
- As worker, `INSERT INTO approval_events` raises `42501`.
- As app under `tA`: `occurred_at` is forced as in AC-25 (a); `actor_kind = 'user'` with a non-member raises `BP006`;
  `actor_kind = 'external'` with an `external_link_id` of a different approval request raises `BP006`.
- `UPDATE`, `DELETE` and `TRUNCATE` (owner) raise `42501`.

**AC-27 Approval requests keep their binding.** As app under `tA`, on `AR_A_PENDING`:
- updating `content_hash`, `content_version_id` or `requested_by` raises `BP004`;
- `pending → approved` succeeds; `approved → superseded` succeeds.

On `AR_A_REJECTED`, `→ approved` raises `BP001`. `DELETE` raises `42501`. As worker, `UPDATE` raises `42501`.

**AC-28 Attempts are history.**
- As app, `INSERT`, `UPDATE` and `DELETE` on `publish_attempts` raise `42501`.
- As worker under `tA`, on `PA_A_UNKNOWN_1`: updating `started_at`, `call_deadline_at`, `attempt_no` or
  `publish_job_id` raises `BP004`; `status published → failed` (on `PA_A_PUBLISHED_1`) raises `BP001`; `DELETE`
  raises `42501`.
- An insert (during a valid E01, AC-39) with `started_at = '2000-01-01'` is stored with `started_at = now()`.

**AC-29 Each attempt records its own call deadline.**
- During a valid E01 as worker, an attempt insert with `call_deadline_at = now() + 901 s` raises `23514`; with
  `= now()`, `23514`; with null, `23502`; with `now() + 900 s` or `now() + 120 s`, it succeeds.
- **Backfill:** on a baseline database loaded with the pre-up fixtures (§4.5), after the up migration, every
  pre-existing attempt has `call_deadline_at = started_at + interval '900 seconds'`.

**AC-30 Automated posts come only from the worker.**
- As app under `tA`, inserting `platform_posts` with `source = 'automated'` raises `BP006`.
- As worker, `source = 'assisted'` raises `BP006`.
- As app or worker, `DELETE` raises `42501`.
- As worker, updating `publish_job_id`, `source` or `published_at` raises `BP004`.

### 3.4 State transitions and forged publishing state (priority 3)

**AC-31 Forbidden edges are rejected.**
- **Given** one fixture job per state (14 states, §4.5),
- **when**, as worker and again as app under the job's tenant, the test tries `UPDATE … SET state = <to>` for every
  ordered pair (from, to), from ≠ to, that is **not** an edge in §2.6 (each in a savepoint, other columns valid),
- **then** every attempt raises `BP001`.
- The test asserts that it covered every pair. The expected count is computed from the §2.6 table and printed.

**AC-32 Allowed edges by the wrong caller.** Each of these raises `BP002`:
- as app, E01 on `JA_LEASED`;
- as app, E09 on `JA_SENDING_LIVE`, with a valid post;
- as worker, E16 on `JA_UNKNOWN`;
- as worker or app, E17 on `JA_UNKNOWN`;
- as worker, E15 on `JA_UNKNOWN`;
- as `bp_test_dual` (member of app and worker), any edge;
- as owner, any edge.

As a control, the worker taking E05 from the fixture `held` job succeeds. (Edges out of `quarantined` by the worker
are `BP005`, covered in AC-34.)

**AC-33 `failed_terminal` with `tenant_mismatch` leaves only by the operator release (E23).** **Given** `JA_FT_MISMATCH`:
- as worker, app and owner, an update to each of the 13 other states, and an update of `version` alone, all raise
  `BP005`;
- `record_late_published(<its attempt>, 'ref-1', …)` returns `recorded_state_kept`, and the job row is unchanged;
- `resolve_unknown_publish_job` (any outcome) raises `BP409`;
- `cancel_unknown_publish_job` raises `BP409`;
- `operator_cancel_publish_job` raises `BP409`. (`operator_release_quarantined_job` releases it, E23: AC-87, round 7.)

The job row is unchanged at the end. Its attempt row is not: `record_late_published` sets the attempt to `published`
and records the post (§2.8.4), as it does for every late `Published`.

**AC-34 Quarantine is released only by an operator.** **Given** `JA_QUARANTINED`:
- as worker and as app, any update raises `BP005`.
- As operator: `operator_locate_publish_job(JA_QUARANTINED)` returns `(JA_QUARANTINED, tA, wsA1, 'quarantined')`.
  Then, in one transaction with `SET LOCAL app.tenant_id = tA`, `LISTEN bp_security_alert` and
  `operator_release_quarantined_job(JA_QUARANTINED, 'oncall-7', 'investigated')` return `(JA_QUARANTINED, 'queued',
  <id>)`. The job has a null `last_error` and a null lease.
- There is an audit row `publish_job.operator_released` whose `detail` has `operator_ref = 'oncall-7'` and
  `db_session_user = 'bp_test_operator'`, and an audit row `publish_job.tenant_mismatch_changed`.
- After commit, `psql` prints one asynchronous notification on `bp_security_alert` whose payload names
  `JA_QUARANTINED`.
- On a fresh database, `operator_cancel_publish_job` takes it to `cancelled`.
- `operator_locate_publish_job(JA_DUE)` returns zero rows.
- With no tenant context, or with `app.tenant_id = tB`, the release returns zero rows.

**AC-35 Entering quarantine needs the mismatch code.**
- As worker under `tA`, `JA_LEASED → quarantined` with a null `last_error` raises `BP003`.
- With `last_error = '{"code": "tenant_mismatch", "category": "integrity"}'` and the lease cleared, it succeeds, and
  the watch trigger writes `publish_job.tenant_mismatch_changed`.

**AC-36 A blocked change still raises an alert.** (Shell test, stderr captured.) As app under `tA`, `UPDATE
publish_jobs SET state = 'queued', last_error = NULL WHERE id = '<JA_FT_MISMATCH>'` fails with `BP005`, and stderr
contains a `WARNING` line that starts with `BP_SECURITY_ALERT tenant_mismatch_change` and contains the job ID.

**AC-37 Cancelling an unknown outcome** (L-4, G-B15-13). **Given** `JA_UNKNOWN` (`attempt_count = 1`), as app under
`tA`:
- `cancel_unknown_publish_job(JA_UNKNOWN, 1, uA_owner, 'duplicate risk')` returns `cancelled`. There is an audit row
  `publish_job.unknown_cancelled` with `actor_ref = uA_owner`, and its `unknown_outcome` escalation is `resolved`.
- On a fresh database, `uA_admin` (`workspace_admin` of `wsA1`) succeeds.
- `uA_approver`, `uA_editor`, `uA_viewer`, `uA_revoked`, `uA2_admin` (`workspace_admin` of `wsA2` only) and `uB_admin`
  each raise `BP403`.
- An expected count of 2 raises `BP409`.
- A direct `UPDATE … SET state = 'cancelled'` raises `BP002`.
- As operator, `operator_cancel_publish_job` succeeds.

**AC-38 Publishing state cannot be forged.** As worker under `tA`:
- `JA_SENDING_LIVE → published` with a null `platform_post_id` raises `BP003`;
- with `platform_post_id` set to `JA_PUBLISHED`'s post (another job's) raises `BP003`;
- setting `platform_post_id` on `JA_DUE` without a state change raises `BP004`.

As app, `JA_ASSISTED → published` with an `automated` post raises `BP006` (on the post insert); with an `assisted`
post for that job, it succeeds.

**AC-39 The send edge (E01) is guarded.** As worker under `tA`, after `claim_publish_job(JA_DUE, n1, 60)`, in a
transaction:
- (a) `state = 'sending'` with `attempt_count` unchanged → `BP003`.
- (b) With `attempt_count + 2` → `BP003`.
- (c) On `JA_AT_MAX` (`queued`, live lease, `attempt_count = max_attempts`, with an authorisation) → `BP003`.
- (d) On `JA_EXPIRED_LEASE` without claiming it → `BP003`.
- (e) On `JA_DUE` after a `platform_posts` row for it was inserted earlier in the transaction → `BP003`.
- (f) A valid update followed by `COMMIT` with no attempt insert → `COMMIT` fails with `BP003`
  (`LAST_ERROR_SQLSTATE`, a psql variable: compare it as `text`).
- (g) A valid update plus the attempt insert, `status = 'sending'`, `attempt_no = 1`, `call_deadline_at = now() +
  120 s` → `COMMIT` succeeds.
- (h) The superuser fixture sets `JA_FUTURE_CLAIMED` (`queued`, live lease, `scheduled_for = now() + 1 h`); E01 on it
  → `BP003`.

**AC-40 The clean-reconcile marker is inactive.**
- **Given** `JA_RECON_FOR_MARKER` (`reconciling`, `attempt_count = 1`, attempt 1's `call_deadline_at = now() - 10
  min`), claimed with `claim_reconcile_job(…, n1, 60)`,
- **when** the worker calls `record_reconcile_event(JA_RECON_FOR_MARKER, n1, 'missing_on_platform', clock_timestamp(),
  NULL, '{}')`, which succeeds (one row), then takes E13, and a superuser moves the job to `queued` with a fresh lease
  (bypassing triggers, to simulate a buggy path),
- **then** as worker, E01 on it raises `BP003`, because there is no human authorisation.
- No function or trigger in `public` references `missing_on_platform` except `record_reconcile_event`. QA checks this
  with a `pg_proc.prosrc` search.

### 3.5 One human authorisation, at most one send

**AC-41 A `not_published` resolution authorises one send.** **Given** `JA_UNKNOWN` (`attempt_count = 1`, attempt
`PA_A_UNKNOWN_1`), as app under `tA`:
- **when** `resolve_unknown_publish_job(JA_UNKNOWN, 1, uA_approver, 'not_published', NULL, 'checked the page')`,
- **then** one row `(JA_UNKNOWN, 'queued', PA_A_UNKNOWN_1, <audit id>)`, and:
  - the audit row has `event_type = 'publish_job.unknown_resolved'`, `actor_kind = 'user'`, `actor_ref =
    uA_approver`, `occurred_at = now()`, `detail->>'publish_attempt_id' = PA_A_UNKNOWN_1`, and `detail->>'outcome' =
    'not_published'`;
  - there is one `reconciliation_events` row with `result = 'resolved'` for `PA_A_UNKNOWN_1`;
  - the job's open `unknown_outcome` escalation is `resolved`.
- Then, as worker: `claim_publish_job`, then E01 with `attempt_count = 2` and attempt 2 inserted, then `COMMIT`. This
  succeeds.

**AC-42 The same authorisation cannot send twice.** Continuing AC-41, after attempt 2 exists:
- (a) The worker takes `sending → reconciling → unknown_needs_review` (E11, E13). A superuser moves the job to
  `queued` with a lease (simulating a buggy path). E01 then raises `BP003`, because the authorisation names attempt 1
  and the latest attempt is 2.
- (b) **Concurrency.** On a fresh database after AC-41's resolution, two worker sessions each `claim_publish_job` (one
  wins, AC-5) and the loser also tries a direct E01 `UPDATE … WHERE state = 'queued'`. Exactly one `sending`
  transition commits, and exactly one `publish_attempts` row with `attempt_no = 2` exists.
- (c) Two app sessions call `resolve_unknown_publish_job(JA_UNKNOWN, 1, …, 'not_published', …)` concurrently (barrier,
  §4.6). Exactly one returns a row, and the other raises `BP409`. Exactly one `publish_job.unknown_resolved` row
  exists for the job.
- (d) `information_schema.columns` shows no column named like `%consum%` in `audit_events`, `publish_jobs` or
  `publish_attempts`.

**AC-43 Resolution guards** (L-2). As app under `tA`:
- On `JA_DUE`, any outcome raises `BP409`. On `JA_UNKNOWN`, `p_expected_attempt_count = 2` raises `BP409`.
- On `JA_UNKNOWN_EXHAUSTED` (`attempt_count = max_attempts = 3`, so `p_expected_attempt_count = 3`), `not_published`
  raises `BP409`, and `published` with a URL succeeds: exhaustion limits only `not_published`, because `published`
  sends nothing (§2.8.1).
- Actors: `uA_owner`, `uA_admin` and `uA_approver` succeed (fresh database each). `uA_editor`, `uA_viewer`,
  `uA_revoked`, `uA2_admin` and `uB_admin` raise `BP403`. These follow the recommended D-3; if D-3 decides
  differently, QA changes only this list.
- Under `tA` with `JB_UNKNOWN`, or with no context, the call returns zero rows.
- As worker, the call raises `42501`.
- `p_outcome = 'maybe'`, `p_note = 'ok'`, `published` with a null URL, and `not_published` with a URL each raise
  `22023`.

**AC-44 A `published` resolution records the post.** `resolve_unknown_publish_job(JA_UNKNOWN, 1, uA_admin,
'published', 'https://www.instagram.com/p/SYNTHETIC1/', 'seen on the page')` returns `published`. Then:
- one `platform_posts` row exists with `source = 'automated'` and `publish_job_id = JA_UNKNOWN`;
- `publish_jobs.platform_post_id` is that post;
- `PA_A_UNKNOWN_1.status = 'published'`;
- the audit row has `detail->>'outcome' = 'published'`.

### 3.6 Schedule, deadline, `jobs` lease, alerts, video key and late results

**AC-45 Nothing is claimed before its slot.** **Given** `JA_SOON` (`queued`, `scheduled_for = now() + 2 s`) and
`GA_SOON` (the same for `jobs`):
- `claim_publish_job`, `lease_due_publish_jobs` and `claim_job` return zero rows for them;
- after `pg_sleep(3)` in a new transaction, `claim_publish_job(JA_SOON, …)` and `claim_job(GA_SOON, …)` each return
  one row.

**AC-46 The reconcile writer respects the judge time.** Claim `JA_RECONCILING` and `JA_RECON_FOR_MARKER` with
`claim_reconcile_job`, using nonce `n1` for each:
- On `JA_RECONCILING` (`J` is 30 s in the future), `missing_on_platform` with `p_search_started_at =
  clock_timestamp()` raises `22023` (`search started before judge time`), and no row is written.
- On `JA_RECON_FOR_MARKER` (`J` is in the past): with `clock_timestamp() + interval '1 min'` it raises `22023`
  (`search start in the future`); with `clock_timestamp()`, one row is returned and `checked_at` equals the value
  passed.
- With a well-formed nonce that is not the lease owner, or after the lease has expired, zero rows. A malformed
  `p_owner` raises `22023` (§2.8.3).
- `p_result = 'resolved'` raises `22023`.
- `matched` with another job's post raises `22023`.

**AC-47 The `jobs` lease columns pair up.** As worker under `tA`, setting `lease_owner` without `lease_until` on a
`running` row raises `23514` (`jobs_lease_ck`). The four columns exist with the types in §2.5.3, after the baseline
columns.

**AC-48 `tenant_mismatch` is an escalation reason.** As app under `tA`, an `escalation_events` insert with
`reason_code = 'tenant_mismatch'` succeeds, and one with `'bogus'` raises `23514`.

**AC-49 The video capability key** (D-2).
- **Recommended variant:** a `capability_snapshots` insert whose `capabilities` has `"publish.video": {"status":
  "available"}` succeeds. One with `"publish.gif"` raises `23514`. For every value in `publish_jobs.format`'s check,
  `'publish.' || format` is accepted by `bp_capability_keys_known`.
- **Drop-`video` variant:** a `publish_jobs` insert with `format = 'video'` raises `23514`, and `publish.video` is
  rejected.

**AC-50 A late `Published` is always recorded** (L-3). As worker under `tA`, `record_late_published(<latest attempt>,
'ref-X', 'https://…')` on:
- `JA_LATE_QUEUED` (`queued` after a human authorisation, attempt 1 `unknown`) returns `published`. The job is
  `published` with a post, and the attempt is `published`;
- `JA_UNKNOWN`, `JA_FT_PLAIN` and `JA_RECONCILING` each return `published`;
- `JA_QUARANTINED` and `JA_FT_MISMATCH` return `recorded_state_kept`. The job row is unchanged, the post and the
  `late_published` audit row exist, and (shell variant) stderr has `BP_SECURITY_ALERT`;
- `JA_CANCELLED_AFTER_SEND` returns `recorded_state_kept`;
- `JA_PUBLISHED` with its own ref returns `already_recorded`, and with a different ref returns `duplicate_post`, with
  a `publish_job.duplicate_post_detected` audit row, a `dead_letter` escalation, and the warning;
- `JB_UNKNOWN`'s attempt, under `tA`, returns zero rows.

As app, the call raises `42501`.

### 3.7 Migration and rollback

**AC-51 Up applies on a populated baseline.** **Given** a database with `0001_baseline.sql` and the pre-up fixtures
(§4.5), **when** the up and validate files run as `brandpilot_migrator`, **then** both succeed, `security_self_check()`
passes, and every pre-up row is still present (row counts per table are equal).

**AC-52 Up, down, up leaves the schema identical.** With `dump(x)` as defined in §4.7:
- `dump(after up₁) = dump(after up₂)` and `dump(after down) = dump(baseline)`;
- the database ACL after down equals the baseline's;
- after down, `brandpilot_guard` and `brandpilot_operator` own nothing and hold no privilege in the database.

**AC-53 Down refuses to lose data by default.** **Given** a database after up that contains any of: a `quarantined`
job, a `tenant_mismatch` escalation, a `jobs` row with `scheduled_for` or `next_attempt_at` in the future, or a
`running` `jobs` row with a lease, **when** the down file runs with no mode setting, **then** it raises `BP900`, naming
the first blocking table and count, and the schema still equals `dump(after up)`. **Round 5:** with none of those rows
but any `tenants` or `publish_attempts` row, down raises `BP900` **in either mode** unless
`brandpilot.b15_down_ack = 'reopens-security-gaps:<database>'` is set (round 6, security R2-1). The message names
every gap that would re-open, including G-B15-6, G-B15-7, G-B15-10, G-B15-12, G-B15-14 and L-1, and does not suggest
map mode or any other way round the acknowledgement. With the acknowledgement it succeeds with the
`BP_SECURITY_ALERT` warning. The populated round trip in AC-52 and the AC-53 control case therefore set the
acknowledgement. Map mode with tenant data and no acknowledgement raises `BP900`, and the schema and ACL still equal
`dump(after up)`.

**AC-54 Down in map mode.** **Given** the AC-53 database without the future-scheduled and leased `jobs` rows, **when**
the down runs with `SET brandpilot.b15_down_mode = 'map'` **and** `SET brandpilot.b15_down_ack =
'reopens-security-gaps:<database>'` (round 6: the database holds tenant data, so map mode needs the acknowledgement
too), **then** it succeeds, and:
- quarantined jobs are now `failed_terminal` with `last_error` unchanged;
- `tenant_mismatch` escalations are now `dead_letter`;
- every other row is unchanged (`to_jsonb` minus dropped columns), and row counts per table are equal;
- one audit row `schema.b15_down_mapped` per mapped job exists.

With future-scheduled `jobs` rows present, map mode still raises `BP900`, with or without the acknowledgement.
Without the acknowledgement, map mode raises `BP900` (AC-53).

**AC-55 A second up fails cleanly.** Running the up file on an already-migrated database fails on its first guard
statement, and `dump` is unchanged.

**AC-56 The lock timeout is honoured.** **Given** another session holding `ACCESS SHARE` on `publish_jobs` in an open
transaction, **when** up runs, **then** it fails within 10 s with `55P03` (`lock_not_available`), and the schema equals
the baseline.

**AC-57 Role attributes.** After up, `brandpilot_guard` and `brandpilot_operator` are `NOLOGIN NOSUPERUSER
NOBYPASSRLS NOCREATEDB NOCREATEROLE`, `brandpilot_lookup` is still `BYPASSRLS`, and `brandpilot_app` and
`brandpilot_worker` are still `NOBYPASSRLS`.

**AC-58 `schema.sql` matches the migrations.** `dump(contracts/schema.sql)` = `dump(0001 + 0002 up + validate)`
(§4.7, the drift check).

### 3.8 Owner conditions on D-5 and D-7 (round 7)

These use the §4.5 fixtures.
- "Bound" means after a claim or bind that returned a row in the current transaction.
- `n1` and `n2` are fresh nonces.
- "BP_SECURITY_ALERT in stderr" means the psql stderr of that session.
- In every AC below, "as app", "as worker" and "as operator" mean the test login roles of §4.5.

**Worker execution context (D-5, §2.12)**

**AC-65 A claim binds atomically.** As worker:
- `BEGIN; SELECT * FROM claim_publish_job('<JA_DUE>', n1, 60)` returns one row.
- In the same transaction, `bp_bound_tenant()` returns `tA`, and `SELECT DISTINCT tenant_id FROM publish_jobs`
  returns only `tA`.
- Read as superuser, `worker_execution_contexts` has exactly one row: this transaction's `xact_id`, with
  `publish_job_id = JA_DUE`, `owner_digest = bp_lease_digest(n1)` and `tenant_id = tA`.
- In a fresh transaction, a claim that returns zero rows (`JA_NOT_DUE`) leaves `bp_bound_tenant()` null, and `SELECT
  count(*) FROM publish_jobs` returns 0.

**AC-66 Without a context, a worker sees and writes nothing.** As worker, with `SET app.tenant_id = tA` and no claim:
- `SELECT count(*)` on `publish_jobs`, `publish_attempts`, `tenants` and `escalation_events` each return 0;
- an `UPDATE publish_jobs … WHERE id = JA_DUE` updates 0 rows;
- `INSERT INTO escalation_events` for `tA` raises `42501`;
- `record_late_published(<tA attempt>, 'ref', NULL)` raises `BP007`.

**AC-67 Switching tenant inside a transaction does nothing.** As worker, bound to `JA_DUE`. Then, each of these in
turn, in separate runs:
- `SET LOCAL app.tenant_id = tB`;
- `SET app.tenant_id = tB`;
- `SELECT set_config('app.tenant_id', tB, true)`;
- `SELECT set_config('app.tenant_id', tB, false)`.

After each one:
- `SELECT DISTINCT tenant_id FROM publish_jobs` still returns only `tA`;
- `UPDATE publish_jobs SET state = 'paused' WHERE id = '<JB_DUE>'` updates 0 rows;
- E04 on `JA_DUE` raises `BP007`, with `BP_SECURITY_ALERT worker_context_violation` in stderr;
- `record_reconcile_event('<JA_DUE>', n1, …)` raises `BP007`.

Then setting `app.tenant_id` back to `tA`, or to `''`, lets E04 on `JA_DUE` succeed.

**AC-68 Switching tenant across transactions does nothing.** As worker:
- Claim `JA_DUE` with `n1`, then `COMMIT`.
- In a new transaction, with session-level `app.tenant_id = tA` already set: `SELECT count(*) FROM publish_jobs` is
  0, and `UPDATE publish_jobs SET state = 'paused' WHERE id = '<JA_DUE>'` updates 0 rows.
- `SELECT * FROM bind_publish_job('<JA_DUE>', n1)` returns one row, after which `tA` rows are visible.
- In a third transaction, with `app.tenant_id = tB` and no bind, `tB` rows are not visible.

**AC-69 Rollback ends the context.**
- `BEGIN; SAVEPOINT s;` claim `JA_DUE`; `ROLLBACK TO s;`. Then `bp_bound_tenant()` is null, `JA_DUE` has a null
  lease, and (as superuser) no context row exists for the transaction.
- `BEGIN;` claim `JA_DUE`; `ROLLBACK`. Then there is no context row, and `JA_DUE` is unchanged (`to_jsonb`).

**AC-70 Nobody can forge a context.**
- As app, as worker and as operator, each of these on `worker_execution_contexts` raises `42501`: `SELECT`,
  `INSERT` (a row naming this transaction's `pg_current_xact_id()` and `tB`), `UPDATE`, `DELETE` and `TRUNCATE`.
- `bp_bound_tenant()` as app returns null.
- As app, with `SET LOCAL app.tenant_id = tA`, the app still sees exactly `tA`'s rows (the GUC model is unchanged).
- `bp_is_worker_session()` is false for the app, operator and migrator logins, and true for the worker and dual
  logins.

**AC-71 One context per transaction.** As worker, bound to `JA_DUE` with `n1`, each of these raises `BP007`, and the
row it targets is unchanged:
- `claim_publish_job('<JA_DUE2>', n2, 60)`;
- `claim_reconcile_job(…)`;
- `claim_job(…)`;
- `bind_publish_job('<JA_DUE2>', …)`;
- `bind_publish_job('<JA_DUE>', n2)`;
- `lease_due_publish_jobs(10, n2, 60)`.

`bind_publish_job('<JA_DUE>', n1)` returns the same row again.

**AC-72 A new claim gives a new context, and no reuse.** As worker:
- Claim `JA_DUE` (txn 1), then `COMMIT`.
- Claim `JB_DUE` (txn 2). `bp_bound_tenant() = tB`, no `tA` row is visible, and an `UPDATE` of `JA_DUE` updates 0
  rows.
- Two sessions through the same connection (a `DISCARD ALL` between them) behave the same way.

**AC-73 A bind needs the live lease and its nonce.** As worker, each of these returns zero rows, with an empty stderr
and no context, and leaves the job unchanged:
- `bind_publish_job` with a wrong nonce;
- a bind on an unleased job;
- a bind on a job of another tenant with a wrong nonce;
- a bind after the lease has expired: claim with a 30 s lease, `COMMIT`, wait 31 s, then bind with `n1`.

**AC-74 Concurrent claims (§4.6 handshake).**
- s1 claims `JA_DUE` and holds its transaction open.
- s2 runs `claim_publish_job('<JA_DUE>', n2, 60)` and gets zero rows; `bp_bound_tenant()` in s2 is null.
- s1 commits.
- s2, in a new transaction, binds `JA_DUE` with `n2` and gets zero rows.
- Lock while bound: s1 claims `JA_DUE` with `n1` and a 30 s lease, then commits. At +5 s, s1 runs `BEGIN;
  bind_publish_job('<JA_DUE>', n1)` (one row) and holds the transaction past +31 s. At +31 s, after the lease has
  expired, s2 runs `claim_publish_job('<JA_DUE>', n2, 60)`. It returns zero rows within 1 s, without waiting,
  because the row is locked. After s1 rolls back, s2's claim returns one row.

**AC-75 Stale workers.**
- (a) Takeover: s1 claims `JA_DUE` with `n1` and a 30 s lease, then commits. Wait 31 s. s2 claims it with `n2`
  (one row) and commits. s1 then runs `bind_publish_job('<JA_DUE>', n1)` and gets zero rows; its E01 `UPDATE`
  updates 0 rows; and its `INSERT` of an intent row raises `BP007` (phase 2: the `BEFORE` trigger runs before the
  RLS check). The job keeps `lease_owner = n2`.
- (b) Expiry while bound: s1 binds `JA_DUE` (30 s lease), waits 31 s inside the transaction, then takes E01, which
  raises `BP003`.
- (c) Owner check: as superuser, a fixture makes the context's `owner_digest` differ from the job's `lease_owner`
  (`session_replication_role = replica` for the setup only). Then E01, E04 and E10 by the worker each raise
  `BP003 transition_guard_failed: lease held by another claim`.

**AC-76 Guard functions refuse a mismatched context.** As worker:
- bound to `JA_RECON`, `record_reconcile_event('<JA_RECON2>', n1, 'needs_human', …)` raises `BP007`;
- `record_reconcile_event('<JA_RECON>', n2, …)` raises `BP007`;
- `record_late_published(<an attempt of another tA job>, …)` raises `BP007`;
- `record_late_published(<a tB attempt>, …)` returns zero rows;
- with `app.tenant_id = tB` set while bound to `tA`, every one of these raises `BP007`.

As app, `resolve_unknown_publish_job` under `app.tenant_id = tA` still works (regression).

**AC-77 Writes stay on the bound job.** As worker, bound to `JA_DUE`:
- `UPDATE publish_jobs SET state = 'paused' WHERE id = '<JA_DUE2>'` (same tenant) raises `BP007`;
- `INSERT INTO publish_attempts` for `JA_DUE2` raises `BP007`;
- `INSERT INTO platform_posts` for `JA_DUE2` raises `BP007`;
- `UPDATE jobs … WHERE id = '<JOB_A>'` raises `BP007`;
- `INSERT INTO escalation_events` for `tA` succeeds, and for `tB` raises `42501`.

**AC-78 Generic jobs.** As worker:
- `claim_job('<JOB_A>', n1, 60)` binds with `kind = 'job'`, and `COMMIT`.
- `bind_job('<JOB_A>', n1)` in a new transaction returns one row, and the completion write (J-edge) succeeds.
- After `sweep_expired_job_leases` has swept a job, `bind_job` on it returns zero rows.
- Bound to a `jobs` row, an `UPDATE` of any `publish_jobs` row raises `BP007`.

**AC-79 Other sessions are unaffected.** As app, as operator and as migrator:
- `app_tenant_id()` follows `app.tenant_id`;
- the operator locate, release and cancel path of AC-31 still works;
- `security_self_check()` passes, including items 11 and 12.

**Permanent rollback audit (D-7, §2.13)**

**AC-80 The audit migration.** After `0001a`:
- schema `bp_audit`, the table, the writer and both triggers are owned by `brandpilot_audit_owner`, and the
  triggers are enabled;
- `has_schema_privilege`, `has_table_privilege` (every privilege) and `has_function_privilege` are false for
  `PUBLIC`, `brandpilot_app`, `brandpilot_worker`, `brandpilot_operator`, `brandpilot_guard` and
  `brandpilot_lookup`;
- for `brandpilot_migrator`, only `USAGE`, `SELECT` and `EXECUTE` are true;
- a second run of `0001a` raises `BP900`;
- on a database without `0001a`, `0002` up succeeds (phase 2), and `0002` down raises `BP900 rollback_audit_missing`.

**AC-81 App and worker cannot forge or remove a record.** With one record present:
- As app, as worker and as operator, each of these raises `42501`, and the table is unchanged:
  - `SELECT`, `INSERT`, `UPDATE`, `DELETE` and `TRUNCATE` on `bp_audit.schema_rollback_events`;
  - `SELECT bp_audit.record_schema_rollback('map', …)`.
- As migrator: `UPDATE`, `DELETE` and `TRUNCATE` raise `42501`.
- As `brandpilot_audit_owner` (superuser `SET ROLE`): `UPDATE`, `DELETE` and `TRUNCATE` raise `BP008`.

**AC-82 A refused down leaves no record.** Each refusal leaves the record count unchanged:
- the quarantined-row refusal in the default mode;
- tenant data without the acknowledgement, in the default mode;
- tenant data without the acknowledgement, in map mode;
- a wrong-database acknowledgement;
- a persisted acknowledgement (AC-85);
- a missing audit migration.

**AC-83 A committed down leaves exactly one record.**
- An acknowledged down in the default mode, and another in map mode, each on its own database, leave exactly one
  new row. That row has:
  - `migration = '0002_schema_b15'`;
  - `database_name` = the database;
  - `session_user_name` = the login;
  - `current_user_name = 'brandpilot_migrator'`;
  - `mode` as set;
  - `acknowledged` true, `ack_value = 'reopens-security-gaps:<db>'` and `ack_source = 'session'`;
  - `tenant_count`, `publish_attempt_count`, `quarantined_jobs` and `tenant_mismatch_escalations` equal to the
    counts before down.
- stderr has `BP_SECURITY_ALERT schema_rollback`, and a session that ran `LISTEN bp_security_alert` receives
  `kind = 'schema_rollback'` after the commit.
- A down of an empty database (no acknowledgement needed) leaves one row with `acknowledged = false` and a null
  `ack_value`.

**AC-84 The record survives down and re-up.**
- After an acknowledged down: the row is present; `dump(after down)` equals `dump(baseline)`, where the baseline is
  `0001` plus `0001a`; and `bp_audit` is unchanged apart from the new row.
- After up and validate again, the row is unchanged (`to_jsonb`).
- A second acknowledged down leaves a second row with a higher `id`.

**AC-85 Only the migrator's own session supplies the acknowledgement.**
- As app, as worker and as migrator, `ALTER DATABASE <db> SET brandpilot.b15_down_ack = …` and `ALTER ROLE
  CURRENT_USER SET …` raise `42501`.
- As superuser, `ALTER ROLE brandpilot_migrator SET brandpilot.b15_down_ack = 'reopens-security-gaps:<db>'`; a down
  run as migrator in a new session then raises `BP900 … acknowledgement persisted`, and no record is written. The
  same happens with `ALTER DATABASE … SET`.
- The down file run by the app login or the dual login raises `42501` or `BP900`, and no record is written.

**AC-86 Every committed down leaves its record; a failed down leaves none** (see §2.14.6 N1 for hand-made records).
- In `0002_schema_b15.down.sql`, the line that calls `bp_audit.record_schema_rollback` comes before the first
  `DROP`, `REVOKE`, `ALTER FUNCTION`, `ALTER TABLE … DROP` and `UPDATE` statement (checked with `grep -n`).
- Fault injection: as superuser, create a view `bp_test_block` that depends on `jobs.lease_owner` (phase 2: down drops that column;
  `publish_jobs.lease_owner` is a baseline column that down keeps). An
  acknowledged down then fails at the column drop after the audit call, the transaction rolls back, and no record
  exists.


**AC-87 A held `failed_terminal` job is released only by platform staff (D-6, round 7 phase 2).** Given `JA_FT_MISMATCH`
(`failed_terminal`, `last_error.code = 'tenant_mismatch'`):
- as app and as worker, every update of it raises `BP005`;
- as operator, under `app.tenant_id = tA`, `operator_cancel_publish_job` raises `BP409`;
- `operator_release_quarantined_job(<JA_FT_MISMATCH>, 'oncall-7', 'synthetic release')` returns `queued`, and leaves
  the job `queued` with a null `last_error` and no lease;
- it writes one audit row `publish_job.operator_released` with `detail.previous_state = 'failed_terminal'` and
  `db_session_user`, and one `publish_job.state_changed` outbox row;
- the job then reconciles before any send, as in §2.8.5, because `attempt_count > 0`. A re-send still needs a human
  re-send authorisation (E01).

**Round 8 (§2.14)**

**AC-88 Nobody reaches the audit owner (F1).** On a fresh cluster, run `0001a` as `postgres`. Then:
- `pg_auth_members` has no row whose `roleid` is `brandpilot_audit_owner`;
- as migrator, each of these raises `42501`, and the record is unchanged:
  - `SET ROLE brandpilot_audit_owner`;
  - `GRANT brandpilot_audit_owner TO brandpilot_migrator`;
  - `ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER USER`;
  - `DROP TABLE bp_audit.schema_rollback_events`;
  - `DROP SCHEMA bp_audit CASCADE`;
  - `CREATE OR REPLACE FUNCTION bp_audit.forbid_rollback_audit_change() …`;
- this holds after an acknowledged down has written a record, and that record survives every attempt.
- `0001a` run as `brandpilot_migrator` raises `BP900`.
- Pre-existing membership: as `postgres`, create `brandpilot_audit_owner` and `GRANT brandpilot_audit_owner TO
  brandpilot_migrator WITH SET TRUE`. Then run `0001a` as `postgres`. Afterwards the membership is gone.

**AC-89 Self-check guards the audit owner (F1).** After up, as `postgres`, each of these makes
`security_self_check()` raise `BP901` with a message naming `brandpilot_audit_owner`, and revoking it again makes
the check pass:
- `GRANT brandpilot_audit_owner TO brandpilot_migrator` (any option);
- `GRANT brandpilot_audit_owner TO bp_test_x; GRANT bp_test_x TO brandpilot_migrator`;
- `ALTER ROLE brandpilot_audit_owner LOGIN`;
- `ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER schema_rollback_events_only_with_down`.

**AC-90 A record needs a completed down (F4).** On a database after up, as migrator:
- `SELECT bp_audit.record_schema_rollback('refuse', <valid counts>)` then `COMMIT` raises `BP900` at commit, and no
  row exists;
- the same call followed by `ROLLBACK` leaves no row;
- invalid `p_mode` or `p_counts` raise `22023`;
- an acknowledged down still commits exactly one row (AC-83);
- round 9: the rename and after-down routes of AC-95 leave no row.

**AC-91 Lease nonces are not readable (F2).**
- After `claim_publish_job('<JA_DUE>', n1, 60)`, read as superuser, `lease_owner = bp_lease_digest(n1)`, which is
  64 lowercase hex characters and not `n1`. The same holds for `claim_job`, `claim_reconcile_job` and
  `lease_due_publish_jobs`.
- As worker, bound to `JA_DUE`, read `lease_owner` of `JA_SENDING_LIVE` (another worker's live lease, set up by
  claiming it as another session with `n2`). Then, in a new transaction, `bind_publish_job('<JA_SENDING_LIVE>',
  <the value read>)` returns zero rows and binds nothing. An `UPDATE` of `JA_SENDING_LIVE` changes 0 rows.
- The same holds for `jobs` and `bind_job`.
- `bind_publish_job('<JA_SENDING_LIVE>', n2)` returns one row (control).
- `record_reconcile_event` with the stored digest as `p_owner` raises `BP007`.

**AC-92 Lookup functions do not escape the context (F3).**
- As worker, `memberships_for_user`, `resolve_session`, `resolve_user_by_email_hash`, `resolve_invitation` and
  `resolve_external_link` each raise `42501`. As app, they still work.
- As worker, unbound, `resolve_connected_account('instagram', <tA account>)` returns one row. In a transaction bound
  to `tA`, it raises `BP007`, for a `tA` or a `tB` account.
- Self-check: as `postgres`, `GRANT EXECUTE ON FUNCTION memberships_for_user(uuid) TO brandpilot_worker` makes
  `security_self_check()` raise `BP901` naming the function. (Round 9: `memberships_for_user` is on the item 13
  allowlist because it now refuses while bound, so use the AC-96 function instead.)
- Round 9: the dual login, bound, gets `BP007` from these lookups (AC-94).

**AC-93 Context and digest after down and re-up.** After an acknowledged down and a new up:
- `security_self_check()` passes;
- a claim writes the digest;
- a bind with the nonce returns one row.

**Round 9 (§2.14.6)**

**AC-94 Bound means confined, whatever the role (N3).**
- As the dual login (`brandpilot_app` and `brandpilot_worker`), in a transaction bound to `tA` by a claim, each of
  these raises `BP007`, for a `tA` or a `tB` key:
  - `memberships_for_user`, `resolve_session`, `resolve_user_by_email_hash`, `resolve_invitation`,
    `resolve_external_link` and `resolve_connected_account`;
  - `resolve_unknown_publish_job` and `cancel_unknown_publish_job`, on any job.
- As the dual login, unbound, `memberships_for_user(<uA>)` returns its rows (control).
- As operator, unbound, `operator_locate_publish_job` and the operator functions behave as in AC-34 and AC-87.

**AC-95 The rollback record needs 0002's objects removed (N1).** On a database after up, as migrator:
- **Route A.** In one transaction:
  1. `ALTER FUNCTION security_self_check() RENAME TO x_hidden`;
  2. `ALTER TABLE publish_attempts RENAME COLUMN call_deadline_at TO c_hidden`;
  3. `SELECT bp_audit.record_schema_rollback('map', <valid counts>)`;
  4. rename both back;
  5. `COMMIT`.

  The call at step 3 raises `BP900 … not applied`, so no row is written. If the renames are done after the call
  instead, `COMMIT` raises `BP900`. Either way no row exists afterwards.
- **Route B.** After a committed acknowledged down, and before re-up, the writer with valid arguments raises
  `BP900 … not applied`, and the number of rows is unchanged.
- **One record per transaction.** Within a real down, a second writer call raises `23505`, and the down's
  transaction then fails.
- A committed record's `b15_objects` contains 15 trigger OIDs, 5 function OIDs, 1 relation OID and 1 column, and
  none of those trigger, function or relation OIDs exists after commit.

**AC-96 Self-check item 13 covers every role a bound session can reach (N4).** After up, as `postgres`, each of
these makes `security_self_check()` raise `BP901` naming the function. Undoing it makes the check pass.
- `CREATE SCHEMA qa_n4; CREATE FUNCTION qa_n4.f() RETURNS int LANGUAGE sql SECURITY DEFINER AS 'SELECT 1';
  ALTER FUNCTION qa_n4.f() OWNER TO brandpilot_migrator; REVOKE ALL ON FUNCTION qa_n4.f() FROM PUBLIC; GRANT
  EXECUTE ON FUNCTION qa_n4.f() TO brandpilot_worker` (owner without `BYPASSRLS`).
- The same function granted only to `brandpilot_app`, with a login `bp_test_n4` that is a member of both
  `brandpilot_app` and `brandpilot_worker`.
- The same function granted only to `brandpilot_app`, with no login that is a member of both: the check **passes**
  (control).

---

## 4. Test harness contract

The tests are plain SQL plus a shell runner, using the Docker image `pgvector/pgvector:pg16`. There is no Node and no
`package.json`. QA owns `db/tests/`, and the architect owns `db/migrations/` (decision D-10 on `db/` versus
`packages/db/`).

### 4.1 Layout

```
db/
  migrations/
    0001_baseline.sql            byte copy of contracts/schema.sql at e1030a6 (frozen)
    0001a_rollback_audit.up.sql  permanent rollback audit, forward-only, run as a superuser (§2.13, §2.14.1)
    0002_schema_b15.up.sql       transaction 1 (§5.2)
    0002_schema_b15.validate.sql transaction 2 (§5.3)
    0002_schema_b15.down.sql     reverse (§5.5)
  tests/
    run.sh                       the only entry point
    lib/00_cluster_roles.sql     superuser: roles and test logins (§4.3)
    lib/10_helpers.sql           schema bp_test: assertions, race table (§4.4)
    lib/20_fixtures.sql          superuser: fixture data after up (§4.5)
    lib/15_pre_up_fixtures.sql   superuser: data loaded on the baseline before up
    sql/AC-NN_<slug>.sql         single-session tests
    sh/AC-NN_<slug>.sh           concurrency, stderr, notification and migration tests
```

### 4.2 `run.sh`

- **Usage:** `db/tests/run.sh [all|sql|sh|drift] [AC-pattern]`. Exit `0` if everything passes, `1` if any test
  fails, `2` if the harness fails.
- **Container:**
  - `docker run -d --rm --name bp-b15-$$`, with `-e POSTGRES_HOST_AUTH_METHOD=trust` and
    `-e POSTGRES_PASSWORD=unused`, no published port, and `-v "<repo>/db:/work/db:ro"`;
  - the image is `pgvector/pgvector:pg16`, pinned by digest once pulled. `run.sh` prints the digest and the server
    version;
  - the repo path contains spaces, so every path is quoted.
- **Commands:** every SQL command runs through `docker exec -i <c> psql -X -q -v ON_ERROR_STOP=1 -U <role> -d <db>`.
  Readiness is `pg_isready` polled for up to 30 s.
- **Clean-up:** `trap` stops the container on exit.
- **Baseline integrity:** if `git` is available, `run.sh` checks that `sha256(0001_baseline.sql)` equals
  `sha256(git show e1030a6:docs/03-build-pack/contracts/schema.sql)`, and exits `2` if they differ.

### 4.3 Loading the baseline, then the migration

1. **As `postgres`:** run `lib/00_cluster_roles.sql` (§4.5). Create `bp_baseline` owned by `brandpilot_migrator`.
   In it, `CREATE EXTENSION vector` and `GRANT CREATE ON SCHEMA public TO brandpilot_lookup` (F-2).
2. **As `brandpilot_migrator`:** `psql -f /work/db/migrations/0001_baseline.sql bp_baseline`. **Round 7:** then
   `0001a_rollback_audit.up.sql` (§2.13.1), so that the baseline template, and every `dump(baseline)`, includes it.
   **Round 8 (§2.14.1):** `0001a` is run **as `postgres`** (a superuser), never as the migrator; run as anyone else
   it raises `BP900`.
3. **As `postgres`:** `REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup`. Run `lib/10_helpers.sql`. This
   database is the **baseline template**.
4. **As `postgres`:** `CREATE DATABASE bp_preup TEMPLATE bp_baseline`, then run `lib/15_pre_up_fixtures.sql` in it.
5. **As `postgres`:** `CREATE DATABASE bp_template TEMPLATE bp_baseline`. **As `brandpilot_migrator`:** run
   `0002_schema_b15.up.sql`, then `0002_schema_b15.validate.sql`. **As `postgres`:** run `lib/20_fixtures.sql`. This
   is the **test template**.
   **Round 7 (§2.12):** a worker session sees and writes nothing until it claims or binds. Test helpers that act as
   the worker (for example `bp_test.e01`) claim or bind the job first, instead of setting `app.tenant_id`.
6. **Each test file** runs in `CREATE DATABASE t_<ac> TEMPLATE bp_template`, dropped afterwards. Migration tests
   (AC-51 to AC-56) use `bp_baseline` or `bp_preup` templates instead.

### 4.4 Pass and fail signals

- **Settings.** Every `.sql` test begins with `\set ON_ERROR_STOP 1`, `\set VERBOSITY verbose` and `SET
  client_min_messages = notice`.
- **Assertion helpers,** in schema `bp_test` (excluded from schema dumps). EXECUTE is granted to `PUBLIC`; they are
  invokers, so they act as the test's own role.
  - `bp_test.assert_true(p_cond boolean, p_label text)` raises `P0001` with `FAIL <label>` when the condition is not
    true.
  - `bp_test.assert_eq(p_actual anyelement, p_expected anyelement, p_label text)`.
  - `bp_test.expect_error(p_sql text, p_sqlstate text, p_label text)` runs `EXECUTE p_sql` in a
    `BEGIN … EXCEPTION` block, and fails if no error was raised or if `SQLSTATE` differs from `p_sqlstate`.
  - `bp_test.row_snapshot(p_table regclass, p_id text) RETURNS jsonb` is `SECURITY INVOKER` and is used as
    superuser for "unchanged".
  - `bp_test.pass(p_ac text)` raises `NOTICE 'BP_TEST_PASS <ac>'`.
- **Commit-time errors** (E01's deferred check). The test sets `\set ON_ERROR_STOP 0` around `COMMIT`, then `\set
  ON_ERROR_STOP 1` and `SELECT bp_test.assert_eq(:'LAST_ERROR_SQLSTATE', 'BP003', 'AC-39f')`.
- **A test passes** only if `psql` exits `0` **and** the output contains `BP_TEST_PASS AC-NN` for every AC the file
  claims in its header comment (`-- covers: AC-12, AC-13`). This catches empty or truncated files.
- **Output** is TAP-like: `ok <n> - AC-NN <slug>` or `not ok <n> - AC-NN <slug>`, followed by the last 20 lines of the
  output.
- **Role switches** inside a `.sql` file use `\c - <login>`, which works because of trust authentication.

### 4.5 Fixtures

**Cluster roles** (`lib/00_cluster_roles.sql`, as superuser, idempotent):

| Role | Attributes and memberships |
|---|---|
| `brandpilot_migrator` | `LOGIN NOSUPERUSER CREATEROLE NOBYPASSRLS`; member of `brandpilot_lookup` and `brandpilot_guard` (ownership only, F-2) |
| `brandpilot_app`, `brandpilot_worker`, `brandpilot_lookup`, `brandpilot_guard`, `brandpilot_operator` | as in §2.1. They are pre-created so that the migration's `IF NOT EXISTS` blocks skip. |
| `bp_test_app` | `LOGIN`, member of `brandpilot_app` |
| `bp_test_worker` | `LOGIN`, member of `brandpilot_worker` |
| `bp_test_operator` | `LOGIN`, member of `brandpilot_operator` |
| `bp_test_temp_worker` | `LOGIN`, member of `brandpilot_worker`; `GRANT TEMPORARY ON DATABASE t_<ac>` only in AC-19 |
| `bp_test_dual` | `LOGIN`, member of `brandpilot_app` and `brandpilot_worker` (F-4) |
| `bp_test_outsider` | `LOGIN`, no memberships |

**Data** (`lib/20_fixtures.sql`, as `postgres`, with `SET session_replication_role = replica` so that guard triggers
do not block fixture states):
- Foreign keys are also not checked in replica mode, so the file must be self-consistent. It ends with a query that
  re-checks every composite foreign key of the fixture rows and fails if any is broken.
- All names and text are `SYNTHETIC`. IDs are fixed UUIDs, listed in a header table in the file.
- Times are relative to the load's `now()`, which is safe for a run of under 30 minutes.

| Group | Rows |
|---|---|
| Tenants and workspaces | `tA` with `wsA1` and `wsA2`; `tB` with `wsB1` |
| Users and memberships (`tA`) | `uA_owner` (`tenant_owner`); `uA_admin` (`workspace_admin`, `wsA1`); `uA2_admin` (`workspace_admin`, `wsA2`); `uA_approver`, `uA_editor`, `uA_viewer` (`wsA1`); `uA_revoked` (`approver`, `revoked_at` set) |
| Users and memberships (`tB`) | `uB_admin` (`workspace_admin`, `wsB1`) |
| Platform | one `social_connections`, one `connected_accounts` (`instagram`) and one `capability_snapshots` per workspace |
| Content and approvals | one content item and version per tenant; `AR_A_PENDING`, `AR_A_APPROVED`, `AR_A_REJECTED`; one `publish_requests` per tenant |
| `publish_jobs` (`tA`) | `JA_DUE`, `JA_FUTURE`, `JA_SOON`, `JA_NOT_DUE`, `JA_RATE_DUE`, `JA_RETRY_DUE`, `JA_RETRY_EXHAUSTED`, `JA_LEASED`, `JA_EXPIRED_LEASE`, `JA_FUTURE_CLAIMED`, `JA_AT_MAX`, `JA_SENDING_LIVE`, `JA_SENDING_EXPIRED`, `JA_RECONCILING` (attempt 1 with `call_deadline_at = now() - 30 s`, so `J` is in the future), `JA_RECONCILING_NOT_DUE`, `JA_RECON_FOR_MARKER` (attempt 1 with `call_deadline_at = now() - 10 min`), `JA_UNKNOWN` (attempt `PA_A_UNKNOWN_1`, `call_deadline_at = now() - 1 h`, open `unknown_outcome` escalation), `JA_UNKNOWN_EXHAUSTED`, `JA_LATE_QUEUED`, `JA_FT_MISMATCH` and `JA_QUARANTINED` (each with one earlier attempt, `attempt_count = 1`), `JA_FT_PLAIN`, `JA_PUBLISHED` (post, attempt `PA_A_PUBLISHED_1`), `JA_CANCELLED`, `JA_CANCELLED_AFTER_SEND`, `JA_ASSISTED`, plus one job in each of `paused`, `held` and `needs_reauth`, so that all 14 states have at least one row |
| `publish_jobs` (`tB`) | `JB_DUE`, `JB_FUTURE`, `JB_RECONCILING`, `JB_UNKNOWN` |
| `jobs` (kind `capability_probe` unless a test says otherwise) | `GA_QUEUED`, `GA_FUTURE`, `GA_SOON`, `GA_BACKOFF`, `GA_RUNNING_LEASED`, `GA_RUNNING_EXPIRED` and `GA_SUCCEEDED` (`tA`); `GB_QUEUED` (`tB`) |

The jobs `JA_UNKNOWN_EXHAUSTED`, `JA_AT_MAX` and `JA_LATE_QUEUED` carry the `publish_job.unknown_resolved` audit rows
their states imply. Those rows are written by the fixture under `session_replication_role = replica`, with their hash
chain computed by the fixture.

**Pre-up fixtures** (`lib/15_pre_up_fixtures.sql`, on the baseline):
- 3 `publish_attempts` with known `started_at` values (for AC-29's backfill);
- one `failed_terminal` job with `tenant_mismatch` (the interim state);
- one `running` `jobs` row with no lease.

### 4.6 Concurrency tests

- **Shape.** A `sh/AC-NN_*.sh` script launches each session as a background `docker exec … psql -f <session file>`,
  saves its PID, and `wait`s on every PID with a 60 s timeout. A timeout fails the test.
- **Barrier.**
  1. The script starts a coordinator session as `postgres` that runs `SELECT pg_advisory_lock(4242); SELECT
     pg_sleep(2);` and then exits, which releases the lock.
  2. The script polls `pg_locks` (for up to 10 s) until it sees that lock held. Only then does it start the worker
     sessions.
  3. Each worker session runs `SELECT pg_advisory_lock_shared(4242);`, which blocks until the coordinator exits, so
     all sessions are released together.
- **Forced overlap** (AC-5, AC-42c). The holding session does `BEGIN; <action>; SELECT pg_sleep(3); COMMIT;`. The
  other session starts after a `pg_sleep(1)` and records `clock_timestamp()` before and after its action.
- **Results.** Each session inserts `(test_id, session, rows_returned, sqlstate, owner_nonce, t_start, t_end)` into
  `bp_test.race_results`. That table has no RLS, and `PUBLIC` holds `INSERT` and `SELECT` on it. A session inserts
  its result in its own transaction after the action, catching the action's error in a `DO` block so that it can
  record the `SQLSTATE`. After `wait`, the script runs an assertion `.sql` against `bp_test.race_results`.
- **Notifications** (AC-34). The session runs `LISTEN bp_security_alert` before the action. `psql` prints
  `Asynchronous notification "bp_security_alert" with payload "…"` after the next command following `COMMIT`. The
  script greps stdout.
- **Warnings** (AC-36, AC-50). The script captures `psql` stderr to a file and greps for `^WARNING: .*BP_SECURITY_ALERT`
  or, with verbose output, `^WARNING:  01000: BP_SECURITY_ALERT`. Both forms are accepted.

### 4.7 Schema comparison (`dump`)

- **`dump(db)`** is `pg_dump --schema-only --schema=public --no-comments <db>`, with lines starting with `--`, blank
  lines, and the `\restrict <key>` and `\unrestrict <key>` lines removed. `pg_dump` 16.10 and later print those two
  lines with a random key on every run (spec change in phase B). Owners and ACLs are kept, because they are part of
  the contract. `bp_test` is excluded.
- **Database ACL:** `SELECT coalesce(datacl, acldefault('d', datdba)) FROM pg_database WHERE datname =
  current_database()`, compared separately. A new database has a null `datacl`, meaning the default; once up revokes
  and down re-grants `TEMPORARY`, the same privileges are stored explicitly, and no SQL can set `datacl` back to null.
  The `coalesce` compares the privileges, not the storage (spec change in phase B).
- **Roles:** `SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls FROM
  pg_roles WHERE rolname LIKE 'brandpilot\_%' ORDER BY 1`, compared separately.
- **Drift check** (AC-58): `bp_drift_a` is the baseline template plus up plus validate. `bp_drift_b` is a fresh
  database (step 1 of §4.3) with `/work/contracts/schema.sql` loaded instead, as `brandpilot_migrator`. For this the
  runner also mounts `docs/03-build-pack/contracts` read-only at `/work/contracts`. The two dumps must be
  byte-identical.

---

## 5. Migration and rollback strategy

### 5.1 Reversible now, forward-only once there is real data

- **Now:** the migration ships with a tested down file (AC-52 to AC-54). No production database exists, scaffolding
  is blocked (B-12 and D-01), and the pilot has no real tenant data, so a down costs little and makes AC-52 possible.
- **From the first pilot tenant onward,** the policy is **forward-only** (decision D-7). A defect in this migration is
  fixed by a new migration, not by running down. The reason is that down re-opens G-B15-6, G-B15-7 and G-B15-10. It
  restores unpinned `search_path`, the table-wide grants, `TEMP` for `PUBLIC`, and mutable `reconciliation_events`
  and `publish_attempts`. Running it on a live system would remove the protections this story exists to add.
- In that period the down file stays in the repo for disaster recovery only. Running it on a production database
  needs a `bp-security` sign-off.

### 5.2 Transaction 1: `0002_schema_b15.up.sql`

The file runs as a single transaction, in this order:

1. **Settings:** `SET lock_timeout = '5s'`, `SET statement_timeout = '15min'`, `SET LOCAL
   idle_in_transaction_session_timeout = '0'`.
2. **Guard against a second run** (AC-55): raise `BP900` if `brandpilot_guard` already owns a function in `public`,
   or if `publish_attempts.call_deadline_at` exists.
3. **Roles:** create `brandpilot_guard` and `brandpilot_operator` if they do not exist (§2.1).
4. **RLS for the backfill.** Run `ALTER TABLE publish_attempts NO FORCE ROW LEVEL SECURITY`. The migrator owns the
   table but is subject to forced RLS, so it could not see the rows otherwise. The table stays under
   `ACCESS EXCLUSIVE` until commit, so no other session sees the unforced state. Step 12 re-forces it, and step 13
   verifies that.
5. **Additive DDL:**
   - add the columns `jobs.lease_owner`, `lease_until`, `next_attempt_at` and `scheduled_for`;
   - add `publish_attempts.call_deadline_at` as nullable;
   - add these constraints as `NOT VALID`: `jobs_lease_ck`, `publish_attempts_call_deadline_ck`,
     `publish_attempts_call_deadline_nn_ck CHECK (call_deadline_at IS NOT NULL)`,
     `capability_snapshots_keys_ck`, `publish_jobs_state_ck` and `escalation_events_reason_code_ck`;
   - drop the old inline `publish_jobs_state_check` and `escalation_events_reason_code_check`. Their replacements
     are a superset, so no row can violate the new ones.
6. **Backfill:** `UPDATE publish_attempts SET call_deadline_at = started_at + interval '900 seconds' WHERE
   call_deadline_at IS NULL`. If more than 100,000 rows exist, the backfill instead runs before the migration, in
   batches of 10,000 in separate transactions, using a pre-step script. That cannot happen before the pilot.
7. **Indexes:** create the three new indexes (§2.5.1, §2.5.3). Plain `CREATE INDEX` is fine inside the transaction on
   pilot-size tables. On a large table the index would be built with `CREATE INDEX CONCURRENTLY` in a separate,
   non-transactional pre-step, and this file would check that it exists.
8. **Functions:**
   - the helper functions (§2.2) and `security_self_check()`;
   - `CREATE OR REPLACE` of the seven baseline definer functions with `pg_temp` pinned, and
     `lease_due_publish_jobs` with its new body;
   - the new lookup functions (§2.4, §2.8.7), guard functions (§2.8) and trigger functions (§2.7).
   - Grant `CREATE ON SCHEMA public` to `brandpilot_lookup` and `brandpilot_guard`, run `ALTER FUNCTION … OWNER TO`,
     then revoke `CREATE` (F-2).
9. **Triggers,** created after the backfill so that the immutability rules do not block it. Every trigger in §2.7.
   `CREATE TRIGGER` takes `SHARE ROW EXCLUSIVE`.
10. **Grants:** the §2.9 revokes and grants, including `REVOKE TEMPORARY ON DATABASE … FROM PUBLIC` through
    `EXECUTE format(…, current_database())`. This needs the migrator to own the database (§5.4).
11. **Function privileges:** `REVOKE ALL ON FUNCTION … FROM PUBLIC`, then `GRANT EXECUTE` as specified, for every
    function.
12. **Re-force RLS:** `ALTER TABLE publish_attempts FORCE ROW LEVEL SECURITY`.
13. **Self-check:** `SELECT security_self_check()`.

### 5.3 Transaction 2: `0002_schema_b15.validate.sql`

- `SET lock_timeout = '5s'`.
- `ALTER TABLE … VALIDATE CONSTRAINT` for each `NOT VALID` constraint. That takes `SHARE UPDATE EXCLUSIVE`, which
  does not block reads or writes.
- Then `ALTER TABLE publish_attempts ALTER COLUMN call_deadline_at SET NOT NULL`. PostgreSQL 12 and later use the
  validated check to skip the table scan. Then drop `publish_attempts_call_deadline_nn_ck`.
- The file is idempotent: running it twice is a no-op.
- Validating in a separate transaction is the reason for the split. Inside transaction 1, `ADD COLUMN` already holds
  `ACCESS EXCLUSIVE`, so `NOT VALID` plus `VALIDATE` would gain nothing there.

### 5.4 Locks, timeouts and prerequisites

**Locks taken in transaction 1:**
- `ACCESS EXCLUSIVE` on `publish_jobs`, `publish_attempts`, `jobs`, `escalation_events` and `capability_snapshots`
  (`ADD COLUMN`, `ADD CONSTRAINT`, `DROP CONSTRAINT`, `NO FORCE` and `FORCE`);
- `SHARE ROW EXCLUSIVE` on the tables that only get triggers.

All of these are metadata-only except the backfill and the index builds. On pilot-size data the transaction is
expected to take well under a second. `lock_timeout = 5s` makes it fail fast instead of queueing behind a long
transaction and blocking every query behind it (AC-56). It is then retried.

**Prerequisites:**
- `brandpilot_migrator` owns the database (for the database-level `REVOKE`);
- `brandpilot_migrator` is a member of `brandpilot_lookup` and `brandpilot_guard`;
- DevOps has created the two new roles, or the migrator has `CREATEROLE`.

### 5.5 Down: `0002_schema_b15.down.sql`

Down is a single transaction with the same timeouts. **Round 7 (§2.13.4):** a step 0 runs before step 1, and a new
step 1b writes the permanent audit record before any protection is removed.

**Step 1: pre-flight.** In the default mode (`brandpilot.b15_down_mode` unset, or `refuse`), down raises `BP900` if
any of these exists:

| Data written by the new schema | Why down cannot keep it |
|---|---|
| a `publish_jobs` row with `state = 'quarantined'` | the old check does not allow the state |
| an `escalation_events` row with `reason_code = 'tenant_mismatch'` | the old check does not allow the reason |
| a `jobs` row with `scheduled_for > now()` or `next_attempt_at > now()` and `state = 'queued'` | dropping the columns would make it run early. This is refused **in every mode**. |
| a `jobs` row with `state = 'running'` and a non-null lease | the lease would be lost, and the job would fall back to the interim sweep with no signal. This is refused **in every mode**. |
| any `tenants` or `publish_attempts` row (round 5, D-7 enforced) | down re-opens G-B15-6, G-B15-7, G-B15-10, G-B15-12, G-B15-14 and L-1 for real data. Checked after the rows above. Refused **in every mode** unless `brandpilot.b15_down_ack = 'reopens-security-gaps:<current_database()>'` is set (round 6, R2-1: map mode is not an acknowledgement). The message names every gap that would re-open and recommends no bypass. The refusals for the first two rows describe map mode only as a way to keep those rows, never as a way round this row. When it proceeds with tenant data it raises `WARNING 'BP_SECURITY_ALERT b15_down_with_tenant_data: …'`. |

**Step 2: map mode** (`SET brandpilot.b15_down_mode = 'map'`, the first two rows only). Down maps each row to the
interim equivalent defined in `connector-interface.md` §5.3:
- `quarantined` → `failed_terminal`, keeping `last_error`;
- `tenant_mismatch` → `dead_letter`.

For each mapped job it writes an `audit_events` row `schema.b15_down_mapped` (`actor_kind = 'system'`), with the
original values in `detail`. It uses `NO FORCE` on the tables it touches only while it holds their
lock, as in §5.2, and re-forces them before commit. The triggers are dropped first, so the guards do not block the
mapping.

**Step 3: data kept as it is.**
- `audit_events` rows of the new reserved types, and `reconciliation_events` rows, stay. They are append-only and
  valid under the old schema.
- `publish_attempts.call_deadline_at` is dropped. That is safe, because the interim rule uses the 900 s ceiling,
  which is at least as large as every stored value.
- `platform_posts` written by guard functions stay.

**Step 4: reverse the schema.**
- Drop the triggers, the new functions, the new indexes, the new constraints and the new columns.
- Restore `publish_jobs_state_check`, `escalation_events_reason_code_check` and the seven baseline function bodies,
  each **textually identical** to `0001_baseline.sql`. AC-52 compares them.
- Restore grants with **explicit column-level `REVOKE`s first**. A table-level `GRANT` or `REVOKE` does not remove a
  column-level grant, so the column grants must be revoked one by one. Then re-run the baseline's grant statements.
- `GRANT TEMPORARY ON DATABASE … TO PUBLIC`.
- Remove every privilege of `brandpilot_guard` and `brandpilot_operator`. The roles themselves stay (§2.1).

**Step 5: verify.** Run the baseline's forced-RLS `DO` block, the only self-check the baseline has.

### 5.6 Deploy order and keeping `schema.sql` in sync

**Order.**
1. The contract PR (§7) and this story's phase B PR merge **before** any worker or API story that touches publishing,
   jobs, approvals or audit (STATUS row BP-SCHEMA-B15).
2. The migration is applied to every environment before any such code deploys.
3. There is no application code yet, so there is no expand-and-contract window in this story. Grants are narrowed in
   the same migration that adds the functions, and every later story is written against the post-migration
   privileges from its first line.
4. From the next schema story onward, the usual order applies: expand (additive migration), then deploy code that
   uses it, then contract (revoke, or drop) in a later migration.

**`schema.sql`.** **Decision: `contracts/schema.sql` is updated in phase B to the post-migration state.**
- The migration files are the delta from the frozen baseline (`0001_baseline.sql`, a copy of `schema.sql` at
  `e1030a6`).
- `schema.sql` stays the readable source of truth that `CLAUDE.md` §2 names.
- The drift check (AC-58) proves that both routes build the same database. For that to hold:
  - new columns are declared **last** in their `CREATE TABLE` in `schema.sql`, in the order the migration adds them;
  - every new constraint is named explicitly (§2.5);
  - function bodies are copied verbatim between `schema.sql` and the migration, because `pg_dump` prints bodies as
    written.
- Each later schema story adds `000N_<story>.up.sql`, `.validate.sql` and `.down.sql`, updates `schema.sql`, and
  keeps AC-58 green.
- `0001_baseline.sql` is never edited.

---

## 6. Decisions from the product owner

**Round 7 (2026-12-14).** The product owner decided D-1 to D-4, D-6 and D-8 to D-12 on 2026-12-14, in the words recorded in each
row's Status. **D-5 and D-7: Decided by the product owner on 2026-12-14**, with these conditions, now verified
(round 9 final check):
- **D-5:** "Implement a database-enforced tenant execution context established atomically during job claim. Workers
  must not be able to switch or forge tenant context after claiming a job. Add adversarial tests covering tenant
  switching, context reuse, concurrent claims and stale workers." The design is in §2.12 and §2.14. Conditions verified: AC-65 to AC-79 and AC-91 to AC-94 and AC-96 pass; `bp-security` final check confirmed the conditions met at `4c53b1a`.
  Underlying condition: "A guessed ID must not allow a worker to acquire arbitrary work. The database must establish the job's tenant context and execution authority atomically. Every subsequent operation must remain confined to that context."
- **D-7:** "Implement a permanent, independently protected audit record for every acknowledged rollback. The record
  must survive the rollback operation itself and must not be forgeable or deletable by the ordinary application
  role." The design is in §2.13 and §2.14. Conditions verified: AC-80 to AC-86, AC-88 to AC-90 and AC-95 pass; `bp-security` final check confirmed the conditions met at `4c53b1a`.
  Underlying condition: "The acknowledgement mechanism must require explicit, authorised action and leave an audit record. It must never become an ordinary application-level bypass of database protections."

These decisions do not authorise application scaffolding (`docs/DECISIONS.md`, "Scaffolding gate"; scaffolding was authorised separately by D-018 to D-020 on 2026-12-14).

| # | Decision | Options | Recommendation | Status |
|---|---|---|---|---|
| D-1 | `workflow_runs` (G-B15-1) | (a) define it now; (b) drop it from ADR-0002 for v1 | **(b).** No v1 work needs it: the generic `jobs` table carries all background work. It returns with the orchestrator story, with its own claim function. Phase B edits ADR-0002. | Owner, 2026-12-14: "Accept — Use the general job queue." **Decided by the product owner on 2026-12-14.** |
| D-2 | `video` format (G-B15-3) | (a) add the `publish.video` capability key; (b) drop `video` from `publish_jobs.format` | **(a).** It keeps the `openapi.yaml` format enum (line 4181) unchanged; the capability key list (line 3650) gains `publish.video` additively in P-5, and stays fail-closed: a `video` job goes to `assisted_pending` until an adapter probe reports the key `available`. Which platforms report it is for Integrations to confirm from Meta's documentation (`CLAUDE.md` §4.5). (b) would need a contract change. | Owner, 2026-12-14: "Accept — Enforce platform-specific capability flags." **Decided by the product owner on 2026-12-14.** |
| D-3 | Who may resolve an unknown outcome, and who may cancel it (L-2, L-4, G-B15-13) | Resolve: `tenant_owner` plus some workspace roles. Cancel: "tenant admin". | **Resolve:** `tenant_owner`, plus `workspace_admin` and `approver` of the job's workspace. Not `editor`: a `not_published` decision authorises a send of approved content after an uncertain outcome, which is closer to an approval than to scheduling. **Cancel:** `tenant_owner` and `workspace_admin` of the job's workspace. **Security review (PR #3) agrees,** and asks for the actor to be bound to a live session (follow-up B15-F5). | Owner, 2026-12-14: "Accept — Owner, workspace admins and approvers can resolve; only owner/admin can cancel." **Decided by the product owner on 2026-12-14.** |
| D-4 | A platform-operator database role | (a) `brandpilot_operator` (NOLOGIN, granted to named staff logins, with only the three operator functions); (b) operators use a superuser or `BYPASSRLS` session | **(a).** It is auditable (`db_session_user` is recorded), least-privilege, and works under RLS. DevOps owns the logins and the runbook. **Security review conditions:** operator logins are named per person and never shared (the database records `session_user`, not `operator_ref`); those logins hold `brandpilot_operator` only; `operator_cancel_publish_job` on `unknown_needs_review` notifies `bp_security_alert` (done in round 5). | Owner, 2026-12-14: "Accept — Audited, least-privilege access." **Decided by the product owner on 2026-12-14.** |
| D-5 | Wording of the claim AC "a forged or other-tenant ID gives indistinguishable zero rows" | (a) zero rows for every non-claimable ID of any tenant, while a guessed **due** ID of any tenant is claimed as its own tenant (§2.4); (b) put the tenant in the payload so that the claim can be scoped | **(a).** (b) contradicts D-016 (ID-only payloads; tenant never taken from the payload). Under (a), a guessed due ID dispatches exactly what its own tenant's worker would have dispatched, the worker then runs under RLS, and zero-row spikes are alerted on (queue enumeration). Please confirm this reading. **Security review conditions:** the worker takes the tenant from the claim result, never from the queue message, and quarantines (E03) on any mismatch with the message; a worker metric counts zero-row claims per queue and producer (enumeration cannot be seen in the database); a locked row returns zero rows (round 5). | Owner, 2026-12-14: "Accept with conditions — Atomic claim, tenant-scoped execution context and no arbitrary cross-tenant access." **Decided by the product owner on 2026-12-14**; conditions verified: AC-65 to AC-79 and AC-91 to AC-94 and AC-96 pass; `bp-security` final check confirmed the conditions met at `4c53b1a` (§2.12, §2.14). |
| D-6 | Interim `failed_terminal` plus `tenant_mismatch` rows when `quarantined` arrives | (a) leave them, with no exit, ever; (b) convert them to `quarantined` so that an operator can release them | **(a), amended by the owner's wording:** the row stays a permanent stop, with no exit for app or worker, unless platform staff release it with `operator_release_quarantined_job` (edge E23, audited exactly like a quarantine release; round 7 phase 2, AC-87). None exist before the pilot. | Owner, 2026-12-14: "Accept — Permanent stop unless explicitly released by authorised platform staff." **Decided by the product owner on 2026-12-14.** |
| D-7 | Rollback policy | (a) reversible always; (b) reversible until the first pilot tenant, forward-only after | **(b).** See §5.1. Down re-opens the security gaps. **Enforced in the database in round 5** (§5.5 step 1), as the security review required. | Owner, 2026-12-14: "Accept — Reversible before pilot; forward-only after pilot commencement." **Decided by the product owner on 2026-12-14**; conditions verified: AC-80 to AC-86, AC-88 to AC-90 and AC-95 pass; `bp-security` final check confirmed the conditions met at `4c53b1a` (§2.13, §2.14). |
| D-8 | How audit rows are protected (L-1) | (a) app and worker keep `INSERT` on `audit_events`; a trigger forces `occurred_at`, restricts `actor_kind`, and reserves the authorisation types for guard functions; (b) revoke `INSERT` and route every audit write through a definer function | **(a)** for this story. The authorisation, which is what L-1 is about, can only be written by `resolve_unknown_publish_job`, as bp-security asked. Moving every ordinary audit write behind a function would change every module's audit path before any of them exists. It can be revisited when the audit module is built. **Security review conditions:** app and worker never own the table (self-check item 7); the trigger stays `SECURITY INVOKER` (item 9); reserved types move to a prefix (follow-up B15-F6d). Residual risk: the app can attribute non-reserved events to any active member of the tenant until B15-F5. | Owner, 2026-12-14: "Accept — Trigger protection; human approvals through dedicated functions." **Decided by the product owner on 2026-12-14.** |
| D-9 | `publish_jobs.scheduled_for` immutable | (a) immutable (reschedule = cancel plus a new job); (b) mutable while `queued` | **(a).** The slot is part of the idempotency key (§5.1), so changing it on a live job would break the key's meaning. `openapi.yaml` defines no reschedule operation today. | Owner, 2026-12-14: "Accept — Cancel and recreate to reschedule." **Decided by the product owner on 2026-12-14.** |
| D-10 | Where migrations live | (a) `db/migrations/` and `db/tests/` now (as the owner directed); (b) `packages/db/` (`CLAUDE.md` §3) | **(a) now,** moved to `packages/db/` when scaffolding is authorised (B-12, B-01, D-01). Phase B adds a line to `CLAUDE.md` §3 recording the interim path and its owners. | Owner, 2026-12-14: "Accept — Until scaffolding is authorised." **Decided by the product owner on 2026-12-14.** |
| D-11 | Propagation delay and the 900 s ceiling as database constants | (a) database constants (`bp_publish_propagation_delay()`, the CHECK limit); (b) application config only | **(a).** The database guards need the values to enforce the judge time and the deadline. Changing either is a migration, which also honours "the ceiling may only increase". Both values stay Proposed (G7, G-A3). | Owner, 2026-12-14: "Accept — Database-owned constants, with documented rationale and tests." **Decided by the product owner on 2026-12-14.** |
| D-12 | Worker write access to approval tables | (a) none in v1; (b) keep the baseline's `INSERT` and `UPDATE` | **(a).** No v1 worker decides approvals. A future expiry or reminder kind adds its own guard function. | Owner, 2026-12-14: "Accept — Approval authority remains separate from execution authority." **Decided by the product owner on 2026-12-14.** |

---

## 7. Proposed `openapi.yaml` changes (separate contract PR; not made in this phase)

These are the only contract changes the gaps need. Each is additive or descriptive. None removes or renames a field,
operation or enum value.

| # | Gap | Change | Justification |
|---|---|---|---|
| P-1 | G-B15-8 | `createPause` description (line 1447): replace "Target effect under 60 seconds (SLO, Proposed)" with "Takes effect within 5 seconds: no new send starts in scope more than 5 s after the pause commits (NFR-PAUSE-01, connector-interface §5.4)." | Descriptive only. The 5 s rule already governs (`CLAUDE.md` §4.8); the text contradicts it. |
| P-2 | G-B15-4 | Add `quarantined` to `PublishJobState`, with the description "Held by the platform after an integrity check failed. Only platform staff can release or cancel it. No tenant action changes it." | The state now exists in the database, and the API returns job state. Masking it as `failed_terminal` would misreport a job that an operator may later release. This is an additive enum value in responses, so clients must tolerate unknown values. The frontend must render it with the shared state primitives. If the owner prefers to mask it, the alternative is to map it to `failed_terminal` in the API, with no contract change. |
| P-3 | G-B15-12, L-2 | `:resolve-unknown`: add a `409` response, "`conflict`: the job is not in `unknown_needs_review`, its attempt count changed since it was read, attempts are exhausted (for `not_published`), or it is held for an integrity check." Add a `403` description naming the resolver roles (D-3). In the description, say that `not_published` authorises exactly one re-send through the normal pre-send checks. | The database now refuses these cases (`BP409`, `BP403`). The contract should document the outcomes clients will see. Both changes are additive. |
| P-5 | G-B15-3, D-2 | `CapabilitySnapshot.capabilities` description (line 3650): add `publish.video` to the key list. | Additive. The database stores every listed key plus `publish.video` (`capability_snapshots_keys_ck`, round 5). |
| P-4 | G-B15-13, L-4 | `:cancel`: add `unknown_needs_review` to the allowed states, for `tenant_owner` and `workspace_admin` of the job's workspace (D-3), and keep `409 not_cancellable` for `sending`, `reconciling`, `quarantined` and the terminal states. `:retry`: replace "If not found, the job returns to `queued`" with "If not found, the job moves to `unknown_needs_review`, and a person decides through `:resolve-unknown`; there is no automatic re-send." | It aligns the contract with `connector-interface.md` §5.2 and §5.3, which are already decided (D-016 and the round-3 delivery-lead decision). It widens what `:cancel` accepts; no response shape changes. |

Error mapping the API will use (for the API stories, not part of this contract):

| Database result | API response |
|---|---|
| zero rows | `404 not_found` |
| `BP409` | `409 conflict` |
| `BP403` | `403 forbidden` |
| `22023` | `422 validation_failed` |
| any other `BP` code | `500`, plus a security log entry |
