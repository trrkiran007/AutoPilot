-- covers: AC-30
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-30 Automated posts come only from the worker (SPEC §2.7 platform_posts_guard, §3.3).
-- A1: the worker's UPDATE grant on platform_posts is (state, last_reconciled_at, platform_url,
-- platform_post_ref), so for publish_job_id, source and published_at the worker meets 42501 before
-- the trigger can say BP004. Both are accepted for the worker; for the owner BP004 is required.
\c - postgres
SELECT bp_test.snap_take('ac30', 'platform_posts', ARRAY[bp_test.u('PP_JA_PUBLISHED')::text]);
-- INSERT text for platform_posts
CREATE FUNCTION bp_test.pp_ins(p_source text, p_job text, p_ref text) RETURNS text LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
                   VALUES (%L, %L, %L, %L, %L, %L, %L, now())$q$,
                bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u(p_job), bp_test.u('CV_A'), p_source, p_ref)
$$;
CREATE FUNCTION bp_test.t_ac30_immutable(p_strict boolean) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_sql text;
BEGIN
  FOREACH v_sql IN ARRAY ARRAY[
    format('UPDATE platform_posts SET publish_job_id = %L WHERE id = %L', bp_test.u('JA_FT_PLAIN'), bp_test.u('PP_JA_PUBLISHED')),
    format('UPDATE platform_posts SET source = %L WHERE id = %L', 'assisted', bp_test.u('PP_JA_PUBLISHED')),
    format('UPDATE platform_posts SET published_at = now() WHERE id = %L', bp_test.u('PP_JA_PUBLISHED')),
    format('UPDATE platform_posts SET content_version_id = %L WHERE id = %L', bp_test.u('CV_B'), bp_test.u('PP_JA_PUBLISHED'))] LOOP
    IF p_strict THEN
      PERFORM bp_test.expect_error(v_sql, 'BP004', 'AC-30 owner: ' || v_sql);
    ELSE
      PERFORM bp_test.expect_error_any(v_sql, ARRAY['42501', 'BP004'], 'AC-30 ' || current_user || ': ' || v_sql);
    END IF;
  END LOOP;
END $f$;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(bp_test.pp_ins('automated', 'JA_PAUSED', 'ref-app-1'), 'BP006', 'AC-30 app inserts an automated post');
SELECT bp_test.expect_error(format('DELETE FROM platform_posts WHERE id = %L', bp_test.u('PP_JA_PUBLISHED')), '42501', 'AC-30 app DELETE');
BEGIN;
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.pp_ins('assisted', 'JA_ASSISTED', 'ref-app-2')), 1::bigint, 'AC-30 control: app inserts an assisted post');
ROLLBACK;

\c - bp_test_worker
-- a worker writes only inside a transaction bound to the job concerned (D-5): bind to each job in turn
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_ASSISTED')::text);
SELECT bp_test.expect_error(bp_test.pp_ins('assisted', 'JA_ASSISTED', 'ref-wrk-1'), 'BP006', 'AC-30 worker inserts an assisted post');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_PUBLISHED')::text);
SELECT bp_test.expect_error(format('DELETE FROM platform_posts WHERE id = %L', bp_test.u('PP_JA_PUBLISHED')), '42501', 'AC-30 worker DELETE');
SELECT bp_test.t_ac30_immutable(false);
-- platform_post_ref is set once
SELECT bp_test.expect_error(format('UPDATE platform_posts SET platform_post_ref = %L WHERE id = %L', 'ref-other', bp_test.u('PP_JA_PUBLISHED')), 'BP004', 'AC-30 platform_post_ref changed');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_PAUSED')::text);
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.pp_ins('automated', 'JA_PAUSED', 'ref-wrk-2')), 1::bigint, 'AC-30 control: worker inserts an automated post');
ROLLBACK;

\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac30_immutable(true);
SELECT bp_test.expect_error(bp_test.pp_ins('automated', 'JA_PAUSED', 'ref-own-1'), 'BP006', 'AC-30 the owner is caller class other');

\c - postgres
SELECT bp_test.assert_unchanged('ac30');
SELECT bp_test.pass('AC-30');
