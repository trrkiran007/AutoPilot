-- covers: SEC-R2-3
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- SEC-R2-3 / SPEC AC-63 (bp-security round 2, R2-3) While a job waits in rate_limited or failed_retryable with a non-null
-- next_attempt_at, that time may only move later. Otherwise a same-state update clearing it and then E06 would skip the wait
-- (the two-statement bypass). Worker and app are both tested; every rejection leaves the job and its side tables untouched.
\c - postgres
SET session_replication_role = replica;
UPDATE publish_jobs SET next_attempt_at = now() + interval '1 hour' WHERE id = bp_test.u('JA_RETRY_DUE');   -- failed_retryable, waiting
RESET session_replication_role;
SELECT bp_test.assert_true(state = 'failed_retryable' AND next_attempt_at > now() + interval '59 minutes', 'SEC-R2-3 precondition: failed_retryable waiting an hour')
  FROM publish_jobs WHERE id = bp_test.u('JA_RETRY_DUE');

\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_RETRY_DUE')::text);
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET next_attempt_at = NULL WHERE id = %L', bp_test.u('JA_RETRY_DUE')), 'BP003',
  'SEC-R2-3 worker clears next_attempt_at', 'transition_guard_failed: next_attempt_at', bp_test.u('JA_RETRY_DUE'));
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET next_attempt_at = now() WHERE id = %L', bp_test.u('JA_RETRY_DUE')), 'BP003',
  'SEC-R2-3 worker sets next_attempt_at to now()', 'transition_guard_failed: next_attempt_at', bp_test.u('JA_RETRY_DUE'));
SELECT bp_test.expect_error_clean(format($q$UPDATE publish_jobs SET next_attempt_at = next_attempt_at - interval '1 second' WHERE id = %L$q$, bp_test.u('JA_RETRY_DUE')), 'BP003',
  'SEC-R2-3 worker moves it one second earlier', 'transition_guard_failed: next_attempt_at', bp_test.u('JA_RETRY_DUE'));
-- the bypass as two statements in one transaction: the first must already fail, so the second never gets a cleared value (the whole block is one bound transaction)
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET next_attempt_at = NULL WHERE id = %L', bp_test.u('JA_RETRY_DUE')), 'BP003', 'SEC-R2-3 bypass step 1');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_RETRY_DUE')), 'BP003', 'SEC-R2-3 bypass step 2 (E06)', 'transition_guard_failed: E06');
-- a state change that clears it at the same time is no way round either
SELECT bp_test.expect_rejected_clean(format('UPDATE publish_jobs SET state = %L, version = version + 1, next_attempt_at = NULL WHERE id = %L', 'queued', bp_test.u('JA_RETRY_DUE')),
  ARRAY['BP003'], 'SEC-R2-3 E06 clearing next_attempt_at in the same statement', bp_test.u('JA_RETRY_DUE'));
-- control: later is allowed, and E06 still waits for the (new) time
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET next_attempt_at = next_attempt_at + interval '1 minute' WHERE id = %L$q$, bp_test.u('JA_RETRY_DUE'))),
  1::bigint, 'SEC-R2-3 moving next_attempt_at later succeeds');
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_RETRY_DUE')), 'BP003',
  'SEC-R2-3 E06 still waits', 'transition_guard_failed: E06', bp_test.u('JA_RETRY_DUE'));
ROLLBACK;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET next_attempt_at = NULL WHERE id = %L', bp_test.u('JA_NOT_DUE')), 'BP003',
  'SEC-R2-3 app clears next_attempt_at on a rate_limited job', 'transition_guard_failed: next_attempt_at', bp_test.u('JA_NOT_DUE'));
SELECT bp_test.expect_error_clean(format($q$UPDATE publish_jobs SET next_attempt_at = now() + interval '1 minute' WHERE id = %L$q$, bp_test.u('JA_NOT_DUE')), 'BP003',
  'SEC-R2-3 app moves a 1 h back-off to 1 min', 'transition_guard_failed: next_attempt_at', bp_test.u('JA_NOT_DUE'));
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET next_attempt_at = next_attempt_at + interval '1 minute' WHERE id = %L$q$, bp_test.u('JA_NOT_DUE'))),
  1::bigint, 'SEC-R2-3 app may move it later');
SELECT bp_test.pass('SEC-R2-3');
