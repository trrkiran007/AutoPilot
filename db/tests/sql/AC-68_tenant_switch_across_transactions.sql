-- covers: AC-68
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-68 Switching tenant across transactions does nothing (SPEC §2.12.1, §3.8). The claim's context ended with its
-- transaction. A session-level app.tenant_id gives no access to it, or to any other tenant. Only bind_publish_job,
-- which needs the lease's nonce, gets the next transaction a context.
\c - postgres
SELECT bp_test.snap_take('ac68', 'publish_jobs', ARRAY[bp_test.u('JB_DUE')::text]);

\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-68 claim JA_DUE');
COMMIT;

-- session-level GUC already set to tA
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-68 a new transaction is unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-68 GUC=tA: no row is visible');
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 0::bigint, 'AC-68 GUC=tA: an UPDATE of JA_DUE updates zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants), 0::bigint, 'AC-68 GUC=tA: tenants invisible too');
COMMIT;

-- the bind, with the lease's nonce, makes this transaction's tA rows visible
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 1::bigint, 'AC-68 bind with n1 returns one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-68 after the bind the transaction is bound to tA');
SELECT bp_test.assert_true((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JA_DUE')) = 1, 'AC-68 after the bind the tA row is visible');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-68 and only tenant tA');
COMMIT;

-- a third transaction, session GUC = tB, no bind: tB is not visible, and neither is tA
SELECT bp_test.as_tenant('tB');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-68 GUC=tB, no bind: nothing visible');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-68 GUC=tB: no tB row');
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JB_DUE')), 0::bigint, 'AC-68 GUC=tB: an UPDATE of JB_DUE updates zero rows');
COMMIT;

-- the same, switching mid-session the other way round: bind tA, then a session GUC of tB in the next transaction
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 1::bigint, 'AC-68 bind again');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-68 the bind of the previous transaction does not carry over');
COMMIT;

\c - postgres
SELECT bp_test.assert_unchanged('ac68');
SELECT bp_test.pass('AC-68');
