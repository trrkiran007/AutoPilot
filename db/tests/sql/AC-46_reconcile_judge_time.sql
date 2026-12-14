-- covers: AC-46
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-46 The reconcile writer respects the judge time (SPEC §3.6, §2.8.3). Fixture timelines are
-- relative to load time, so the two attempts are restamped: JA_RECONCILING gets J = now() + 30 s,
-- JA_RECON_FOR_MARKER gets J in the past.
\c - postgres
SET session_replication_role = replica;
UPDATE publish_attempts SET call_deadline_at = now() - interval '30 seconds', started_at = now() - interval '2 minutes'
 WHERE id = bp_test.pa('JA_RECONCILING', 1);
UPDATE publish_attempts SET call_deadline_at = now() - interval '10 minutes', started_at = now() - interval '12 minutes'
 WHERE id = bp_test.pa('JA_RECON_FOR_MARKER', 1);
RESET session_replication_role;
\c - bp_test_worker
-- each job is its own transaction: a claim binds one transaction to one job (D-5)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-46 claim JA_RECONCILING');
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), NULL, %L)', bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 'missing_on_platform', '{}'),
                            '22023', 'AC-46 search started before judge time', 'search started before judge time');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-46 claim JA_RECON_FOR_MARKER');
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp() + interval ''1 min'', NULL, %L)', bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'missing_on_platform', '{}'),
                            '22023', 'AC-46 search start in the future', 'search start in the future');
DO $$
DECLARE t timestamptz := clock_timestamp(); r record; n integer := 0;
BEGIN
  FOR r IN SELECT * FROM record_reconcile_event(bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'missing_on_platform', t, NULL, '{}') LOOP
    n := n + 1;
    PERFORM bp_test.assert_eq(r.checked_at, t, 'AC-46 checked_at equals the value passed');
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-46 one row');
END $$;
-- a wrong owner: before D-5 zero rows, now the stronger BP007 (the nonce is the bound one or nothing)
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), NULL, %L)', bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('wrong'), 'missing_on_platform', '{}'),
                            'BP007', 'AC-46 wrong owner', 'worker_context_violation');
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), NULL, %L)', bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'resolved', '{}'), '22023', 'AC-46 result resolved');
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), %L, %L)', bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'matched', bp_test.u('PP_JA_PUBLISHED'), '{}'), '22023', 'AC-46 matched with another job''s post');
COMMIT;
-- after the lease expires: the lease holder cannot bind any more, and an unbound worker's guard call is refused
\c - postgres
SET session_replication_role = replica;
UPDATE publish_jobs SET lease_until = now() - interval '1 second' WHERE id = bp_test.u('JA_RECON_FOR_MARKER');
RESET session_replication_role;
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'))), 0::bigint, 'AC-46 expired lease: no bind');
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), NULL, %L)', bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'missing_on_platform', '{}'),
                            'BP007', 'AC-46 expired lease: the unbound worker is refused', 'worker_context_violation');
ROLLBACK;
\c - postgres
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-46 exactly one missing_on_platform row for the marker job')
  FROM reconciliation_events WHERE publish_job_id = bp_test.u('JA_RECON_FOR_MARKER') AND result = 'missing_on_platform';
SELECT bp_test.assert_eq(count(*), 0::bigint, 'AC-46 no row for the job whose judge time had not come')
  FROM reconciliation_events WHERE publish_job_id = bp_test.u('JA_RECONCILING');
SELECT bp_test.pass('AC-46');
