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
-- D-5: a worker only reaches a row of the job its transaction is bound to. The lease columns are refused by column privilege (42501) whatever the binding.
-- a forged lease on a job the worker has claimed (the claim is the only thing that writes the lease)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('f2a'), 60)), 1::bigint, 'SEC-F2 claim JA_DUE');
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner', lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501'], 'SEC-F2 worker forges a lease on JA_DUE', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501'], 'SEC-F2 worker sets only lease_owner on JA_DUE', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  ARRAY['42501'], 'SEC-F2 worker sets only lease_until on JA_DUE', bp_test.u('JA_DUE'));
ROLLBACK;
-- stealing a live lease (the worker binds to it with its true owner, then tries to overwrite it)
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_LEASED')::text);
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = 'thief', lease_until = now() + interval '2 hours' WHERE id = %L$q$, bp_test.u('JA_LEASED')),
  ARRAY['42501'], 'SEC-F2 worker steals the live lease of JA_LEASED', bp_test.u('JA_LEASED'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET lease_owner = NULL, lease_until = NULL WHERE id = %L$q$, bp_test.u('JA_LEASED')),
  ARRAY['42501'], 'SEC-F2 worker clears the live lease of JA_LEASED on a queued job', bp_test.u('JA_LEASED'));
ROLLBACK;
-- the forged lease must not open the send edge either. An unbound worker cannot even forge (42501) and its E01 touches no row
BEGIN;
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET lease_owner = 'forged-owner', lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.u('JA_DUE')),
  '42501', 'SEC-F2 forge inside a transaction');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE'))),
  0::bigint, 'SEC-F2 E01 without a claim touches no row (the worker is not bound to the job)');
ROLLBACK;
-- the back-off of a rate-limited job cannot be skipped: rate_limited -> queued (E06) before next_attempt_at
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_NOT_DUE')::text);
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET state = 'queued', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_NOT_DUE')),
  ARRAY['BP003'], 'SEC-F2 E06 before next_attempt_at', bp_test.u('JA_NOT_DUE'));
ROLLBACK;
-- control: the same edge for a job whose back-off has run out is still allowed
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_RATE_DUE')::text);
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'queued', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_RATE_DUE'))),
                         1::bigint, 'SEC-F2 control: E06 for a due rate_limited job');
ROLLBACK;

-- AC-61: after the claim, E01 cannot touch the lease (42501); E01 plus the intent row commits, and the attempt insert sets the
-- call lease to call_deadline_at + 30 s; leaving sending (E10) releases the lease. The claim and the send are one transaction.
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('f2'), 60)), 1::bigint, 'SEC-F2 control: the claim function leases JA_DUE');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1, lease_until = now() + interval '130 seconds' WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            '42501', 'SEC-F2 E01 cannot write lease_until');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE')), 1::bigint, 'SEC-F2 E01 after a claim');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_DUE'), 120), 1::bigint, 'SEC-F2 intent row');
COMMIT;
-- the lease checks are made as the superuser: an unbound worker sees no row, so an assertion made as the worker would pass vacuously
\c - postgres
SELECT bp_test.assert_eq(count(*), 1::bigint, 'SEC-F2 the call lease is the deadline plus 30 s, the claimant unchanged')
  FROM publish_jobs j JOIN publish_attempts a ON a.publish_job_id = j.id AND a.attempt_no = 1
 WHERE j.id = bp_test.u('JA_DUE') AND j.lease_owner = bp_lease_digest(bp_test.nonce('f2')) AND j.lease_until = a.call_deadline_at + interval '30 seconds';
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('f2'))), 1::bigint, 'SEC-F2 the claimant binds a later transaction');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'failed_retryable', version = version + 1, next_attempt_at = now() + interval '1 minute', last_error = %L::jsonb WHERE id = %L$q$,
  '{"code":"retryable","category":"retryable"}', bp_test.u('JA_DUE'))), 1::bigint, 'SEC-F2 E10');
COMMIT;
\c - postgres
SELECT bp_test.assert_true(lease_owner IS NULL AND lease_until IS NULL, 'SEC-F2 E10 leaves the job with a null lease') FROM publish_jobs WHERE id = bp_test.u('JA_DUE');

\c - postgres
SELECT bp_test.assert_eq(bp_test.u('JA_DUE'), bp_test.u('JA_DUE'), 'SEC-F2 end');
SELECT bp_test.pass('SEC-F2');
