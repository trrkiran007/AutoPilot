-- covers: AC-38
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-38 Publishing state cannot be forged (SPEC §3.4, E09, E10).
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_SENDING_LIVE')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'published', bp_test.u('JA_SENDING_LIVE')),
                            'BP003', 'AC-38 published with a null platform_post_id');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, platform_post_id = %L, version = version + 1 WHERE id = %L',
                                   'published', bp_test.u('PP_JA_PUBLISHED'), bp_test.u('JA_SENDING_LIVE')),
                            'BP003', 'AC-38 published with another job''s post');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_DUE')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET platform_post_id = %L WHERE id = %L', bp_test.u('PP_JA_PUBLISHED'), bp_test.u('JA_DUE')),
                            'BP004', 'AC-38 platform_post_id set without a state change');
ROLLBACK;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
-- the assisted job: an automated post is refused at the post insert
SELECT bp_test.expect_error(format($q$INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
        VALUES (%L, %L, %L, %L, %L, 'automated', 'ref-ass-1', now())$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_ASSISTED'), bp_test.u('CV_A')),
        'BP006', 'AC-38 automated post for an assisted job');
BEGIN;
INSERT INTO platform_posts (id, tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
VALUES (bp_test.u('PP_ASSISTED'), bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_ASSISTED'), bp_test.u('CV_A'), 'assisted', 'ref-ass-2', now());
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = %L, platform_post_id = %L, version = version + 1 WHERE id = %L',
                                   'published', bp_test.u('PP_ASSISTED'), bp_test.u('JA_ASSISTED'))), 1::bigint, 'AC-38 assisted post publishes an assisted job');
COMMIT;
\c - postgres
SELECT bp_test.assert_eq(state, 'published', 'AC-38 JA_ASSISTED is published') FROM publish_jobs WHERE id = bp_test.u('JA_ASSISTED');
SELECT bp_test.pass('AC-38');
