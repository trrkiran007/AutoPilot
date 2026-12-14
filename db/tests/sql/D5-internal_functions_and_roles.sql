-- covers: D5-fn
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D5 adversarial: forging the binding through the functions around it (SPEC §2.12.3, §2.12.4). Only brandpilot_worker may
-- execute the claim, bind and context functions; bp_bound_tenant() answers only for the caller's own transaction;
-- bp_worker_context() is for worker and guard. Nothing here can be asked to bind a tenant, only a job.
\c - postgres
SELECT bp_test.snap_take('d5fn', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text, bp_test.u('JB_DUE')::text, bp_test.u('JA_SENDING_LIVE')::text]);
SELECT bp_test.snap_take('d5fn', 'jobs', ARRAY[bp_test.jid('GA_QUEUED')::text, bp_test.jid('GA_RUNNING_LEASED')::text]);

CREATE FUNCTION bp_test.t_d5fn_denied(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JA_DUE'), bp_test.nonce('d5')), '42501', p_label || ' claim_publish_job');
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_reconcile_job(%L, %L, 60)', bp_test.u('JA_RECONCILING'), bp_test.nonce('d5')), '42501', p_label || ' claim_reconcile_job');
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_job(%L, %L, 60)', bp_test.jid('GA_QUEUED'), bp_test.nonce('d5')), '42501', p_label || ' claim_job');
  PERFORM bp_test.expect_error(format('SELECT * FROM bind_publish_job(%L, %L)', bp_test.u('JA_SENDING_LIVE'), 'synthetic-owner-ja_sending_live'), '42501', p_label || ' bind_publish_job');
  PERFORM bp_test.expect_error(format('SELECT * FROM bind_job(%L, %L)', bp_test.jid('GA_RUNNING_LEASED'), 'synthetic-owner-ga_running_leased'), '42501', p_label || ' bind_job');
  PERFORM bp_test.expect_error('SELECT * FROM bp_worker_context()', '42501', p_label || ' bp_worker_context');
  PERFORM bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(5, %L, 60)', bp_test.nonce('d5')), '42501', p_label || ' lease_due_publish_jobs');
  PERFORM bp_test.expect_error('SELECT * FROM sweep_expired_job_leases(5)', '42501', p_label || ' sweep_expired_job_leases');
  PERFORM bp_test.expect_error('SELECT * FROM due_reconcile_job_ids(5)', '42501', p_label || ' due_reconcile_job_ids');
END $f$;

-- app, operator, outsider: no execute on any of them, so nothing to bind with
\c - bp_test_app
SELECT bp_test.t_d5fn_denied('D5-fn app:');
SELECT bp_test.expect_error('SELECT bp_claim_begin(false, 100)', '42501', 'D5-fn app: bp_claim_begin');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'D5-fn app: bp_bound_tenant() is null');
\c - bp_test_operator
SELECT bp_test.t_d5fn_denied('D5-fn operator:');
SELECT bp_test.expect_error('SELECT bp_claim_begin(true, 100)', '42501', 'D5-fn operator: bp_claim_begin');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'D5-fn operator: bp_bound_tenant() is null');
\c - bp_test_outsider
SELECT bp_test.t_d5fn_denied('D5-fn outsider:');
SELECT bp_test.expect_error('SELECT bp_bound_tenant()', '42501', 'D5-fn outsider: bp_bound_tenant() is not executable (spec phase 2: not PUBLIC)');

-- the privilege matrix, by catalog, for every function of §2.12.4 and §2.12.3
\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM (VALUES
    ('claim_publish_job(uuid, text, integer)'), ('claim_reconcile_job(uuid, text, integer)'), ('claim_job(text, text, integer)'),
    ('bind_publish_job(uuid, text)'), ('bind_job(text, text)')) f(sig)
   CROSS JOIN (VALUES ('PUBLIC'), ('brandpilot_app'), ('brandpilot_operator'), ('brandpilot_guard')) r(role)
  WHERE has_function_privilege(CASE r.role WHEN 'PUBLIC' THEN 'public' ELSE r.role END, f.sig::regprocedure, 'EXECUTE')), 0::bigint,
  'D5-fn no role but the worker (and the owner) executes a claim or bind function');
SELECT bp_test.assert_eq((SELECT count(*) FROM (VALUES ('claim_publish_job(uuid, text, integer)'), ('claim_reconcile_job(uuid, text, integer)'),
    ('claim_job(text, text, integer)'), ('bind_publish_job(uuid, text)'), ('bind_job(text, text)')) f(sig)
  WHERE NOT has_function_privilege('brandpilot_worker', f.sig::regprocedure, 'EXECUTE')), 0::bigint, 'D5-fn the worker executes all five');
SELECT bp_test.assert_eq((SELECT array_agg(pg_get_userbyid(p.proowner)::text ORDER BY p.proname) FROM pg_proc p
                           WHERE p.proname IN ('claim_publish_job', 'claim_reconcile_job', 'claim_job', 'bind_publish_job', 'bind_job', 'bp_bound_tenant', 'bp_worker_context')),
                         ARRAY['brandpilot_lookup', 'brandpilot_lookup', 'brandpilot_lookup', 'brandpilot_lookup', 'brandpilot_lookup', 'brandpilot_lookup', 'brandpilot_lookup'],
                         'D5-fn the claim, bind and context functions are owned by brandpilot_lookup');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_proc p WHERE p.proname IN ('claim_publish_job', 'claim_reconcile_job', 'claim_job', 'bind_publish_job', 'bind_job', 'bp_bound_tenant', 'bp_worker_context')
                            AND (NOT p.prosecdef OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))), 0::bigint,
                         'D5-fn every one is SECURITY DEFINER with a pinned search_path');
SELECT bp_test.assert_true(has_function_privilege('brandpilot_worker', 'bp_worker_context()', 'EXECUTE') AND has_function_privilege('brandpilot_guard', 'bp_worker_context()', 'EXECUTE')
                           AND NOT has_function_privilege('brandpilot_app', 'bp_worker_context()', 'EXECUTE') AND NOT has_function_privilege('brandpilot_operator', 'bp_worker_context()', 'EXECUTE')
                           AND NOT has_function_privilege('public', 'bp_worker_context()', 'EXECUTE'), 'D5-fn bp_worker_context() is for worker and guard only');
SELECT bp_test.assert_true(NOT has_function_privilege('public', 'bp_bound_tenant()', 'EXECUTE')
                           AND has_function_privilege('brandpilot_app', 'bp_bound_tenant()', 'EXECUTE') AND has_function_privilege('brandpilot_worker', 'bp_bound_tenant()', 'EXECUTE')
                           AND has_function_privilege('brandpilot_guard', 'bp_bound_tenant()', 'EXECUTE') AND has_function_privilege('brandpilot_operator', 'bp_bound_tenant()', 'EXECUTE')
                           AND has_function_privilege('brandpilot_migrator', 'bp_bound_tenant()', 'EXECUTE'),
                           'D5-fn bp_bound_tenant() is for app, worker, guard, operator and migrator, not PUBLIC');
SELECT bp_test.assert_true(has_function_privilege('public', 'bp_is_worker_session()', 'EXECUTE') AND has_function_privilege('public', 'bp_assert_worker_context(uuid, text)', 'EXECUTE'),
                           'D5-fn bp_is_worker_session() and bp_assert_worker_context() are executable by PUBLIC');
SELECT bp_test.assert_true(NOT has_function_privilege('public', 'bp_claim_begin(boolean, integer)', 'EXECUTE') AND NOT has_function_privilege('brandpilot_worker', 'bp_claim_begin(boolean, integer)', 'EXECUTE')
                           AND NOT has_function_privilege('brandpilot_app', 'bp_claim_begin(boolean, integer)', 'EXECUTE'),
                           'D5-fn bp_claim_begin() is not callable by PUBLIC, worker or app (lookup-owned functions only)');

-- bp_worker_context(): the caller's own transaction, in full, or zero rows
\c - bp_test_worker
SELECT bp_test.expect_error('SELECT bp_claim_begin(true, 100)', '42501', 'D5-fn worker cannot call bp_claim_begin directly');
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_worker_context()), 0::bigint, 'D5-fn unbound: bp_worker_context() returns zero rows');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'D5-fn claim');
SELECT bp_test.assert_eq((SELECT kind || ':' || publish_job_id || ':' || tenant_id || ':' || workspace_id || ':' || owner_digest FROM bp_worker_context()),
                         'publish_job:' || bp_test.u('JA_DUE') || ':' || bp_test.u('tA') || ':' || bp_test.u('wsA1') || ':' || bp_lease_digest(bp_test.nonce('n1')), 'D5-fn bp_worker_context() describes this transaction');
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_worker_context()), 1::bigint, 'D5-fn exactly one row');
ROLLBACK;
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_worker_context()), 0::bigint, 'D5-fn after ROLLBACK: zero rows again');

\c - postgres
SELECT bp_test.assert_unchanged('d5fn');
SELECT bp_test.pass('D5-fn');
