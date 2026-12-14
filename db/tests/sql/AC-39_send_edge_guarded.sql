-- covers: AC-39
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-39 The send edge (E01) is guarded (SPEC §3.4). Cases (a)-(h), plus (i): an authorisation written
-- after the deadline but before the judge time J (spec change a12a34a) does not authorise a send.
\c - postgres
-- a live lease for the cases that need one without a claim (a fixture-style setup, replica mode)
SET session_replication_role = replica;
UPDATE publish_jobs SET lease_owner = 'fixture-owner', lease_until = now() + interval '1 hour' WHERE id = bp_test.u('JA_AT_MAX');
RESET session_replication_role;

\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
-- (a), (b), (e): the claim and the updates are one transaction (D-5: the claim binds this transaction only)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-39 claim JA_DUE');
-- (a)
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_DUE')), 'BP003', 'AC-39a attempt_count unchanged', 'transition_guard_failed: E01 raises attempt_count by exactly one', bp_test.u('JA_DUE'));
-- (b)
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 2, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_DUE')), 'BP003', 'AC-39b attempt_count + 2', 'transition_guard_failed: E01 raises attempt_count by exactly one', bp_test.u('JA_DUE'));
ROLLBACK;
-- (c) JA_AT_MAX holds a live fixture lease; the worker binds to it
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_AT_MAX')::text);
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_AT_MAX')), 'BP003', 'AC-39c job at max_attempts', 'transition_guard_failed: E01 raises attempt_count by exactly one', bp_test.u('JA_AT_MAX'));
ROLLBACK;
-- (d) an expired lease. D-5 makes this stronger: a worker cannot bind to an expired lease at all, so the unbound worker's UPDATE touches no row. The
-- original rule (E01 needs a LIVE lease) is shown for a worker that is bound and whose lease then expires inside its transaction.
BEGIN;
SELECT bp_test.su_exec(format('UPDATE publish_jobs SET lease_owner = bp_lease_digest(%L) WHERE id = %L', 'qa-expired-lease-owner-nonce', bp_test.u('JA_EXPIRED_LEASE')));
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_EXPIRED_LEASE'), 'qa-expired-lease-owner-nonce')), 0::bigint,
                         'AC-39d the expired lease cannot be bound');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_EXPIRED_LEASE'))), 0::bigint,
                         'AC-39d the unbound worker touches no row of an expired-lease job');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_EXPIRED_LEASE')::text);
SELECT bp_test.su_exec(format('UPDATE publish_jobs SET lease_until = now() - interval ''1 second'' WHERE id = %L', bp_test.u('JA_EXPIRED_LEASE')));
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_EXPIRED_LEASE')), 'BP003', 'AC-39d expired lease', 'transition_guard_failed: E01 needs a live claim lease', bp_test.u('JA_EXPIRED_LEASE'));
ROLLBACK;
-- (e) a post for the job exists earlier in the transaction
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-39e claim JA_DUE');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id, source, platform_post_ref, published_at)
        VALUES (%L, %L, %L, %L, %L, 'automated', 'ref-39e', now())$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_DUE'), bp_test.u('CV_A'))), 1::bigint, 'AC-39e post inserted');
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_DUE')), 'BP003', 'AC-39e a post exists', 'transition_guard_failed: a post is already recorded', bp_test.u('JA_DUE'));
ROLLBACK;

-- (f) valid update, COMMIT without an attempt insert -> BP003 at commit, with the intent-row message, and nothing kept
-- (the footprint and the state are read as the superuser: an unbound worker sees no row, so an assertion made as the worker would pass vacuously)
\c - postgres
SELECT bp_test.footprint(bp_test.u('JA_DUE')) AS fp_f \gset
\c - bp_test_worker
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE'), 130, bp_test.nonce('n1')), 1::bigint, 'AC-39f claim and valid E01');
\set ON_ERROR_STOP off
COMMIT;
\set ON_ERROR_STOP 1
SELECT bp_test.assert_eq(:'LAST_ERROR_SQLSTATE'::text, 'BP003'::text, 'AC-39f commit without an attempt fails with BP003');
SELECT bp_test.assert_true(:'LAST_ERROR_MESSAGE' LIKE 'transition_guard_failed: job % entered sending without its intent row%', 'AC-39f the commit-time message names the missing intent row: ' || :'LAST_ERROR_MESSAGE');
\c - postgres
SELECT bp_test.assert_eq(state, 'queued', 'AC-39f the job is still queued') FROM publish_jobs WHERE id = bp_test.u('JA_DUE');
SELECT bp_test.assert_eq(bp_test.footprint(bp_test.u('JA_DUE')), :'fp_f', 'AC-39f the failed commit left nothing behind (job row, attempts, audit, posts, reconciliation, escalations)');

-- (g) valid update plus the attempt
\c - bp_test_worker
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE'), 130, bp_test.nonce('n1')), 1::bigint, 'AC-39g claim and valid E01');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_DUE'), 120), 1::bigint, 'AC-39g attempt insert');
COMMIT;
\c - postgres
SELECT bp_test.assert_eq(state, 'sending', 'AC-39g the job is sending') FROM publish_jobs WHERE id = bp_test.u('JA_DUE');

-- (h) scheduled in the future, claimed by fixture
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_FUTURE_CLAIMED')::text);
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_FUTURE_CLAIMED')), 'BP003', 'AC-39h scheduled_for in the future', 'transition_guard_failed: E01 before the scheduled slot', bp_test.u('JA_FUTURE_CLAIMED'));
ROLLBACK;

-- (i) an authorisation after the deadline but before J = deadline + propagation delay
\c - postgres
SET session_replication_role = replica;
SELECT bp_test.fx_audit(j.tenant_id, j.workspace_id, 'publish_job.unknown_resolved', 'user', bp_test.u('uA_approver'), 'publish_job', j.id,
       jsonb_build_object('outcome', 'not_published', 'publish_attempt_id', a.id::text, 'note', 'SYNTHETIC early authorisation'),
       a.call_deadline_at + interval '1 second')
  FROM publish_jobs j JOIN publish_attempts a ON a.publish_job_id = j.id AND a.attempt_no = j.attempt_count
 WHERE j.id = bp_test.u('JA_LATE_QUEUED');
-- remove the earlier (valid) authorisation of that job so that only the early one counts
DELETE FROM audit_events WHERE entity_id = bp_test.u('JA_LATE_QUEUED') AND event_type = 'publish_job.unknown_resolved' AND detail->>'note' <> 'SYNTHETIC early authorisation';
UPDATE publish_jobs SET lease_owner = 'fixture-owner', lease_until = now() + interval '1 hour' WHERE id = bp_test.u('JA_LATE_QUEUED');
RESET session_replication_role;
\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_LATE_QUEUED')::text);
SELECT bp_test.expect_error_clean(format('UPDATE publish_jobs SET state = %L, attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L', 'sending', bp_test.u('JA_LATE_QUEUED')),
                            'BP003', 'AC-39i authorisation before J does not authorise', 'transition_guard_failed: no human re-send authorisation', bp_test.u('JA_LATE_QUEUED'));
ROLLBACK;
\c - postgres
SELECT bp_test.pass('AC-39');
