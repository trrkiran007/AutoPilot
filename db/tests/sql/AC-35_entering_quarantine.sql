-- covers: AC-35
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-35 Entering quarantine needs the mismatch code (SPEC §3.4, G-B15-4).
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT count(*) FROM claim_publish_job(bp_test.u('JA_LEASED'), bp_test.nonce('n1'), 60);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1, lease_owner = NULL, lease_until = NULL WHERE id = %L',
                                   'quarantined', bp_test.u('JA_LEASED')), 'BP003', 'AC-35 null last_error');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'quarantined', version = version + 1, lease_owner = NULL, lease_until = NULL,
                                       last_error = '{"code": "rate_limited"}' WHERE id = %L$q$, bp_test.u('JA_LEASED')), 'BP003', 'AC-35 wrong last_error code');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'quarantined', version = version + 1, lease_owner = NULL, lease_until = NULL,
                                       last_error = '{"code": "tenant_mismatch", "category": "integrity"}' WHERE id = %L$q$, bp_test.u('JA_LEASED'))),
                         1::bigint, 'AC-35 with the code and the lease cleared it succeeds');
\c - postgres
SELECT bp_test.assert_eq(state, 'quarantined', 'AC-35 job is quarantined') FROM publish_jobs WHERE id = bp_test.u('JA_LEASED');
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-35 the watch trigger wrote publish_job.tenant_mismatch_changed')
  FROM audit_events WHERE event_type = 'publish_job.tenant_mismatch_changed' AND entity_id = bp_test.u('JA_LEASED');
SELECT bp_test.pass('AC-35');
