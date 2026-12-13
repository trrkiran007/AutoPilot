-- covers: AC-90
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-90 A rollback record needs a completed down (SPEC §2.14.2, F4). On an upped database the migrator cannot leave a record behind.
\c - postgres
SELECT count(*) AS n0 FROM bp_audit.schema_rollback_events \gset
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'bp_audit.schema_rollback_events'::regclass AND tgname = 'schema_rollback_events_only_with_down'
                                   AND tgenabled = 'O' AND tgdeferrable AND tginitdeferred), 'AC-90 the deferred trigger schema_rollback_events_only_with_down exists, enabled, DEFERRABLE INITIALLY DEFERRED');
SELECT bp_test.assert_true((SELECT NOT p.prosecdef AND pg_get_userbyid(p.proowner) = 'brandpilot_audit_owner' FROM pg_proc p WHERE p.oid = 'bp_audit.require_completed_down()'::regprocedure), 'AC-90 require_completed_down is an invoker owned by the audit owner');

\c - brandpilot_migrator
-- (a) call, then COMMIT: refused at commit
BEGIN;
SELECT bp_audit.record_schema_rollback('refuse', '{"tenants": 0, "publish_attempts": 0, "quarantined_jobs": 0, "tenant_mismatch_escalations": 0}'::jsonb) AS rid \gset
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :n0::bigint + 1, 'AC-90a the row is visible inside the transaction');
\set ON_ERROR_STOP 0
COMMIT;
\set ON_ERROR_STOP 1
SELECT :'LAST_ERROR_SQLSTATE' AS st, :'LAST_ERROR_MESSAGE' AS msg \gset
SELECT bp_test.assert_eq(:'st'::text, 'BP900'::text, 'AC-90a COMMIT raises BP900');
SELECT bp_test.assert_true(:'msg' LIKE 'down_refused: a rollback record needs a completed 0002 down%', 'AC-90a message: ' || :'msg');
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :n0::bigint, 'AC-90a no row exists afterwards');
-- (b) call, then ROLLBACK
BEGIN;
SELECT bp_audit.record_schema_rollback('map', '{"tenants": 1, "publish_attempts": 2, "quarantined_jobs": 3, "tenant_mismatch_escalations": 4}'::jsonb);
ROLLBACK;
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :n0::bigint, 'AC-90b ROLLBACK leaves no row');
-- (c) argument checks are unchanged
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('bogus', '{"tenants": 0, "publish_attempts": 0, "quarantined_jobs": 0, "tenant_mismatch_escalations": 0}'::jsonb)$q$, '22023', 'AC-90c invalid mode');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('refuse', '{"tenants": 0}'::jsonb)$q$, '22023', 'AC-90c invalid counts');
-- (d) several records in one transaction are all refused at commit; a SET CONSTRAINTS IMMEDIATE does not make the record stick
BEGIN;
SET CONSTRAINTS ALL IMMEDIATE;
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('refuse', '{"tenants": 0, "publish_attempts": 0, "quarantined_jobs": 0, "tenant_mismatch_escalations": 0}'::jsonb)$q$, 'BP900', 'AC-90d immediate: refused at the statement');
ROLLBACK;
-- (e) partial reversal is not a completed down: only security_self_check() dropped, call_deadline_at still present
BEGIN;
DROP FUNCTION security_self_check();
SELECT bp_audit.record_schema_rollback('refuse', '{"tenants": 0, "publish_attempts": 0, "quarantined_jobs": 0, "tenant_mismatch_escalations": 0}'::jsonb);
\set ON_ERROR_STOP 0
COMMIT;
\set ON_ERROR_STOP 1
SELECT :'LAST_ERROR_SQLSTATE' AS st2 \gset
SELECT bp_test.assert_eq(:'st2'::text, 'BP900'::text, 'AC-90e dropping only security_self_check() does not make it a completed down');
\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :n0::bigint, 'AC-90 no row after any attempt');
SELECT bp_test.assert_true(to_regprocedure('security_self_check()') IS NOT NULL, 'AC-90e the refused commit left the self-check function in place');
SELECT bp_test.pass('AC-90');
