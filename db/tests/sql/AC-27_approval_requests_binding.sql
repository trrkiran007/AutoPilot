-- covers: AC-27
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-27 Approval requests keep their binding (SPEC §2.7 approval_requests_guard, §3.3).
-- A1: the spec gives the app no column privilege on content_hash, content_version_id or requested_by
-- (§2.9), so for the app the privilege check (42501) can fire before the trigger (BP004). Both are
-- accepted for the app; the owner holds every privilege, so for it BP004 is required.
\c - postgres
SELECT bp_test.snap_take('ac27', 'approval_requests', ARRAY[bp_test.u('AR_A_PENDING')::text, bp_test.u('AR_A_REJECTED')::text, bp_test.u('AR_A_APPROVED')::text]);
CREATE FUNCTION bp_test.t_ac27_immutable(p_strict boolean) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_sql text;
BEGIN
  FOREACH v_sql IN ARRAY ARRAY[
    format('UPDATE approval_requests SET content_hash = %L WHERE id = %L', repeat('a', 64), bp_test.u('AR_A_PENDING')),
    format('UPDATE approval_requests SET content_version_id = %L WHERE id = %L', gen_random_uuid(), bp_test.u('AR_A_PENDING')),
    format('UPDATE approval_requests SET requested_by = %L WHERE id = %L', bp_test.u('uA_owner'), bp_test.u('AR_A_PENDING')),
    format('UPDATE approval_requests SET workspace_id = %L WHERE id = %L', bp_test.u('wsA2'), bp_test.u('AR_A_PENDING')),
    format('UPDATE approval_requests SET requested_at = now() - interval ''1 day'' WHERE id = %L', bp_test.u('AR_A_PENDING'))] LOOP
    IF p_strict THEN
      PERFORM bp_test.expect_error(v_sql, 'BP004', 'AC-27 owner: ' || v_sql);
    ELSE
      PERFORM bp_test.expect_error_any(v_sql, ARRAY['42501', 'BP004'], 'AC-27 ' || current_user || ': ' || v_sql);
    END IF;
  END LOOP;
END $f$;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac27_immutable(false);
-- allowed moves
SELECT bp_test.assert_eq(bp_test.rows_affected(format(
  'UPDATE approval_requests SET status = %L, decided_at = now(), decided_by = %L, version = version + 1 WHERE id = %L',
  'approved', bp_test.u('uA_approver'), bp_test.u('AR_A_PENDING'))), 1::bigint, 'AC-27 pending -> approved');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(
  'UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'superseded', bp_test.u('AR_A_PENDING'))), 1::bigint,
  'AC-27 approved -> superseded');
-- forbidden moves
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'approved', bp_test.u('AR_A_REJECTED')),
                            'BP001', 'AC-27 rejected -> approved');
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'pending', bp_test.u('AR_A_REJECTED')),
                            'BP001', 'AC-27 rejected -> pending');
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'rejected', bp_test.u('AR_A_APPROVED')),
                            'BP001', 'AC-27 approved -> rejected');
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'pending', bp_test.u('AR_A_APPROVED')),
                            'BP001', 'AC-27 approved -> pending');
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L, version = version + 1 WHERE id = %L', 'approved', bp_test.u('AR_A_PENDING')),
                            'BP001', 'AC-27 superseded -> approved');
SELECT bp_test.expect_error(format('DELETE FROM approval_requests WHERE id = %L', bp_test.u('AR_A_REJECTED')), '42501', 'AC-27 app DELETE');

\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('UPDATE approval_requests SET status = %L WHERE id = %L', 'withdrawn', bp_test.u('AR_A_APPROVED')), '42501', 'AC-27 worker UPDATE');
SELECT bp_test.expect_error(format('DELETE FROM approval_requests WHERE id = %L', bp_test.u('AR_A_APPROVED')), '42501', 'AC-27 worker DELETE');

-- the trigger itself, for a caller that holds the column privilege: the table owner. A fresh pending row first.
\c - postgres
SET session_replication_role = replica;
UPDATE approval_requests SET status = 'pending', decided_at = NULL, decided_by = NULL WHERE id = bp_test.u('AR_A_PENDING');
RESET session_replication_role;
\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac27_immutable(true);

\c - postgres
SELECT bp_test.assert_true(status = 'rejected', 'AC-27 AR_A_REJECTED is still rejected') FROM approval_requests WHERE id = bp_test.u('AR_A_REJECTED');
SELECT bp_test.pass('AC-27');
