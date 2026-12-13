-- covers: AC-26
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-26 Approval events cannot be forged (SPEC §2.7 approval_events_authz, §3.3).
\c - postgres
SELECT bp_test.snap_take('ac26', 'approval_events', ARRAY[bp_test.u('AE_A_1')::text]);
-- INSERT text for approval_events on AR_A_PENDING
CREATE FUNCTION bp_test.ae_ins(p_kind text, p_actor uuid, p_link uuid, p_tenant text DEFAULT 'tA') RETURNS text
LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO approval_events (tenant_id, approval_request_id, action, actor_kind, actor_ref, external_link_id, note)
                   VALUES (%L, %L, 'commented', %L, %L, %L, 'SYNTHETIC')$q$,
                bp_test.u(p_tenant), bp_test.u('AR_A_PENDING'), p_kind, p_actor, p_link)
$$;

\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(bp_test.ae_ins('system', NULL, NULL), '42501', 'AC-26 worker has no INSERT on approval_events');

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
DO $$
DECLARE r approval_events%ROWTYPE;
BEGIN
  INSERT INTO approval_events (tenant_id, approval_request_id, action, actor_kind, note, occurred_at)
  VALUES (bp_test.u('tA'), bp_test.u('AR_A_PENDING'), 'commented', 'system', 'SYNTHETIC', timestamptz '2000-01-01 00:00:00+00')
  RETURNING * INTO r;
  PERFORM bp_test.assert_eq(r.occurred_at, now(), 'AC-26 occurred_at is forced to now()');
END $$;
SELECT bp_test.expect_error(bp_test.ae_ins('user', bp_test.u('uB_admin'), NULL), 'BP006', 'AC-26 user who is not a member of the tenant');
SELECT bp_test.expect_error(bp_test.ae_ins('user', bp_test.u('uA_revoked'), NULL), 'BP006', 'AC-26 user with a revoked membership');
SELECT bp_test.expect_error(bp_test.ae_ins('user', gen_random_uuid(), NULL), 'BP006', 'AC-26 unknown user');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.ae_ins('user', bp_test.u('uA_approver'), NULL)), 1::bigint, 'AC-26 a member may be the actor');
-- external: the link must belong to THIS approval request
SELECT bp_test.expect_error(bp_test.ae_ins('external', NULL, bp_test.u('ELINK_A_APPROVED')), 'BP006', 'AC-26 external with a link of a different approval request');
SELECT bp_test.expect_error(bp_test.ae_ins('external', NULL, gen_random_uuid()), 'BP006', 'AC-26 external with an unknown link');
SELECT bp_test.expect_error(bp_test.ae_ins('external', NULL, NULL), 'BP006', 'AC-26 external with no link');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.ae_ins('external', NULL, bp_test.u('ELINK_A_PENDING'))), 1::bigint, 'AC-26 external with the right link');
-- tenant isolation
SELECT bp_test.expect_error(bp_test.ae_ins('system', NULL, NULL, 'tB'), '42501', 'AC-26 insert for another tenant violates RLS');
-- append-only
SELECT bp_test.expect_error(format('UPDATE approval_events SET note = %L WHERE id = %L', 'x', bp_test.u('AE_A_1')), '42501', 'AC-26 app UPDATE');
SELECT bp_test.expect_error(format('DELETE FROM approval_events WHERE id = %L', bp_test.u('AE_A_1')), '42501', 'AC-26 app DELETE');

\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(bp_test.ae_ins('system', NULL, NULL), 'BP006', 'AC-26 the table owner is caller class other');
SELECT bp_test.expect_error(format('UPDATE approval_events SET note = %L WHERE id = %L', 'x', bp_test.u('AE_A_1')), '42501', 'AC-26 owner UPDATE', 'append-only or immutable table');
SELECT bp_test.expect_error(format('DELETE FROM approval_events WHERE id = %L', bp_test.u('AE_A_1')), '42501', 'AC-26 owner DELETE', 'append-only or immutable table');
SELECT bp_test.expect_error('TRUNCATE approval_events', '42501', 'AC-26 owner TRUNCATE', 'append-only or immutable table');

\c - postgres
SELECT bp_test.assert_unchanged('ac26');
SELECT bp_test.pass('AC-26');
