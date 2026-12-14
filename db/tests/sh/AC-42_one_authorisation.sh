#!/usr/bin/env bash
# covers: AC-42
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-42 One human authorisation, at most one send (SPEC §3.5).
N1="$(bp_nonce)"; N2="$(bp_nonce)"; NA="$(bp_nonce)"
JU="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_UNKNOWN')")"; APR="$(bp_scalar "$BP_DB" "SELECT bp_test.u('uA_approver')")"

# (a) After attempt 2 exists, the authorisation for attempt 1 cannot authorise a third send.
# Revised after bp-reviewer's finding on PR #3: the old version ran the E01 UPDATE alone and only grepped for BP003,
# so the commit-time "no intent row" check could raise it even with the stale-authorisation guard removed. Now
# every other condition of E01 is valid and the intent row IS written in the same transaction, so the immediate
# trigger's check "an authorisation refers to the latest attempt" is the only thing that can reject, and it is
# matched by message. A control with a fresh authorisation for attempt 2 shows that the same transaction commits.
# Mutation proof (not committed): remove the "detail->>'publish_attempt_id' = latest attempt" clause from the
# trigger and this part fails; see README "AC-42(a) mutation proof".
bp_newdb a bp_template; A="$BP_LAST_DB"
bp_psql bp_test_app "$A" -c "SELECT bp_test.as_tenant('tA')" -c "SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$APR', 'not_published', NULL, 'checked the page')" >/dev/null
# D-5: the claim, the send and the two moves that follow are one transaction, bound to the job by the claim
bp_psql bp_test_worker "$A" >/dev/null <<SQL
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.e01('$JU', 130, '$N1');
SELECT bp_test.attempt_insert('$JU', 120);
UPDATE publish_jobs SET state = 'reconciling', version = version + 1 WHERE id = '$JU';
COMMIT;
-- a state change by the worker releases the lease (the next move needs its own binding): bind again by fixture lease
BEGIN;
SELECT bp_test.wb('$JU');
UPDATE publish_jobs SET state = 'unknown_needs_review', version = version + 1 WHERE id = '$JU';
COMMIT;
SQL
# the job is back in queue with a live lease (fixture surgery); attempt 2 is the latest attempt, its call deadline long past
bp_su_replica "$A" "UPDATE publish_jobs SET state = 'queued', lease_owner = bp_lease_digest('$NA'), lease_until = now() + interval '1 hour' WHERE id = '$JU'; UPDATE publish_attempts SET status = 'unknown', started_at = now() - interval '65 minutes', call_deadline_at = now() - interval '60 minutes' WHERE publish_job_id = '$JU' AND attempt_no = 2"
bp_assert "$A" "(SELECT attempt_count = 2 AND max_attempts >= 3 AND state = 'queued' AND lease_until > now() AND scheduled_for IS NULL FROM publish_jobs WHERE id = '$JU')" "AC-42a precondition: queued, attempt 2, live lease, room for a third attempt"
bp_assert "$A" "(SELECT count(*) FROM audit_events WHERE entity_id = '$JU' AND event_type = 'publish_job.unknown_resolved' AND detail->>'publish_attempt_id' = (SELECT id::text FROM publish_attempts WHERE publish_job_id = '$JU' AND attempt_no = 1)) = 1" "AC-42a precondition: the one authorisation names attempt 1"
before="$(bp_scalar "$A" "SELECT bp_test.footprint('$JU')")"
# Everything in ONE transaction: valid E01 UPDATE, then the intent row for attempt 3, then COMMIT. Nothing but the
# stale-authorisation guard may refuse the UPDATE; the attempt insert and the commit-time check would both pass.
out="$(bp_psql bp_test_worker "$A" -v VERBOSITY=verbose 2>&1 <<SQL
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$JU', '$NA')), 1::bigint, 'AC-42a the lease holder binds');
SELECT bp_test.expect_error(\$q\$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = '$JU'\$q\$,
  'BP003', 'AC-42a stale authorisation', 'transition_guard_failed: no human re-send authorisation');
ROLLBACK;
SQL
)" || bp_fail "AC-42a the stale authorisation was not rejected by the authorisation guard: $out"
after="$(bp_scalar "$A" "SELECT bp_test.footprint('$JU')")"
bp_assert_eq "$after" "$before" "AC-42a the rejected send left a trace"
# the same statements as a real transaction, to show nothing else would have stopped them: with the guard in
# place the UPDATE fails and the commit never happens
if bp_psql bp_test_worker "$A" -v VERBOSITY=verbose >"$BP_OUT/a_plain.out" 2>&1 <<SQL
BEGIN;
SELECT * FROM bind_publish_job('$JU', '$NA');
UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = '$JU';
SELECT bp_test.attempt_insert('$JU', 120);
COMMIT;
SQL
then bp_fail "AC-42a the stale authorisation sent again (the transaction committed)"; fi
grep -q "no human re-send authorisation" "$BP_OUT/a_plain.out" || bp_fail "AC-42a the transaction failed, but not at the authorisation guard: $(cat "$BP_OUT/a_plain.out")"
# control: a person's authorisation for attempt 2 (recorded after its judge time) lets the same transaction commit
bp_su_replica "$A" "SELECT bp_test.fx_audit(j.tenant_id, j.workspace_id, 'publish_job.unknown_resolved', 'user', '$APR'::uuid, 'publish_job', j.id, jsonb_build_object('outcome', 'not_published', 'publish_attempt_id', pa.id::text, 'attempt_no', 2, 'note', 'SYNTHETIC fresh authorisation'), now() + interval '1 hour') FROM publish_jobs j JOIN publish_attempts pa ON pa.publish_job_id = j.id AND pa.attempt_no = 2 WHERE j.id = '$JU'"
bp_psql bp_test_worker "$A" >"$BP_OUT/a_ctl.out" 2>&1 <<SQL || bp_fail "AC-42a control: a fresh authorisation for attempt 2 did not allow the send: $(cat "$BP_OUT/a_ctl.out")"
BEGIN;
SELECT * FROM bind_publish_job('$JU', '$NA');
SELECT bp_test.assert_eq(bp_test.e01('$JU'), 1::bigint, 'control E01');
SELECT bp_test.attempt_insert('$JU', 120);
COMMIT;
SQL
bp_assert "$A" "(SELECT state = 'sending' AND attempt_count = 3 FROM publish_jobs WHERE id = '$JU')" "AC-42a control: the job is sending as attempt 3"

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
