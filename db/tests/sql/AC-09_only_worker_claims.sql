-- covers: AC-09
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-09 Only the worker claims (SPEC §3.1). app, operator and an outsider get 42501 on every
-- function of §2.4; PUBLIC has no EXECUTE on any of them.
\c - postgres
CREATE FUNCTION bp_test.t_ac09_calls() RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_n text := quote_literal(bp_test.nonce('n9'));
BEGIN
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %s, 60)', bp_test.u('JA_DUE'), v_n), '42501', 'AC-09 claim_publish_job ' || current_user);
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_reconcile_job(%L, %s, 60)', bp_test.u('JA_RECONCILING'), v_n), '42501', 'AC-09 claim_reconcile_job ' || current_user);
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_job(%L, %s, 60)', bp_test.jid('GA_QUEUED'), v_n), '42501', 'AC-09 claim_job ' || current_user);
  PERFORM bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(10, %s, 60)', v_n), '42501', 'AC-09 lease_due_publish_jobs ' || current_user);
  PERFORM bp_test.expect_error('SELECT * FROM sweep_expired_job_leases(10)', '42501', 'AC-09 sweep_expired_job_leases ' || current_user);
  PERFORM bp_test.expect_error('SELECT * FROM due_reconcile_job_ids(10)', '42501', 'AC-09 due_reconcile_job_ids ' || current_user);
END $f$;

\c - bp_test_app
SELECT bp_test.t_ac09_calls();
\c - bp_test_operator
SELECT bp_test.t_ac09_calls();
\c - bp_test_outsider
SELECT bp_test.t_ac09_calls();
\c - bp_test_dual
-- a login that is app AND worker holds the worker's EXECUTE: it is allowed to call (and is refused later at write time, AC-32)
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n9'), 60)), 1::bigint,
                         'AC-09 control: a worker-member can claim');

\c - postgres
SELECT bp_test.assert_true(NOT has_function_privilege('public', f::regprocedure, 'EXECUTE'), 'AC-09 PUBLIC has no EXECUTE on ' || f)
  FROM unnest(ARRAY['claim_publish_job(uuid,text,integer)', 'claim_reconcile_job(uuid,text,integer)',
                    'claim_job(text,text,integer)', 'lease_due_publish_jobs(integer,text,integer)',
                    'sweep_expired_job_leases(integer)', 'due_reconcile_job_ids(integer)']) f;
SELECT bp_test.assert_true(NOT has_function_privilege(r, f::regprocedure, 'EXECUTE'), 'AC-09 ' || r || ' has no EXECUTE on ' || f)
  FROM unnest(ARRAY['brandpilot_app', 'brandpilot_operator', 'brandpilot_guard']) r,
       unnest(ARRAY['claim_publish_job(uuid,text,integer)', 'claim_reconcile_job(uuid,text,integer)',
                    'claim_job(text,text,integer)', 'lease_due_publish_jobs(integer,text,integer)',
                    'sweep_expired_job_leases(integer)', 'due_reconcile_job_ids(integer)']) f;
SELECT bp_test.assert_true(has_function_privilege('brandpilot_worker', f::regprocedure, 'EXECUTE'), 'AC-09 worker has EXECUTE on ' || f)
  FROM unnest(ARRAY['claim_publish_job(uuid,text,integer)', 'claim_reconcile_job(uuid,text,integer)',
                    'claim_job(text,text,integer)', 'lease_due_publish_jobs(integer,text,integer)',
                    'sweep_expired_job_leases(integer)', 'due_reconcile_job_ids(integer)']) f;
SELECT bp_test.pass('AC-09');
