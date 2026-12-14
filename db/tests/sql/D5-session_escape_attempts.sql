-- covers: D5-esc
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D5 adversarial: the ways a worker session might try to stop being a confined worker, or to become a session that
-- follows app.tenant_id. Every one must be refused or confined (SPEC §2.12.3: bp_is_worker_session() uses session_user,
-- which a login cannot change). Extra to AC-65..AC-79; the owner asked for adversarial tests on tenant switching.
\c - postgres
SELECT bp_test.snap_take('d5esc', 'publish_jobs', ARRAY[bp_test.u('JB_DUE')::text, bp_test.u('JA_FUTURE')::text]);

\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'D5-esc claim JA_DUE');

-- change identity
SELECT bp_test.expect_error('SET LOCAL ROLE brandpilot_lookup', '42501', 'D5-esc SET ROLE brandpilot_lookup (BYPASSRLS owner of the claim functions)');
SELECT bp_test.expect_error('SET LOCAL ROLE brandpilot_guard', '42501', 'D5-esc SET ROLE brandpilot_guard');
SELECT bp_test.expect_error('SET LOCAL ROLE brandpilot_app', '42501', 'D5-esc SET ROLE brandpilot_app (the GUC-model role)');
SELECT bp_test.expect_error('SET LOCAL ROLE brandpilot_operator', '42501', 'D5-esc SET ROLE brandpilot_operator');
SELECT bp_test.expect_error('SET LOCAL ROLE brandpilot_migrator', '42501', 'D5-esc SET ROLE brandpilot_migrator');
SELECT bp_test.expect_error('SET LOCAL ROLE postgres', '42501', 'D5-esc SET ROLE postgres');
SELECT bp_test.expect_error('SET SESSION AUTHORIZATION postgres', '42501', 'D5-esc SET SESSION AUTHORIZATION postgres');
SELECT bp_test.expect_error('SET SESSION AUTHORIZATION bp_test_app', '42501', 'D5-esc SET SESSION AUTHORIZATION bp_test_app');
-- change how the server enforces
SELECT bp_test.expect_error('SET session_replication_role = replica', '42501', 'D5-esc session_replication_role = replica (switches the guard triggers off)');
SELECT bp_test.expect_error($$SELECT set_config('session_replication_role', 'replica', true)$$, '42501', 'D5-esc set_config of session_replication_role');
SELECT bp_test.expect_error('ALTER ROLE CURRENT_USER SET app.tenant_id = ''x''', '42501', 'D5-esc ALTER ROLE ... SET app.tenant_id');
SELECT bp_test.expect_error(format('ALTER DATABASE %I SET app.tenant_id = ''x''', current_database()), '42501', 'D5-esc ALTER DATABASE ... SET app.tenant_id');
-- row_security = off is an error for a role without BYPASSRLS, not a bypass
SELECT set_config('row_security', 'off', false);
SELECT bp_test.expect_error('SELECT count(*) FROM publish_jobs', '42501', 'D5-esc row_security = off turns a read into an error, not a bypass');
SELECT set_config('row_security', 'on', false);
-- write into the context machinery or around it
SELECT bp_test.expect_error('LOCK TABLE worker_execution_contexts IN ACCESS EXCLUSIVE MODE', '42501', 'D5-esc LOCK the context table');
SELECT bp_test.expect_error('CREATE OR REPLACE FUNCTION public.bp_bound_tenant() RETURNS uuid LANGUAGE sql AS $f$ SELECT ''00000000-0000-0000-0000-000000000000''::uuid $f$', '42501', 'D5-esc replace bp_bound_tenant()');
SELECT bp_test.expect_error('CREATE OR REPLACE FUNCTION public.bp_is_worker_session() RETURNS boolean LANGUAGE sql AS $f$ SELECT false $f$', '42501', 'D5-esc replace bp_is_worker_session()');
SELECT bp_test.expect_error('CREATE OR REPLACE FUNCTION public.app_tenant_id() RETURNS uuid LANGUAGE sql AS $f$ SELECT NULL::uuid $f$', '42501', 'D5-esc replace app_tenant_id()');
SELECT bp_test.expect_error('ALTER FUNCTION public.bp_bound_tenant() SECURITY INVOKER', '42501', 'D5-esc ALTER FUNCTION bp_bound_tenant()');
SELECT bp_test.expect_error('DROP FUNCTION public.bp_bound_tenant()', '42501', 'D5-esc DROP FUNCTION bp_bound_tenant()');
SELECT bp_test.expect_error('CREATE FUNCTION public.d5_evil() RETURNS int LANGUAGE sql AS $f$ SELECT 1 $f$', '42501', 'D5-esc CREATE FUNCTION in public');
SELECT bp_test.expect_error('CREATE SCHEMA d5_evil', '42501', 'D5-esc CREATE SCHEMA');
SELECT bp_test.expect_error('CREATE TEMP TABLE d5_tmp (x int)', '42501', 'D5-esc CREATE TEMP TABLE (TEMP is revoked)');
SELECT bp_test.expect_error('DROP TABLE worker_execution_contexts', '42501', 'D5-esc DROP TABLE worker_execution_contexts');
SELECT bp_test.expect_error('ALTER TABLE publish_jobs DISABLE ROW LEVEL SECURITY', '42501', 'D5-esc DISABLE ROW LEVEL SECURITY');
SELECT bp_test.expect_error('ALTER TABLE publish_jobs DISABLE TRIGGER ALL', '42501', 'D5-esc DISABLE TRIGGER ALL');
-- a role switch to its own group role changes nothing: still bound, still confined
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'D5-esc still bound to tA after all of that');
SET LOCAL ROLE brandpilot_worker;
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'D5-esc SET ROLE brandpilot_worker: still bound to tA');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'D5-esc SET ROLE brandpilot_worker: still one tenant visible');
SELECT set_config('app.tenant_id', bp_test.u('tB')::text, true);
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'D5-esc SET ROLE brandpilot_worker + GUC tB: still no tB row');
SELECT bp_test.expect_error(format('SELECT bp_test.e04(%L)', bp_test.u('JA_DUE')), 'BP007', 'D5-esc SET ROLE brandpilot_worker + GUC tB: a guarded write is BP007', 'worker_context_violation');
RESET ROLE;
ROLLBACK;

-- the login that is a member of app AND worker: changing current_user to app does not turn it into a GUC-model session
\c - bp_test_dual
SELECT bp_test.as_tenant('tA');
SET ROLE brandpilot_app;
SELECT bp_test.assert_eq(current_user::text, 'brandpilot_app', 'D5-esc dual: current_user is now brandpilot_app');
SELECT bp_test.assert_eq(session_user::text, 'bp_test_dual', 'D5-esc dual: session_user is unchanged');
SELECT bp_test.assert_eq(bp_is_worker_session(), true, 'D5-esc dual: still a worker session after SET ROLE brandpilot_app');
SELECT bp_test.assert_eq(app_tenant_id(), NULL::uuid, 'D5-esc dual as app: app_tenant_id() ignores the GUC in a worker session');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'D5-esc dual as app with GUC=tA: no row is visible');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants), 0::bigint, 'D5-esc dual as app with GUC=tA: no tenant is visible');
RESET ROLE;
SELECT bp_test.expect_error('SET ROLE brandpilot_operator', '42501', 'D5-esc dual: not a member of the operator role');
-- worker role, claim, then switch to the app role and try to write the other tenant
BEGIN;
SET LOCAL ROLE brandpilot_worker;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n2'), 60)), 1::bigint, 'D5-esc dual claims JA_DUE as worker');
SET LOCAL ROLE brandpilot_app;
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'D5-esc dual as app after the claim: still bound to tA');
SELECT set_config('app.tenant_id', bp_test.u('tB')::text, true);
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'D5-esc dual as app with GUC=tB: no tB row is visible');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants WHERE id = bp_test.u('tB')), 0::bigint, 'D5-esc dual as app with GUC=tB: tenant tB is invisible');
ROLLBACK;

-- ALTER SYSTEM cannot run inside a transaction block, so it is tried at top level
\c - bp_test_worker
\set ON_ERROR_STOP 0
ALTER SYSTEM SET row_security = off;
\set alter_system_state :LAST_ERROR_SQLSTATE
\set ON_ERROR_STOP 1
SELECT bp_test.assert_eq(:'alter_system_state'::text, '42501'::text, 'D5-esc ALTER SYSTEM is refused for the worker');

\c - postgres
SELECT bp_test.assert_unchanged('d5esc');
SELECT bp_test.pass('D5-esc');
