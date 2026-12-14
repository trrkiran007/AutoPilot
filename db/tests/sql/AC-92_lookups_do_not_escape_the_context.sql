-- covers: AC-92
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-92 Lookup functions do not escape the context (SPEC §2.14.4, F3).
CREATE FUNCTION bp_test.t_ac92_revoked(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE r text; fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    $$SELECT * FROM memberships_for_user('00000000-0000-0000-0000-000000000000'::uuid)$$,
    $$SELECT * FROM resolve_session('\x00'::bytea)$$,
    $$SELECT * FROM resolve_user_by_email_hash('\x00'::bytea)$$,
    $$SELECT * FROM resolve_invitation('\x00'::bytea)$$,
    $$SELECT * FROM resolve_external_link('\x00'::bytea)$$] LOOP
    PERFORM bp_test.expect_error(fn, '42501', p_label || ': ' || left(fn, 40));
  END LOOP;
END $f$;

CREATE FUNCTION bp_test.t_ac92_bound(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE fn text; e text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    $$SELECT * FROM memberships_for_user('00000000-0000-0000-0000-000000000000'::uuid)$$,
    $$SELECT * FROM resolve_session('\x00'::bytea)$$,
    $$SELECT * FROM resolve_user_by_email_hash('\x00'::bytea)$$,
    $$SELECT * FROM resolve_invitation('\x00'::bytea)$$,
    $$SELECT * FROM resolve_external_link('\x00'::bytea)$$,
    $$SELECT * FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_A1')$$] LOOP
    e := bp_test.error_text(fn);
    IF e IS NULL OR e NOT LIKE 'BP007|%' THEN RAISE EXCEPTION 'FAIL %: expected BP007 from <%> but got <%>', p_label, left(fn, 50), coalesce(e, 'no error'); END IF;
  END LOOP;
END $f$;

\c - bp_test_worker
SELECT bp_test.t_ac92_revoked('AC-92 worker unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_A1')), 1::bigint, 'AC-92 unbound: resolve_connected_account (webhook routing) returns the tA account');
SELECT bp_test.assert_eq((SELECT count(*) FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_B1')), 1::bigint, 'AC-92 unbound: and the tB account (routing needs both before a claim)');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-92 worker claims a tA job');
SELECT bp_test.t_ac92_revoked('AC-92 worker bound to tA');
SELECT bp_test.expect_error($q$SELECT * FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_A1')$q$, 'BP007', 'AC-92 bound: a tA account', 'worker_context_violation: resolve_connected_account runs before a claim');
SELECT bp_test.expect_error($q$SELECT * FROM resolve_connected_account('instagram', 'SYNTH-IG-CA_B1')$q$, 'BP007', 'AC-92 bound: a tB account', 'worker_context_violation: resolve_connected_account runs before a claim');
SELECT bp_test.expect_error($q$SELECT * FROM resolve_connected_account('instagram', 'nobody')$q$, 'BP007', 'AC-92 bound: an unknown account too (no oracle)');
ROLLBACK;
-- the dual login (app AND worker), restored (round 9; dropped in f0cddcf, see README): it is a worker SESSION, so bound it gets BP007 from the
-- six lookups (AC-94 in full); unbound it holds the app's EXECUTE on the five, as the spec's AC-94 control says. (The first version of this
-- block expected 42501 from the dual login for the five: wrong, since the dual login is also the app.)
\c - bp_test_dual
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-92 the dual login claims');
SELECT bp_test.t_ac92_bound('AC-92 dual login, bound');
ROLLBACK;
SELECT bp_test.assert_true((SELECT count(*) FROM memberships_for_user(bp_test.u('uA_owner'))) > 0, 'AC-92 dual login, unbound: memberships_for_user works (it holds the app EXECUTE)');

-- the app keeps them
\c - bp_test_app
SELECT bp_test.assert_true(has_function_privilege('brandpilot_app', 'memberships_for_user(uuid)', 'EXECUTE') AND has_function_privilege('brandpilot_app', 'resolve_session(bytea)', 'EXECUTE')
  AND has_function_privilege('brandpilot_app', 'resolve_user_by_email_hash(bytea)', 'EXECUTE') AND has_function_privilege('brandpilot_app', 'resolve_invitation(bytea)', 'EXECUTE')
  AND has_function_privilege('brandpilot_app', 'resolve_external_link(bytea)', 'EXECUTE'), 'AC-92 the app still holds EXECUTE on the five');
SELECT count(*) FROM memberships_for_user('00000000-0000-0000-0000-000000000000'::uuid);
SELECT count(*) FROM resolve_session('\x00'::bytea);
SELECT count(*) FROM resolve_user_by_email_hash('\x00'::bytea);
SELECT count(*) FROM resolve_invitation('\x00'::bytea);
SELECT count(*) FROM resolve_external_link('\x00'::bytea);

-- self-check item 13 (round 9: an exact allowlist; the harness's definer helpers are taken from the worker logins first)
\c - postgres
SELECT bp_test.helpers_to_workers(false);
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 the self-check passes on the finished migration');
-- a new definer function owned by a superuser, executable by the worker (here through PUBLIC, the default)
CREATE SCHEMA qa_f3;
CREATE FUNCTION qa_f3.qa_f3_leak() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ SELECT 1 $$;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%qa_f3_leak%', 'AC-92 a superuser-owned definer function the worker can execute: BP901: ' || coalesce(bp_test.error_text('SELECT security_self_check()'), 'no error'));
REVOKE EXECUTE ON FUNCTION qa_f3.qa_f3_leak() FROM PUBLIC;
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 not executable by the worker any more: the self-check passes');
GRANT EXECUTE ON FUNCTION qa_f3.qa_f3_leak() TO brandpilot_worker;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%qa_f3_leak%', 'AC-92 and granted to the worker explicitly: BP901');
DROP SCHEMA qa_f3 CASCADE;
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 clean again');
SELECT bp_test.pass('AC-92');
