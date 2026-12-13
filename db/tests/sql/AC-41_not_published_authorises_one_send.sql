-- covers: AC-41
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-41 A not_published resolution authorises one send (SPEC §3.5).
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
DO $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT * FROM resolve_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_approver'), 'not_published', NULL, 'checked the page') LOOP
    n := n + 1;
    PERFORM bp_test.assert_true(r.job_id = bp_test.u('JA_UNKNOWN') AND r.state = 'queued' AND r.publish_attempt_id = bp_test.pa('JA_UNKNOWN', 1) AND r.audit_event_id IS NOT NULL,
                                'AC-41 returned row content');
  END LOOP;
  PERFORM bp_test.assert_eq(n, 1, 'AC-41 one row');
END $$;
\c - postgres
SELECT bp_test.assert_true(a.event_type = 'publish_job.unknown_resolved' AND a.actor_kind = 'user' AND a.actor_ref = bp_test.u('uA_approver')
         AND a.detail->>'publish_attempt_id' = bp_test.pa('JA_UNKNOWN', 1)::text AND a.detail->>'outcome' = 'not_published',
       'AC-41 audit row shape')
  FROM audit_events a WHERE a.entity_id = bp_test.u('JA_UNKNOWN') AND a.event_type = 'publish_job.unknown_resolved';
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-41 one resolved reconciliation event')
  FROM reconciliation_events WHERE publish_job_id = bp_test.u('JA_UNKNOWN') AND result = 'resolved' AND publish_attempt_id = bp_test.pa('JA_UNKNOWN', 1);
SELECT bp_test.assert_true(bool_and(state = 'resolved') AND count(*) >= 1, 'AC-41 unknown_outcome escalation resolved')
  FROM escalation_events WHERE subject_type = 'publish_job' AND subject_id = bp_test.u('JA_UNKNOWN') AND reason_code = 'unknown_outcome';
SELECT bp_test.assert_eq(state, 'queued', 'AC-41 job is queued') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');
-- occurred_at is the transaction time of the resolve, and that is after J
SELECT bp_test.assert_true(a.occurred_at >= att.call_deadline_at + interval '60 seconds', 'AC-41 the authorisation is at or after J')
  FROM audit_events a, publish_attempts att WHERE a.entity_id = bp_test.u('JA_UNKNOWN') AND a.event_type = 'publish_job.unknown_resolved' AND att.id = bp_test.pa('JA_UNKNOWN', 1);

-- the send: claim, E01 with attempt_count 2, attempt 2, COMMIT
\c - bp_test_worker
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_UNKNOWN'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-41 claim');
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01(bp_test.u('JA_UNKNOWN')), 1::bigint, 'AC-41 E01');
SELECT bp_test.assert_eq(bp_test.attempt_insert(bp_test.u('JA_UNKNOWN'), 120), 1::bigint, 'AC-41 attempt 2');
COMMIT;
\c - postgres
SELECT bp_test.assert_true(state = 'sending' AND attempt_count = 2, 'AC-41 sending, attempt_count 2') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');
SELECT bp_test.assert_eq(count(*), 1::bigint, 'AC-41 attempt 2 exists') FROM publish_attempts WHERE publish_job_id = bp_test.u('JA_UNKNOWN') AND attempt_no = 2;
SELECT bp_test.pass('AC-41');
