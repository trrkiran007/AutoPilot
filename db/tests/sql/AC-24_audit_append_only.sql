-- covers: AC-24
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-24 audit_events stays append-only (SPEC §3.3).
\c - postgres
SELECT bp_test.snap_take('ac24', 'audit_events', ARRAY(SELECT id::text FROM audit_events));
CREATE FUNCTION bp_test.t_ac24_calls() RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.expect_error(format('UPDATE audit_events SET summary = %L WHERE tenant_id = %L', 'forged', bp_test.u('tA')),
                               '42501', 'AC-24 UPDATE as ' || current_user);
  PERFORM bp_test.expect_error(format('DELETE FROM audit_events WHERE tenant_id = %L', bp_test.u('tA')),
                               '42501', 'AC-24 DELETE as ' || current_user);
END $f$;
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac24_calls();
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac24_calls();
\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac24_calls();
SELECT bp_test.expect_error('TRUNCATE audit_events', '42501', 'AC-24 owner TRUNCATE', 'append-only or immutable table');
\c - postgres
SELECT bp_test.assert_unchanged('ac24');
SELECT bp_test.pass('AC-24');
