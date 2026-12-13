-- covers: AC-40
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-40 The clean-reconcile marker is inactive (SPEC §3.4, §5.8 of the connector interface).
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-40 claimed');
SELECT bp_test.assert_eq((SELECT count(*) FROM record_reconcile_event(bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1'), 'missing_on_platform', clock_timestamp(), NULL, '{}')),
                         1::bigint, 'AC-40 missing_on_platform recorded');
-- E13 reconciling -> unknown_needs_review
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = %L, version = version + 1, lease_owner = NULL, lease_until = NULL WHERE id = %L',
                                                     'unknown_needs_review', bp_test.u('JA_RECON_FOR_MARKER'))), 1::bigint, 'AC-40 E13');
-- a buggy path puts the job back to queued with a fresh lease (superuser, triggers bypassed)
\c - postgres
SET session_replication_role = replica;
UPDATE publish_jobs SET state = 'queued', lease_owner = 'buggy-path', lease_until = now() + interval '1 hour' WHERE id = bp_test.u('JA_RECON_FOR_MARKER');
RESET session_replication_role;
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM reconciliation_events WHERE publish_job_id = bp_test.u('JA_RECON_FOR_MARKER') AND result = 'missing_on_platform'), 1::bigint, 'AC-40 the missing_on_platform row exists');
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_RECON_FOR_MARKER')),
                            'BP003', 'AC-40 no human authorisation, no send', 'transition_guard_failed: no human re-send authorisation', bp_test.u('JA_RECON_FOR_MARKER'));
ROLLBACK;

-- no object reads missing_on_platform except record_reconcile_event (and checks that merely list result values)
\c - postgres
SELECT bp_test.assert_true(NOT (p.prosrc ILIKE '%missing_on_platform%') OR p.proname = 'record_reconcile_event',
                           'AC-40 function ' || p.proname || ' mentions missing_on_platform')
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f';
SELECT bp_test.pass('AC-40');
