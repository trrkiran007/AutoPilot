-- covers: AC-94
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-94 Bound means confined, whatever the role (SPEC §2.14.6 N3). A transaction with an execution context gets BP007 from the API lookups and the
-- app/operator guard functions, also for a login that is both app and worker (the dual login) and for a worker login that also holds the operator role.
\c - postgres
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_wo') THEN
    CREATE ROLE bp_test_wo LOGIN NOSUPERUSER NOBYPASSRLS IN ROLE brandpilot_worker, brandpilot_operator;
  END IF;
END $$;
SELECT bp_test.pj_json(bp_test.u('JA_UNKNOWN')) AS unk_before \gset

CREATE FUNCTION bp_test.t_ac94(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE fn text; e text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    $$SELECT * FROM memberships_for_user('00000000-0000-0000-0000-000000000000'::uuid)$$,
    $$SELECT * FROM memberships_for_user('$$ || bp_test.u('uA_owner') || $$'::uuid)$$,
    $$SELECT * FROM resolve_session('\x00'::bytea)$$,
    $$SELECT * FROM resolve_user_by_email_hash('\x00'::bytea)$$,
    $$SELECT * FROM resolve_invitation('\x00'::bytea)$$,
    $$SELECT * FROM resolve_external_link('\x00'::bytea)$$,
    $$SELECT * FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_A1')$$,
    $$SELECT * FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_B1')$$,
    $$SELECT * FROM resolve_unknown_publish_job('$$ || bp_test.u('JA_UNKNOWN') || $$', 1, '$$ || bp_test.u('uA_admin') || $$', 'not_published', NULL, 'checked it')$$,
    $$SELECT * FROM resolve_unknown_publish_job('$$ || bp_test.u('JB_UNKNOWN') || $$', 1, '$$ || bp_test.u('uA_admin') || $$', 'not_published', NULL, 'checked it')$$,
    $$SELECT * FROM cancel_unknown_publish_job('$$ || bp_test.u('JA_UNKNOWN') || $$', 1, '$$ || bp_test.u('uA_admin') || $$', 'reason')$$,
    $$SELECT * FROM cancel_unknown_publish_job('$$ || bp_test.u('JB_UNKNOWN') || $$', 1, '$$ || bp_test.u('uA_admin') || $$', 'reason')$$] LOOP
    e := bp_test.error_text(fn);
    IF e IS NULL OR e NOT LIKE 'BP007|worker_context_violation:%' THEN
      RAISE EXCEPTION 'FAIL %: expected BP007 worker_context_violation from <%> but got <%>', p_label, left(fn, 60), coalesce(e, 'no error');
    END IF;
  END LOOP;
END $f$;

-- the dual login, bound by a claim
\c - bp_test_dual
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-94 the dual login claims a tA job');
SELECT bp_test.t_ac94('AC-94 dual, bound to tA');
ROLLBACK;
-- ... bound by a bind, and after a failed bind (nothing bound: the lookups work again)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('wrong'))), 0::bigint, 'AC-94 a failed bind binds nothing');
SELECT bp_test.assert_eq((SELECT count(*) FROM memberships_for_user(bp_test.u('uA_owner'))) > 0, true, 'AC-94 control: unbound, the dual login gets its rows');
ROLLBACK;
-- control: unbound, memberships_for_user returns rows (the dual login is the app too)
SELECT bp_test.assert_true((SELECT count(*) FROM memberships_for_user(bp_test.u('uA_owner'))) > 0, 'AC-94 control: unbound dual, memberships_for_user returns its rows');
-- the control is a new transaction after a bound one
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n2'), 60)), 1::bigint, 'AC-94 bound to tB');
SELECT bp_test.t_ac94('AC-94 dual, bound to tB');
ROLLBACK;
SELECT bp_test.assert_true((SELECT count(*) FROM memberships_for_user(bp_test.u('uA_owner'))) > 0, 'AC-94 the next transaction is unbound again: the lookup works');

-- a worker login that is also an operator: the operator functions refuse while bound
\c - bp_test_wo
SELECT bp_test.assert_true(bp_test.error_text(format('SELECT * FROM operator_locate_publish_job(%L)', bp_test.u('JA_QUARANTINED'))) IS NULL, 'AC-94 control: unbound, operator_locate_publish_job does not refuse (a worker session sees no row without a binding)');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-94 the worker-operator login claims');
SELECT bp_test.assert_true(bp_test.error_text(format('SELECT * FROM operator_locate_publish_job(%L)', bp_test.u('JA_QUARANTINED'))) LIKE 'BP007|worker_context_violation:%', 'AC-94 operator_locate_publish_job while bound');
SELECT bp_test.assert_true(bp_test.error_text(format('SELECT * FROM operator_release_quarantined_job(%L, %L, %L)', bp_test.u('JA_QUARANTINED'), 'oncall-1', 'try')) LIKE 'BP007|worker_context_violation:%', 'AC-94 operator_release_quarantined_job while bound');
SELECT bp_test.assert_true(bp_test.error_text(format('SELECT * FROM operator_cancel_publish_job(%L, %L, %L)', bp_test.u('JA_QUARANTINED'), 'oncall-1', 'try')) LIKE 'BP007|worker_context_violation:%', 'AC-94 operator_cancel_publish_job while bound');
ROLLBACK;

-- the operator proper, unbound: still works (AC-34 and AC-87 cover the functions in full)
\c - bp_test_operator
SELECT bp_test.assert_eq((SELECT count(*) FROM operator_locate_publish_job(bp_test.u('JA_QUARANTINED'))), 1::bigint, 'AC-94 control: the operator locates a job');

\c - postgres
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_UNKNOWN')), :'unk_before', 'AC-94 nothing changed on JA_UNKNOWN');
DROP OWNED BY bp_test_wo; DROP ROLE bp_test_wo;
SELECT bp_test.pass('AC-94');
