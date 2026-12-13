-- covers: AC-50
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-50 A late Published is always recorded (SPEC §3.6, L-3). The stderr alert (shell variant) is
-- covered in sh/AC-50_late_published_alerts.sh.
\c - postgres
SELECT bp_test.snap_take('ac50', 'publish_jobs', ARRAY[bp_test.u('JA_QUARANTINED')::text, bp_test.u('JA_FT_MISMATCH')::text, bp_test.u('JA_CANCELLED_AFTER_SEND')::text]);
-- latest attempt of a job, by name
CREATE FUNCTION bp_test.latest_attempt(p_job text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM publish_attempts WHERE publish_job_id = bp_test.u(p_job) ORDER BY attempt_no DESC LIMIT 1
$$;
CREATE FUNCTION bp_test.late(p_job text, p_ref text) RETURNS text LANGUAGE sql AS $$
  SELECT outcome FROM record_late_published(bp_test.latest_attempt(p_job), p_ref, 'https://example.invalid/p/' || p_ref)
$$;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('SELECT * FROM record_late_published(%L, %L, NULL)', bp_test.pa('JA_UNKNOWN', 1), 'ref-X'), '42501', 'AC-50 app cannot call');

\c - bp_test_worker
-- D-5: record_late_published works on the attempt of the job the transaction is bound to: one transaction per job
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_LATE_QUEUED')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_LATE_QUEUED', 'ref-lq'), 'published', 'AC-50 JA_LATE_QUEUED');
SELECT bp_test.wb_end(bp_test.u('JA_LATE_QUEUED'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_UNKNOWN')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_UNKNOWN', 'ref-un'), 'published', 'AC-50 JA_UNKNOWN');
SELECT bp_test.wb_end(bp_test.u('JA_UNKNOWN'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_FT_PLAIN')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_FT_PLAIN', 'ref-ft'), 'published', 'AC-50 JA_FT_PLAIN');
SELECT bp_test.wb_end(bp_test.u('JA_FT_PLAIN'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_RECONCILING')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_RECONCILING', 'ref-rc'), 'published', 'AC-50 JA_RECONCILING');
SELECT bp_test.wb_end(bp_test.u('JA_RECONCILING'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_QUARANTINED')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_QUARANTINED', 'ref-qr'), 'recorded_state_kept', 'AC-50 JA_QUARANTINED');
SELECT bp_test.wb_end(bp_test.u('JA_QUARANTINED'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_FT_MISMATCH')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_FT_MISMATCH', 'ref-fm'), 'recorded_state_kept', 'AC-50 JA_FT_MISMATCH');
SELECT bp_test.wb_end(bp_test.u('JA_FT_MISMATCH'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_CANCELLED_AFTER_SEND')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_CANCELLED_AFTER_SEND', 'ref-ca'), 'recorded_state_kept', 'AC-50 JA_CANCELLED_AFTER_SEND');
SELECT bp_test.wb_end(bp_test.u('JA_CANCELLED_AFTER_SEND'));
COMMIT;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_PUBLISHED')::text);
SELECT bp_test.assert_eq(bp_test.late('JA_PUBLISHED', 'ref-published-1'), 'already_recorded', 'AC-50 same ref again');
SELECT bp_test.assert_eq(bp_test.late('JA_PUBLISHED', 'ref-different'), 'duplicate_post', 'AC-50 different ref');
SELECT bp_test.assert_eq((SELECT count(*) FROM record_late_published(bp_test.pa('JB_UNKNOWN', 1), 'ref-b', NULL)), 0::bigint, 'AC-50 another tenant''s attempt');
SELECT bp_test.wb_end(bp_test.u('JA_PUBLISHED'));
COMMIT;

\c - postgres
SELECT bp_test.assert_true(j.state = 'published' AND j.platform_post_id IS NOT NULL AND a.status = 'published', 'AC-50 ' || n || ' is published with a post and a published attempt')
  FROM unnest(ARRAY['JA_LATE_QUEUED', 'JA_UNKNOWN', 'JA_FT_PLAIN', 'JA_RECONCILING']) n
  JOIN publish_jobs j ON j.id = bp_test.u(n)
  JOIN publish_attempts a ON a.id = bp_test.latest_attempt(n);
SELECT bp_test.assert_unchanged('ac50');
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM platform_posts WHERE publish_job_id = bp_test.u(n)), 'AC-50 a post exists for ' || n)
  FROM unnest(ARRAY['JA_QUARANTINED', 'JA_FT_MISMATCH', 'JA_CANCELLED_AFTER_SEND']) n;
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM audit_events WHERE event_type = 'publish_job.late_published' AND entity_id = bp_test.u(n)), 'AC-50 late_published audit row for ' || n)
  FROM unnest(ARRAY['JA_QUARANTINED', 'JA_FT_MISMATCH', 'JA_CANCELLED_AFTER_SEND']) n;
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM audit_events WHERE event_type = 'publish_job.duplicate_post_detected' AND entity_id = bp_test.u('JA_PUBLISHED')), 'AC-50 duplicate_post_detected audit row');
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM escalation_events WHERE reason_code = 'dead_letter' AND subject_id = bp_test.u('JA_PUBLISHED')), 'AC-50 dead_letter escalation for the duplicate');
SELECT bp_test.pass('AC-50');
