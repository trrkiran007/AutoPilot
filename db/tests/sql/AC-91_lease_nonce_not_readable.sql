-- covers: AC-91
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-91 Lease nonces are not readable (SPEC §2.14.3, F2). lease_owner holds bp_lease_digest(nonce); a worker that reads another job's
-- lease_owner cannot bind to it with what it read; only the real nonce binds.

-- every claim path writes the digest
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 600)), 1::bigint, 'AC-91 claim_publish_job');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 600)), 1::bigint, 'AC-91 claim_reconcile_job');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n1'), 600)), 1::bigint, 'AC-91 claim_job');
COMMIT;
-- lease_due_publish_jobs leases due jobs of every tenant under n3 (a scheduler sweep: no context, no job)
SELECT count(*) AS leased_n FROM lease_due_publish_jobs(50, bp_test.nonce('n3'), 600) \gset
\c - postgres
SELECT bp_test.assert_true(:leased_n > 0, 'AC-91 fixture: lease_due_publish_jobs leased at least one job');
SELECT bp_test.assert_eq((SELECT lease_owner FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), bp_lease_digest(bp_test.nonce('n1')), 'AC-91 claim_publish_job stores bp_lease_digest(n1)');
SELECT bp_test.assert_eq(bp_lease_digest(bp_test.nonce('n1')), encode(sha256(convert_to(bp_test.nonce('n1'), 'UTF8')), 'hex'), 'AC-91 the digest is SHA-256 hex of the UTF-8 nonce');
SELECT bp_test.assert_true(bp_lease_digest(bp_test.nonce('n1')) ~ '^[0-9a-f]{64}$' AND bp_lease_digest(bp_test.nonce('n1')) <> bp_test.nonce('n1'), 'AC-91 the digest is 64 lowercase hex characters, not the nonce');
SELECT bp_test.assert_eq((SELECT lease_owner FROM publish_jobs WHERE id = bp_test.u('JA_RECONCILING')), bp_lease_digest(bp_test.nonce('n1')), 'AC-91 claim_reconcile_job stores the digest');
SELECT bp_test.assert_eq((SELECT lease_owner FROM jobs WHERE id = bp_test.jid('GA_QUEUED')), bp_lease_digest(bp_test.nonce('n1')), 'AC-91 claim_job stores the digest');
SELECT bp_test.assert_true(EXISTS (SELECT 1 FROM publish_jobs WHERE lease_owner = bp_lease_digest(bp_test.nonce('n3'))), 'AC-91 lease_due_publish_jobs stores the digest');
SELECT bp_test.assert_true(NOT EXISTS (SELECT 1 FROM publish_jobs WHERE lease_owner IN (bp_test.nonce('n1'), bp_test.nonce('n3')))
                           AND NOT EXISTS (SELECT 1 FROM jobs WHERE lease_owner = bp_test.nonce('n1')), 'AC-91 no raw nonce is stored in publish_jobs or jobs');
SELECT bp_test.assert_true(NOT EXISTS (SELECT 1 FROM worker_execution_contexts WHERE owner_digest !~ '^[0-9a-f]{64}$'), 'AC-91 the context holds digests only (vacuous after commit: no rows)');

-- another worker's live lease, taken with n2 (fixture: the lease is stored as the digest, as a real claim would)
SELECT bp_test.su_exec(format('UPDATE publish_jobs SET lease_owner = bp_lease_digest(%L), lease_until = now() + interval ''1 hour'' WHERE id = %L', bp_test.nonce('n2'), bp_test.u('JA_SENDING_LIVE')));
SELECT bp_test.su_exec(format('UPDATE jobs SET lease_owner = bp_lease_digest(%L), lease_until = now() + interval ''1 hour'' WHERE id = %L', bp_test.nonce('n5'), bp_test.jid('GA_RUNNING_LEASED')));
SELECT bp_test.pj_json(bp_test.u('JA_SENDING_LIVE')) AS live_before \gset

-- a bound worker reads the other lease and tries to use it
\c - bp_test_worker
BEGIN;
SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1')) \gset
SELECT lease_owner AS stolen FROM publish_jobs WHERE id = bp_test.u('JA_SENDING_LIVE') \gset
SELECT bp_test.assert_true(:'stolen' ~ '^[0-9a-f]{64}$' AND :'stolen' <> bp_test.nonce('n2'), 'AC-91 what the worker can read is the digest, not n2');
SELECT lease_owner AS stolen_jobs FROM jobs WHERE id = bp_test.jid('GA_RUNNING_LEASED') \gset
COMMIT;
-- new transaction, the digest as the "nonce"
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_SENDING_LIVE'), :'stolen')), 0::bigint, 'AC-91 bind with the digest read from lease_owner: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-91 and nothing is bound');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET state = state, version = version + 1 WHERE id = %L', bp_test.u('JA_SENDING_LIVE'))), 0::bigint, 'AC-91 an UPDATE of the other job changes 0 rows');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), :'stolen_jobs')), 0::bigint, 'AC-91 jobs: bind_job with the digest read from lease_owner: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-91 jobs: nothing is bound');
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE jobs SET progress_done = 1 WHERE id = %L', bp_test.jid('GA_RUNNING_LEASED'))), 0::bigint, 'AC-91 jobs: an UPDATE changes 0 rows');
COMMIT;
-- the digest of the digest is not the stored value either: only the nonce itself works (control)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_SENDING_LIVE'), bp_test.nonce('n2'))), 1::bigint, 'AC-91 control: bind_publish_job with n2 returns one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-91 control: bound to tA');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_job(bp_test.jid('GA_RUNNING_LEASED'), bp_test.nonce('n5'))), 1::bigint, 'AC-91 control: bind_job with n5 returns one row');
ROLLBACK;

-- record_reconcile_event with the stored digest as p_owner is refused with BP007
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'))), 1::bigint, 'AC-91 bind the reconcile job');
SELECT lease_owner AS recon_digest FROM publish_jobs WHERE id = bp_test.u('JA_RECONCILING') \gset
SELECT bp_test.expect_error(format('SELECT * FROM record_reconcile_event(%L, %L, %L, clock_timestamp(), NULL, %L)', bp_test.u('JA_RECONCILING'), :'recon_digest', 'missing_on_platform', '{}'),
                            'BP007', 'AC-91 record_reconcile_event with the digest as owner');
ROLLBACK;

-- nothing changed
\c - postgres
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_SENDING_LIVE')), :'live_before', 'AC-91 the other job is unchanged');
SELECT bp_test.pass('AC-91');
