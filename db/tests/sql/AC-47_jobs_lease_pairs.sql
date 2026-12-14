-- covers: AC-47
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-47 The jobs lease columns pair up (SPEC §2.5.3). A3: "lease_owner without lease_until on a running
-- row" is ambiguous, so both the literal form (a queued row gets an owner only) and the running-row form
-- (a leased running row loses its lease_until) are tried.
\c - postgres
SELECT bp_test.assert_eq(
  ARRAY(SELECT column_name::text FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs'
         AND column_name IN ('lease_owner', 'lease_until', 'next_attempt_at', 'scheduled_for') ORDER BY column_name),
  ARRAY['lease_owner', 'lease_until', 'next_attempt_at', 'scheduled_for'], 'AC-47 the four columns exist');
SELECT bp_test.assert_eq(
  (SELECT string_agg(column_name || ':' || data_type, ',' ORDER BY column_name) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name IN ('lease_owner', 'lease_until', 'next_attempt_at', 'scheduled_for')),
  'lease_owner:text,lease_until:timestamp with time zone,next_attempt_at:timestamp with time zone,scheduled_for:timestamp with time zone',
  'AC-47 column types');
SELECT bp_test.assert_true(ordinal_position > (SELECT max(ordinal_position) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs'
                                                 AND column_name NOT IN ('lease_owner', 'lease_until', 'next_attempt_at', 'scheduled_for')),
                           'AC-47 ' || column_name || ' comes after the baseline columns')
  FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name IN ('lease_owner', 'lease_until', 'next_attempt_at', 'scheduled_for');

-- The constraint belongs to the table, not to a role. The literal forms on a queued row are tried through the superuser-owned fixture helper
-- (a worker cannot bind to a queued generic job; it can only claim it), the running-row forms as the worker bound to the job.
\c - bp_test_worker
BEGIN;
SELECT bp_test.expect_error(format('SELECT bp_test.su_exec(%L)', format('UPDATE jobs SET lease_owner = %L WHERE id = %L', 'o', bp_test.jid('GA_QUEUED'))), '23514', 'AC-47 owner without lease_until on a queued row');
SELECT bp_test.expect_error(format('SELECT bp_test.su_exec(%L)', format('UPDATE jobs SET lease_until = now() + interval ''1 minute'' WHERE id = %L', bp_test.jid('GA_QUEUED'))), '23514', 'AC-47 lease_until without an owner');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 120)), 1::bigint, 'AC-47 claim GA_QUEUED');
SELECT bp_test.expect_error(format('UPDATE jobs SET lease_until = NULL WHERE id = %L', bp_test.jid('GA_QUEUED')), '23514', 'AC-47 a claimed running row loses lease_until');
SELECT bp_test.expect_error(format('UPDATE jobs SET lease_owner = NULL WHERE id = %L', bp_test.jid('GA_QUEUED')), 'BP003', 'AC-47 the worker cannot drop the lease owner of a running row (the guard says so first)');
SELECT bp_test.expect_error(format('SELECT bp_test.su_exec(%L)', format('UPDATE jobs SET lease_owner = NULL WHERE id = %L', bp_test.jid('GA_QUEUED'))), '23514', 'AC-47 and the constraint itself refuses an owner without lease_until pair (lease_until without owner)');
ROLLBACK;
BEGIN;
SELECT bp_test.wb(bp_test.jid('GA_RUNNING_LEASED'));
SELECT bp_test.expect_error(format('UPDATE jobs SET lease_until = NULL WHERE id = %L', bp_test.jid('GA_RUNNING_LEASED')), '23514', 'AC-47 leased running row loses lease_until');
ROLLBACK;
\c - postgres
SELECT bp_test.pass('AC-47');
