# BP-SCHEMA-B15 test suite

Independent tests (plus the SEC-* regression tests for PR #3) for `docs/03-build-pack/SCHEMA-B15-SPEC.md` (spec commits 9c53025 and a12a34a). They were
written from the spec and `contracts/schema.sql` only, without reading `db/migrations/`. 46 SQL files and
19 shell files cover AC-1 to AC-58 (the files use two-digit numbers: AC-01 ... AC-58).

## Run

```
db/tests/run.sh [all|sql|sh|drift] [AC-pattern]     # exit 0 pass, 1 test failure, 2 harness failure
db/tests/run.sh sql AC-31          # one AC (AC-5 means AC-05_)
db/tests/run.sh drift              # AC-58 only
```

Needs Docker and the image `pgvector/pgvector:pg16`. The script starts one container (`bp-b15-<pid>`), builds the
templates of spec §4.3 (`bp_baseline`, `bp_preup`, `bp_template`), runs every test in its own database copied from
the template named in its `-- template:` header, prints TAP, and removes the container on exit.

| Variable | Meaning |
|---|---|
| `BP_PG_IMAGE` | image (default `pgvector/pgvector:pg16`) |
| `BP_MIGRATIONS_DIR` | host directory with `0001_baseline.sql` and the `0002_schema_b15.*.sql` files (default `db/migrations`) |
| `BP_KEEP=1` | keep the container after the run |
| `BP_TEST_TIMEOUT` | seconds per test (default 240) |

A test passes when it exits 0 **and** prints `BP_TEST_PASS AC-NN` for every AC in its `covers:` header.
`lib/common.sh` is an extra file (not in the §4.1 layout) holding the shell helpers.

## AC to file

| AC | Files (in `sql/` or `sh/`) |
|---|---|
| AC-01 | `AC-01_claim_due_publish_job.sql` |
| AC-02 | `AC-02_retry_states_claimable.sql` |
| AC-03 | `AC-03_zero_rows_indistinguishable.sql`, `AC-03_zero_rows_no_messages.sh` |
| AC-04 | `AC-04_other_tenant_claim_context.sql` |
| AC-05 | `AC-05_claim_race.sh` |
| AC-06 | `AC-06_twenty_way_race.sh` |
| AC-07 | `AC-07_expired_lease_takeover.sql` |
| AC-08 | `AC-08_argument_validation.sql` |
| AC-09 | `AC-09_only_worker_claims.sql` |
| AC-10 | `AC-10_reconcile_claim_state_set.sql` |
| AC-11 | `AC-11_claim_generic_job.sql` |
| AC-12 | `AC-12_jobs_direct_claim_refused.sql` |
| AC-13 | `AC-13_jobs_conditional_completion.sql` |
| AC-14 | `AC-14_sweep_expired_job_leases.sql` |
| AC-15 | `AC-15_scheduler_listing.sql`, `AC-15_scheduler_no_locks.sh` |
| AC-16 | `AC-16_batch_lease_respects_schedule.sql` |
| AC-17 | `AC-17_rls_after_claim.sql` |
| AC-18 | `AC-18_definer_functions_pinned.sql` |
| AC-19 | `AC-19_temp_table_cannot_shadow.sql` |
| AC-20 | `AC-20_temp_revoked.sql` |
| AC-21 | `AC-21_lookup_grants_narrow.sql` |
| AC-22 | `AC-22_privilege_matrix.sql` |
| AC-23 | `AC-23_reconciliation_events_insert_only.sql` |
| AC-24 | `AC-24_audit_append_only.sql` |
| AC-25 | `AC-25_audit_forgery.sql` |
| AC-26 | `AC-26_approval_events_forgery.sql` |
| AC-27 | `AC-27_approval_requests_binding.sql` |
| AC-28 | `AC-28_attempts_are_history.sql` |
| AC-29 | `AC-29_call_deadline.sql`, `AC-29_deadline_backfill.sh` |
| AC-30 | `AC-30_automated_posts_worker_only.sql` |
| AC-31 | `AC-31_forbidden_edges.sql` |
| AC-32 | `AC-32_allowed_edge_wrong_caller.sql` |
| AC-33 | `AC-33_tenant_mismatch_never_leaves.sql` |
| AC-34 | `AC-34_operator_release.sh` |
| AC-35 | `AC-35_entering_quarantine.sql` |
| AC-36 | `AC-36_blocked_change_alert.sh` |
| AC-37 | `AC-37_cancel_unknown.sql`, `AC-37_cancel_unknown_paths.sh` |
| AC-38 | `AC-38_publishing_cannot_be_forged.sql` |
| AC-39 | `AC-39_send_edge_guarded.sql` |
| AC-40 | `AC-40_marker_inactive.sql` |
| AC-41 | `AC-41_not_published_authorises_one_send.sql` |
| AC-42 | `AC-42_lease_expiry_during_resend.sh`, `AC-42_one_authorisation.sh` |
| AC-43 | `AC-43_resolution_guards.sql`, `AC-43_resolver_roles.sh` |
| AC-44 | `AC-44_published_resolution.sql` |
| AC-45 | `AC-45_not_claimed_before_slot.sql` |
| AC-46 | `AC-46_reconcile_judge_time.sql` |
| AC-47 | `AC-47_jobs_lease_pairs.sql` |
| AC-48 | `AC-48_tenant_mismatch_reason.sql` |
| AC-49 | `AC-49_video_capability_key.sql` |
| AC-50 | `AC-50_late_published_alerts.sh`, `AC-50_late_published_recorded.sql` |
| AC-51 | `AC-51_up_on_populated.sh` |
| AC-52 | `AC-52_up_down_up.sh` |
| AC-53 | `AC-53_down_refuses_data_loss.sh` |
| AC-54 | `AC-54_down_map_mode.sh` |
| AC-55 | `AC-55_second_up_fails.sh` |
| AC-56 | `AC-56_lock_timeout.sh` |
| AC-57 | `AC-57_role_attributes.sql` |
| AC-58 | `AC-58_schema_drift.sh` |
| AC-59 | `SEC-F1_mismatch_dos.sql`, `SEC-F1_sweep_warning.sh` (security F-1) |
| AC-60 | `SEC-F1_mismatch_dos.sql` (BP006 and the E03 control), `SEC-F1_legacy_rows.sh` (up quarantines marked open jobs) |
| AC-61 | `SEC-F2_lease_forgery.sql`, `SEC-F2_lease_expiry_midtxn.sh` (security F-2) |
| AC-62 | `SEC-F4_late_after_resolve.sql` (security F-4, plus the `platform_post.recorded` outbox row) |
| AC-63 | `SEC-R2-3_backoff_only_later.sql` (security R2-3) |
| AC-64 | `SEC-R2-4_search_path_all_functions.sql` (round 6) |
| AC-65 | `AC-65_claim_binds_atomically.sql` (round 7, D-5) |
| AC-66 | `AC-66_no_context_sees_nothing.sql` |
| AC-67 | `AC-67_tenant_switch_in_transaction.sh` (four ways to set the GUC, stderr alert) |
| AC-68 | `AC-68_tenant_switch_across_transactions.sql` |
| AC-69 | `AC-69_rollback_ends_context.sql` |
| AC-70 | `AC-70_nobody_forges_a_context.sql` |
| AC-71 | `AC-71_one_context_per_transaction.sql` |
| AC-72 | `AC-72_new_claim_new_context.sql` (includes DISCARD ALL) |
| AC-73 | `AC-73_bind_needs_live_lease.sh` (31 s real wait, empty stderr) |
| AC-74 | `AC-74_concurrent_claim.sh`, `AC-74_lock_while_bound.sh` (gates; lease expires for real) |
| AC-75 | `AC-75_stale_workers.sh` ((a) takeover with every GUC setting, (b) expiry while bound), `AC-75_stale_owner_check.sql` ((c)) |
| AC-76 | `AC-76_guard_functions_context.sql` |
| AC-77 | `AC-77_writes_stay_on_bound_job.sql` |
| AC-78 | `AC-78_generic_jobs.sql` |
| AC-79 | `AC-79_other_sessions_unaffected.sql` (self-check items 11 and 12 broken seven ways, each must raise BP901) |
| AC-80 | `AC-80_audit_migration.sh` (D-7, 0001a) |
| AC-81 | `AC-81_nobody_forges_or_removes_a_record.sql` |
| AC-82 | `AC-82_refused_down_leaves_no_record.sh` |
| AC-83 | `AC-83_committed_down_leaves_one_record.sh` |
| AC-84 | `AC-84_record_survives_down_and_reup.sh` |
| AC-85 | `AC-85_only_the_migrators_session_acknowledges.sh` |
| AC-86 | `AC-86_record_iff_down_commits.sh` |
| AC-87 | `AC-87_release_held_failed_terminal.sql` (D-6, edge E23) |

## Owner conditions on D-5 and D-7 (round 7): independent tests

Written from SPEC §2.12, §2.13 and AC-65..AC-87 (commit 49e1a76, then the spec-only change dcef3cb) **before** the migration was read.
`run.sh` loads `0001a_rollback_audit.up.sql` after the baseline (§4.3), and also runs `D5-*` and `D7-*` files.
Harness additions: `bp_test.su` / `su_exec` (superuser-owned definer helpers in schema bp_test, used only to look at the context table and to do
fixture surgery from inside a worker transaction), `bp_test.e04`, `clone_pj`, `pj_json`, `job_json`, `my_ctx`; `common.sh`: `bp_run`, `bp_run_ok`,
`bp_audit_up`, `bp_mk_noaudit`, `bp_audit_count`, `bp_clear_blockers`, `bp_down_ack_as`.

| Test | Adversarial case |
|---|---|
| `sql/D5-session_escape_attempts.sql` | SET ROLE / SET SESSION AUTHORIZATION to lookup, guard, app, operator, migrator, postgres; replica role; row_security off; replace or drop the context functions; the dual login switching to the app role stays a worker session |
| `sql/D5-internal_functions_and_roles.sql` | app, operator and outsider cannot call claim, bind, sweep or `bp_worker_context`; EXECUTE matrix; owners and pinned search_path; `bp_worker_context()` content |
| `sql/D5-guc_around_the_claim.sql` | GUC set before the claim, set to a non-uuid, set with no context |
| `sql/D5-temp_function_shadow.sql` | defence in depth (beyond the spec): with TEMP regranted, pg_temp shadows of `bp_is_worker_session()`, `bp_bound_tenant()`, `app_tenant_id()` and `current_setting()` do not widen a worker |
| `sql/D5-context_cleanup.sql` | dead contexts are cleaned 100 per claim, 1000 per lease_due_publish_jobs, and never bind anything |
| `sh/D5-parallel_tenants_confined.sh` | two workers of two tenants, both transactions open at once (gates), each probes the other |
| `sh/D5-same_job_race.sh` | 6 sessions, 3 per job of two tenants, barrier: one winner per job, only winners bound |
| `sql/D7-writer_refusals_and_arguments.sql` | writer refuses migrator+app/worker/operator logins and superusers, argument checks, the acknowledgement cannot be passed in |
| `sql/D7-table_constraints.sql` | CHECKs, NOT NULL and GENERATED ALWAYS on the record table |


## Regression tests for the bp-security and bp-reviewer findings on PR #3 (`SEC-*`)

`db/tests/run.sh all 'SEC-*'` runs only these. They were written from the finding text and SPEC §2.11, and each has a
positive control so that a failure cannot be a broken setup.

| Test | Finding | What it proves |
|---|---|---|
| `sql/SEC-F1_mismatch_dos.sql`, `sh/SEC-F1_sweep_warning.sh`, `sh/SEC-F1_legacy_rows.sh` | F-1 | app and worker cannot set `tenant_mismatch` (BP006; the worker's E03 still works); a marked due row does not stop `lease_due_publish_jobs` from leasing tenant B's job, is skipped with a warning, gives zero silent rows on claim, and is not listed for reconciliation; up quarantines marked open jobs |
| `sql/SEC-F2_lease_forgery.sql`, `sh/SEC-F2_lease_expiry_midtxn.sh` | F-2 | the worker cannot write `lease_owner` or `lease_until` (forge, steal, clear), cannot skip the back-off (E06); E01 on a lease that expired inside one transaction (`pg_sleep` past it) is refused by the clock, not `now()` |
| `sh/SEC-F3_down_refuses_with_tenant_data.sh` | F-3 | down refuses (BP900, naming G-B15-6, 7, 10, 12, 14 and L-1) with tenant data and no other blocker; a wrong acknowledgement is refused; the right one proceeds with a warning; an empty database goes down freely |
| `sh/SEC-R2-1_map_mode_ack.sh` | security R2-1 | with tenant data, map mode and default mode both refuse without the acknowledgement (nothing changed; TEMP, publish_attempts DELETE and reconciliation_events UPDATE stay closed), the message names the gaps and does not recommend map mode, a wrong acknowledgement is refused, the right one proceeds with a warning. AC-54 sets the acknowledgement for its map-mode runs |
| `sql/SEC-R2-3_backoff_only_later.sql` | security R2-3 (AC-63) | as worker and app, `next_attempt_at` of a waiting job cannot be cleared or moved earlier (BP003, nothing changed), including the two-statement bypass and the same-statement E06; later is allowed; E06 still waits |
| `sql/SEC-R2-4_search_path_all_functions.sql` | round 6 (AC-64) | every non-extension function except `app_tenant_id` pins `search_path`; `security_self_check()` raises BP901 naming a function whose setting was reset, or one added unpinned (both rolled back) |
| `sql/SEC-F4_late_after_resolve.sql` | F-4 | a late Published after a human `published` resolution is `already_recorded`, sets the ref once, raises no duplicate alert or `dead_letter`; a different ref afterwards is `duplicate_post` |
| `sh/SEC-CAP_capability_keys.sh` | reviewer 3 | every key in openapi.yaml's `CapabilitySnapshot.capabilities` description (parsed from the file) plus `publish.video` is accepted for two sources; an unknown key, alone or mixed, is `23514` |

## Changes after the PR #3 reviews

- **AC-42(a)** now runs the E01 UPDATE, the intent row and COMMIT in one valid transaction, so the stale-authorisation guard is the only
  thing that can reject, matched by message. A control with a fresh authorisation for attempt 2 shows the same transaction commits.
  **Mutation proof (local, not committed):** with the clause `ae.detail ->> 'publish_attempt_id' = v_latest::text` removed from
  `publish_jobs_transition_guard`, `AC-42_one_authorisation` fails with "AC-42a stale authorisation: expected SQLSTATE BP003 but no error was raised".
- **AC-39 and AC-40** match the message of every rejection (`bp_test.expect_error_clean`) and assert that the job row and its attempt, audit, post,
  reconciliation and escalation rows are unchanged afterwards (`bp_test.footprint`); AC-39(f) checks the commit-time message too.
- **AC-05 and AC-15** use a gate (an advisory lock held by the shell) and a signal lock instead of sleeps, and assert the overlap happened
  (`lib/common.sh`: `bp_gate_start`, `bp_wait_true`, `bp_gate_open`). AC-42(b), (c) and the AC-06 barrier still use sleeps or the older barrier for
  hold times; they assert outcomes that hold for any timing, but are not proven overlaps.
- **Round 5 follow-ups (SPEC §2.11):** `bp_test.e01` no longer writes `lease_until` (the attempt insert sets the call lease), so the tests take the lease
  through `claim_publish_job`; AC-35, AC-40 and AC-42 no longer clear the lease columns by hand; AC-42 (lease expiry) ages the lease by superuser
  surgery instead of a 3 s lease; AC-22 follows the new grant matrix; AC-52 (populated) uses `bp_down_ack`; AC-53's all-clear control is a database
  with no tenant data (the fixture database is now refused by F-3). No assertion was weakened.

## QA ambiguities A1 to A6: does the spec now resolve them?

| | Resolved by SPEC (at 62a2be3 and later)? | For the delivery lead |
|---|---|---|
| A1 column grants versus triggers (AC-27, 28, 30 say BP004, PostgreSQL gives 42501) | **No.** AC-27, AC-28 and AC-30 still say BP004 for app and worker. | Amend the AC text to "42501 for app and worker (no column grant), BP004 for the owner". |
| A2 `quarantined` and BP005 versus BP001 (AC-31) | **No.** §0 orders BP005 before BP001; AC-31 still says every attempt raises BP001. | Amend AC-31: out of `quarantined` the expected code is BP005. |
| A3 AC-47 wording ("lease_owner without lease_until on a running row") | **No.** The wording is unchanged. | Name the exact statements that raise 23514. |
| A4 AC-03 "stderr empty with debug5" | **No.** Not possible (the server prints transaction messages at debug5). | Say "empty at notice level, and identical to a missing id at debug5". |
| A5 AC-28 owner TRUNCATE (0A000 from the foreign key before the trigger's 42501) | **No.** §2.8 still lists 42501 for `publish_attempts_no_truncate`. | Accept 0A000 or 42501, or drop the owner TRUNCATE from the AC. |
| A6 AC-03 other-tenant ID | **Yes.** AC-03 now lists `JB_FUTURE` (tenant B, not due). `sql/AC-03` already used it; `sh/AC-03` now includes it too. | none |


## Concurrency tests (2+ psql sessions, forced overlap)

- AC-05 claim race (`sh/AC-05_claim_race.sh`): holder keeps its claim open 3 s, the loser must return zero rows in under 500 ms.
- AC-06 twenty-way barrier race on `claim_publish_job`, `claim_reconcile_job`, `claim_job` (one winner, 19 zero rows).
- AC-42(c) two simultaneous `resolve_unknown_publish_job` (one `BP409`, one authorisation row); AC-42(b) two workers claim and also try a direct E01.
- AC-37 resolve against cancel on the same job (exactly one wins, the other `BP409`).
- AC-42 lease expiry during an authorised re-send (`sh/AC-42_lease_expiry_during_resend.sh`).
- AC-15 the listing takes no row locks (`FOR UPDATE NOWAIT` succeeds while a worker transaction is open).

## Spec ambiguities and untestable points (recorded, not asked)

- **A1 column grants versus triggers.** AC-27, AC-28 and AC-30 say app or worker "raises BP004", but §2.9 gives
  those roles no `UPDATE` on the columns, so PostgreSQL raises `42501` before the trigger runs. Tests accept
  `42501` or `BP004` for those roles and require strict `BP004` from the table owner.
- **A2 quarantined and BP005.** Every `quarantined` job carries `tenant_mismatch`, so the §0 order (BP005 before BP001)
  makes a forbidden edge out of `quarantined` raise `BP005`, not the `BP001` AC-31 text implies. AC-31 follows §0.
- **A3 AC-47 wording.** "lease_owner without lease_until on a running row" is ambiguous; three forms are tried (owner only on a queued row, leased running row losing `lease_until`, `lease_until` without owner), all `23514`.
- **A4 AC-03 "stderr empty with debug5".** Not literally possible (the server prints transaction messages at debug5). Tests assert empty stderr at notice level and identical normalised debug5 streams across every zero-row case.
- **A5 AC-28 owner TRUNCATE.** The table owner's `TRUNCATE publish_attempts` is refused with `0A000` (it is referenced by a foreign key) before the no-truncate trigger can raise `42501`. Both outcomes prevent the truncate; the test accepts either and then checks the table is unchanged.
- **A6 AC-03 other tenant.** Under D-5 a worker claims a due job of another tenant by id (AC-04), so AC-03's "another tenant's id" case uses a tenant-B job that is not claimable (`JB_UNKNOWN`), not a due one.
- **AC-39(b)** `attempt_count + 2` is `BP003` per the AC, though §2.5.2 says "any other change" is `BP004`. The test follows the AC.
- Whether a `publish_jobs` state change must bump `version` is not stated; tests always bump it.
- Fixtures with times "now()+2 s" (AC-45) or "30 s ahead" (AC-46) cannot be fixed in a template; those tests restamp the rows.
- **AC-52** a raw `datacl` comparison fails even for a perfect down; spec a12a34a fixes this with `coalesce(datacl, acldefault(...))`, which the suite uses.
- **AC-54** "row counts equal" conflicts with the audit rows down adds; `audit_events` is compared as before + N. Version and `updated_at` of mapped jobs are unspecified, so mapped jobs are compared without `state`, `version`, `updated_at`.
- **AC-58 / harness** the harness grants `CREATE` on `public` to `brandpilot_lookup` while loading the baseline and revokes it after; a leftover grant would trip `security_self_check`.
- Spec §4.2 asks for a 2 s barrier; the suite waits until all N sessions are blocked on the advisory lock instead.
- AC-25 assumes the audit hash-chain formula is unchanged from `chain_append_only_row`. F-1 (a writer choosing `audit_events.seq`) is resolved in the migration; AC-25 now fails if the chosen seq is stored.
- AC-49 detects the recommended or drop-`video` variant from `bp_capability_keys_known('{"publish.video": {}}')`.
- Spec change a12a34a (E01 needs the authorisation at or after `J`): fixture authorisations are stamped 10 min after the deadline, and AC-39(i) checks one written between deadline and `J` does not authorise.

## Expected to fail before the migration exists

Run against the bare baseline almost everything fails, because it calls new objects: every `claim_*`,
`resolve_/cancel_/record_/operator_` function, `security_self_check`, `bp_capability_keys_known`, the new triggers,
grants and columns (AC-01 to AC-23, AC-25 to AC-47, AC-49 to AC-56, AC-58 and the shell tests). Tests that touch only
baseline behaviour can pass: AC-24 (audit append-only) and AC-57 (the roles are created by `lib/00_cluster_roles.sql`).
