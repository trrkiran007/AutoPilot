-- covers: AC-01
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-01 Claim a due publish job (SPEC §3.1).
-- Given JA_DUE (tA, queued, no schedule, no lease), as worker with no app.tenant_id,
-- claim_publish_job returns exactly (JA_DUE, tA, wsA1) and leases it for 60 s.
\c - postgres
SELECT version AS v0 FROM publish_jobs WHERE id = bp_test.u('JA_DUE') \gset

\c - bp_test_worker
SELECT clock_timestamp() AS t0 \gset
DO $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  PERFORM bp_test.assert_true(current_setting('app.tenant_id', true) IS NULL
                              OR current_setting('app.tenant_id', true) = '', 'AC-01 precondition: no tenant context');
  FOR r IN SELECT * FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60) LOOP
    n := n + 1;
    PERFORM bp_test.assert_eq(r.job_id,       bp_test.u('JA_DUE'), 'AC-01 job_id');
    PERFORM bp_test.assert_eq(r.tenant_id,    bp_test.u('tA'),     'AC-01 tenant_id');
    PERFORM bp_test.assert_eq(r.workspace_id, bp_test.u('wsA1'),   'AC-01 workspace_id');
    PERFORM bp_test.assert_eq(ARRAY(SELECT k FROM jsonb_object_keys(to_jsonb(r)) k ORDER BY k),
                              ARRAY['job_id', 'tenant_id', 'workspace_id'], 'AC-01 exactly three columns');
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-01 exactly one row');
END $$;

\c - postgres
SELECT clock_timestamp() AS t1 \gset
SELECT bp_test.assert_true(
         lease_owner = bp_lease_digest(bp_test.nonce('n1'))
         AND state = 'queued'
         AND version = :v0
         AND lease_until BETWEEN :'t0'::timestamptz + interval '59 seconds' AND :'t1'::timestamptz + interval '61 seconds',
         'AC-01 row: lease_owner, lease_until about 60 s ahead, state queued, version unchanged')
  FROM publish_jobs WHERE id = bp_test.u('JA_DUE');

SELECT bp_test.pass('AC-01');
