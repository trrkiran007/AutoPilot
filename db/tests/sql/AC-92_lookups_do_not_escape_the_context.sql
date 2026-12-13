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
-- the dual login is a worker session: it gets the same refusals
\c - bp_test_dual
SELECT bp_test.t_ac92_revoked('AC-92 dual login');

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

-- self-check item 13
\c - postgres
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 the self-check passes on the finished migration');
GRANT EXECUTE ON FUNCTION memberships_for_user(uuid) TO brandpilot_worker;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%memberships_for_user%', 'AC-92 a worker grant on memberships_for_user: BP901 naming the function: ' || coalesce(bp_test.error_text('SELECT security_self_check()'), 'no error'));
REVOKE EXECUTE ON FUNCTION memberships_for_user(uuid) FROM brandpilot_worker;
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 revoked again: the self-check passes');
GRANT EXECUTE ON FUNCTION resolve_session(bytea) TO brandpilot_worker;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%resolve_session%', 'AC-92 a worker grant on resolve_session: BP901');
REVOKE EXECUTE ON FUNCTION resolve_session(bytea) FROM brandpilot_worker;
-- a new definer function owned by a superuser, executable by the worker (here through PUBLIC, the default)
CREATE FUNCTION public.qa_f3_leak() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$ SELECT 1 $$;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%qa_f3_leak%', 'AC-92 a superuser-owned definer function the worker can execute: BP901: ' || coalesce(bp_test.error_text('SELECT security_self_check()'), 'no error'));
REVOKE EXECUTE ON FUNCTION public.qa_f3_leak() FROM PUBLIC;
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 not executable by the worker any more: the self-check passes');
GRANT EXECUTE ON FUNCTION public.qa_f3_leak() TO brandpilot_worker;
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE 'BP901|%qa_f3_leak%', 'AC-92 and granted to the worker explicitly: BP901');
DROP FUNCTION public.qa_f3_leak();
SELECT bp_test.assert_eq(bp_test.error_text('SELECT security_self_check()'), NULL, 'AC-92 clean again');
SELECT bp_test.pass('AC-92');
