#!/usr/bin/env bash
# covers: AC-42
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-42 One human authorisation, at most one send (SPEC §3.5).
N1="$(bp_nonce)"; N2="$(bp_nonce)"; NA="$(bp_nonce)"
JU="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_UNKNOWN')")"; APR="$(bp_scalar "$BP_DB" "SELECT bp_test.u('uA_approver')")"

# (a) After attempt 2 exists, the same authorisation (it names attempt 1) cannot send again.
bp_newdb a bp_template; A="$BP_LAST_DB"
bp_psql bp_test_app "$A" -c "SELECT bp_test.as_tenant('tA')" -c "SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$APR', 'not_published', NULL, 'checked the page')" >/dev/null
bp_psql bp_test_worker "$A" -c "SELECT * FROM claim_publish_job('$JU', '$N1', 60)" >/dev/null
bp_psql bp_test_worker "$A" >/dev/null <<SQL
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.e01('$JU');
SELECT bp_test.attempt_insert('$JU', 120);
COMMIT;
UPDATE publish_jobs SET state = 'reconciling', version = version + 1 WHERE id = '$JU';
UPDATE publish_jobs SET state = 'unknown_needs_review', version = version + 1, lease_owner = NULL, lease_until = NULL WHERE id = '$JU';
SQL
bp_su_replica "$A" "UPDATE publish_jobs SET state = 'queued', lease_owner = '$NA', lease_until = now() + interval '1 hour' WHERE id = '$JU'"
out="$(bp_psql bp_test_worker "$A" -v VERBOSITY=verbose -c "SELECT bp_test.as_tenant('tA')" -c "UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = '$JU'" 2>&1)" \
  && bp_fail "AC-42a the old authorisation sent again"
case "$out" in *BP003*) ;; *) bp_fail "AC-42a expected BP003, got: $out";; esac

# (b) Two workers race for the authorised send; the loser also tries a direct E01.
bp_newdb b bp_template; B="$BP_LAST_DB"
bp_psql bp_test_app "$B" -c "SELECT bp_test.as_tenant('tA')" -c "SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$APR', 'not_published', NULL, 'checked the page')" >/dev/null
for s in 1 2; do
  ON="$(bp_nonce)"
  [ "$s" = 1 ] && pre="" || pre="SELECT pg_sleep(1);"
  [ "$s" = 1 ] && hold="SELECT pg_sleep(3);" || hold=""
  cat > "$BP_OUT/b$s.sql" <<SQL
$pre
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.race_run('ac42b', 'claim$s', \$t\$SELECT * FROM claim_publish_job('$JU', '$ON', 60)\$t\$, '$ON');
DO \$d\$
DECLARE n bigint;
BEGIN
  n := bp_test.e01('$JU');
  IF n = 1 THEN PERFORM bp_test.attempt_insert('$JU', 120); END IF;
  INSERT INTO bp_test.race_results (test_id, session, rows_returned, sqlstate) VALUES ('ac42b', 'e01_$s', n, '00000');
END \$d\$;
$hold
COMMIT;
SQL
  bp_spawn "b$s" bp_test_worker "$B" "$BP_OUT/b$s.sql"
done
bp_wait_all 40
bp_assert "$B" "(SELECT sum(rows_returned) FROM bp_test.race_results WHERE test_id = 'ac42b' AND session LIKE 'e01\\_%') = 1" "AC-42b exactly one E01 changed a row"
bp_assert "$B" "(SELECT count(*) FROM publish_attempts WHERE publish_job_id = '$JU' AND attempt_no = 2) = 1" "AC-42b exactly one attempt 2"
bp_assert "$B" "(SELECT state = 'sending' AND attempt_count = 2 FROM publish_jobs WHERE id = '$JU')" "AC-42b the job sent once"

# (c) Two resolves at once: one returns a row, the other BP409; one authorisation row.
bp_newdb c bp_template; C="$BP_LAST_DB"
bp_barrier_start "$C"
for s in 1 2; do
  [ "$s" = 1 ] && hold="SELECT pg_sleep(2);" || hold=""
  cat > "$BP_OUT/c$s.sql" <<SQL
SELECT pg_advisory_lock_shared(4242);
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.race_run('ac42c', 'r$s', \$t\$SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$APR', 'not_published', NULL, 'checked the page')\$t\$);
$hold
COMMIT;
SQL
  bp_spawn "c$s" bp_test_app "$C" "$BP_OUT/c$s.sql"
done
bp_barrier_release "$C" 2
bp_wait_all 40
bp_assert "$C" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'ac42c' AND rows_returned = 1) = 1" "AC-42c exactly one resolve returned a row"
bp_assert "$C" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'ac42c' AND sqlstate = 'BP409') = 1" "AC-42c the other raised BP409"
bp_assert "$C" "(SELECT count(*) FROM audit_events WHERE entity_id = '$JU' AND event_type = 'publish_job.unknown_resolved') = 1" "AC-42c one authorisation row"

# (d) No 'consumed' flag exists.
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('audit_events', 'publish_jobs', 'publish_attempts') AND column_name LIKE '%consum%')" "AC-42d no column named like consum"
bp_pass AC-42
