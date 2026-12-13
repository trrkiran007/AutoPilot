#!/usr/bin/env bash
# covers: AC-42
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-42 (lease expiry) The lease runs out while an authorised re-send is in flight (SPEC §3.5; coordinator
# case "lease expiry during an authorised re-send"). S1 commits the E01 + attempt 2 with a 3 s lease and
# stays open for 4 s, so the lease is already expired when the send becomes visible. S2 tries to claim
# and to send again; a reconciler then takes the expired sending job. Still exactly one attempt 2 and
# one authorisation row, and nobody can send a third time.
N1="$(bp_nonce)"; N2="$(bp_nonce)"; NR="$(bp_nonce)"
JU="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_UNKNOWN')")"; APR="$(bp_scalar "$BP_DB" "SELECT bp_test.u('uA_approver')")"
bp_psql bp_test_app "$BP_DB" -c "SELECT bp_test.as_tenant('tA')" -c "SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$APR', 'not_published', NULL, 'checked the page')" >/dev/null
bp_psql bp_test_worker "$BP_DB" -c "SELECT * FROM claim_publish_job('$JU', '$N1', 60)" >/dev/null
cat > "$BP_OUT/s1.sql" <<SQL
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.race_run('ac42e', 's1', \$t\$SELECT bp_test.e01('$JU')\$t\$);
SELECT bp_test.attempt_insert('$JU', 120);
COMMIT;
SQL
cat > "$BP_OUT/s2.sql" <<SQL
SELECT bp_test.as_tenant('tA');
SELECT bp_test.race_run('ac42e', 's2claim', \$t\$SELECT * FROM claim_publish_job('$JU', '$N2', 60)\$t\$, '$N2');
DO \$d\$
BEGIN
  INSERT INTO bp_test.race_results (test_id, session, rows_returned, sqlstate) VALUES ('ac42e', 's2e01', bp_test.e01('$JU'), '00000');
END \$d\$;
SQL
# Round 5 (SPEC §2.11): the worker no longer writes the lease, so the call lease is set by the attempt insert
# (deadline + 30 s) and cannot be made short by the test. S1 commits the send, then the lease is aged out by superuser
# surgery (replica mode), which is the state "the lease ran out while the send was in flight"; no sleeps.
bp_spawn s1 bp_test_worker "$BP_DB" "$BP_OUT/s1.sql"
bp_wait_all 40
bp_assert "$BP_DB" "(SELECT lease_until > now() FROM publish_jobs WHERE id = '$JU')" "AC-42e the attempt insert set a live call lease"
bp_su_replica "$BP_DB" "UPDATE publish_jobs SET lease_until = now() - interval '1 second' WHERE id = '$JU'"
bp_spawn s2 bp_test_worker "$BP_DB" "$BP_OUT/s2.sql"
bp_wait_all 40
bp_assert "$BP_DB" "(SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'ac42e' AND session = 's2claim') = 0" "AC-42e the second claim returned nothing"
bp_assert "$BP_DB" "(SELECT rows_returned FROM bp_test.race_results WHERE test_id = 'ac42e' AND session = 's2e01') = 0" "AC-42e the second E01 changed no row"
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_attempts WHERE publish_job_id = '$JU' AND attempt_no = 2) = 1" "AC-42e exactly one attempt 2"
bp_assert "$BP_DB" "(SELECT count(*) FROM audit_events WHERE entity_id = '$JU' AND event_type = 'publish_job.unknown_resolved') = 1" "AC-42e exactly one authorisation"
bp_assert "$BP_DB" "(SELECT state = 'sending' AND attempt_count = 2 AND lease_until < now() FROM publish_jobs WHERE id = '$JU')" "AC-42e sending with an expired lease"
# the reconciler takes the expired job
r="$(bp_psql bp_test_worker "$BP_DB" -At -c "SELECT count(*) FROM claim_reconcile_job('$JU', '$NR', 60)")"
bp_assert_eq "$r" "1" "AC-42e the reconciler claims the expired sending job"
# a send is not possible from here: E01 needs state queued
r="$(bp_psql bp_test_worker "$BP_DB" -At -c "SELECT bp_test.as_tenant('tA')" -c "SELECT bp_test.e01('$JU')" | tail -1)"
bp_assert_eq "$r" "0" "AC-42e no further send"
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_attempts WHERE publish_job_id = '$JU') = 2" "AC-42e still two attempts in all"
bp_pass AC-42
