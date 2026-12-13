-- covers: AC-16
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-16 The batch lease respects the schedule (SPEC §2.4.4, §3.1).
\c - postgres
SELECT bp_test.snap_take('ac16', 'publish_jobs',
  ARRAY(SELECT bp_test.u(n)::text FROM unnest(ARRAY['JA_FUTURE', 'JA_NOT_DUE', 'JA_LEASED', 'JA_SENDING_LIVE', 'JA_UNKNOWN',
        'JA_PUBLISHED', 'JA_CANCELLED', 'JA_QUARANTINED', 'JA_FT_MISMATCH', 'JB_FUTURE', 'JA_RETRY_EXHAUSTED']) n));

\c - bp_test_worker
SELECT array_agg(job_id) AS got FROM lease_due_publish_jobs(100, bp_test.nonce('n1'), 60) \gset
SELECT bp_test.assert_true(:'got'::uuid[] @> ARRAY(SELECT bp_test.u(n) FROM unnest(ARRAY['JA_DUE', 'JA_RATE_DUE', 'JA_RETRY_DUE', 'JA_EXPIRED_LEASE', 'JB_DUE']) n),
                           'AC-16 the five due jobs are leased');
SELECT bp_test.assert_true(NOT (:'got'::uuid[] && ARRAY(SELECT bp_test.u(n) FROM unnest(ARRAY['JA_FUTURE', 'JA_NOT_DUE', 'JA_LEASED',
                           'JA_SENDING_LIVE', 'JA_UNKNOWN', 'JA_PUBLISHED', 'JA_CANCELLED', 'JA_QUARANTINED', 'JA_FT_MISMATCH', 'JB_FUTURE', 'JA_RETRY_EXHAUSTED']) n)),
                           'AC-16 none of the not-claimable jobs is returned (the AC-03 list, plus the exhausted retry)');

\c - postgres
SELECT bp_test.assert_true(j.state = 'queued' AND j.lease_owner = bp_lease_digest(bp_test.nonce('n1')) AND j.lease_until > now() + interval '50 seconds',
                           'AC-16 every returned row is now queued and leased: ' || j.id)
  FROM publish_jobs j WHERE j.lease_owner = bp_lease_digest(bp_test.nonce('n1'));
SELECT bp_test.assert_unchanged('ac16');

\c - bp_test_app
SELECT bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(100, %L, 60)', bp_test.nonce('n2')), '42501',
                            'AC-16 the app can no longer call lease_due_publish_jobs');
\c - postgres
SELECT bp_test.pass('AC-16');
