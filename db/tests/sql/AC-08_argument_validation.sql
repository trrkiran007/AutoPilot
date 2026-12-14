-- covers: AC-08
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-08 Argument validation (SPEC §2.4 and §3.1). Every bad argument raises 22023, the error text is
-- the same whether the job ID exists or not, and no row changes.
\c - postgres
SELECT bp_test.snap_take('ac08', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text, bp_test.u('JA_RECONCILING')::text]);
SELECT bp_test.snap_take('ac08', 'jobs', ARRAY[bp_test.jid('GA_QUEUED')]);

\c - bp_test_worker
DO $$
DECLARE
  v_ok     text := quote_literal(bp_test.nonce('n8'));
  v_pairs  text[] := ARRAY[
    ARRAY[v_ok, '29'], ARRAY[v_ok, '601'], ARRAY[v_ok, 'NULL'],            -- p_lease_seconds out of range, null
    ARRAY['''short''', '60'],                                               -- p_owner too short
    ARRAY[quote_literal(repeat('a', 129)), '60'],                           -- 129 characters
    ARRAY['''nonce with a space 0123456789''', '60'],                       -- contains a space
    ARRAY['NULL', '60']];                                                   -- null owner
  v_pair   text[];
  v_fn     text;
  v_idx    text;   -- an ID that exists
  v_idy    text;   -- an ID that does not
  v_e1     text;
  v_e2     text;
  v_lim    text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['claim_publish_job', 'claim_reconcile_job', 'claim_job'] LOOP
    IF v_fn = 'claim_job' THEN
      v_idx := quote_literal(bp_test.jid('GA_QUEUED'));
      v_idy := quote_literal('job_doesnotexist0001');
    ELSE
      v_idx := quote_literal(bp_test.u(CASE v_fn WHEN 'claim_reconcile_job' THEN 'JA_RECONCILING' ELSE 'JA_DUE' END));
      v_idy := quote_literal(gen_random_uuid());
    END IF;
    FOREACH v_pair SLICE 1 IN ARRAY v_pairs LOOP
      v_e1 := bp_test.error_text(format('SELECT * FROM %s(%s, %s, %s)', v_fn, v_idx, v_pair[1], v_pair[2]));
      v_e2 := bp_test.error_text(format('SELECT * FROM %s(%s, %s, %s)', v_fn, v_idy, v_pair[1], v_pair[2]));
      PERFORM bp_test.assert_true(v_e1 LIKE '22023|%', format('AC-08 %s(%s,%s) raises 22023, got %s', v_fn, v_pair[1], v_pair[2], v_e1));
      PERFORM bp_test.assert_eq(v_e1, v_e2, format('AC-08 %s same error text for existing and unknown id', v_fn));
    END LOOP;
    -- null id
    PERFORM bp_test.expect_error(format('SELECT * FROM %s(NULL, %s, 60)', v_fn, v_ok) ||
                                 '', '22023', 'AC-08 ' || v_fn || ' null id');
  END LOOP;
  -- claim_job: an id that is not job_<10..40 alphanumerics>
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_job(%L, %s, 60)', 'bad', v_ok), '22023', 'AC-08 claim_job bad id');
  PERFORM bp_test.expect_error(format('SELECT * FROM claim_job(%L, %s, 60)', 'job_short', v_ok), '22023', 'AC-08 claim_job short id');

  -- limits
  FOREACH v_lim IN ARRAY ARRAY['0', '501', 'NULL'] LOOP
    PERFORM bp_test.expect_error(format('SELECT * FROM due_reconcile_job_ids(%s)', v_lim), '22023', 'AC-08 due_reconcile_job_ids limit ' || v_lim);
    PERFORM bp_test.expect_error(format('SELECT * FROM sweep_expired_job_leases(%s)', v_lim), '22023', 'AC-08 sweep_expired_job_leases limit ' || v_lim);
  END LOOP;
  FOREACH v_lim IN ARRAY ARRAY['0', '101', 'NULL'] LOOP
    PERFORM bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(%s, %s, 60)', v_lim, v_ok), '22023', 'AC-08 lease_due_publish_jobs limit ' || v_lim);
  END LOOP;
  FOREACH v_pair SLICE 1 IN ARRAY v_pairs LOOP
    PERFORM bp_test.expect_error(format('SELECT * FROM lease_due_publish_jobs(10, %s, %s)', v_pair[1], v_pair[2]), '22023',
                                 format('AC-08 lease_due_publish_jobs(%s,%s)', v_pair[1], v_pair[2]));
  END LOOP;
END $$;

\c - postgres
SELECT bp_test.assert_unchanged('ac08');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE lease_owner = bp_lease_digest(bp_test.nonce('n8'))), 0::bigint,
                         'AC-08 no row was leased by any invalid call');
SELECT bp_test.pass('AC-08');
