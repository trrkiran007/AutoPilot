-- covers: SEC-F4
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- SEC-F4 (bp-security F-4, Low) A person resolves an unknown job as published; the platform's own late Published
-- for the same attempt then arrives. That is the happy path: it must return already_recorded, must raise no
-- duplicate-post alert (a CLAUDE.md section 7 stop condition) and open no dead_letter escalation. The reference
-- is set once on the post the person's resolution created; a different reference after that IS a duplicate.
\c - postgres
SELECT count(*) AS esc_before FROM escalation_events WHERE subject_id = bp_test.u('JA_UNKNOWN') AND reason_code = 'dead_letter' \gset
SELECT count(*) AS dup_before FROM audit_events WHERE entity_id = bp_test.u('JA_UNKNOWN') AND event_type = 'publish_job.duplicate_post_detected' \gset

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT state FROM resolve_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_approver'), 'published', 'https://www.instagram.com/p/SYNTHETICF4/', 'seen on the page')),
                         'published', 'SEC-F4 resolved as published');

\c - postgres
SELECT count(*) AS posts_before FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN') \gset
SELECT bp_test.assert_eq(:posts_before::bigint, 1::bigint, 'SEC-F4 the resolution made one post');

\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_UNKNOWN')::text);
SELECT bp_test.assert_eq(
  (SELECT outcome FROM record_late_published(bp_test.pa('JA_UNKNOWN', 1), 'ref-X', 'https://www.instagram.com/p/SYNTHETICF4/')),
  'already_recorded', 'SEC-F4 the late Published for the resolved post is already_recorded');
SELECT bp_test.wb_end(bp_test.u('JA_UNKNOWN'));
COMMIT;

\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN')), 1::bigint, 'SEC-F4 still exactly one post');
SELECT bp_test.assert_eq((SELECT platform_post_ref FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN')), 'ref-X', 'SEC-F4 the reference was filled in on the existing post');
SELECT bp_test.assert_eq((SELECT count(*) FROM audit_events WHERE entity_id = bp_test.u('JA_UNKNOWN') AND event_type = 'publish_job.duplicate_post_detected'), :dup_before::bigint, 'SEC-F4 no duplicate_post_detected audit row');
SELECT bp_test.assert_eq((SELECT count(*) FROM escalation_events WHERE subject_id = bp_test.u('JA_UNKNOWN') AND reason_code = 'dead_letter'), :esc_before::bigint, 'SEC-F4 no dead_letter escalation');
SELECT bp_test.assert_true(state = 'published' AND platform_post_id = (SELECT id FROM platform_posts WHERE publish_job_id = j.id), 'SEC-F4 the job is published and points at the post')
  FROM publish_jobs j WHERE j.id = bp_test.u('JA_UNKNOWN');

-- The same reference again is still already_recorded; the reference is set once, so a different one is a real duplicate.
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_UNKNOWN')::text);
SELECT bp_test.assert_eq((SELECT outcome FROM record_late_published(bp_test.pa('JA_UNKNOWN', 1), 'ref-X', NULL)), 'already_recorded', 'SEC-F4 the same ref again');
SELECT bp_test.assert_eq((SELECT outcome FROM record_late_published(bp_test.pa('JA_UNKNOWN', 1), 'ref-Y', NULL)), 'duplicate_post', 'SEC-F4 a different ref after the ref was set is a duplicate');
SELECT bp_test.wb_end(bp_test.u('JA_UNKNOWN'));
COMMIT;
\c - postgres
SELECT bp_test.assert_eq((SELECT platform_post_ref FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN')), 'ref-X', 'SEC-F4 the reference was set once and not overwritten');
SELECT bp_test.assert_eq((SELECT count(*) FROM audit_events WHERE entity_id = bp_test.u('JA_UNKNOWN') AND event_type = 'publish_job.duplicate_post_detected'), :dup_before::bigint + 1, 'SEC-F4 the genuine duplicate is audited');
-- AC-62: the guard path that records a post writes one platform_post.recorded outbox row, in the same transaction
SELECT bp_test.assert_eq((SELECT count(*) FROM outbox_events WHERE event_type = 'platform_post.recorded' AND aggregate_type = 'platform_post'
                           AND aggregate_id = (SELECT id FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN'))), 1::bigint,
                         'SEC-F4 one platform_post.recorded outbox row for the resolved post');
SELECT bp_test.assert_true(payload ->> 'publish_job_id' = bp_test.u('JA_UNKNOWN')::text AND payload ? 'platform_post_id' AND payload ->> 'source' = 'automated',
                           'SEC-F4 outbox payload carries ids and source')
  FROM outbox_events WHERE event_type = 'platform_post.recorded' AND payload ->> 'publish_job_id' = bp_test.u('JA_UNKNOWN')::text;
-- AC-62, second guard path: record_late_published (a genuinely new post) writes exactly one platform_post.recorded outbox row,
-- for the right tenant, workspace and post. (Review round 2: the first version only covered the resolve path.)
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_LATE_QUEUED')::text);
SELECT bp_test.assert_eq((SELECT outcome FROM record_late_published(bp_test.pa('JA_LATE_QUEUED', 1), 'ref-late-ob', 'https://www.instagram.com/p/SYNTHETICOB/')),
                         'published', 'SEC-F4 late Published on a queued job records a new post');
SELECT bp_test.wb_end(bp_test.u('JA_LATE_QUEUED'));
COMMIT;
\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM outbox_events WHERE event_type = 'platform_post.recorded'
                           AND aggregate_id = (SELECT id FROM platform_posts WHERE publish_job_id = bp_test.u('JA_LATE_QUEUED'))), 1::bigint,
                         'SEC-F4 exactly one platform_post.recorded row for the late-recorded post');
SELECT bp_test.assert_true(o.tenant_id = bp_test.u('tA') AND o.workspace_id = bp_test.u('wsA1') AND o.aggregate_type = 'platform_post'
                           AND o.payload ->> 'publish_job_id' = bp_test.u('JA_LATE_QUEUED')::text
                           AND o.payload ->> 'platform_post_id' = o.aggregate_id::text AND o.payload ->> 'source' = 'automated',
                           'SEC-F4 the late outbox row has the right tenant, workspace, post and job')
  FROM outbox_events o WHERE o.event_type = 'platform_post.recorded' AND o.payload ->> 'publish_job_id' = bp_test.u('JA_LATE_QUEUED')::text;
SELECT bp_test.pass('SEC-F4');
