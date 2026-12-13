-- covers: AC-15
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-15 Scheduler listing (SPEC §2.4.6, §3.1). The "takes no lock" half is sh/AC-15_scheduler_listing_no_locks.sh.
\c - postgres
SELECT bp_test.snap_take('ac15', 'publish_jobs',
  ARRAY(SELECT id::text FROM publish_jobs));

\c - bp_test_worker
SELECT bp_test.assert_eq(
  ARRAY(SELECT x FROM due_reconcile_job_ids(100) x ORDER BY x),
  ARRAY(SELECT bp_test.u(n) FROM unnest(ARRAY['JA_RECONCILING', 'JA_RECON_FOR_MARKER', 'JA_SENDING_EXPIRED', 'JB_RECONCILING']) n ORDER BY 1),
  'AC-15 exactly the four reconcilable jobs');
SELECT bp_test.assert_eq(pg_get_function_result('due_reconcile_job_ids(integer)'::regprocedure), 'SETOF uuid',
                         'AC-15 one column of type uuid (SETOF uuid)');
\c - postgres
SELECT bp_test.assert_unchanged('ac15');
SELECT bp_test.pass('AC-15');
