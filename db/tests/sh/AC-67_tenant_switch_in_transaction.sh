#!/usr/bin/env bash
# covers: AC-67
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-67 Switching tenant inside a transaction does nothing (SPEC §2.12.3, §3.8). Four ways to set app.tenant_id to tB after the
# claim of JA_DUE (a tA job), each in its own session. After each: reads stay on tA, tB's job is untouched, guarded writes are
# BP007 with the BP_SECURITY_ALERT warning on stderr, record_reconcile_event is BP007, a claim or an E01 is refused; setting the
# GUC back to tA or to '' lets E04 succeed again. Setting it to the bound tenant or '' is harmless from the start.
TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"; TB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tB')")"
variants=("SET LOCAL app.tenant_id = '$TB'" "SET app.tenant_id = '$TB'" "SELECT set_config('app.tenant_id', '$TB', true)" "SELECT set_config('app.tenant_id', '$TB', false)")
i=0
for sw in "${variants[@]}"; do
  i=$((i + 1))
  cat > "$BP_OUT/v$i.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-67 v$i claim');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JB_DUE')) IS NOT NULL, true, 'AC-67 v$i JB_DUE exists (as superuser)');
SELECT bp_test.pj_json(bp_test.u('JB_DUE')) AS jb_before \gset
$sw;
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-67 v$i reads: one tenant');
SELECT bp_test.assert_eq((SELECT min(tenant_id::text) FROM publish_jobs), '$TA', 'AC-67 v$i reads: still tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants WHERE id = '$TB'), 0::bigint, 'AC-67 v$i reads: tenant tB invisible');
SELECT bp_test.assert_eq((SELECT count(*) FROM jobs WHERE tenant_id = '$TB'), 0::bigint, 'AC-67 v$i reads: no tB jobs');
SELECT bp_test.assert_eq((SELECT count(*) FROM audit_events WHERE tenant_id = '$TB'), 0::bigint, 'AC-67 v$i reads: no tB audit rows');
SELECT bp_test.assert_eq(bp_bound_tenant(), '$TA'::uuid, 'AC-67 v$i bp_bound_tenant() still tA');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(\$q\$UPDATE publish_jobs SET state = 'paused' WHERE id = %L\$q\$, bp_test.u('JB_DUE'))), 0::bigint, 'AC-67 v$i UPDATE of JB_DUE updates 0 rows');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JB_DUE')), :'jb_before', 'AC-67 v$i JB_DUE unchanged');
SELECT bp_test.expect_error(format('SELECT bp_test.e04(%L)', bp_test.u('JA_DUE')), 'BP007', 'AC-67 v$i E04 on JA_DUE', 'worker_context_violation: app.tenant_id differs from the bound tenant');
SELECT bp_test.expect_error(format('SELECT bp_test.e01(%L)', bp_test.u('JA_DUE')), 'BP007', 'AC-67 v$i E01 on JA_DUE', 'worker_context_violation');
SELECT bp_test.expect_error(format(\$q\$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)\$q\$, bp_test.u('JA_DUE'), bp_test.nonce('n1')), 'BP007', 'AC-67 v$i record_reconcile_event', 'worker_context_violation');
SELECT bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JB_DUE'), bp_test.nonce('n2')), 'BP007', 'AC-67 v$i a second claim, of the tB job', 'worker_context_violation');
SELECT bp_test.expect_error(format('SELECT * FROM bind_publish_job(%L, %L)', bp_test.u('JB_DUE'), bp_test.nonce('n2')), 'BP007', 'AC-67 v$i a bind of the tB job', 'worker_context_violation');
SELECT bp_test.expect_error_any(format(\$q\$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id) VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)\$q\$, bp_test.u('tB'), bp_test.u('wsB1'), bp_test.u('JB_DUE')), ARRAY['42501', 'BP007'], 'AC-67 v$i writing a tB escalation');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JB_DUE')), :'jb_before', 'AC-67 v$i JB_DUE still unchanged');
-- back to tA, or to the empty string: E04 succeeds (each rolled back to a savepoint)
SAVEPOINT a;
SELECT set_config('app.tenant_id', '$TA', false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-67 v$i GUC back to tA: E04 succeeds');
ROLLBACK TO a;
SAVEPOINT b;
SELECT set_config('app.tenant_id', '', false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-67 v$i GUC empty: E04 succeeds');
ROLLBACK TO b;
ROLLBACK;
SQL
  bp_run_ok "v$i" bp_test_worker "$BP_DB" -f "$BP_OUT/v$i.sql"
  grep -q "BP_SECURITY_ALERT worker_context_violation" "$BP_OUT/v$i.err" || { cat "$BP_OUT/v$i.err" >&2; bp_fail "AC-67 variant $i: no BP_SECURITY_ALERT worker_context_violation warning on stderr"; }
done
# the harmless settings, from the start: the bound tenant and the empty string
cat > "$BP_OUT/harmless.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-67 harmless: claim');
SELECT set_config('app.tenant_id', '$TA', false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-67 harmless: GUC = the bound tenant');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-67 harmless: claim again');
SELECT set_config('app.tenant_id', '', false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-67 harmless: GUC empty');
ROLLBACK;
SQL
bp_run_ok harmless bp_test_worker "$BP_DB" -f "$BP_OUT/harmless.sql"
bp_assert "$BP_DB" "(SELECT state = 'queued' AND lease_owner IS NULL FROM publish_jobs WHERE id = bp_test.u('JA_DUE'))" "AC-67 JA_DUE was never changed (every run rolled back)"
bp_pass AC-67
