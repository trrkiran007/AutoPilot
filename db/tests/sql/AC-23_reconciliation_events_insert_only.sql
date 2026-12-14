-- covers: AC-23
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-23 reconciliation_events is insert-only (SPEC §2.5.5, §3.3). Only guard functions insert.
\c - postgres
SELECT bp_test.snap_take('ac23', 'reconciliation_events', ARRAY[bp_test.u('RE_A_1')::text]);
CREATE FUNCTION bp_test.t_ac23_calls() RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.expect_error(format('INSERT INTO reconciliation_events (tenant_id, publish_job_id, result) VALUES (%L, %L, %L)',
                                      bp_test.u('tA'), bp_test.u('JA_UNKNOWN'), 'needs_human'),
                               '42501', 'AC-23 INSERT as ' || current_user);
  PERFORM bp_test.expect_error(format('UPDATE reconciliation_events SET detail = %L WHERE id = %L', '{"x": 1}', bp_test.u('RE_A_1')),
                               '42501', 'AC-23 UPDATE as ' || current_user);
  PERFORM bp_test.expect_error(format('DELETE FROM reconciliation_events WHERE id = %L', bp_test.u('RE_A_1')),
                               '42501', 'AC-23 DELETE as ' || current_user);
END $f$;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac23_calls();
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac23_calls();

-- the table owner holds every privilege, so what stops it is the trigger (forbid_mutation): 42501 too
\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('UPDATE reconciliation_events SET detail = %L WHERE id = %L', '{"x": 1}', bp_test.u('RE_A_1')),
                            '42501', 'AC-23 owner UPDATE', 'append-only or immutable table');
SELECT bp_test.expect_error(format('DELETE FROM reconciliation_events WHERE id = %L', bp_test.u('RE_A_1')),
                            '42501', 'AC-23 owner DELETE', 'append-only or immutable table');
SELECT bp_test.expect_error('TRUNCATE reconciliation_events', '42501', 'AC-23 owner TRUNCATE', 'append-only or immutable table');

\c - postgres
SELECT bp_test.assert_unchanged('ac23');
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.reconciliation_events'::regclass AND tgname = 'reconciliation_events_no_mutation'),
                           'AC-23 trigger reconciliation_events_no_mutation exists');
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.reconciliation_events'::regclass AND tgname = 'reconciliation_events_no_truncate'),
                           'AC-23 trigger reconciliation_events_no_truncate exists');
SELECT bp_test.pass('AC-23');
