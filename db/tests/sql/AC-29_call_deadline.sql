-- covers: AC-29
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-29 Each attempt records its own call deadline (SPEC §2.5.4, §3.3). The backfill half is
-- sh/AC-29_deadline_backfill.sh (it needs the pre-up database).
\c - postgres
-- state of the constraints after up + validate
SELECT bp_test.assert_true(convalidated, 'AC-29 constraint is validated: ' || conname)
  FROM pg_constraint WHERE connamespace = 'public'::regnamespace
   AND conname IN ('publish_attempts_call_deadline_ck', 'capability_snapshots_keys_ck', 'publish_jobs_state_ck',
                   'escalation_events_reason_code_ck', 'jobs_lease_ck');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace
   AND conname IN ('publish_attempts_call_deadline_ck', 'capability_snapshots_keys_ck', 'publish_jobs_state_ck',
                   'escalation_events_reason_code_ck', 'jobs_lease_ck')), 5::bigint, 'AC-29 the five new constraints exist by name');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_constraint WHERE conname = 'publish_attempts_call_deadline_nn_ck'), 0::bigint,
                         'AC-29 the temporary NOT NULL check was dropped after SET NOT NULL');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_constraint WHERE conname IN ('publish_jobs_state_check', 'escalation_events_reason_code_check')), 0::bigint,
                         'AC-29 the old inline checks are gone');
SELECT bp_test.assert_true(a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone',
                           'AC-29 call_deadline_at is timestamptz NOT NULL')
  FROM pg_attribute a WHERE a.attrelid = 'public.publish_attempts'::regclass AND a.attname = 'call_deadline_at';
SELECT bp_test.assert_eq((SELECT a.attnum = max_n FROM pg_attribute a, (SELECT max(attnum) AS max_n FROM pg_attribute WHERE attrelid = 'public.publish_attempts'::regclass AND NOT attisdropped) m
                           WHERE a.attrelid = 'public.publish_attempts'::regclass AND a.attname = 'call_deadline_at'), true,
                         'AC-29 call_deadline_at is the last column (so schema.sql and the migration agree)');

-- first send: JA_DUE, with every bad and good deadline
\c - bp_test_worker
SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60);
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_DUE')), 1::bigint, 'AC-29 E01 on JA_DUE');
SELECT bp_test.expect_error(format('SELECT bp_test.attempt_insert(%L, 901)', bp_test.u('JA_DUE')), '23514', 'AC-29 deadline = started_at + 901 s');
SELECT bp_test.expect_error(format('SELECT bp_test.attempt_insert(%L, 0)', bp_test.u('JA_DUE')), '23514', 'AC-29 deadline = started_at');
SELECT bp_test.expect_error(format('SELECT bp_test.attempt_insert(%L, -5)', bp_test.u('JA_DUE')), '23514', 'AC-29 deadline before started_at');
SELECT bp_test.expect_error(format('SELECT bp_test.attempt_insert(%L, NULL)', bp_test.u('JA_DUE')), '23502', 'AC-29 no deadline');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_DUE'), 900), 1::bigint, 'AC-29 deadline = started_at + 900 s is accepted');
COMMIT;

-- a second job, the other accepted value
\c - bp_test_worker
SELECT count(*) FROM claim_publish_job(bp_test.u('JA_EXPIRED_LEASE'), bp_test.nonce('n2'), 60);
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_EXPIRED_LEASE')), 1::bigint, 'AC-29 E01 on JA_EXPIRED_LEASE');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_EXPIRED_LEASE'), 120), 1::bigint, 'AC-29 deadline = started_at + 120 s is accepted');
COMMIT;

\c - postgres
SELECT bp_test.assert_true(a.call_deadline_at - a.started_at = interval '900 seconds', 'AC-29 the stored deadline of JA_DUE is 900 s after started_at')
  FROM publish_attempts a WHERE a.publish_job_id = bp_test.u('JA_DUE') AND a.attempt_no = 1;
SELECT bp_test.assert_true(a.call_deadline_at - a.started_at = interval '120 seconds', 'AC-29 the stored deadline of JA_EXPIRED_LEASE is 120 s after started_at')
  FROM publish_attempts a WHERE a.publish_job_id = bp_test.u('JA_EXPIRED_LEASE') AND a.attempt_no = 1;
SELECT bp_test.pass('AC-29');
