-- covers: AC-07
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-07 Expired lease takeover (SPEC §3.1).
\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_EXPIRED_LEASE'), bp_test.nonce('n2'), 60)),
                         1::bigint, 'AC-07 a job whose lease expired is claimable again');
\c - postgres
SELECT bp_test.assert_eq(lease_owner, bp_lease_digest(bp_test.nonce('n2')), 'AC-07 lease_owner is the new claimer')
  FROM publish_jobs WHERE id = bp_test.u('JA_EXPIRED_LEASE');
SELECT bp_test.assert_true(lease_until > now() + interval '55 seconds', 'AC-07 the new lease is live')
  FROM publish_jobs WHERE id = bp_test.u('JA_EXPIRED_LEASE');
SELECT bp_test.pass('AC-07');
