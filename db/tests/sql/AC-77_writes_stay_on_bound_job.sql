-- covers: AC-77
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-77 Writes stay on the bound job (SPEC §2.12.5 step 3, §3.8). A worker bound to JA_DUE cannot write another job of
-- its own tenant, whatever the statement, and cannot write a job of the other kind.
\c - postgres
SELECT bp_test.clone_pj('JA_DUE', 'JA_DUE2');
SELECT bp_test.snap_take('ac77', 'publish_jobs', ARRAY[bp_test.u('JA_DUE2')::text, bp_test.u('JA_FUTURE')::text, bp_test.u('JA_PAUSED')::text, bp_test.u('JB_DUE')::text]);
SELECT bp_test.snap_take('ac77', 'jobs', ARRAY[bp_test.jid('GA_RUNNING_LEASED')::text, bp_test.jid('GA_QUEUED')::text]);
SELECT count(*) AS att_before FROM publish_attempts \gset
SELECT count(*) AS post_before FROM platform_posts \gset
SELECT count(*) AS esc_before FROM escalation_events \gset

\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-77 bound to JA_DUE');

SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE2')),
                            'BP007', 'AC-77 UPDATE of JA_DUE2 (same tenant)', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'queued', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_PAUSED')),
                            'BP007', 'AC-77 E05 of another job of the same tenant', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET version = version + 1 WHERE tenant_id = %L$q$, bp_test.u('tA')),
                            'BP007', 'AC-77 a tenant-wide UPDATE that reaches other jobs', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$INSERT INTO publish_attempts (tenant_id, publish_job_id, attempt_no, status, call_deadline_at)
                                       VALUES (%L, %L, 1, 'sending', now() + interval '120 seconds')$q$, bp_test.u('tA'), bp_test.u('JA_DUE2')),
                            'BP007', 'AC-77 INSERT publish_attempts for JA_DUE2', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
                                       VALUES (%L, %L, %L, %L, %L, 'automated', 'ref-77', now())$q$,
                                    bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_DUE2'), bp_test.u('CV_A')),
                            'BP007', 'AC-77 INSERT platform_posts for JA_DUE2', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE jobs SET progress_done = 1 WHERE id = %L$q$, bp_test.jid('GA_RUNNING_LEASED')),
                            'BP007', 'AC-77 UPDATE jobs (the other kind) of the same tenant', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE jobs SET state = 'cancelled', version = version + 1 WHERE id = %L$q$, bp_test.jid('GA_QUEUED')),
                            'BP007', 'AC-77 J3 of a queued jobs row', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE jobs SET progress_done = 1 WHERE tenant_id = %L$q$, bp_test.u('tA')),
                            'BP007', 'AC-77 a tenant-wide UPDATE of jobs', 'worker_context_violation: not the bound job');

-- escalation_events: confined by RLS only. Own tenant works, the other tenant is 42501.
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
                                                          VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('JA_DUE'))),
                         1::bigint, 'AC-77 INSERT escalation_events for tA succeeds');
SELECT bp_test.expect_error(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
                                       VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)$q$, bp_test.u('tB'), bp_test.u('wsB1'), bp_test.u('JB_DUE')),
                            '42501', 'AC-77 INSERT escalation_events for tB');
-- a new publish_jobs row is confined to the bound tenant by RLS only
SELECT bp_test.expect_error(format($q$INSERT INTO publish_jobs (tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id, content_hash,
                                                              approval_request_id, connected_account_id, format, idempotency_key)
                                       VALUES (%L, %L, %L, %L, %L, %L, %L, %L, 'image', %L)$q$,
                                    bp_test.u('tB'), bp_test.u('wsB1'), bp_test.u('PR_B'), bp_test.u('CI_B'), bp_test.u('CV_B'),
                                    md5('fx-b-1') || md5('fx-b-2'), bp_test.u('AR_B_APPROVED'), bp_test.u('CA_B1'), md5('ac77') || md5('k:ac77')),
                            '42501', 'AC-77 INSERT publish_jobs for tB');

-- the bound job itself is still writable: E04 on JA_DUE
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-77 control: the bound job is writable');
ROLLBACK;

-- the other way round: bound to a generic job, every publish_jobs write is refused, the bound jobs row is writable
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), 'synthetic-owner-ga_running_leased')), 1::bigint, 'AC-77 bound to GA_RUNNING_LEASED');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP007', 'AC-77 UPDATE publish_jobs while bound to a jobs row', 'worker_context_violation: not the bound job');
SELECT bp_test.expect_error(format($q$UPDATE jobs SET progress_done = 1 WHERE id = %L$q$, bp_test.jid('GA_QUEUED')),
                            'BP007', 'AC-77 UPDATE of another jobs row', 'worker_context_violation: not the bound job');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE jobs SET progress_done = 1 WHERE id = %L$q$, bp_test.jid('GA_RUNNING_LEASED'))), 1::bigint,
                         'AC-77 control: the bound jobs row is writable');
ROLLBACK;

\c - postgres
SELECT bp_test.assert_unchanged('ac77');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_attempts), :att_before::bigint, 'AC-77 no attempt row was written');
SELECT bp_test.assert_eq((SELECT count(*) FROM platform_posts), :post_before::bigint, 'AC-77 no post row was written');
SELECT bp_test.assert_eq((SELECT count(*) FROM escalation_events), :esc_before::bigint, 'AC-77 the escalation row was rolled back with the transaction');
SELECT bp_test.pass('AC-77');
