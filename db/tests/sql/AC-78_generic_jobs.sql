-- covers: AC-78
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-78 Generic jobs (SPEC §2.12.4, §3.8): claim_job binds with kind = 'job'; bind_job re-binds in a later transaction;
-- a swept job cannot be bound.
\c - postgres
SELECT bp_test.snap_take('ac78', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text]);

\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT kind FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 60)), 'capability_probe', 'AC-78 claim_job returns the job kind');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-78 claim_job binds tA');
SELECT bp_test.assert_eq(bp_test.su('SELECT kind || '':'' || job_id || '':'' || (publish_job_id IS NULL)::text || '':'' || owner_digest FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'),
                         'job:' || bp_test.jid('GA_QUEUED') || ':true:' || bp_lease_digest(bp_test.nonce('n1')), 'AC-78 the context row has kind = job and the job id');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM jobs), 1::bigint, 'AC-78 only tenant tA jobs are visible');
COMMIT;

-- bind_job in a new transaction, then the completion write
BEGIN;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-78 before bind_job the transaction is unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'))), 1::bigint, 'AC-78 bind_job returns one row');
SELECT bp_test.assert_eq((SELECT kind FROM bind_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'))), 'capability_probe', 'AC-78 bind_job returns the kind');
SELECT bp_test.assert_eq((SELECT version FROM bind_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'))), 2, 'AC-78 bind_job returns the current version (claim made it 2)');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(
  $q$UPDATE jobs SET state = 'succeeded', result = '{}', finished_at = now(), lease_owner = NULL, lease_until = NULL, version = version + 1
      WHERE id = %L AND state = 'running' AND version = 2 AND lease_owner = bp_lease_digest(%L)$q$, bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'))),
  1::bigint, 'AC-78 the completion write (J2) succeeds in the bound transaction');
-- and a publish_jobs write is refused while bound to a jobs row
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP007', 'AC-78 an UPDATE of publish_jobs while bound to a jobs row', 'worker_context_violation');
COMMIT;

-- bind_job is refused to a wrong nonce, to an unleased/queued row and to an expired lease: zero rows
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), bp_test.nonce('wrong'))), 0::bigint, 'AC-78 wrong nonce: zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_FUTURE'), bp_test.nonce('n1'))), 0::bigint, 'AC-78 a queued row: zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_EXPIRED'), 'synthetic-owner-ga_running_expired')), 0::bigint, 'AC-78 an expired lease: zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GB_QUEUED'), bp_test.nonce('n1'))), 0::bigint, 'AC-78 another tenant, wrong nonce: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-78 and still unbound');
COMMIT;

-- after the sweep has swept a job, bind_job on it returns zero rows
SELECT bp_test.assert_eq((SELECT count(*) FROM sweep_expired_job_leases(10)), 1::bigint, 'AC-78 the sweep takes the expired running job');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_EXPIRED'), 'synthetic-owner-ga_running_expired')), 0::bigint, 'AC-78 bind_job on a swept job: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-78 swept job: unbound');
COMMIT;

-- a live running job binds with its own nonce, and the same bind of a publish_job-kind function does not apply
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), 'synthetic-owner-ga_running_leased')), 1::bigint, 'AC-78 a running job with a live lease binds');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE jobs SET progress_done = 3 WHERE id = %L$q$, bp_test.jid('GA_RUNNING_LEASED'))), 1::bigint, 'AC-78 and its progress is writable');
ROLLBACK;

\c - postgres
SELECT bp_test.assert_unchanged('ac78');
SELECT bp_test.pass('AC-78');
