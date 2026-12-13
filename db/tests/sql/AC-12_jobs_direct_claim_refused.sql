-- covers: AC-12
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-12 A worker cannot claim `jobs` by a direct update (SPEC §2.7 J1: the claim is lookup-only).
\c - postgres
SELECT bp_test.snap_take('ac12', 'jobs', ARRAY[bp_test.jid('GA_QUEUED')]);

\c - bp_test_worker
-- an unbound worker does not even see a queued job (D-5): its update touches nothing
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_QUEUED'))), 0::bigint,
                         'AC-12 an unbound worker cannot move a queued job');
-- a worker that IS bound to the job (claimed, then put back to queued by fixture surgery inside its own transaction) is refused by the edge rule
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 120)), 1::bigint, 'AC-12 claim GA_QUEUED (binds this transaction)');
SELECT bp_test.su_exec(format('UPDATE jobs SET state = %L, lease_owner = NULL, lease_until = NULL, started_at = NULL WHERE id = %L', 'queued', bp_test.jid('GA_QUEUED')));
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_QUEUED')),
  'BP002', 'AC-12 worker queued -> running on jobs');
ROLLBACK;
-- the app has no business with J1 either
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_QUEUED')),
  'BP002', 'AC-12 app queued -> running on jobs');

\c - postgres
SELECT bp_test.assert_unchanged('ac12');
SELECT bp_test.pass('AC-12');
