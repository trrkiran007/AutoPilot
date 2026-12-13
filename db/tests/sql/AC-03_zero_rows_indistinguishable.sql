-- covers: AC-03
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-03 Zero rows are indistinguishable (SPEC §3.1): data half. The "no message at all" half is
-- sh/AC-03_zero_rows_no_messages.sh. A random UUID, a not-yet-due job, a leased job, a job in a
-- state that cannot be claimed, a quarantined job, an other-tenant job: every one is zero rows,
-- no error, and the row is not changed. Tried with no tenant context and again under tA.
\c - postgres
SELECT bp_test.snap_take('ac03', 'publish_jobs',
  ARRAY(SELECT bp_test.u(n)::text FROM unnest(ARRAY['JA_FUTURE', 'JA_NOT_DUE', 'JA_LEASED', 'JA_SENDING_LIVE',
        'JA_UNKNOWN', 'JA_PUBLISHED', 'JA_CANCELLED', 'JA_QUARANTINED', 'JA_FT_MISMATCH', 'JB_FUTURE']) n));

\c - bp_test_worker
DO $$
DECLARE
  v_ids  uuid[] := ARRAY[gen_random_uuid()]
                   || ARRAY(SELECT bp_test.u(n) FROM unnest(ARRAY['JA_FUTURE', 'JA_NOT_DUE', 'JA_LEASED',
                        'JA_SENDING_LIVE', 'JA_UNKNOWN', 'JA_PUBLISHED', 'JA_CANCELLED', 'JA_QUARANTINED',
                        'JA_FT_MISMATCH', 'JB_FUTURE']) n);
  v_id   uuid;
  v_ctx  text;
  v_n    bigint;
BEGIN
  FOREACH v_ctx IN ARRAY ARRAY['', bp_test.u('tA')::text] LOOP
    PERFORM set_config('app.tenant_id', v_ctx, false);
    FOREACH v_id IN ARRAY v_ids LOOP
      PERFORM bp_test.assert_eq(bp_test.error_text(
                format('SELECT * FROM claim_publish_job(%L, %L, 60)', v_id, bp_test.nonce('n1'))), NULL::text,
                'AC-03 no error for ' || v_id || ' ctx=<' || v_ctx || '>');
      SELECT count(*) INTO v_n FROM claim_publish_job(v_id, bp_test.nonce('n1'), 60);
      PERFORM bp_test.assert_eq(v_n, 0::bigint, 'AC-03 zero rows for ' || v_id || ' ctx=<' || v_ctx || '>');
    END LOOP;
  END LOOP;
  -- the other two claim functions answer the same way for IDs they must not claim
  SELECT count(*) INTO v_n FROM claim_reconcile_job(bp_test.u('JA_FUTURE'), bp_test.nonce('n1'), 60);
  PERFORM bp_test.assert_eq(v_n, 0::bigint, 'AC-03 claim_reconcile_job on a queued job: zero rows');
  SELECT count(*) INTO v_n FROM claim_job('job_doesnotexist0001', bp_test.nonce('n1'), 60);
  PERFORM bp_test.assert_eq(v_n, 0::bigint, 'AC-03 claim_job on an unknown id: zero rows');
END $$;

\c - postgres
SELECT bp_test.assert_unchanged('ac03');
SELECT bp_test.pass('AC-03');
