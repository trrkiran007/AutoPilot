#!/usr/bin/env bash
# covers: AC-15
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-15 (second half) The scheduler listing takes no locks and changes nothing (SPEC §2.4.6).
# A worker transaction runs due_reconcile_job_ids and keeps its transaction open; meanwhile a superuser must be able to
# lock every listed row with FOR UPDATE NOWAIT, and the rows must be as before.
# Deterministic (revised after bp-reviewer's finding on PR #3, where a 1.5 s sleep did not prove the holder had run
# its query): the holder announces by taking advisory lock HELD after the listing returned, then waits on a gate
# held by the shell. The NOWAIT probe runs only once the holder is provably past the listing and still open, and the
# test checks that the listing returned the reconcilable jobs (so there were rows that could have been locked).
HELD=1501; GATE=1502
before="$(bp_scalar "$BP_DB" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j")"
cat > "$BP_OUT/holder.sql" <<SQL
BEGIN;
SELECT bp_test.race_run('ac15', 'holder', \$t\$SELECT * FROM due_reconcile_job_ids(100)\$t\$);
SELECT pg_advisory_xact_lock($HELD);
SELECT pg_advisory_xact_lock_shared($GATE);
COMMIT;
SQL
bp_gate_start "$BP_DB" $GATE
bp_spawn holder bp_test_worker "$BP_DB" "$BP_OUT/holder.sql"
bp_wait_true "$BP_DB" "$(bp_advisory_granted $HELD) AND $(bp_advisory_waiting $GATE)" "the holder to finish the listing and wait on the gate"
# the holder is mid-transaction (its race_results row is uncommitted) and the listing has run
bp_assert "$BP_DB" "(SELECT count(*) FROM pg_stat_activity WHERE usename = 'bp_test_worker' AND datname = '$BP_DB' AND wait_event_type = 'Lock' AND xact_start IS NOT NULL) = 1" "AC-15 the holder is inside its transaction, waiting"
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'ac15')" "AC-15 the holder's result is uncommitted: the transaction is open"
out="$(bp_su "$BP_DB" -At -c "BEGIN; SELECT id FROM publish_jobs WHERE state IN ('reconciling', 'sending') FOR UPDATE NOWAIT; COMMIT;" 2>&1)" \
  || bp_fail "AC-15 FOR UPDATE NOWAIT was refused while the listing was open: $out"
bp_gate_open "$BP_DB" $GATE
bp_wait_all 30
bp_assert "$BP_DB" "(SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'ac15' AND session = 'holder') >= 4" "AC-15 the listing returned the reconcilable jobs the probe tried to lock"
after="$(bp_scalar "$BP_DB" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j")"
bp_assert_eq "$after" "$before" "AC-15 no row was changed by the listing"
bp_pass AC-15
