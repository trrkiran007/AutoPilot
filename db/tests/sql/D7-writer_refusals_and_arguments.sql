-- covers: D7-writer
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D7 adversarial: the writer bp_audit.record_schema_rollback (SPEC §2.13.3, phase 2 wording). It writes one row, reads the acknowledgement itself,
-- refuses session users that are app, worker or operator even when current_user is the migrator, refuses a superuser, checks its arguments,
-- and cannot be told an acknowledgement.
\c - postgres
DROP ROLE IF EXISTS bp_test_mixed_app;
DROP ROLE IF EXISTS bp_test_mixed_worker;
DROP ROLE IF EXISTS bp_test_mixed_operator;
CREATE ROLE bp_test_mixed_app LOGIN;      GRANT brandpilot_migrator, brandpilot_app TO bp_test_mixed_app;
CREATE ROLE bp_test_mixed_worker LOGIN;   GRANT brandpilot_migrator, brandpilot_worker TO bp_test_mixed_worker;
CREATE ROLE bp_test_mixed_operator LOGIN; GRANT brandpilot_migrator, brandpilot_operator TO bp_test_mixed_operator;

-- a login that holds the migrator role AND an ordinary role is refused, however it gets to current_user = migrator
\c - bp_test_mixed_app
SET ROLE brandpilot_migrator;
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, 'BP900', 'D7 migrator+app login', 'down_refused: rollback not authorised');
\c - bp_test_mixed_worker
SET ROLE brandpilot_migrator;
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, 'BP900', 'D7 migrator+worker login', 'down_refused: rollback not authorised');
\c - bp_test_mixed_operator
SET ROLE brandpilot_migrator;
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, 'BP900', 'D7 migrator+operator login', 'down_refused: rollback not authorised');
-- a superuser is a member of every role: refused too (down runs as the migrator)
\c - postgres
SET ROLE brandpilot_migrator;
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, 'BP900', 'D7 superuser acting as the migrator', 'down_refused: rollback not authorised');
RESET ROLE;
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), 0::bigint, 'D7 every refusal above left no record');

-- the migrator's own session: argument checks (22023), and the acknowledgement is read from the session, never passed in
\c - brandpilot_migrator
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('bogus', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, '22023', 'D7 bad mode');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0}')$q$, '22023', 'D7 a missing key');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0,"extra":1}')$q$, '22023', 'D7 an extra key');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":-1,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, '22023', 'D7 a negative count');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":"1","publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, '22023', 'D7 a count that is a string');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":1.5,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}')$q$, '22023', 'D7 a count that is not an integer');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '[1,2]')$q$, '22023', 'D7 counts that are not an object');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', NULL)$q$, '22023', 'D7 null counts');
SELECT bp_test.expect_error($q$SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}', 'reopens-security-gaps:x')$q$, '42883', 'D7 the acknowledgement cannot be passed in (no three-argument form)');
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_audit.schema_rollback_events), 0::bigint, 'D7 no refused call left a record');

-- (round 8, §2.14.2: a record outside a completed down is refused at COMMIT, so the checks below read the rows inside the transaction and roll it back)
BEGIN;
-- no acknowledgement set: acknowledged = false and nothing stored from the session
SELECT bp_audit.record_schema_rollback('refuse', '{"tenants":1,"publish_attempts":2,"quarantined_jobs":3,"tenant_mismatch_escalations":4}') AS r1 \gset
SELECT bp_test.assert_true(acknowledged = false AND ack_value IS NULL AND ack_source IS NULL AND mode = 'refuse' AND tenant_count = 1 AND publish_attempt_count = 2 AND quarantined_jobs = 3 AND tenant_mismatch_escalations = 4
                           AND database_name = current_database() AND session_user_name = 'brandpilot_migrator' AND migration = '0002_schema_b15', 'D7 an unacknowledged record') FROM bp_audit.schema_rollback_events WHERE id = :r1;
-- (one record per transaction, §2.14.6 N1: each record below is made in its own, rolled-back transaction)
ROLLBACK;
BEGIN;
-- a wrong acknowledgement: still false
SELECT set_config('brandpilot.b15_down_ack', 'reopens-security-gaps:some_other_db', false);
SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}') AS r2 \gset
SELECT bp_test.assert_true(acknowledged = false AND ack_value IS NULL, 'D7 a wrong-database acknowledgement is not recorded as one') FROM bp_audit.schema_rollback_events WHERE id = :r2;
ROLLBACK;
BEGIN;
-- the right acknowledgement, from the session
SELECT set_config('brandpilot.b15_down_ack', 'reopens-security-gaps:' || current_database(), false);
SELECT bp_audit.record_schema_rollback('map', '{"tenants":0,"publish_attempts":0,"quarantined_jobs":0,"tenant_mismatch_escalations":0}') AS r3 \gset
SELECT bp_test.assert_true(acknowledged = true AND ack_value = 'reopens-security-gaps:' || current_database() AND ack_source = 'session', 'D7 the right acknowledgement is recorded with source session') FROM bp_audit.schema_rollback_events WHERE id = :r3;
SELECT bp_test.assert_true(:r1 < :r2 AND :r2 < :r3, 'D7 ids increase');
-- a role set on the session through SET ROLE is recorded as the caller's role, not the owner of the definer function
SELECT bp_test.assert_true(current_user_name = 'brandpilot_migrator' AND current_user_name <> 'brandpilot_audit_owner', 'D7 current_user_name is the caller, not the definer owner') FROM bp_audit.schema_rollback_events WHERE id = :r3;

ROLLBACK;

\c - postgres
DROP OWNED BY bp_test_mixed_app; DROP ROLE bp_test_mixed_app;
DROP OWNED BY bp_test_mixed_worker; DROP ROLE bp_test_mixed_worker;
DROP OWNED BY bp_test_mixed_operator; DROP ROLE bp_test_mixed_operator;
SELECT bp_test.pass('D7-writer');
