-- covers: AC-13
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-13 Conditional completion of a generic job (SPEC §2.7 jobs_transition_guard, §3.1).
\c - bp_test_worker
-- the claim and the progress update are one transaction: the claim binds that transaction to the job (D-5)
BEGIN;
SELECT claimed_version AS cv FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 120) \gset
SELECT bp_test.as_tenant('tA');

-- (a) progress changes while running; the version does not move
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE jobs SET progress_done = 5 WHERE id = %L', bp_test.jid('GA_QUEUED'))), 1::bigint,
                         'AC-13a progress update touches one row');
COMMIT;
\c - postgres
SELECT bp_test.assert_true(version = :cv AND progress_done = 5 AND state = 'running', 'AC-13a version unchanged by a progress update')
  FROM jobs WHERE id = bp_test.jid('GA_QUEUED');

-- (b) the fenced completion updates one row, (c) repeating it updates none. The lease holder binds again (a later transaction).
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'))), 1::bigint, 'AC-13 the lease holder re-binds');
SELECT bp_test.as_tenant('tA');
SELECT format($q$UPDATE jobs SET state = 'succeeded', result = '{}', finished_at = now(), lease_owner = NULL, lease_until = NULL,
                        version = version + 1
                  WHERE id = %L AND state = 'running' AND version = %s AND lease_owner = bp_lease_digest(%L)$q$,
              bp_test.jid('GA_QUEUED'), :cv, bp_test.nonce('n1')) AS fenced \gset
SELECT bp_test.assert_eq(bp_test.rows_affected(:'fenced'), 1::bigint, 'AC-13b fenced completion updates one row');
SELECT bp_test.assert_eq(bp_test.rows_affected(:'fenced'), 0::bigint, 'AC-13c repeating it updates zero rows');
COMMIT;

-- (d) completing without clearing the lease, (e) version + 2, (f) version moves with no state change: on a running leased job the worker is bound to
BEGIN;
SELECT bp_test.wb(bp_test.jid('GA_RUNNING_LEASED'));
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, finished_at = now(), version = version + 1 WHERE id = %L', 'succeeded', bp_test.jid('GA_RUNNING_LEASED')),
  'BP003', 'AC-13d state change leaving the lease set');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, lease_owner = NULL, lease_until = NULL, version = version + 2 WHERE id = %L', 'succeeded', bp_test.jid('GA_RUNNING_LEASED')),
  'BP003', 'AC-13e state change with version + 2');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET version = version + 1 WHERE id = %L', bp_test.jid('GA_RUNNING_LEASED')),
  'BP003', 'AC-13f version + 1 without a state change');
ROLLBACK;
-- (g) any state change out of a terminal state. A worker cannot bind to a finished job, so an unbound worker touches nothing of GA_SUCCEEDED,
-- and the edge rule is shown on a bound job that fixture surgery has made terminal inside the transaction.
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.jid('GA_SUCCEEDED'))), 0::bigint,
                         'AC-13g an unbound worker touches no row of a succeeded job');
BEGIN;
SELECT bp_test.wb(bp_test.jid('GA_RUNNING_LEASED'));
SELECT bp_test.su_exec(format('UPDATE jobs SET state = %L, finished_at = now(), lease_owner = NULL, lease_until = NULL WHERE id = %L', 'succeeded', bp_test.jid('GA_RUNNING_LEASED')));
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'queued', bp_test.jid('GA_RUNNING_LEASED')),
  'BP001', 'AC-13g succeeded -> queued');
SELECT bp_test.expect_error(
  format('UPDATE jobs SET state = %L, version = version + 1 WHERE id = %L', 'running', bp_test.jid('GA_RUNNING_LEASED')),
  'BP001', 'AC-13g succeeded -> running');
ROLLBACK;

\c - postgres
SELECT bp_test.pass('AC-13');
