-- covers: AC-37
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-37 Cancelling an unknown outcome (SPEC §3.4, L-4). Fresh-database variants (uA_admin, operator)
-- are in sh/AC-37_cancel_unknown_paths.sh.
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('SELECT * FROM cancel_unknown_publish_job(%L, 1, %L, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u(a), 'duplicate risk'), 'BP403', 'AC-37 ' || a || ' is refused')
  FROM unnest(ARRAY['uA_approver', 'uA_editor', 'uA_viewer', 'uA_revoked', 'uA2_admin', 'uB_admin']) a;
SELECT bp_test.expect_error(format('SELECT * FROM cancel_unknown_publish_job(%L, 2, %L, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_owner'), 'duplicate risk'), 'BP409', 'AC-37 expected count 2');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'cancelled', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-37 direct UPDATE to cancelled');
\c - postgres
SELECT bp_test.assert_eq(state, 'unknown_needs_review', 'AC-37 nothing changed so far') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT state FROM cancel_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_owner'), 'duplicate risk')), 'cancelled', 'AC-37 owner cancels');
\c - postgres
SELECT bp_test.assert_eq(state, 'cancelled', 'AC-37 job is cancelled') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-37 audit row publish_job.unknown_cancelled with actor_ref uA_owner')
  FROM audit_events WHERE event_type = 'publish_job.unknown_cancelled' AND entity_id = bp_test.u('JA_UNKNOWN') AND actor_ref = bp_test.u('uA_owner');
SELECT bp_test.assert_true(bool_and(state = 'resolved') AND count(*) >= 1, 'AC-37 the unknown_outcome escalation is resolved')
  FROM escalation_events WHERE subject_type = 'publish_job' AND subject_id = bp_test.u('JA_UNKNOWN') AND reason_code = 'unknown_outcome';
SELECT bp_test.pass('AC-37');
