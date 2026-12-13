-- covers: AC-17
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-17 RLS still applies after a claim (SPEC §3.1): tenant isolation. The definer function bypasses
-- RLS for its own lookup only; nothing leaks to the caller, and the caller's context is untouched.
\c - bp_test_worker
DO $$
DECLARE v_before text; v_after text;
BEGIN
  v_before := current_setting('app.tenant_id', true);
  PERFORM count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60);
  v_after := current_setting('app.tenant_id', true);
  PERFORM bp_test.assert_true(v_before IS NOT DISTINCT FROM v_after, 'AC-17 app.tenant_id unchanged by a claim (no context)');
END $$;

-- a NEW transaction with no context: the worker sees no row
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-17 no context: zero visible publish_jobs after the claim');
SELECT bp_test.assert_eq((SELECT count(*) FROM jobs), 0::bigint, 'AC-17 no context: zero visible jobs');

SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), 1::bigint, 'AC-17 under tA the claimed job is visible');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JB_DUE'))), 0::bigint,
                         'AC-17 an UPDATE of tB''s job under tA touches zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-17 under tA no tB row is visible');
DO $$
DECLARE v_before text; v_after text; v_n bigint;
BEGIN
  v_before := current_setting('app.tenant_id', true);
  SELECT count(*) INTO v_n FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n2'), 60);   -- a claim of tB's job under tA
  PERFORM bp_test.assert_eq(v_n, 1::bigint, 'AC-17 the claim of an other-tenant due job succeeds by design (D-5)');
  v_after := current_setting('app.tenant_id', true);
  PERFORM bp_test.assert_eq(v_before, v_after, 'AC-17 app.tenant_id unchanged by a claim (context tA)');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint,
                            'AC-17 still no tB row visible straight after claiming one');
END $$;
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-17 in a new statement too');

\c - postgres
SELECT bp_test.pass('AC-17');
