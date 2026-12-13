-- covers: AC-17
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-17 RLS still applies after a claim (SPEC §3.1): tenant isolation. The definer function bypasses
-- RLS for its own lookup only; nothing leaks to the caller, the caller's app.tenant_id is untouched, and (SPEC §2.12) what the
-- caller sees after a claim is exactly the bound job's tenant.
\c - bp_test_worker
DO $$
DECLARE v_before text; v_after text;
BEGIN
  v_before := current_setting('app.tenant_id', true);
  PERFORM count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60);
  v_after := current_setting('app.tenant_id', true);
  PERFORM bp_test.assert_true(v_before IS NOT DISTINCT FROM v_after, 'AC-17 app.tenant_id unchanged by a claim (no context)');
END $$;

-- a NEW transaction with no context: the worker sees no row (the claim's binding ended with its transaction)
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-17 no context: zero visible publish_jobs after the claim');
SELECT bp_test.assert_eq((SELECT count(*) FROM jobs), 0::bigint, 'AC-17 no context: zero visible jobs');

-- a transaction bound by a claim: the claimed job is visible and nothing of the other tenant is
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n3'), 60)), 0::bigint, 'AC-17 JA_DUE is leased already (n1): zero rows, no context');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-17 a zero-row claim binds nothing: nothing is visible');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 1::bigint, 'AC-17 the lease holder re-binds');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), 1::bigint, 'AC-17 bound to tA: the claimed job is visible');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JB_DUE'))), 0::bigint,
                         'AC-17 an UPDATE of tB''s job while bound to tA touches zero rows');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-17 bound to tA: no tB row is visible');
SELECT bp_test.expect_error(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JB_DUE'), bp_test.nonce('n2')), 'BP007',
                            'AC-17 a second claim in the bound transaction (an other-tenant due job) is refused', 'worker_context_violation');
ROLLBACK;
-- the other-tenant claim, in its own transaction: succeeds by design (D-5), and the worker is then bound to tB only
BEGIN;
DO $$
DECLARE v_before text; v_after text; v_n bigint;
BEGIN
  v_before := current_setting('app.tenant_id', true);
  SELECT count(*) INTO v_n FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n2'), 60);
  PERFORM bp_test.assert_eq(v_n, 1::bigint, 'AC-17 the claim of an other-tenant due job succeeds by design (D-5)');
  v_after := current_setting('app.tenant_id', true);
  PERFORM bp_test.assert_eq(v_before, v_after, 'AC-17 app.tenant_id unchanged by a claim (context tA)');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint,
                            'AC-17 straight after claiming a tB job no tA row is visible');
END $$;
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint, 'AC-17 in a new statement too');
COMMIT;

\c - postgres
SELECT bp_test.pass('AC-17');
