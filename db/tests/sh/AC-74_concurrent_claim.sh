#!/usr/bin/env bash
# covers: AC-74
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-74 (first half) Concurrent claims (SPEC §4.6 handshake, §3.8). s1 claims JA_DUE and holds its transaction open; s2 claims
# the same job and gets zero rows and no context; after s1 commits, s2's bind with its own nonce is zero rows too. The overlap is
# proved with gates, not sleeps: s2 finishes while s1 is still inside its transaction.
HELD=5071; GATE=5072
JOB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
cat > "$BP_OUT/s1.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac74', 's1', \$t\$SELECT * FROM claim_publish_job('$JOB', bp_test.nonce('n1'), 60)\$t\$, 'n1');
SELECT bp_test.race_run('ac74', 's1bound', \$t\$SELECT 1 WHERE bp_bound_tenant() IS NOT NULL\$t\$);
SELECT pg_advisory_xact_lock($HELD);
SELECT pg_advisory_xact_lock_shared($GATE);
COMMIT;
SQL
cat > "$BP_OUT/s2.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac74', 's2', \$t\$SELECT * FROM claim_publish_job('$JOB', bp_test.nonce('n2'), 60)\$t\$, 'n2');
SELECT bp_test.race_run('ac74', 's2bound', \$t\$SELECT 1 WHERE bp_bound_tenant() IS NOT NULL\$t\$);
SELECT bp_test.race_run('ac74', 's2sees', \$t\$SELECT 1 FROM publish_jobs\$t\$);
COMMIT;
SQL
bp_gate_start "$BP_DB" $GATE
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_wait_true "$BP_DB" "$(bp_advisory_granted $HELD) AND $(bp_advisory_waiting $GATE)" "s1 to hold its claim and wait on the gate"
bp_spawn s2 bp_test_worker "$BP_DB" "$BP_OUT/s2.sql"
bp_wait_true "$BP_DB" "EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'ac74' AND session = 's2sees')" "s2 to finish while s1 holds the row" 20
bp_assert "$BP_DB" "$(bp_advisory_waiting $GATE) AND NOT EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'ac74' AND session = 's1')" "AC-74 s1 was still open when s2 finished"
bp_gate_open "$BP_DB" $GATE
bp_wait_all 30
bp_assert_eq "$(bp_race_results "$BP_DB" ac74)" "s1|1|00000
s1bound|1|00000
s2|0|00000
s2bound|0|00000
s2sees|0|00000" "AC-74 s1 won and is bound; s2 got zero rows, no context, and sees nothing"
# s2, in a new transaction, binds with n2: zero rows (the lease is n1's)
cat > "$BP_OUT/s3.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$JOB', bp_test.nonce('n2'))), 0::bigint, 'AC-74 s2 bind with n2: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-74 s2 bind: unbound');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$JOB', bp_test.nonce('n1'))), 1::bigint, 'AC-74 control: s1''s nonce binds');
COMMIT;
SQL
bp_run_ok s3 bp_test_worker "$BP_DB" < "$BP_OUT/s3.sql"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = '$JOB') = bp_lease_digest(bp_test.nonce('n1'))" "AC-74 the lease is s1's"
bp_pass AC-74
