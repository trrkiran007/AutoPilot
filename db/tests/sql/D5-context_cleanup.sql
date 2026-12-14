-- covers: D5-cleanup
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D5: dead contexts (rows of finished transactions) are deleted by later claims, at most 100 per claim and at most 1000
-- per lease_due_publish_jobs (SPEC §2.12.2), and a dead row never matters: it is never the current transaction's.
\c - postgres
-- 150 dead rows with long-finished xids (setup by the superuser; the table has no other writer)
INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, publish_job_id, tenant_id, owner_digest)
SELECT (i + 2)::text::xid8, 1, 'publish_job', bp_test.u('JA_FUTURE'), bp_test.u('tA'), 'dead-' || i FROM generate_series(1, 150) i;
SELECT bp_test.assert_eq((SELECT count(*) FROM worker_execution_contexts), 150::bigint, 'D5-cleanup fixture: 150 dead rows');

\c - bp_test_worker
-- a dead row is not this transaction's context: nothing is bound by it
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'D5-cleanup dead rows bind nothing');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'D5-cleanup dead rows give no access');
-- one claim removes 100 of them (and adds its own, which is dead once it commits)
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'D5-cleanup claim');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '51', 'D5-cleanup a claim deletes up to 100 finished rows: 150 - 100 + its own = 51');
-- the sweep-style leaser removes up to 1000
SELECT count(*) FROM lease_due_publish_jobs(1, bp_test.nonce('n2'), 60);
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '0', 'D5-cleanup lease_due_publish_jobs clears the finished rows (up to 1000) and creates none');

\c - postgres
SELECT bp_test.pass('D5-cleanup');
