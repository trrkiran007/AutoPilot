-- covers: AC-12
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-12 A worker cannot claim `jobs` by a direct update (SPEC §2.7 J1: the claim is lookup-only).
\c - postgres
SELECT bp_test.snap_take('ac12', 'jobs', ARRAY[bp_test.jid('GA_QUEUED')]);

\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_QUEUED')),
  'BP002', 'AC-12 worker queued -> running on jobs');
-- the app has no business with J1 either
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_QUEUED')),
  'BP002', 'AC-12 app queued -> running on jobs');

\c - postgres
SELECT bp_test.assert_unchanged('ac12');
SELECT bp_test.pass('AC-12');
