-- covers: SEC-F2
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- SEC-F2 (bp-security F-2, Medium) The lease is the fence of atomic claiming, so the worker must not be able to
-- write it directly: not to grant itself a lease on an unclaimed job, not to overwrite another worker's live lease,
-- and not to skip the back-off of a rate-limited job. Only the claim functions set lease_owner.
-- The mid-transaction lease expiry half is in sh/SEC-F2_lease_expiry_midtxn.sh (it needs a real wait).
-- Every rejection must also leave the job and the tables around it exactly as they were.
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
-- a forged lease on an unclaimed job
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner', lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 worker forges a lease on JA_DUE', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 worker sets only lease_owner on JA_DUE', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 worker sets only lease_until on an unleased job', bp_test.u('JA_DUE'));
-- stealing a live lease
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'thief', lease_until = now() + interval '2 hours' WHERE id = %L$q$, bp_test.u('JA_LEASED')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 worker steals the live lease of JA_LEASED', bp_test.u('JA_LEASED'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = NULL, lease_until = NULL WHERE id = %L$q$, bp_test.u('JA_LEASED')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 worker clears the live lease of JA_LEASED on a queued job', bp_test.u('JA_LEASED'));
-- the forged lease must not open the send edge either: forge, then try E01, all in one transaction
BEGIN;
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner', lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501', 'BP002', 'BP003', 'BP004'], 'SEC-F2 forge inside a transaction', bp_test.u('JA_DUE'));
SELECT bp_test.expect_error_any(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['BP003'], 'SEC-F2 E01 without a claim');
ROLLBACK;
-- the back-off of a rate-limited job cannot be skipped: rate_limited -> queued (E06) before next_attempt_at
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET state = 'queued', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_NOT_DUE')),
  ARRAY['BP002', 'BP003'], 'SEC-F2 E06 before next_attempt_at', bp_test.u('JA_NOT_DUE'));
-- control: the same edge for a job whose back-off has run out is still allowed
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'queued', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_RATE_DUE'))),
                         1::bigint, 'SEC-F2 control: E06 for a due rate_limited job');
-- control: a claim through the function still works
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('f2'), 60)), 1::bigint, 'SEC-F2 control: the claim function leases JA_DUE');

-- AC-61: after the claim, E01 cannot touch the lease (42501); E01 plus the intent row commits, and the attempt insert sets the
-- call lease to call_deadline_at + 30 s; leaving sending (E10) releases the lease.
BEGIN;
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1, lease_until = now() + interval '130 seconds' WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            '42501', 'SEC-F2 E01 cannot write lease_until');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE')), 1::bigint, 'SEC-F2 E01 after a claim');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_DUE'), 120), 1::bigint, 'SEC-F2 intent row');
COMMIT;
SELECT bp_test.assert_true(j.lease_owner = bp_test.nonce('f2') AND j.lease_until = a.call_deadline_at + interval '30 seconds', 'SEC-F2 the call lease is the deadline plus 30 s, the claimant unchanged')
  FROM publish_jobs j JOIN publish_attempts a ON a.publish_job_id = j.id AND a.attempt_no = 1 WHERE j.id = bp_test.u('JA_DUE');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'failed_retryable', version = version + 1, next_attempt_at = now() + interval '1 minute', last_error = %L::jsonb WHERE id = %L$q$,
  '{"code":"retryable","category":"retryable"}', bp_test.u('JA_DUE'))), 1::bigint, 'SEC-F2 E10');
SELECT bp_test.assert_true(lease_owner IS NULL AND lease_until IS NULL, 'SEC-F2 E10 leaves the job with a null lease') FROM publish_jobs WHERE id = bp_test.u('JA_DUE');

\c - postgres
SELECT bp_test.assert_eq(bp_test.u('JA_DUE'), bp_test.u('JA_DUE'), 'SEC-F2 end');
SELECT bp_test.pass('SEC-F2');
