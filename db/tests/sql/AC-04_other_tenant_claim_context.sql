-- covers: AC-04
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-04 Another tenant's due job, with the wrong context set (SPEC §3.1, decision D-5).
-- A worker whose context says tA claims tB's due job BY ID: the claim returns tB as the job's
-- tenant, leaves the worker's context alone, and tA still cannot see the row.
\c - bp_test_worker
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
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JB_DUE')), 0::bigint,
                            'AC-04 under tA, JB_DUE is invisible');
END $$;

\c - postgres
SELECT bp_test.assert_true(lease_owner = bp_test.nonce('n1'), 'AC-04 JB_DUE is leased to the claimer')
  FROM publish_jobs WHERE id = bp_test.u('JB_DUE');
SELECT bp_test.pass('AC-04');
