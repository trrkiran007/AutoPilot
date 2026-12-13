-- covers: AC-11
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-11 Claim a generic job (SPEC §2.4.3, §3.1).
\c - postgres
SELECT version AS v0 FROM jobs WHERE id = bp_test.jid('GA_QUEUED') \gset
SELECT bp_test.snap_take('ac11', 'jobs',
  ARRAY(SELECT bp_test.jid(n) FROM unnest(ARRAY['GA_FUTURE', 'GA_BACKOFF', 'GA_RUNNING_LEASED', 'GA_RUNNING_EXPIRED', 'GA_SUCCEEDED']) n));

\c - bp_test_worker
SELECT clock_timestamp() AS t0 \gset
DO $$
DECLARE
  r record;
  n integer := 0;
  v0 integer;
BEGIN
  FOR r IN SELECT * FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 120) LOOP
    n := n + 1;
    PERFORM bp_test.assert_eq(r.job_id,       bp_test.jid('GA_QUEUED'), 'AC-11 job_id');
    PERFORM bp_test.assert_eq(r.tenant_id,    bp_test.u('tA'),          'AC-11 tenant_id');
    PERFORM bp_test.assert_eq(r.workspace_id, bp_test.u('wsA1'),        'AC-11 workspace_id');
    PERFORM bp_test.assert_eq(r.kind,         'capability_probe'::text, 'AC-11 kind');
    PERFORM bp_test.assert_eq(ARRAY(SELECT k FROM jsonb_object_keys(to_jsonb(r)) k ORDER BY k),
                              ARRAY['claimed_version', 'job_id', 'kind', 'tenant_id', 'workspace_id'], 'AC-11 five columns');
    PERFORM set_config('bp_test.claimed_version', r.claimed_version::text, false);
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-11 exactly one row');
END $$;
SELECT current_setting('bp_test.claimed_version')::integer AS cv \gset

\c - postgres
SELECT clock_timestamp() AS t1 \gset
SELECT bp_test.assert_true(
         state = 'running' AND version = :v0 + 1 AND :cv = :v0 + 1
         AND started_at BETWEEN :'t0'::timestamptz AND :'t1'::timestamptz
         AND lease_owner = bp_lease_digest(bp_test.nonce('n1'))
         AND lease_until BETWEEN :'t0'::timestamptz + interval '119 seconds' AND :'t1'::timestamptz + interval '121 seconds',
         'AC-11 running, started_at = now(), lease set about 120 s ahead, version + 1 = claimed_version')
  FROM jobs WHERE id = bp_test.jid('GA_QUEUED');

\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid(n), bp_test.nonce('n2'), 120)), 0::bigint, 'AC-11 zero rows for ' || n)
  FROM unnest(ARRAY['GA_FUTURE', 'GA_BACKOFF', 'GA_RUNNING_LEASED', 'GA_RUNNING_EXPIRED', 'GA_SUCCEEDED']) n;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job('job_doesnotexist0001', bp_test.nonce('n2'), 120)), 0::bigint, 'AC-11 zero rows for a random id');

\c - postgres
SELECT bp_test.assert_unchanged('ac11');
SELECT bp_test.pass('AC-11');
