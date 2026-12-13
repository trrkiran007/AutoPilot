-- covers: AC-18
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-18 Every definer function is pinned and private (SPEC §2.10, §3.2).
\c - postgres
DO $$
DECLARE
  r         record;
  v_names   text[] := ARRAY[
    -- the seven baseline functions
    'resolve_user_by_email_hash', 'resolve_session', 'memberships_for_user', 'resolve_connected_account',
    'resolve_invitation', 'resolve_external_link', 'lease_due_publish_jobs',
    -- SPEC §2.4
    'claim_publish_job', 'claim_reconcile_job', 'claim_job', 'sweep_expired_job_leases', 'due_reconcile_job_ids',
    -- SPEC §2.8 and §2.8.7
    'resolve_unknown_publish_job', 'cancel_unknown_publish_job', 'record_reconcile_event', 'record_late_published',
    'operator_release_quarantined_job', 'operator_cancel_publish_job', 'operator_locate_publish_job',
    -- SPEC §2.7 (the one definer trigger function)
    'publish_jobs_tenant_mismatch_watch'];
  v_seen    text[] := '{}';
  v_missing text;
BEGIN
  FOR r IN SELECT p.proname, p.proconfig, p.proowner, pg_get_userbyid(p.proowner) AS owner, p.proacl
             FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
  LOOP
    v_seen := v_seen || r.proname::text;
    PERFORM bp_test.assert_eq(r.proconfig, ARRAY['search_path=pg_catalog, public, pg_temp'], 'AC-18 proconfig of ' || r.proname);
    PERFORM bp_test.assert_true(r.owner IN ('brandpilot_lookup', 'brandpilot_guard'), 'AC-18 owner of ' || r.proname || ' is ' || r.owner);
    PERFORM bp_test.assert_true(NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(r.proacl, acldefault('f', r.proowner))) a
                                             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'),
                                'AC-18 PUBLIC can execute ' || r.proname);
  END LOOP;
  SELECT string_agg(n, ', ') INTO v_missing FROM unnest(v_names) n WHERE NOT (n = ANY (v_seen));
  PERFORM bp_test.assert_true(v_missing IS NULL, 'AC-18 definer functions missing from the database: ' || coalesce(v_missing, ''));
END $$;

-- the self-check passes on the migrated schema ...
\c - postgres
SELECT bp_test.helpers_to_workers(false);   -- self-check item 13 (round 9: no definer helper for the worker logins)
\c - brandpilot_migrator
SELECT security_self_check();
-- ... and catches an unpinned definer function, naming it
BEGIN;
CREATE FUNCTION public.bad_fn() RETURNS integer LANGUAGE sql SECURITY DEFINER AS 'SELECT 1';
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%bad_fn%',
                           'AC-18 security_self_check raises BP901 naming bad_fn');
ROLLBACK;
SELECT security_self_check();

-- nobody but the migrator may run the check
\c - bp_test_app
SELECT bp_test.expect_error('SELECT security_self_check()', '42501', 'AC-18 app cannot run security_self_check');
\c - bp_test_worker
SELECT bp_test.expect_error('SELECT security_self_check()', '42501', 'AC-18 worker cannot run security_self_check');
\c - postgres
SELECT bp_test.pass('AC-18');
