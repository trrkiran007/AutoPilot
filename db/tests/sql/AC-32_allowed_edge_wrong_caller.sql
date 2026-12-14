-- covers: AC-32
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-32 Allowed edges by the wrong caller (SPEC §2.6, §3.4): BP002.
-- (The app has no UPDATE privilege on attempt_count or lease_until, §2.9, so the app's E01 here changes
-- the state alone; BP002 is reported before the BP003 that the missing attempt would give.)
\c - postgres
-- a valid automated post for JA_SENDING_LIVE, so that "E09 with a valid post" is really valid
SET session_replication_role = replica;
INSERT INTO platform_posts (id, tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
VALUES (bp_test.u('PP_SENDING_LIVE'), bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_SENDING_LIVE'), bp_test.u('CV_A'),
        'automated', 'ref-sending-live-1', now());
RESET session_replication_role;
SELECT bp_test.snap_take('ac32', 'publish_jobs',
  ARRAY(SELECT bp_test.u(n)::text FROM unnest(ARRAY['JA_LEASED', 'JA_SENDING_LIVE', 'JA_UNKNOWN', 'JA_HELD', 'JA_DUE']) n));

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_LEASED')), 'BP002', 'AC-32 app E01');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, platform_post_id = %L, version = version + 1 WHERE id = %L',
                                   'published', bp_test.u('PP_SENDING_LIVE'), bp_test.u('JA_SENDING_LIVE')), 'BP002', 'AC-32 app E09 with a valid post');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'cancelled', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 app E17');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 app E16');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'published', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 app E15');

\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_UNKNOWN')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 worker E16');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'cancelled', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 worker E17');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'published', bp_test.u('JA_UNKNOWN')), 'BP002', 'AC-32 worker E15');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_DUE')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'published', bp_test.u('JA_DUE')), 'BP002', 'AC-32 worker E22 (late Published is a guard path)');
ROLLBACK;

-- a login that is a member of app AND worker: ambiguous, so every write is BP002 (F-4)
\c - bp_test_dual
-- A dual login (app AND worker) is a worker SESSION (SPEC §2.12.3: session_user decides), so it sees only what a binding gives it: unbound, its
-- updates touch no row. Bound (the fixture bind), it is still not a worker CALLER CLASS: every write is refused as before (F-4).
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_HELD'))), 0::bigint, 'AC-32 dual, unbound: E05 touches no row');
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_HELD')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_HELD')), 'BP002', 'AC-32 dual E05');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'cancelled', bp_test.u('JA_HELD')), 'BP002', 'AC-32 dual E08');
SELECT bp_test.expect_error(format('INSERT INTO audit_events (tenant_id, event_type, actor_kind, entity_type, summary) VALUES (%L, %L, %L, %L, %L)',
                                   bp_test.u('tA'), 'test.synthetic', 'system', 'tenant', 'SYNTHETIC'), 'BP006', 'AC-32 dual audit insert');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_DUE')::text);
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_DUE')), 'BP002', 'AC-32 dual same-state update');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.jid('GA_RUNNING_LEASED'));
SELECT bp_test.expect_error(format('UPDATE jobs SET progress_done = 1 WHERE id = %L', bp_test.jid('GA_RUNNING_LEASED')), 'BP002', 'AC-32 dual write to jobs');
ROLLBACK;

-- the table owner is caller class "other"
\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_HELD')), 'BP002', 'AC-32 owner E05');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'cancelled', bp_test.u('JA_HELD')), 'BP002', 'AC-32 owner E08');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_DUE')), 'BP002', 'AC-32 owner same-state update');

-- an operator has no table privilege at all: operators act only through guard functions
\c - bp_test_operator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_DUE')), '42501', 'AC-32 operator cannot write publish_jobs');

\c - postgres
SELECT bp_test.assert_unchanged('ac32');

-- control: the worker takes E05 from a held job
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_PAUSED')::text);
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.u('JA_PAUSED'))), 1::bigint,
                         'AC-32 control: worker E05 (paused -> queued) succeeds');
ROLLBACK;
\c - postgres
SELECT bp_test.pass('AC-32');
