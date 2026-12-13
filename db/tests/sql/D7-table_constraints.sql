-- covers: D7-table
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D7: the record's own constraints, written as its owner (a superuser SET ROLE): migration and mode are CHECKed, nothing is nullable that
-- the spec makes NOT NULL, the id is GENERATED ALWAYS. A forged row cannot name another migration or a made-up mode even for the owner.
\c - postgres
SELECT bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged, tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                              VALUES (now(), now(), pg_current_xact_id(), 'not_the_migration', 'x', 'x', 'x', 1, 'map', true, 0, 0, 0, 0, '[]'::jsonb)$q$, '23514', 'D7 a different migration name');
SELECT bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged, tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                              VALUES (now(), now(), pg_current_xact_id(), '0002_schema_b15', 'x', 'x', 'x', 1, 'silent', true, 0, 0, 0, 0, '[]'::jsonb)$q$, '23514', 'D7 a made-up mode');
SELECT bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged, tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                              VALUES (now(), now(), pg_current_xact_id(), '0002_schema_b15', 'x', 'x', 'x', 1, 'map', NULL, 0, 0, 0, 0, '[]'::jsonb)$q$, '23502', 'D7 acknowledged is NOT NULL');
SELECT bp_test.expect_error($q$INSERT INTO bp_audit.schema_rollback_events (id, recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name, backend_pid, mode, acknowledged, tenant_count, publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
                              VALUES (99, now(), now(), pg_current_xact_id(), '0002_schema_b15', 'x', 'x', 'x', 1, 'map', true, 0, 0, 0, 0, '[]'::jsonb)$q$, '428C9', 'D7 id is GENERATED ALWAYS');
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), 0::bigint, 'D7 no malformed row was stored');
SELECT bp_test.pass('D7-table');
