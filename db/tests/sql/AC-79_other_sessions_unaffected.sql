-- covers: AC-79
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-79 Other sessions are unaffected (SPEC §2.12.3, §3.8). App, operator and migrator keep the GUC model; the operator
-- path of AC-31 still works; security_self_check() passes, including items 11 and 12, and fails when either is broken.
SELECT bp_test.u('tA') AS ta, bp_test.u('tB') AS tb \gset

\c - bp_test_app
SELECT set_config('app.tenant_id', :'ta', false);
SELECT bp_test.assert_eq(app_tenant_id(), bp_test.u('tA'), 'AC-79 app: app_tenant_id() follows app.tenant_id');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-79 app: sees tenant tA only');
SELECT set_config('app.tenant_id', :'tb', false);
SELECT bp_test.assert_eq(app_tenant_id(), bp_test.u('tB'), 'AC-79 app: app_tenant_id() follows a change of app.tenant_id');
SELECT bp_test.assert_eq((SELECT min(tenant_id::text) FROM publish_jobs), :'tb', 'AC-79 app: now sees tenant tB');

\c - bp_test_operator
SELECT set_config('app.tenant_id', :'ta', false);
SELECT bp_test.assert_eq(app_tenant_id(), bp_test.u('tA'), 'AC-79 operator: app_tenant_id() follows app.tenant_id');

\c - brandpilot_migrator
SELECT set_config('app.tenant_id', :'ta', false);
SELECT bp_test.assert_eq(app_tenant_id(), bp_test.u('tA'), 'AC-79 migrator: app_tenant_id() follows app.tenant_id');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-79 migrator: the table owner is still bound by RLS to tA');

-- the operator path: locate, release (quarantined -> queued), cancel (unknown_needs_review -> cancelled)
\c - bp_test_operator
SELECT bp_test.assert_eq((SELECT state FROM operator_locate_publish_job(bp_test.u('JA_QUARANTINED'))), 'quarantined', 'AC-79 operator_locate_publish_job');
BEGIN;
SET LOCAL app.tenant_id = :'ta';
SELECT bp_test.assert_eq((SELECT state FROM operator_release_quarantined_job(bp_test.u('JA_QUARANTINED'), 'oncall-7', 'investigated')), 'queued', 'AC-79 operator release works');
COMMIT;
SELECT bp_test.assert_eq((SELECT state FROM operator_locate_publish_job(bp_test.u('JA_UNKNOWN'))), 'unknown_needs_review', 'AC-79 locate an unknown_needs_review job');
BEGIN;
SET LOCAL app.tenant_id = :'ta';
SELECT bp_test.assert_eq((SELECT state FROM operator_cancel_publish_job(bp_test.u('JA_UNKNOWN'), 'oncall-7', 'closing it')), 'cancelled', 'AC-79 operator cancel works');
COMMIT;

-- the self-check passes, and items 11 and 12 are real checks
\c - postgres
SELECT bp_test.helpers_to_workers(false);   -- self-check item 13 (round 9: no definer helper for the worker logins)
SELECT security_self_check();   -- raises BP901 if anything is wrong, so reaching the next line is the assertion
-- item 11, by catalog
SELECT bp_test.assert_eq((SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'worker_execution_contexts'::regclass), 'brandpilot_lookup', 'AC-79 item 11: owner is brandpilot_lookup');
SELECT bp_test.assert_true((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid = 'worker_execution_contexts'::regclass), 'AC-79 item 11: RLS enabled and forced');
SELECT bp_test.assert_eq((SELECT string_agg(polname || ':' || pg_get_expr(polqual, polrelid) || ':' || coalesce(pg_get_expr(polwithcheck, polrelid), '-'), ',') FROM pg_policy WHERE polrelid = 'worker_execution_contexts'::regclass),
                         'worker_execution_contexts_deny:false:false', 'AC-79 item 11: exactly one policy, deny-all (USING false WITH CHECK false)');
SELECT bp_test.assert_eq((SELECT relpersistence FROM pg_class WHERE oid = 'worker_execution_contexts'::regclass), 'u', 'AC-79 item 11: the table is UNLOGGED');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
                           WHERE c.oid = 'worker_execution_contexts'::regclass AND a.grantee <> c.relowner), 0::bigint,
                         'AC-79 item 11: no privilege is granted to any role other than the owner, or to PUBLIC');

-- item 11 broken in five ways: the self-check must refuse each
BEGIN;
GRANT SELECT ON worker_execution_contexts TO brandpilot_app;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 11: a privilege for app');
ROLLBACK;
BEGIN;
GRANT INSERT ON worker_execution_contexts TO PUBLIC;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 11: a privilege for PUBLIC');
ROLLBACK;
BEGIN;
ALTER TABLE worker_execution_contexts NO FORCE ROW LEVEL SECURITY;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 11: RLS not forced');
ROLLBACK;
BEGIN;
DROP POLICY worker_execution_contexts_deny ON worker_execution_contexts;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 11: the deny-all policy is gone');
ROLLBACK;
BEGIN;
ALTER TABLE worker_execution_contexts OWNER TO brandpilot_guard;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 11: wrong owner');
ROLLBACK;
-- item 12 broken in four ways
BEGIN;
ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER schema_rollback_events_immutable;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: the immutable trigger is disabled');
ROLLBACK;
BEGIN;
ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER schema_rollback_events_no_truncate;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: the no-truncate trigger is disabled');
ROLLBACK;
BEGIN;
GRANT SELECT ON bp_audit.schema_rollback_events TO brandpilot_app;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: a table privilege for app');
ROLLBACK;
BEGIN;
GRANT USAGE ON SCHEMA bp_audit TO brandpilot_worker;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: a schema privilege for worker');
ROLLBACK;
BEGIN;
GRANT EXECUTE ON FUNCTION bp_audit.record_schema_rollback(text, jsonb) TO PUBLIC;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: EXECUTE on the writer for PUBLIC');
ROLLBACK;
BEGIN;
ALTER TABLE bp_audit.schema_rollback_events OWNER TO brandpilot_migrator;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'AC-79 item 12: the table is not owned by the audit owner');
ROLLBACK;
SELECT security_self_check();
SELECT bp_test.pass('AC-79');
