-- covers: AC-10
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-10 The reconciler claim's fixed state set (SPEC §2.4.2, §3.1).
\c - postgres
SELECT version AS v_exp FROM publish_jobs WHERE id = bp_test.u('JA_SENDING_EXPIRED') \gset
SELECT bp_test.snap_take('ac10', 'publish_jobs',
  ARRAY(SELECT bp_test.u(n)::text FROM unnest(ARRAY['JA_SENDING_LIVE', 'JA_DUE', 'JA_UNKNOWN', 'JA_RATE_DUE', 'JA_RECONCILING_NOT_DUE']) n));

\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 60)), 1::bigint,
                         'AC-10 reconciling job: one row');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_SENDING_EXPIRED'), bp_test.nonce('n1'), 60)), 1::bigint,
                         'AC-10 sending job with an expired lease: one row');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(x, bp_test.nonce('n1'), 60)), 0::bigint, 'AC-10 zero rows for ' || x)
  FROM (SELECT bp_test.u(n) AS x FROM unnest(ARRAY['JA_SENDING_LIVE', 'JA_DUE', 'JA_UNKNOWN', 'JA_RATE_DUE', 'JA_RECONCILING_NOT_DUE']) n) q;

\c - postgres
SELECT bp_test.assert_true(state = 'reconciling' AND lease_owner = bp_lease_digest(bp_test.nonce('n1')), 'AC-10 JA_RECONCILING stays reconciling and is leased')
  FROM publish_jobs WHERE id = bp_test.u('JA_RECONCILING');
SELECT bp_test.assert_true(state = 'reconciling' AND version = :v_exp + 1, 'AC-10 JA_SENDING_EXPIRED became reconciling, version + 1')
  FROM publish_jobs WHERE id = bp_test.u('JA_SENDING_EXPIRED');
SELECT bp_test.assert_unchanged('ac10');
SELECT bp_test.pass('AC-10');
