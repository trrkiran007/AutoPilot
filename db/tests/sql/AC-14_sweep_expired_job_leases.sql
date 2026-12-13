-- covers: AC-14
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-14 The sweep interrupts expired generic jobs (SPEC §2.4.5, §3.1).
\c - postgres
SELECT version AS v_exp FROM jobs WHERE id = bp_test.jid('GA_RUNNING_EXPIRED') \gset
SELECT bp_test.snap_take('ac14', 'jobs', ARRAY[bp_test.jid('GA_RUNNING_LEASED')]);

\c - bp_test_worker
DO $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN SELECT * FROM sweep_expired_job_leases(10) LOOP
    n := n + 1;
    PERFORM bp_test.assert_eq(r.job_id,    bp_test.jid('GA_RUNNING_EXPIRED'), 'AC-14 swept job id');
    PERFORM bp_test.assert_eq(r.tenant_id, bp_test.u('tA'),                   'AC-14 swept tenant');
    PERFORM bp_test.assert_eq(ARRAY(SELECT k FROM jsonb_object_keys(to_jsonb(r)) k ORDER BY k),
                              ARRAY['job_id', 'tenant_id'], 'AC-14 two columns');
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-14 exactly the expired job is returned');
END $$;

\c - postgres
SELECT bp_test.assert_true(state = 'failed' AND error->>'code' = 'interrupted' AND lease_owner IS NULL AND lease_until IS NULL
                           AND version = :v_exp + 1 AND finished_at IS NOT NULL,
                           'AC-14 swept row: failed, interrupted, no lease, version + 1, finished_at set')
  FROM jobs WHERE id = bp_test.jid('GA_RUNNING_EXPIRED');
SELECT bp_test.assert_unchanged('ac14');   -- GA_RUNNING_LEASED untouched

-- a completion write fenced on the OLD claimed_version now updates nothing
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.rows_affected(format(
  $q$UPDATE jobs SET state = 'succeeded', result = '{}', finished_at = now(), lease_owner = NULL, lease_until = NULL, version = version + 1
      WHERE id = %L AND state = 'running' AND version = %s$q$, bp_test.jid('GA_RUNNING_EXPIRED'), :v_exp)), 0::bigint,
  'AC-14 a late completion fenced on the old version updates zero rows');

\c - postgres
SELECT bp_test.pass('AC-14');
