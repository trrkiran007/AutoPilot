-- covers: AC-69
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-69 Rollback ends the context, and the lease the claim set goes with it (SPEC §2.12.6, §3.8).
\c - postgres
SELECT bp_test.snap_take('ac69', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text]);

\c - bp_test_worker
-- (a) a savepoint taken before the claim
BEGIN;
SAVEPOINT s;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-69a claim inside the savepoint');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-69a bound before the rollback to the savepoint');
ROLLBACK TO s;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-69a bp_bound_tenant() is null after ROLLBACK TO');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-69a the worker sees nothing again');
SELECT bp_test.assert_eq(bp_test.su('SELECT lease_owner FROM publish_jobs WHERE id = ''' || bp_test.u('JA_DUE') || ''''), NULL::text, 'AC-69a JA_DUE has a null lease');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'), '0', 'AC-69a no context row for the transaction');
-- the removed context really is gone: the same transaction can claim again without BP007
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n2'), 60)), 1::bigint, 'AC-69a a new claim in the same transaction is allowed');
SELECT bp_test.assert_eq(bp_test.su('SELECT owner_digest FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'), bp_lease_digest(bp_test.nonce('n2')), 'AC-69a and it bound n2, not n1');
ROLLBACK;

-- (b) a plain rollback
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-69b claim');
ROLLBACK;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-69b nothing bound after ROLLBACK');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '0', 'AC-69b no context row exists at all');
BEGIN;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-69b the next transaction is unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-69b and sees nothing');
COMMIT;

-- (c) an error inside a bound transaction ends it: after ROLLBACK the context is gone
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n4'), 60)), 1::bigint, 'AC-69c claim');
SELECT bp_test.expect_error('SELECT 1/0', '22012', 'AC-69c a failing statement');
ROLLBACK;
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '0', 'AC-69c no context row after the rollback');

\c - postgres
SELECT bp_test.assert_unchanged('ac69');
SELECT bp_test.pass('AC-69');
