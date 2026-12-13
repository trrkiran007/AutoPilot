-- covers: AC-33
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-33 A failed_terminal job with tenant_mismatch never leaves (SPEC §3.4, G-B15-12).
\c - postgres
SELECT bp_test.snap_take('ac33', 'publish_jobs', ARRAY[bp_test.u('JA_FT_MISMATCH')::text]);
CREATE FUNCTION bp_test.t_ac33_updates() RETURNS void LANGUAGE plpgsql AS $f$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling', 'published',
                           'failed_retryable', 'unknown_needs_review', 'assisted_pending', 'cancelled', 'quarantined'] LOOP
    PERFORM bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', t, bp_test.u('JA_FT_MISMATCH')),
                                 'BP005', format('AC-33 %s: failed_terminal -> %s', current_user, t));
  END LOOP;
  PERFORM bp_test.expect_error(format('UPDATE publish_jobs SET version = version + 1 WHERE id = %L', bp_test.u('JA_FT_MISMATCH')),
                               'BP005', 'AC-33 ' || current_user || ': version alone');
END $f$;

\c - bp_test_worker
-- D-5: the worker acts on the job its transaction is bound to; an unbound worker does not even see the row
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_FT_MISMATCH')::text);
SELECT bp_test.t_ac33_updates();
ROLLBACK;
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac33_updates();
\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac33_updates();

\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_FT_MISMATCH')::text);
SELECT bp_test.assert_eq((SELECT outcome FROM record_late_published(bp_test.pa('JA_FT_MISMATCH', 1), 'ref-1', 'https://example.invalid/p/1')),
                         'recorded_state_kept', 'AC-33 record_late_published keeps the state');
SELECT bp_test.wb_end(bp_test.u('JA_FT_MISMATCH'));
COMMIT;
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_FT_MISMATCH'), bp_test.u('uA_admin'), 'not_published', 'checked the page'), 'BP409', 'AC-33 resolve not_published');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, %L, %L)', bp_test.u('JA_FT_MISMATCH'), bp_test.u('uA_admin'), 'published', 'https://example.invalid/p/2', 'seen it'), 'BP409', 'AC-33 resolve published');
SELECT bp_test.expect_error(format('SELECT * FROM cancel_unknown_publish_job(%L, 1, %L, %L)', bp_test.u('JA_FT_MISMATCH'), bp_test.u('uA_admin'), 'reason'), 'BP409', 'AC-33 cancel_unknown');
\c - bp_test_operator
SELECT bp_test.as_tenant('tA');
-- D-6 (owner, 2026-12-14, edge E23): the operator release IS the one way out of a held failed_terminal job. It is no longer refused; it is
-- tried here inside a transaction that is rolled back, so that "never leaves" is still shown for every other path. (AC-87 covers E23 itself.)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM operator_release_quarantined_job(bp_test.u('JA_FT_MISMATCH'), 'oncall-7', 'try')), 1::bigint, 'AC-33 operator release is the exit (E23)');
ROLLBACK;
SELECT bp_test.expect_error(format('SELECT * FROM operator_cancel_publish_job(%L, %L, %L)', bp_test.u('JA_FT_MISMATCH'), 'oncall-7', 'try'), 'BP409', 'AC-33 operator cancel');

\c - postgres
-- the job row is unchanged (SPEC §2.8.4: record_late_published may move the attempt to published and write the post)
SELECT bp_test.assert_unchanged('ac33');
SELECT bp_test.pass('AC-33');
