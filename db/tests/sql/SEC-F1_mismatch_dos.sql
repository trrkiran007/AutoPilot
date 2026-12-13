-- covers: SEC-F1
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- SEC-F1 (bp-security F-1, High; SPEC AC-59, AC-60: BP006 for the reserved code) One tenant must not be able to halt the scheduler sweep for every tenant.
-- Part 1: neither app nor worker can put last_error.code = 'tenant_mismatch' on a due job. The mark is the
--         guard's own; only the worker's quarantine edge (E03) writes it.
-- Part 2: a due row that is already marked (made here by superuser surgery, standing for any legacy or buggy
--         row) is invisible to every claim and listing: lease_due_publish_jobs still leases tenant B's due job
--         and does not raise, claim_publish_job and claim_reconcile_job return zero rows and raise nothing,
--         due_reconcile_job_ids does not list it, and the marked row is left untouched.
-- Written from the finding text; passes only once the F-1 fix is in the migration.

-- ---- Part 1: the mark cannot be written by app or worker
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET last_error = %L::jsonb WHERE id = %L$q$, '{"code":"tenant_mismatch"}', bp_test.u('JA_DUE')),
  ARRAY['BP006'], 'SEC-F1 app, same-state update setting tenant_mismatch', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET state = 'paused', version = version + 1, last_error = %L::jsonb WHERE id = %L$q$, '{"code":"tenant_mismatch"}', bp_test.u('JA_DUE')),
  ARRAY['BP006'], 'SEC-F1 app, E04 setting tenant_mismatch', bp_test.u('JA_DUE'));

\c - bp_test_worker
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_DUE')::text);
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET last_error = %L::jsonb WHERE id = %L$q$, '{"code":"tenant_mismatch"}', bp_test.u('JA_DUE')),
  ARRAY['BP006'], 'SEC-F1 worker, same-state update setting tenant_mismatch', bp_test.u('JA_DUE'));
SELECT bp_test.expect_rejected_clean(format($q$UPDATE publish_jobs SET state = 'rate_limited', version = version + 1, last_error = %L::jsonb WHERE id = %L$q$, '{"code":"tenant_mismatch"}', bp_test.u('JA_DUE')),
  ARRAY['BP006'], 'SEC-F1 worker, E04 setting tenant_mismatch', bp_test.u('JA_DUE'));
ROLLBACK;
-- the worker's own quarantine edge still works (E03 is the one legitimate writer of the mark)
BEGIN;
SELECT bp_test.wb(bp_test.u('JA_SOON')::text);
SELECT bp_test.assert_eq(bp_test.rows_affected(format($q$UPDATE publish_jobs SET state = 'quarantined', version = version + 1, last_error = %L::jsonb WHERE id = %L$q$,
  '{"code":"tenant_mismatch","category":"integrity"}', bp_test.u('JA_SOON'))), 1::bigint, 'SEC-F1 control: worker E03 quarantines a job');
ROLLBACK;

-- ---- Part 2: a marked due row does not stop the sweep
\c - postgres
SET session_replication_role = replica;
UPDATE publish_jobs SET last_error = '{"code":"tenant_mismatch","category":"integrity"}'::jsonb WHERE id IN (bp_test.u('JA_DUE'), bp_test.u('JA_RECONCILING'));
RESET session_replication_role;
SELECT bp_test.snap_take('f1', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text, bp_test.u('JA_RECONCILING')::text]);

\c - bp_test_worker
SELECT bp_test.no_tenant();
DO $$
DECLARE v uuid[];
BEGIN
  BEGIN
    SELECT array_agg(job_id) INTO v FROM lease_due_publish_jobs(100, bp_test.nonce('sweep'), 60);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL SEC-F1 lease_due_publish_jobs raised % (%): one marked row stops the sweep for every tenant', SQLSTATE, SQLERRM;
  END;
  PERFORM bp_test.assert_true(v @> ARRAY[bp_test.u('JB_DUE')], 'SEC-F1 tenant B''s due job was leased although tenant A has a marked due row');
  PERFORM bp_test.assert_true(v @> ARRAY[bp_test.u('JA_RATE_DUE'), bp_test.u('JA_RETRY_DUE')], 'SEC-F1 the other due jobs of tenant A were leased too');
  PERFORM bp_test.assert_true(NOT (v @> ARRAY[bp_test.u('JA_DUE')]), 'SEC-F1 the marked job was not leased');
END $$;
SELECT bp_test.assert_eq(bp_test.outcome(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JA_DUE'), bp_test.nonce('c1'))),
                         'rows=0', 'SEC-F1 claim_publish_job on a marked row: zero rows, no error (no context)');
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.outcome(format('SELECT * FROM claim_publish_job(%L, %L, 60)', bp_test.u('JA_DUE'), bp_test.nonce('c2'))),
                         'rows=0', 'SEC-F1 claim_publish_job on a marked row: zero rows, no error (tenant A)');
SELECT bp_test.assert_eq(bp_test.outcome(format('SELECT * FROM claim_reconcile_job(%L, %L, 60)', bp_test.u('JA_RECONCILING'), bp_test.nonce('c3'))),
                         'rows=0', 'SEC-F1 claim_reconcile_job on a marked row: zero rows, no error');
SELECT bp_test.no_tenant();
DO $$
DECLARE v uuid[];
BEGIN
  BEGIN
    SELECT array_agg(x) INTO v FROM due_reconcile_job_ids(100) x;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL SEC-F1 due_reconcile_job_ids raised % (%)', SQLSTATE, SQLERRM;
  END;
  PERFORM bp_test.assert_true(NOT (v @> ARRAY[bp_test.u('JA_RECONCILING')]), 'SEC-F1 due_reconcile_job_ids does not list the marked job');
  PERFORM bp_test.assert_true(v @> ARRAY[bp_test.u('JA_RECON_FOR_MARKER'), bp_test.u('JB_RECONCILING')], 'SEC-F1 due_reconcile_job_ids still lists the other reconcilable jobs');
END $$;

\c - postgres
SELECT bp_test.assert_unchanged('f1');
SELECT bp_test.assert_true(lease_owner IS NOT NULL, 'SEC-F1 tenant B''s due job holds the sweep lease') FROM publish_jobs WHERE id = bp_test.u('JB_DUE');
SELECT bp_test.pass('SEC-F1');
