-- covers: AC-70
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-70 Nobody can forge a context (SPEC §2.12.2, §3.8). worker_execution_contexts is owned by brandpilot_lookup, has
-- forced RLS with no policy, and no privilege for anyone else: every statement against it is 42501 for app, worker and
-- operator (and for the dual and outsider logins, too).
\c - postgres
CREATE FUNCTION bp_test.t_ac70_forge(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.expect_error('SELECT count(*) FROM worker_execution_contexts', '42501', p_label || ' SELECT');
  PERFORM bp_test.expect_error(format($q$INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, publish_job_id, tenant_id, owner_digest)
                                         VALUES (pg_current_xact_id(), pg_backend_pid(), 'publish_job', %L, %L, %L)$q$,
                                      bp_test.u('JB_DUE'), bp_test.u('tB'), bp_lease_digest(bp_test.nonce('forged'))), '42501', p_label || ' INSERT (this xact, tB)');
  PERFORM bp_test.expect_error(format('UPDATE worker_execution_contexts SET tenant_id = %L', bp_test.u('tB')), '42501', p_label || ' UPDATE tenant_id');
  PERFORM bp_test.expect_error('DELETE FROM worker_execution_contexts', '42501', p_label || ' DELETE');
  PERFORM bp_test.expect_error('TRUNCATE worker_execution_contexts', '42501', p_label || ' TRUNCATE');
END $f$;

\c - bp_test_app
SELECT bp_test.t_ac70_forge('AC-70 app');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-70 bp_bound_tenant() as app is null');
SELECT bp_test.assert_eq(app_tenant_id(), NULL::uuid, 'AC-70 app_tenant_id() as app with no GUC is null');
SELECT bp_test.u('tA') AS ta \gset
BEGIN;
SELECT set_config('app.tenant_id', :'ta', true);
SELECT bp_test.assert_eq(app_tenant_id(), bp_test.u('tA'), 'AC-70 app_tenant_id() follows app.tenant_id for the app');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-70 the app, under tA, sees exactly one tenant');
SELECT bp_test.assert_eq((SELECT min(tenant_id::text) FROM publish_jobs), :'ta', 'AC-70 and it is tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants), 1::bigint, 'AC-70 the app sees its one tenant row');
COMMIT;
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), false, 'AC-70 bp_is_worker_session() is false for the app login');

\c - bp_test_operator
SELECT bp_test.t_ac70_forge('AC-70 operator');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-70 bp_bound_tenant() as operator is null');
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), false, 'AC-70 bp_is_worker_session() is false for the operator login');

\c - bp_test_outsider
SELECT bp_test.t_ac70_forge('AC-70 outsider');
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), false, 'AC-70 bp_is_worker_session() is false for an outsider');

\c - brandpilot_migrator
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), false, 'AC-70 bp_is_worker_session() is false for the migrator login');

\c - postgres
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), false, 'AC-70 bp_is_worker_session() is false for a superuser');

-- the worker: first with no context, then bound (the forgery must not move or add anything)
\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), true, 'AC-70 bp_is_worker_session() is true for the worker login');
SELECT bp_test.t_ac70_forge('AC-70 worker unbound');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-70 worker claims JA_DUE');
SELECT bp_test.t_ac70_forge('AC-70 worker bound');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-70 still bound to tA after the forgery attempts');
SELECT bp_test.assert_eq(bp_test.my_ctx(), 'publish_job:' || bp_test.u('JA_DUE') || ':' || bp_lease_digest(bp_test.nonce('n1')) || ':' || bp_test.u('tA'), 'AC-70 the one context row is untouched');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts'), '1', 'AC-70 and no other row appeared');
COMMIT;

\c - bp_test_dual
SELECT bp_test.assert_eq((SELECT bp_is_worker_session()), true, 'AC-70 bp_is_worker_session() is true for the dual login');
SELECT bp_test.t_ac70_forge('AC-70 dual');

\c - postgres
SELECT bp_test.pass('AC-70');
