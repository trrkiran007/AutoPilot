#!/usr/bin/env bash
# covers: AC-05
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-05 The claim race (SPEC §3.1, §4.6): while one claim is held open, a second claim returns at once
# with zero rows (FOR UPDATE SKIP LOCKED) instead of waiting.
# Deterministic overlap (revised after bp-reviewer's finding on PR #3, which found the old 1 s / 3 s sleeps could
# miss each other): s1 claims, announces it by taking advisory lock HELD, then waits on a gate that the shell holds,
# so its transaction, and the row lock the claim took, stay open until the shell opens the gate. Only then is s2
# started. s2 finishes while s1 is provably still open: s1's own result row is not yet visible and s1 still waits
# on the gate. If the claim waited instead of skipping, s2 would never finish and the test would time out.
HELD=5051; GATE=5052
O1="$(bp_nonce)"; O2="$(bp_nonce)"
JOB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
cat > "$BP_OUT/s1.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac05', 's1', \$t\$SELECT * FROM claim_publish_job('$JOB', '$O1', 60)\$t\$, '$O1');
SELECT pg_advisory_xact_lock($HELD);
SELECT pg_advisory_xact_lock_shared($GATE);
COMMIT;
SQL
cat > "$BP_OUT/s2.sql" <<SQL
SELECT bp_test.race_run('ac05', 's2', \$t\$SELECT * FROM claim_publish_job('$JOB', '$O2', 60)\$t\$, '$O2');
SQL
bp_gate_start "$BP_DB" $GATE
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_wait_true "$BP_DB" "$(bp_advisory_granted $HELD) AND $(bp_advisory_waiting $GATE)" "s1 to hold its claim and wait on the gate"
bp_spawn s2 bp_test_worker "$BP_DB" "$BP_OUT/s2.sql"
bp_wait_true "$BP_DB" "EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'ac05' AND session = 's2')" "s2 to return while s1 holds the row (a claim that waits instead of skipping would hang here)" 20
# the overlap really happened: s2 is done, s1 is still inside its transaction (waiting on the gate, no result row yet)
bp_assert "$BP_DB" "$(bp_advisory_waiting $GATE) AND NOT EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'ac05' AND session = 's1')" "AC-05 s1 was still open when s2 finished"
bp_assert "$BP_DB" "(SELECT lease_owner IS NULL FROM publish_jobs WHERE id = '$JOB')" "AC-05 s1's claim is not committed yet, so s2 saw a row it could not lock"
bp_gate_open "$BP_DB" $GATE
bp_wait_all 30
res="$(bp_race_results "$BP_DB" ac05)"
bp_assert_eq "$res" "s1|1|00000
s2|0|00000" "AC-05 one winner, one zero-row loser"
bp_assert "$BP_DB" "(SELECT extract(epoch FROM t_end - t_start) FROM bp_test.race_results WHERE test_id = 'ac05' AND session = 's2') < 0.5" "AC-05 the loser returned within 500 ms"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$JOB') = bp_lease_digest('$O1')" "AC-05 the lease belongs to the winner"
bp_pass AC-05
