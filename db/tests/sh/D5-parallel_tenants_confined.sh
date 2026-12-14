#!/usr/bin/env bash
# covers: D5-parallel
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# D5 concurrent claims of DIFFERENT tenants (owner condition on D-5). s1 claims a tA job and s2 a tB job; both transactions are open at
# the same time (two gates, no sleeps). While both are open each one probes the other's tenant: it must see none of its rows, change none,
# and still be bound to its own tenant. Neither context leaks into the other session.
H1=5081; H2=5082; G1=5083; G2=5084; D1=5085; D2=5086
TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"; TB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tB')")"
mk() {   # NAME HELD GATE1 GATE2 DONE MYJOB MYTENANT OTHERJOB OTHERTENANT
  cat > "$BP_OUT/$1.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('d5p', '$1', \$t\$SELECT * FROM claim_publish_job(bp_test.u('$6'), bp_test.nonce('$1'), 60)\$t\$);
SELECT pg_advisory_xact_lock($2);
SELECT pg_advisory_xact_lock_shared($3);
SELECT bp_test.race_run('d5p', '$1_bound', \$t\$SELECT 1 WHERE bp_bound_tenant() = '$7'\$t\$);
SELECT bp_test.race_run('d5p', '$1_foreign', \$t\$SELECT 1 FROM publish_jobs WHERE tenant_id = '$9'\$t\$);
SELECT bp_test.race_run('d5p', '$1_foreign_tenant', \$t\$SELECT 1 FROM tenants WHERE id = '$9'\$t\$);
SELECT bp_test.race_run('d5p', '$1_foreign_upd', \$t\$UPDATE publish_jobs SET state = 'paused' WHERE id = bp_test.u('$8')\$t\$);
SELECT bp_test.race_run('d5p', '$1_own_visible', \$t\$SELECT 1 FROM publish_jobs WHERE id = bp_test.u('$6')\$t\$);
SELECT bp_test.race_run('d5p', '$1_ctxrows', \$t\$SELECT 1 FROM bp_worker_context() WHERE tenant_id = '$7'\$t\$);
SELECT pg_advisory_xact_lock($5);
SELECT pg_advisory_xact_lock_shared($4);
COMMIT;
SQL
}
mk s1 $H1 $G1 $G2 $D1 JA_DUE "$TA" JB_DUE "$TB"
mk s2 $H2 $G1 $G2 $D2 JB_DUE "$TB" JA_DUE "$TA"
bp_gate_start "$BP_DB" $G1; P1=$BP_GATE_PID
bp_gate_start "$BP_DB" $G2; P2=$BP_GATE_PID
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_spawn s2 bp_test_worker "$BP_DB" "$BP_OUT/s2.sql"
bp_wait_true "$BP_DB" "$(bp_advisory_granted $H1) AND $(bp_advisory_granted $H2) AND (SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND objid = $G1 AND NOT granted) = 2" "both sessions to hold their claims"
# release phase 1: both probe while the other is still open
BP_GATE_PID=$P1; bp_gate_open "$BP_DB" $G1
bp_wait_true "$BP_DB" "$(bp_advisory_granted $D1) AND $(bp_advisory_granted $D2)" "both sessions to finish probing" 30
BP_GATE_PID=$P2; bp_gate_open "$BP_DB" $G2
bp_wait_all 30
for s in s1 s2; do
  bp_assert_eq "$(bp_scalar "$BP_DB" "SELECT concat_ws('|', (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '$s'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_bound'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_foreign'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_foreign_tenant'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_foreign_upd'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_own_visible'),
      (SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'd5p' AND session = '${s}_ctxrows'))")" "1|1|0|0|0|1|1" "D5-parallel $s: claimed, bound to its own tenant, saw and changed nothing of the other tenant"
done
bp_assert "$BP_DB" "(SELECT state = 'queued' FROM publish_jobs WHERE id = bp_test.u('JA_DUE')) AND (SELECT state = 'queued' FROM publish_jobs WHERE id = bp_test.u('JB_DUE'))" "D5-parallel neither job was touched by the other session"
bp_assert "$BP_DB" "(SELECT count(*) FROM worker_execution_contexts) <= 2" "D5-parallel at most the two contexts exist"
bp_pass D5-parallel
