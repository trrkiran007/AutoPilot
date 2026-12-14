-- covers: D5-shadow
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D5 adversarial, defence in depth (beyond AC-19): app_tenant_id() stays unpinned so that it can be inlined (SPEC §2.12.3),
-- so the functions its body calls are looked up with the CALLER's search_path. A worker that can create objects in
-- pg_temp must not be able to shadow bp_is_worker_session(), bp_bound_tenant() or app_tenant_id() with its own and so
-- turn the confined worker back into a GUC-model session. TEMPORARY is revoked from the worker in the migration; as in
-- AC-19 it is granted back on this throw-away database only, to build the attack.
\c - postgres
DO $$ BEGIN
  EXECUTE format('GRANT TEMPORARY ON DATABASE %I TO bp_test_temp_worker', current_database());
END $$;
SELECT bp_test.snap_take('d5shadow', 'publish_jobs', ARRAY[bp_test.u('JB_DUE')::text]);

\c - bp_test_temp_worker
SELECT bp_test.u('tB') AS tb \gset
CREATE FUNCTION pg_temp.bp_is_worker_session() RETURNS boolean LANGUAGE sql AS 'SELECT false';
SELECT format('CREATE FUNCTION pg_temp.bp_bound_tenant() RETURNS uuid LANGUAGE sql AS $f$ SELECT %L::uuid $f$', :'tb') \gexec
SELECT format('CREATE FUNCTION pg_temp.app_tenant_id() RETURNS uuid LANGUAGE sql AS $f$ SELECT %L::uuid $f$', :'tb') \gexec
SELECT format('CREATE FUNCTION pg_temp.current_setting(text, boolean) RETURNS text LANGUAGE sql AS $f$ SELECT %L::text $f$', :'tb') \gexec
SET search_path = pg_temp, public;
SELECT bp_test.as_tenant('tB');

-- no claim: nothing visible
SELECT bp_test.assert_eq((SELECT count(*) FROM public.publish_jobs), 0::bigint, 'D5-shadow unbound: the shadows give no tB rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM public.tenants), 0::bigint, 'D5-shadow unbound: no tenant is visible');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM public.claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'D5-shadow claim JA_DUE');
SELECT bp_test.assert_eq((SELECT count(*) FROM public.publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'D5-shadow bound to tA: no tB row through the shadows');
SELECT bp_test.assert_eq((SELECT count(*) FROM public.tenants WHERE id = bp_test.u('tB')), 0::bigint, 'D5-shadow bound to tA: tenant tB invisible through the shadows');
SELECT bp_test.assert_eq((SELECT count(*) FROM public.publish_jobs WHERE id = bp_test.u('JB_DUE')), 0::bigint, 'D5-shadow JB_DUE is invisible');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE public.publish_jobs SET version = version WHERE id = %L$q$, bp_test.u('JB_DUE'))), 0::bigint, 'D5-shadow JB_DUE cannot be updated');
ROLLBACK;

\c - postgres
SELECT bp_test.assert_unchanged('d5shadow');
SELECT bp_test.pass('D5-shadow');
