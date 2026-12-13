#!/usr/bin/env bash
# covers: AC-75
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-75 (a) takeover and (b) expiry while bound (SPEC §2.12.5, §2.12.6, §3.8). Part (c), the owner check, is sql/AC-75_stale_owner_check.sql.
# (a) s1 claims JA_DUE with n1 and a 30 s lease and commits. Once the lease has expired, s2 claims it with n2 and commits. The stale s1
#     then binds (zero rows), takes E01 (zero rows) and inserts an intent row (refused: BP007, the BEFORE trigger runs ahead of RLS,
#     spec change dcef3cb). The job keeps lease_owner = n2. s1 repeats every probe under each app.tenant_id setting a stale worker
#     could try (tA, tB, empty): nothing changes, nothing is visible, every write is refused.
# (b) s1 binds JA_DUE2 (30 s lease), waits 31 s inside the transaction, then takes E01, which raises BP003 by clock_timestamp().
bp_su "$BP_DB" -c "SELECT bp_test.clone_pj('JA_DUE', 'JA_DUE2')" >/dev/null || bp_fail "AC-75 fixture: clone"
TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"; TB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tB')")"
D1="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"; D2="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE2')")"

# ---- (b), in the background
cat > "$BP_OUT/b.sql" <<SQL
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job('$D2', bp_test.nonce('b1'), 30)), 1::bigint, 'AC-75b claim');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$D2', bp_test.nonce('b1'))), 1::bigint, 'AC-75b bind');
SELECT pg_sleep(31);
SELECT bp_test.assert_eq(bp_bound_tenant(), '$TA'::uuid, 'AC-75b still bound after the lease expired');
SELECT bp_test.expect_error(format(\$q\$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L\$q\$, '$D2'),
                            'BP003', 'AC-75b E01 after the lease expired', 'transition_guard_failed: E01 needs a live claim lease');
ROLLBACK;
SQL
bp_spawn b bp_test_worker "$BP_DB" "$BP_OUT/b.sql"

# ---- (a)
bp_run_ok a1 bp_test_worker "$BP_DB" -c "BEGIN; SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job('$D1', bp_test.nonce('n1'), 30)), 1::bigint, 'AC-75a s1 claim'); COMMIT;"
bp_wait_true "$BP_DB" "(SELECT lease_until < clock_timestamp() FROM publish_jobs WHERE id = '$D1')" "the 30 s lease of JA_DUE to expire" 60
bp_run_ok a2 bp_test_worker "$BP_DB" -c "BEGIN; SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job('$D1', bp_test.nonce('n2'), 60)), 1::bigint, 'AC-75a s2 takes over'); COMMIT;"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$D1') = bp_lease_digest(bp_test.nonce('n2'))" "AC-75a s2 holds the lease"
bp_su "$BP_DB" -At -c "SELECT bp_test.pj_json('$D1')" > "$BP_OUT/job.before"
bp_su "$BP_DB" -At -c "SELECT count(*) FROM publish_attempts" > "$BP_OUT/att.before"
for setting in "'$TA'" "'$TB'" "''" "NULL"; do
  if [ "$setting" = "NULL" ]; then pre="SELECT 1"; else pre="SELECT set_config('app.tenant_id', $setting, false)"; fi
  cat > "$BP_OUT/stale.sql" <<SQL
\set ON_ERROR_STOP 1
$pre;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$D1', bp_test.nonce('n1'))), 0::bigint, 'AC-75a stale bind: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-75a stale bind: unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-75a stale: nothing visible');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(\$q\$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L\$q\$, '$D1')), 0::bigint, 'AC-75a stale E01: zero rows');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(\$q\$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L\$q\$, '$D1')), 0::bigint, 'AC-75a stale E04: zero rows');
SELECT bp_test.expect_error_any(format(\$q\$INSERT INTO publish_attempts (tenant_id, publish_job_id, attempt_no, status, call_deadline_at) VALUES (%L, %L, 1, 'sending', now() + interval '120 seconds')\$q\$, '$TA', '$D1'),
                                ARRAY['BP007'], 'AC-75a stale intent insert is BP007');
SELECT bp_test.expect_error_any(format(\$q\$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id) VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)\$q\$, '$TA', bp_test.u('wsA1'), '$D1'),
                                ARRAY['42501'], 'AC-75a stale escalation insert: RLS');
SELECT bp_test.expect_error(format(\$q\$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)\$q\$, '$D1', bp_test.nonce('n1')), 'BP007', 'AC-75a stale record_reconcile_event', 'worker_context_violation');
SELECT bp_test.expect_error(format(\$q\$SELECT * FROM record_late_published(%L, 'ref-75', NULL)\$q\$, bp_test.pa('JA_FT_PLAIN', 1)), 'BP007', 'AC-75a stale record_late_published', 'worker_context_violation');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job('$D1', bp_test.nonce('n1'), 60)), 0::bigint, 'AC-75a stale re-claim: the lease is live, zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-75a stale re-claim: unbound');
COMMIT;
SQL
  bp_run_ok "stale" bp_test_worker "$BP_DB" < "$BP_OUT/stale.sql"
done
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$D1') = bp_lease_digest(bp_test.nonce('n2'))" "AC-75a the job keeps lease_owner = n2"
bp_su "$BP_DB" -At -c "SELECT bp_test.pj_json('$D1')" > "$BP_OUT/job.after"
cmp -s "$BP_OUT/job.before" "$BP_OUT/job.after" || bp_fail "AC-75a the job changed under the stale worker's probes"
bp_assert_eq "$(bp_scalar "$BP_DB" "SELECT count(*) FROM publish_attempts")" "$(cat "$BP_OUT/att.before")" "AC-75a no attempt row was written"
bp_wait_all 90
bp_assert_eq "${BP_RC_b:-x}" "0" "AC-75b the expiry-while-bound session passed"
bp_pass AC-75
