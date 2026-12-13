-- covers: AC-45
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-45 Nothing is claimed before its slot (SPEC §3.6, G-B15-5). The fixture rows sit at +1 h, so they
-- are restamped to now() + 2 s here (superuser, triggers bypassed).
\c - postgres
SET session_replication_role = replica;
UPDATE publish_jobs SET scheduled_for = clock_timestamp() + interval '2 seconds' WHERE id = bp_test.u('JA_SOON');
UPDATE jobs SET scheduled_for = clock_timestamp() + interval '2 seconds' WHERE id = bp_test.jid('GA_SOON');
RESET session_replication_role;
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_SOON'), bp_test.nonce('n1'), 60)), 0::bigint, 'AC-45 claim_publish_job before the slot');
SELECT bp_test.assert_eq((SELECT count(*) FROM lease_due_publish_jobs(50, bp_test.nonce('n2'), 60) WHERE job_id = bp_test.u('JA_SOON')), 0::bigint, 'AC-45 lease_due_publish_jobs before the slot');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_SOON'), bp_test.nonce('n3'), 60)), 0::bigint, 'AC-45 claim_job before the slot');
SELECT pg_sleep(3);
-- a new transaction: now() has moved on
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_SOON'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-45 claim_publish_job after the slot');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_SOON'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-45 claim_job after the slot');
\c - postgres
SELECT bp_test.pass('AC-45');
