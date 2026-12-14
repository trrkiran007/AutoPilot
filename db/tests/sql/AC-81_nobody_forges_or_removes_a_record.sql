-- covers: AC-81
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-81 App and worker cannot forge or remove a record (SPEC §2.13.2, §3.8). With one record present.
-- Round 8 (§2.14.2): the writer's record is refused at COMMIT outside a completed down, so the fixture record is placed by the superuser
-- (replica role: the deferred trigger does not fire), as a record from an earlier down would exist.
\c - postgres
SET session_replication_role = replica;
INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged,
                                             tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
  VALUES (now(), now(), pg_current_xact_id(), '0002_schema_b15', 'qa_fixture', 'brandpilot_migrator', 'brandpilot_migrator', 1, 'refuse', false, 0, 0, 0, 0, '[]'::jsonb)
  RETURNING id AS rec1 \gset
RESET session_replication_role;
\c - postgres
SELECT to_jsonb(t)::text AS before_json FROM bp_audit.schema_rollback_events t \gset
SELECT count(*) AS before_n FROM bp_audit.schema_rollback_events \gset

CREATE FUNCTION bp_test.t_ac81(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.expect_error('SELECT count(*) FROM bp_audit.schema_rollback_events', '42501', p_label || ' SELECT');
  PERFORM bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged,
                                    tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                                  VALUES (now(), now(), pg_current_xact_id(), '0002_schema_b15', 'x', 'x', 'x', 1, 'map', true, 0, 0, 0, 0, '[]'::jsonb)$q$, '42501', p_label || ' INSERT (a forged record)');
  PERFORM bp_test.expect_error('UPDATE bp_audit.schema_rollback_events SET acknowledged = false', '42501', p_label || ' UPDATE');
  PERFORM bp_test.expect_error('DELETE FROM bp_audit.schema_rollback_events', '42501', p_label || ' DELETE');
  PERFORM bp_test.expect_error('TRUNCATE bp_audit.schema_rollback_events', '42501', p_label || ' TRUNCATE');
  PERFORM bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants": 0, "publish_attempts": 0, "quarantined_jobs": 0, "tenant_mismatch_escalations": 0}'::jsonb)$q$, '42501', p_label || ' the writer');
  PERFORM bp_test.expect_error('SELECT bp_audit.forbid_rollback_audit_change()', '42501', p_label || ' the trigger function');
  PERFORM bp_test.expect_error('ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER ALL', '42501', p_label || ' DISABLE TRIGGER');
  PERFORM bp_test.expect_error('DROP TABLE bp_audit.schema_rollback_events', '42501', p_label || ' DROP TABLE');
  PERFORM bp_test.expect_error('DROP SCHEMA bp_audit CASCADE', '42501', p_label || ' DROP SCHEMA');
  PERFORM bp_test.expect_error('CREATE TABLE bp_audit.forged (x int)', '42501', p_label || ' CREATE in the schema');
  PERFORM bp_test.expect_error('SET ROLE brandpilot_audit_owner', '42501', p_label || ' SET ROLE to the audit owner');
END $f$;

\c - bp_test_app
SELECT bp_test.t_ac81('AC-81 app');
\c - bp_test_worker
SELECT bp_test.t_ac81('AC-81 worker unbound');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-81 worker claims');
SELECT bp_test.t_ac81('AC-81 worker bound');
ROLLBACK;
\c - bp_test_operator
SELECT bp_test.t_ac81('AC-81 operator');
\c - bp_test_dual
SELECT bp_test.t_ac81('AC-81 dual');
\c - bp_test_outsider
SELECT bp_test.t_ac81('AC-81 outsider');

-- the migrator: may read, may not write or remove; cannot become the audit owner
\c - brandpilot_migrator
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :before_n::bigint, 'AC-81 the migrator can read the record');
SELECT bp_test.expect_error('UPDATE bp_audit.schema_rollback_events SET acknowledged = false', '42501', 'AC-81 migrator UPDATE');
SELECT bp_test.expect_error('DELETE FROM bp_audit.schema_rollback_events', '42501', 'AC-81 migrator DELETE');
SELECT bp_test.expect_error('TRUNCATE bp_audit.schema_rollback_events', '42501', 'AC-81 migrator TRUNCATE');
SELECT bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged,
                                    tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                                  VALUES (now(), now(), pg_current_xact_id(), '0002_schema_b15', 'x', 'x', 'x', 1, 'map', true, 0, 0, 0, 0, '[]'::jsonb)$q$, '42501', 'AC-81 migrator INSERT (a forged record)');
SELECT bp_test.expect_error('ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER ALL', '42501', 'AC-81 migrator DISABLE TRIGGER');
SELECT bp_test.expect_error('DROP SCHEMA bp_audit CASCADE', '42501', 'AC-81 migrator DROP SCHEMA');
SELECT bp_test.expect_error('CREATE OR REPLACE FUNCTION bp_audit.record_schema_rollback(text, jsonb) RETURNS bigint LANGUAGE sql AS $f$ SELECT 1::bigint $f$', '42501', 'AC-81 migrator replaces the writer');
SELECT bp_test.expect_error('SET ROLE brandpilot_audit_owner', '42501', 'AC-81 migrator cannot SET ROLE to the audit owner');

-- the audit owner itself (a superuser SET ROLE): the triggers refuse with BP008
\c - postgres
SET ROLE brandpilot_audit_owner;
SELECT bp_test.expect_error('UPDATE bp_audit.schema_rollback_events SET acknowledged = false', 'BP008', 'AC-81 owner UPDATE', 'rollback_audit_immutable');
SELECT bp_test.expect_error('DELETE FROM bp_audit.schema_rollback_events', 'BP008', 'AC-81 owner DELETE', 'rollback_audit_immutable');
SELECT bp_test.expect_error('TRUNCATE bp_audit.schema_rollback_events', 'BP008', 'AC-81 owner TRUNCATE', 'rollback_audit_immutable');
RESET ROLE;

-- nothing changed
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), :before_n::bigint, 'AC-81 the record count is unchanged');
SELECT bp_test.assert_eq((SELECT to_jsonb(t)::text FROM bp_audit.schema_rollback_events t), :'before_json', 'AC-81 the record is unchanged');
SELECT bp_test.pass('AC-81');
