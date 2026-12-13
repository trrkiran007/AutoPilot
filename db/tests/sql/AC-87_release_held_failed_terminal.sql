-- covers: AC-87
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-87 A held failed_terminal job (tenant_mismatch) is released only by platform staff (D-6, edge E23; SPEC §2.6, §2.8.5).
\c - postgres
SELECT bp_test.snap_take('ac87', 'publish_jobs', ARRAY[bp_test.u('JA_FT_MISMATCH')::text]);
SELECT count(*) AS out_before FROM outbox_events WHERE event_type = 'publish_job.state_changed' AND aggregate_id = bp_test.u('JA_FT_MISMATCH') \gset
SELECT count(*) AS aud_before FROM audit_events WHERE entity_id = bp_test.u('JA_FT_MISMATCH') AND event_type = 'publish_job.operator_released' \gset

-- app: every update is BP005
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'queued', last_error = NULL, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')), 'BP005', 'AC-87 app E23 attempt');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')), 'BP005', 'AC-87 app same-state update');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'cancelled', version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')), 'BP005', 'AC-87 app cancel');

-- worker: unbound it cannot even see the row (zero rows); bound to it (through a lease the fixture gives it) every update is BP005
\c - postgres
SELECT bp_test.su_exec(format($q$UPDATE publish_jobs SET lease_owner = bp_lease_digest(%L), lease_until = now() + interval '1 hour' WHERE id = %L$q$, bp_test.nonce('held'), bp_test.u('JA_FT_MISMATCH'))) AS _x \gset
SELECT bp_test.snap_take('ac87b', 'publish_jobs', ARRAY[bp_test.u('JA_FT_MISMATCH')::text]);
\c - bp_test_worker
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'queued', last_error = NULL, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH'))), 0::bigint, 'AC-87 unbound worker: zero rows');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_FT_MISMATCH'), bp_test.nonce('held'))), 1::bigint, 'AC-87 fixture: the worker is bound to the held job');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'queued', last_error = NULL, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')), 'BP005', 'AC-87 bound worker E23 attempt');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')), 'BP005', 'AC-87 bound worker same-state update');
ROLLBACK;
\c - postgres
SELECT bp_test.assert_unchanged('ac87b');
SELECT bp_test.su_exec(format($q$UPDATE publish_jobs SET lease_owner = NULL, lease_until = NULL WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH'))) AS _y \gset
SELECT bp_test.assert_unchanged('ac87');

-- operator: cancel is BP409, release works
\c - bp_test_operator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format($q$SELECT * FROM operator_cancel_publish_job(%L, 'oncall-7', 'synthetic cancel')$q$, bp_test.u('JA_FT_MISMATCH')), 'BP409', 'AC-87 operator cancel is refused');
-- an ordinary failed_terminal job (no tenant_mismatch) is not releasable
SELECT bp_test.expect_error(format($q$SELECT * FROM operator_release_quarantined_job(%L, 'oncall-7', 'synthetic release')$q$, bp_test.u('JA_FT_PLAIN')), 'BP409', 'AC-87 a plain failed_terminal job is not releasable');
SELECT bp_test.expect_error(format($q$SELECT * FROM operator_release_quarantined_job(%L, 'oncall-7', 'synthetic release')$q$, bp_test.u('JA_PAUSED')), 'BP409', 'AC-87 a paused job is not releasable');
-- a different tenant's context finds nothing
SELECT bp_test.as_tenant('tB');
SELECT bp_test.assert_eq((SELECT count(*) FROM operator_release_quarantined_job(bp_test.u('JA_FT_MISMATCH'), 'oncall-7', 'synthetic release')), 0::bigint, 'AC-87 under tenant tB the job is not found');
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT state FROM operator_release_quarantined_job(bp_test.u('JA_FT_MISMATCH'), 'oncall-7', 'synthetic release')), 'queued', 'AC-87 release returns queued');

\c - postgres
SELECT bp_test.assert_true(state = 'queued' AND last_error IS NULL AND lease_owner IS NULL AND lease_until IS NULL AND attempt_count = 1, 'AC-87 queued, last_error null, no lease, attempt_count kept')
  FROM publish_jobs WHERE id = bp_test.u('JA_FT_MISMATCH');
SELECT bp_test.assert_eq((SELECT count(*) FROM audit_events WHERE entity_id = bp_test.u('JA_FT_MISMATCH') AND event_type = 'publish_job.operator_released'), :aud_before::bigint + 1, 'AC-87 one operator_released audit row');
SELECT bp_test.assert_true(detail->>'previous_state' = 'failed_terminal' AND detail->>'db_session_user' = 'bp_test_operator' AND detail->>'operator_ref' = 'oncall-7',
                           'AC-87 the audit detail has previous_state, db_session_user and operator_ref')
  FROM audit_events WHERE entity_id = bp_test.u('JA_FT_MISMATCH') AND event_type = 'publish_job.operator_released' ORDER BY seq DESC LIMIT 1;
SELECT bp_test.assert_eq((SELECT count(*) FROM outbox_events WHERE event_type = 'publish_job.state_changed' AND aggregate_id = bp_test.u('JA_FT_MISMATCH')), :out_before::bigint + 1, 'AC-87 one publish_job.state_changed outbox row');
-- a released job is an ordinary queued job: the worker claims it (it reconciles first, attempt_count > 0, but E01 needs a human re-send authorisation)
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_FT_MISMATCH'), bp_test.nonce('n9'), 60)), 1::bigint, 'AC-87 the released job is claimable');
SELECT bp_test.expect_error(format($q$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = %L$q$, bp_test.u('JA_FT_MISMATCH')),
                            'BP003', 'AC-87 a re-send still needs a human authorisation');
ROLLBACK;

\c - postgres
SELECT bp_test.pass('AC-87');
