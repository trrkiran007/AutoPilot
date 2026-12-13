#!/usr/bin/env bash
# covers: AC-06
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-06 Twenty simultaneous claims: exactly one winner, 19 zero rows, no error (SPEC §3.1, §4.6), for
# claim_publish_job, claim_reconcile_job and claim_job. Sessions start together on a barrier.
race20() {  # TEST_ID CALL (with @OWNER@ in place of the owner nonce)
  local id="$1" call="$2" i q o
  BP_PIDS=(); BP_PID_NAMES=()
  bp_barrier_start "$BP_DB"
  for i in $(seq 1 20); do
    o="$(bp_nonce)"; q="${call//@OWNER@/$o}"
    printf "SELECT pg_advisory_lock_shared(4242);\nSELECT bp_test.race_run('%s', 's%s', \$t\$%s\$t\$, '%s');\n" "$id" "$i" "$q" "$o" > "$BP_OUT/$id-$i.sql"
    bp_spawn "$id-$i" bp_test_worker "$BP_DB" "$BP_OUT/$id-$i.sql"
  done
  bp_barrier_release "$BP_DB" 20
  bp_wait_all 60
  bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = '$id') = 20" "AC-06 $id: 20 results"
  bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = '$id' AND rows_returned = 1 AND sqlstate = '00000') = 1" "AC-06 $id: exactly one winner"
  bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = '$id' AND rows_returned = 0 AND sqlstate = '00000') = 19" "AC-06 $id: 19 zero-row losers"
}
J1="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
J2="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_RECONCILING')")"
J3="$(bp_scalar "$BP_DB" "SELECT bp_test.jid('GA_QUEUED')")"
race20 ac06a "SELECT * FROM claim_publish_job('$J1', '@OWNER@', 60)"
race20 ac06b "SELECT * FROM claim_reconcile_job('$J2', '@OWNER@', 60)"
race20 ac06c "SELECT * FROM claim_job('$J3', '@OWNER@', 60)"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$J1') = (SELECT bp_lease_digest(owner_nonce) FROM bp_test.race_results WHERE test_id = 'ac06a' AND rows_returned = 1)" "AC-06 the lease owner is the winner's"
bp_pass AC-06
