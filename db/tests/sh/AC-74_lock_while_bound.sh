#!/usr/bin/env bash
# covers: AC-74
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-74 (second half) Lock while bound (SPEC §2.12.4, §3.8). s1 claims JA_DUE with n1 and a 30 s lease and commits. At +5 s it binds
# (BEGIN; bind_publish_job) and holds that transaction past the lease expiry. s2 then claims with n2 and gets zero rows within 1 s
# without waiting, because the row is locked: no other worker can take the lease over mid-transaction. After s1 rolls back, s2's
# claim returns one row.
HELD=5073; GATE=5074
JOB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
cat > "$BP_OUT/s1.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job('$JOB', bp_test.nonce('n1'), 30)), 1::bigint, 'AC-74 s1 claim');
COMMIT;
SELECT pg_sleep(5);
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$JOB', bp_test.nonce('n1'))), 1::bigint, 'AC-74 s1 bind');
SELECT pg_advisory_xact_lock($HELD);
SELECT pg_advisory_xact_lock_shared($GATE);
ROLLBACK;
SQL
cat > "$BP_OUT/s2.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac74b', 's2', \$t\$SELECT * FROM claim_publish_job('$JOB', bp_test.nonce('n2'), 60)\$t\$, 'n2');
COMMIT;
SQL
bp_gate_start "$BP_DB" $GATE
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_wait_true "$BP_DB" "$(bp_advisory_granted $HELD) AND $(bp_advisory_waiting $GATE)" "s1 to hold its bound transaction" 40
# wait for the lease to expire for real (by the server's clock), while s1 is still bound
bp_wait_true "$BP_DB" "(SELECT lease_until < clock_timestamp() FROM publish_jobs WHERE id = '$JOB')" "the 30 s lease to expire" 60
bp_assert "$BP_DB" "$(bp_advisory_waiting $GATE)" "AC-74 s1 is still bound after the lease expired"
bp_run_ok s2a bp_test_worker "$BP_DB" -At -f "$BP_OUT/s2.sql"
bp_assert "$BP_DB" "(SELECT rows_returned = 0 AND sqlstate = '00000' AND extract(epoch FROM t_end - t_start) < 1 FROM bp_test.race_results WHERE test_id = 'ac74b' AND session = 's2')" "AC-74 s2 got zero rows within 1 s, without waiting"
bp_gate_open "$BP_DB" $GATE
bp_wait_all 30
# after s1 rolled back, s2's claim returns one row
sed -i.bak "s/'ac74b', 's2'/'ac74b', 's2again'/" "$BP_OUT/s2.sql"
bp_run_ok s2b bp_test_worker "$BP_DB" -At -f "$BP_OUT/s2.sql"
bp_assert "$BP_DB" "(SELECT rows_returned = 1 FROM bp_test.race_results WHERE test_id = 'ac74b' AND session = 's2again')" "AC-74 after s1 rolled back, s2's claim returns one row"
bp_pass AC-74
