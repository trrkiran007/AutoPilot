-- covers: AC-75
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-75(c) The owner check (SPEC §2.12.5 step 4, §3.8). The context's owner_digest must equal the job's lease_owner on
-- every W edge out of a leased state. A fixture makes them differ (as superuser, session_replication_role = replica
-- for the setup only, here through bp_test.su_exec in the worker's own transaction), and E01, E04 and E10 each
-- raise BP003 "lease held by another claim". Controls: with the nonces equal the same edges are allowed.
-- Parts (a) takeover and (b) expiry while bound are in sh/AC-75_stale_workers.sh (they need real waiting).
\c - postgres
SELECT bp_test.clone_pj('JA_DUE', 'JA_DUE2');

\c - bp_test_worker
-- controls: equal nonces, E04 of a queued job and E10 of a sending job both work (rolled back)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-75c control: claim');
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 1::bigint, 'AC-75c control: E04 with equal nonces works');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_SENDING_LIVE'), 'synthetic-owner-ja_sending_live')), 1::bigint, 'AC-75c control: bind the sending job');
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'failed_terminal', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_SENDING_LIVE'))),
                         1::bigint, 'AC-75c control: E10 with equal nonces works');
ROLLBACK;

-- (c1) the context's nonce differs from the lease owner: E04 and E01
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-75c1 claim');
SELECT bp_test.assert_eq(bp_test.su_exec(format($q$UPDATE worker_execution_contexts SET owner_digest = %L WHERE xact_id = pg_current_xact_id()$q$, bp_lease_digest(bp_test.nonce('other')))), 1::bigint,
                         'AC-75c1 fixture: the context nonce now differs from the lease owner');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP003', 'AC-75c1 E04', 'transition_guard_failed: lease held by another claim');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP003', 'AC-75c1 E01', 'transition_guard_failed: lease held by another claim');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'cancelled', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP003', 'AC-75c1 E08 from queued', 'transition_guard_failed: lease held by another claim');
ROLLBACK;

-- (c2) E10 out of sending
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_SENDING_LIVE'), 'synthetic-owner-ja_sending_live')), 1::bigint, 'AC-75c2 bind the sending job');
SELECT bp_test.assert_eq(bp_test.su_exec(format($q$UPDATE worker_execution_contexts SET owner_digest = %L WHERE xact_id = pg_current_xact_id()$q$, bp_lease_digest(bp_test.nonce('other')))), 1::bigint,
                         'AC-75c2 fixture: the context nonce now differs from the lease owner');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'failed_terminal', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_SENDING_LIVE')),
                            'BP003', 'AC-75c2 E10', 'transition_guard_failed: lease held by another claim');
ROLLBACK;

-- (c3) the other way round: the context is right and the JOB's lease owner is somebody else's
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-75c3 claim');
SELECT bp_test.assert_eq(bp_test.su_exec(format($q$UPDATE publish_jobs SET lease_owner = bp_lease_digest(%L) WHERE id = %L$q$, bp_test.nonce('someone-else'), bp_test.u('JA_DUE'))), 1::bigint,
                         'AC-75c3 fixture: the job lease now belongs to somebody else');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_DUE')),
                            'BP003', 'AC-75c3 E04', 'transition_guard_failed: lease held by another claim');
ROLLBACK;

-- (c4) the same for a generic job: a J2 completion by a context whose nonce is not the lease owner
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), 'synthetic-owner-ga_running_leased')), 1::bigint, 'AC-75c4 bind the running job');
SELECT bp_test.assert_eq(bp_test.su_exec(format($q$UPDATE worker_execution_contexts SET owner_digest = %L WHERE xact_id = pg_current_xact_id()$q$, bp_lease_digest(bp_test.nonce('other')))), 1::bigint,
                         'AC-75c4 fixture: the context nonce now differs from the lease owner');
SELECT bp_test.expect_error(format($q$UPDATE jobs SET state = 'succeeded', result = '{}', finished_at = now(), lease_owner = NULL, lease_until = NULL, version = version + 1 WHERE id = %L$q$,
                                   bp_test.jid('GA_RUNNING_LEASED')), 'BP003', 'AC-75c4 J2', 'transition_guard_failed: lease held by another claim');
ROLLBACK;

\c - postgres
SELECT bp_test.pass('AC-75');
