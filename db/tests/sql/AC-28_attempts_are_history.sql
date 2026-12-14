-- covers: AC-28
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-28 Attempts are history (SPEC §2.7 publish_attempts_guard, §3.3).
-- A1: the worker's UPDATE grant on publish_attempts is (status, error_class, platform_code, finished_at,
-- request_fingerprint) (§2.9), so for started_at, call_deadline_at, attempt_no and publish_job_id the
-- worker meets 42501 before the trigger can say BP004. Both are accepted for the worker; the table owner
-- holds every privilege, so for it BP004 is required.
\c - postgres
SELECT bp_test.snap_take('ac28', 'publish_attempts', ARRAY[bp_test.pa('JA_UNKNOWN', 1)::text, bp_test.pa('JA_PUBLISHED', 1)::text]);
CREATE FUNCTION bp_test.t_ac28_immutable(p_strict boolean) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_sql text;
BEGIN
  FOREACH v_sql IN ARRAY ARRAY[
    format('UPDATE publish_attempts SET started_at = now() WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)),
    format('UPDATE publish_attempts SET call_deadline_at = call_deadline_at + interval ''1 second'' WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)),
    format('UPDATE publish_attempts SET attempt_no = 9 WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)),
    format('UPDATE publish_attempts SET publish_job_id = %L WHERE id = %L', bp_test.u('JA_FT_PLAIN'), bp_test.pa('JA_UNKNOWN', 1))] LOOP
    IF p_strict THEN
      PERFORM bp_test.expect_error(v_sql, 'BP004', 'AC-28 owner: ' || v_sql);
    ELSE
      PERFORM bp_test.expect_error_any(v_sql, ARRAY['42501', 'BP004'], 'AC-28 ' || current_user || ': ' || v_sql);
    END IF;
  END LOOP;
END $f$;

-- the app only reads
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('INSERT INTO publish_attempts (tenant_id, publish_job_id, attempt_no, status, call_deadline_at) VALUES (%L, %L, 9, %L, now() + interval ''60 seconds'')',
                                   bp_test.u('tA'), bp_test.u('JA_DUE'), 'sending'), '42501', 'AC-28 app INSERT');
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET status = %L WHERE id = %L', 'failed', bp_test.pa('JA_UNKNOWN', 1)), '42501', 'AC-28 app UPDATE');
SELECT bp_test.expect_error(format('DELETE FROM publish_attempts WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)), '42501', 'AC-28 app DELETE');

\c - bp_test_worker
-- a worker sees and changes only the attempts of the job its transaction is bound to (D-5): bind to each job in turn
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_UNKNOWN')::text);
SELECT bp_test.t_ac28_immutable(false);
-- the status only moves forward
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET status = %L WHERE id = %L', 'sending', bp_test.pa('JA_UNKNOWN', 1)), 'BP001', 'AC-28 unknown -> sending');
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET status = %L WHERE id = %L', 'accepted', bp_test.pa('JA_UNKNOWN', 1)), 'BP001', 'AC-28 unknown -> accepted');
-- finished_at is set once
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET finished_at = now() WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)), 'BP004', 'AC-28 finished_at set twice');
SELECT bp_test.expect_error(format('DELETE FROM publish_attempts WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)), '42501', 'AC-28 worker DELETE');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_PUBLISHED')::text);
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET status = %L WHERE id = %L', 'failed', bp_test.pa('JA_PUBLISHED', 1)), 'BP001', 'AC-28 published -> failed');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_RECONCILING')::text);
-- request_fingerprint is set once
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_attempts SET request_fingerprint = %L WHERE id = %L', '\x0101', bp_test.pa('JA_RECONCILING', 1))), 1::bigint,
                         'AC-28 request_fingerprint is set once');
SELECT bp_test.expect_error(format('UPDATE publish_attempts SET request_fingerprint = %L WHERE id = %L', '\x0202', bp_test.pa('JA_RECONCILING', 1)), 'BP004', 'AC-28 request_fingerprint changed');
ROLLBACK;

\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac28_immutable(true);
SELECT bp_test.expect_error(format('DELETE FROM publish_attempts WHERE id = %L', bp_test.pa('JA_UNKNOWN', 1)), '42501', 'AC-28 owner DELETE', 'append-only or immutable table');
-- README A5: the owner's TRUNCATE is refused by the foreign key (0A000) before the trigger (42501) can fire; both prevent it.
SELECT bp_test.expect_error_any('TRUNCATE publish_attempts', ARRAY['42501', '0A000'], 'AC-28 owner TRUNCATE');

\c - postgres
SELECT bp_test.assert_unchanged('ac28');

-- An insert during a valid E01 is stored with started_at = now(), whatever the writer supplied.
\c - bp_test_worker
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE'), 130, bp_test.nonce('n1')), 1::bigint, 'AC-28 claim and E01 on the job');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_DUE'), 120, timestamptz '2000-01-01 00:00:00+00'), 1::bigint, 'AC-28 attempt insert with a forged started_at');
SELECT bp_test.assert_true(started_at = now(), 'AC-28 started_at was set to now(), not 2000-01-01')
  FROM publish_attempts WHERE publish_job_id = bp_test.u('JA_DUE') AND attempt_no = 1;
COMMIT;

\c - postgres
SELECT bp_test.assert_true(state = 'sending' AND attempt_count = 1, 'AC-28 the send committed') FROM publish_jobs WHERE id = bp_test.u('JA_DUE');
SELECT bp_test.pass('AC-28');
