-- covers: AC-02
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-02 Claimable retry states move to queued (SPEC §3.1).
\c - postgres
SELECT bp_test.snap_take('ac02', 'publish_jobs', ARRAY[bp_test.u('JA_RETRY_EXHAUSTED')::text]);
SELECT version AS v_rate  FROM publish_jobs WHERE id = bp_test.u('JA_RATE_DUE')  \gset
SELECT version AS v_retry FROM publish_jobs WHERE id = bp_test.u('JA_RETRY_DUE') \gset

\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_RATE_DUE'),  bp_test.nonce('n1'), 60)), 1::bigint,
                         'AC-02 rate_limited due: one row');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_RETRY_DUE'), bp_test.nonce('n2'), 60)), 1::bigint,
                         'AC-02 failed_retryable due: one row');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_RETRY_EXHAUSTED'), bp_test.nonce('n3'), 60)), 0::bigint,
                         'AC-02 exhausted failed_retryable: zero rows');

\c - postgres
SELECT bp_test.assert_true(state = 'queued' AND version = :v_rate + 1 AND lease_owner = bp_lease_digest(bp_test.nonce('n1')),
                           'AC-02 JA_RATE_DUE is now queued, version + 1')
  FROM publish_jobs WHERE id = bp_test.u('JA_RATE_DUE');
SELECT bp_test.assert_true(state = 'queued' AND version = :v_retry + 1 AND lease_owner = bp_lease_digest(bp_test.nonce('n2')),
                           'AC-02 JA_RETRY_DUE is now queued, version + 1')
  FROM publish_jobs WHERE id = bp_test.u('JA_RETRY_DUE');
SELECT bp_test.assert_unchanged('ac02');

SELECT bp_test.pass('AC-02');
