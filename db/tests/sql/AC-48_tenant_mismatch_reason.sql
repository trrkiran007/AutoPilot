-- covers: AC-48
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-48 tenant_mismatch is an escalation reason (SPEC §3.6, G-B15-2).
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
        VALUES (%L, %L, 'tenant_mismatch', 'publish_job', %L)$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('JA_DUE'))), 1::bigint, 'AC-48 tenant_mismatch accepted');
SELECT bp_test.expect_error(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
        VALUES (%L, %L, 'bogus', 'publish_job', %L)$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('JA_DUE')), '23514', 'AC-48 bogus rejected');
\c - postgres
SELECT bp_test.pass('AC-48');
