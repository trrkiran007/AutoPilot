-- covers: AC-04
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-04 Another tenant's due job, with the wrong context set (SPEC §3.1, decisions D-5 and D-5 owner condition).
-- A worker whose app.tenant_id says tA claims tB's due job BY ID: the claim returns tB as the job's tenant and binds the
-- transaction to tB. The worker's app.tenant_id is ignored and left alone; tA's rows are invisible; a guarded write raises BP007
-- (before the owner condition the row was merely invisible, now the mismatch is refused outright).
\c - bp_test_worker
BEGIN;
SELECT bp_test.as_tenant('tA');
DO $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN SELECT * FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n1'), 60) LOOP
    n := n + 1;
    PERFORM bp_test.assert_eq(r.tenant_id, bp_test.u('tB'), 'AC-04 claim returns the job''s own tenant');
    PERFORM bp_test.assert_eq(r.job_id, bp_test.u('JB_DUE'), 'AC-04 job_id');
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-04 exactly one row');
  PERFORM bp_test.assert_eq(current_setting('app.tenant_id'), bp_test.u('tA')::text,
                            'AC-04 app.tenant_id is still tA after the claim');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint,
                            'AC-04 no tA row is visible: the worker is bound to tB, whatever app.tenant_id says');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JB_DUE')), 1::bigint,
                            'AC-04 the claimed tB job is visible: the binding, not app.tenant_id, decides');
END $$;
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JB_DUE')), 'BP007',
                            'AC-04 a guarded write with app.tenant_id = tA while bound to tB', 'worker_context_violation');
COMMIT;

\c - postgres
SELECT bp_test.assert_true(lease_owner = bp_lease_digest(bp_test.nonce('n1')), 'AC-04 JB_DUE is leased to the claimer')
  FROM publish_jobs WHERE id = bp_test.u('JB_DUE');
SELECT bp_test.pass('AC-04');
