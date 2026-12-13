-- covers: AC-71
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-71 One context per transaction (SPEC §2.12.4, §3.8). Once bound, every claim and bind of anything else, and
-- every sweep, raises BP007 before it reads or leases a row. The first context is unchanged. The one exception is a
-- bind repeated with the same (job, nonce), which returns the same row again.
\c - postgres
SELECT bp_test.clone_pj('JA_DUE', 'JA_DUE2');

\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-71 claim JA_DUE with n1');
SELECT bp_test.pj_json(bp_test.u('JA_DUE2')) AS d2_before,
       bp_test.pj_json(bp_test.u('JA_RECONCILING')) AS rc_before,
       bp_test.job_json(bp_test.jid('GA_QUEUED')) AS ga_before,
       bp_test.job_json(bp_test.jid('GA_RUNNING_LEASED')) AS gr_before,
       bp_test.pj_json(bp_test.u('JA_DUE')) AS d1_before,
       bp_test.my_ctx() AS ctx_before \gset

SELECT bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JA_DUE2'), bp_test.nonce('n2')),
                            'BP007', 'AC-71 a second claim_publish_job', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM claim_reconcile_job(%L, %L, 60)', bp_test.u('JA_RECONCILING'), bp_test.nonce('n2')),
                            'BP007', 'AC-71 claim_reconcile_job', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM claim_job(%L, %L, 60)', bp_test.jid('GA_QUEUED'), bp_test.nonce('n2')),
                            'BP007', 'AC-71 claim_job', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM bind_publish_job(%L, %L)', bp_test.u('JA_DUE2'), bp_test.nonce('n2')),
                            'BP007', 'AC-71 bind_publish_job of another job', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM bind_publish_job(%L, %L)', bp_test.u('JA_DUE'), bp_test.nonce('n2')),
                            'BP007', 'AC-71 bind_publish_job of the bound job with another nonce', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM bind_job(%L, %L)', bp_test.jid('GA_RUNNING_LEASED'), 'synthetic-owner-ga_running_leased'),
                            'BP007', 'AC-71 bind_job', 'worker_context_violation: transaction already bound');
SELECT bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(10, %L, 60)', bp_test.nonce('n2')),
                            'BP007', 'AC-71 lease_due_publish_jobs in a bound transaction', 'worker_context_violation');
SELECT bp_test.expect_error('SELECT * FROM sweep_expired_job_leases(10)', 'BP007', 'AC-71 sweep_expired_job_leases in a bound transaction', 'worker_context_violation');
SELECT bp_test.expect_error('SELECT * FROM due_reconcile_job_ids(10)', 'BP007', 'AC-71 due_reconcile_job_ids in a bound transaction', 'worker_context_violation');

-- nothing it targeted changed, and the first context is exactly as it was
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_DUE2')), :'d2_before', 'AC-71 JA_DUE2 unchanged');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_RECONCILING')), :'rc_before', 'AC-71 JA_RECONCILING unchanged');
SELECT bp_test.assert_eq(bp_test.job_json(bp_test.jid('GA_QUEUED')), :'ga_before', 'AC-71 GA_QUEUED unchanged');
SELECT bp_test.assert_eq(bp_test.job_json(bp_test.jid('GA_RUNNING_LEASED')), :'gr_before', 'AC-71 GA_RUNNING_LEASED unchanged');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_DUE')), :'d1_before', 'AC-71 JA_DUE unchanged');
SELECT bp_test.assert_eq(bp_test.my_ctx(), :'ctx_before', 'AC-71 the context is unchanged');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '1', 'AC-71 still exactly one context row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-71 still bound to tA');

-- the same (job, nonce) again returns the same row, and still one context
SELECT bp_test.assert_eq((SELECT job_id FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), bp_test.u('JA_DUE'), 'AC-71 the repeated bind returns the same row');
SELECT bp_test.assert_eq((SELECT tenant_id FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), bp_test.u('tA'), 'AC-71 with the same tenant');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '1', 'AC-71 the repeated bind added no row');
COMMIT;

-- a claim that returned zero rows leaves the transaction unbound, so a later claim in it is allowed
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_NOT_DUE'), bp_test.nonce('n3'), 60)), 0::bigint, 'AC-71 zero-row claim');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE2'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-71 a claim after a zero-row claim is allowed');
ROLLBACK;

-- outside a worker session there is no claim at all: a superuser is not a worker session (BP007) and nothing changes
\c - postgres
SELECT bp_test.snap_take('ac71', 'publish_jobs', ARRAY[bp_test.u('JA_DUE2')::text]);
SELECT bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JA_DUE2'), bp_test.nonce('n4')),
                            'BP007', 'AC-71 a claim from a session that is not a worker session', 'worker_context_violation');
SELECT bp_test.expect_error(format('SELECT * FROM bind_publish_job(%L, %L)', bp_test.u('JA_DUE2'), bp_test.nonce('n4')),
                            'BP007', 'AC-71 a bind from a session that is not a worker session', 'worker_context_violation');
SELECT bp_test.assert_unchanged('ac71');
SELECT bp_test.pass('AC-71');
