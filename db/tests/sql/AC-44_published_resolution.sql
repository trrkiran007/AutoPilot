-- covers: AC-44
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-44 A published resolution records the post (SPEC §3.5).
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT state FROM resolve_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_admin'), 'published', 'https://www.instagram.com/p/SYNTHETIC1/', 'seen on the page')),
                         'published', 'AC-44 returns published');
\c - postgres
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-44 one automated post for the job')
  FROM platform_posts WHERE publish_job_id = bp_test.u('JA_UNKNOWN') AND source = 'automated';
SELECT bp_test.assert_true(j.platform_post_id = (SELECT id FROM platform_posts WHERE publish_job_id = j.id) AND j.state = 'published', 'AC-44 job points at the post')
  FROM publish_jobs j WHERE j.id = bp_test.u('JA_UNKNOWN');
SELECT bp_test.assert_eq(status, 'published', 'AC-44 attempt 1 is published') FROM publish_attempts WHERE id = bp_test.pa('JA_UNKNOWN', 1);
SELECT bp_test.assert_eq(detail->>'outcome', 'published', 'AC-44 audit outcome')
  FROM audit_events WHERE entity_id = bp_test.u('JA_UNKNOWN') AND event_type = 'publish_job.unknown_resolved';
SELECT bp_test.pass('AC-44');
