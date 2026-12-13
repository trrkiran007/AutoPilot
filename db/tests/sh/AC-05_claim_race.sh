#!/usr/bin/env bash
# covers: AC-05
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-05 The claim race (SPEC §3.1, §4.6): while one claim is held open, a second claim returns at once
# with zero rows (FOR UPDATE SKIP LOCKED) instead of waiting.
O1="$(bp_nonce)"; O2="$(bp_nonce)"
JOB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
cat > "$BP_OUT/s1.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac05', 's1', \$t\$SELECT * FROM claim_publish_job('$JOB', '$O1', 60)\$t\$, '$O1');
SELECT pg_sleep(3);
COMMIT;
SQL
cat > "$BP_OUT/s2.sql" <<SQL
SELECT pg_sleep(1);
SELECT bp_test.race_run('ac05', 's2', \$t\$SELECT * FROM claim_publish_job('$JOB', '$O2', 60)\$t\$, '$O2');
SQL
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_spawn s2 bp_test_worker "$BP_DB" "$BP_OUT/s2.sql"
bp_wait_all 30
res="$(bp_race_results "$BP_DB" ac05)"
bp_assert_eq "$res" "s1|1|00000
s2|0|00000" "AC-05 one winner, one zero-row loser"
bp_assert "$BP_DB" "(SELECT extract(epoch FROM t_end - t_start) FROM bp_test.race_results WHERE test_id = 'ac05' AND session = 's2') < 0.5" "AC-05 the loser returned within 500 ms"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$JOB') = '$O1'" "AC-05 the lease belongs to the winner"
bp_pass AC-05
