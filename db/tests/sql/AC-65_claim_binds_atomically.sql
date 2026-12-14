-- covers: AC-65
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-65 A claim binds atomically (SPEC §2.12, §3.8, D-5). The claim that returns a row also creates the transaction's
-- execution context, in the same statement. Nothing else is needed, and nothing is taken from the caller.
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint,
                         'AC-65 the claim returns one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-65 bp_bound_tenant() is tA straight after the claim');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-65 the worker sees one tenant');
SELECT bp_test.assert_eq((SELECT min(tenant_id::text) FROM publish_jobs), bp_test.u('tA')::text, 'AC-65 and it is tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), 1::bigint, 'AC-65 the claimed job is visible');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-65 no tB job is visible');
-- the table, as superuser: exactly one row, naming this transaction, the job, the nonce and the tenant
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '1', 'AC-65 exactly one context row exists');
SELECT bp_test.assert_eq(bp_test.su($q$SELECT (xact_id = pg_current_xact_id() AND backend_pid = pg_backend_pid() AND kind = 'publish_job'
                                          AND publish_job_id = '$q$ || bp_test.u('JA_DUE') || $q$' AND job_id IS NULL
                                          AND owner_digest = '$q$ || bp_lease_digest(bp_test.nonce('n1')) || $q$' AND tenant_id = '$q$ || bp_test.u('tA') || $q$'
                                          AND workspace_id = '$q$ || bp_test.u('wsA1') || $q$')::text
                                     FROM worker_execution_contexts$q$), 'true', 'AC-65 the context row is this transaction, JA_DUE, n1, tA, wsA1');
COMMIT;

-- a claim that returns zero rows binds nothing
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_NOT_DUE'), bp_test.nonce('n2'), 60)), 0::bigint, 'AC-65 JA_NOT_DUE: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-65 zero rows: bp_bound_tenant() is null');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-65 zero rows: the worker sees no publish_jobs at all');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'), '0', 'AC-65 zero rows: no context row for this transaction');
COMMIT;

-- the other claim functions bind the same way (claim_reconcile_job: publish_job kind)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-65 claim_reconcile_job returns one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-65 claim_reconcile_job binds tA');
SELECT bp_test.assert_eq(bp_test.su($q$SELECT kind || ':' || publish_job_id || ':' || owner_digest FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()$q$),
                         'publish_job:' || bp_test.u('JA_RECONCILING') || ':' || bp_lease_digest(bp_test.nonce('n3')), 'AC-65 claim_reconcile_job context row');
COMMIT;

-- and a job of tenant B binds tenant B, nothing of tenant A
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n4'), 60)), 1::bigint, 'AC-65 tB job: one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tB'), 'AC-65 tB job: bound to tB');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint, 'AC-65 tB job: no tA row visible');
COMMIT;

-- outside any claim, in a fresh transaction, nothing is bound (the committed rows above never match again)
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-65 a later transaction starts unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-65 a later transaction sees no rows');

\c - postgres
SELECT bp_test.pass('AC-65');
