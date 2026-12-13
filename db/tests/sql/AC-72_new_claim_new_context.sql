-- covers: AC-72
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-72 A new claim gives a new context, and nothing is reused (SPEC §2.12.6, §3.8). The next client of a pooled
-- connection (DISCARD ALL between them) starts with nothing.
\c - postgres
SELECT bp_test.clone_pj('JA_DUE', 'JA_DUE2');
SELECT bp_test.snap_take('ac72', 'publish_jobs', ARRAY[bp_test.u('JA_FUTURE')::text]);

\c - bp_test_worker
-- txn 1: tA
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-72 txn 1 claims JA_DUE');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-72 txn 1 is bound to tA');
COMMIT;
-- txn 2: tB, in the same session
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n2'), 60)), 1::bigint, 'AC-72 txn 2 claims JB_DUE');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tB'), 'AC-72 txn 2 is bound to tB');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint, 'AC-72 txn 2: no tA row is visible');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'AC-72 txn 2: one tenant visible');
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 0::bigint, 'AC-72 txn 2: an UPDATE of JA_DUE updates zero rows');
SELECT bp_test.assert_eq(bp_test.my_ctx(), 'publish_job:' || bp_test.u('JB_DUE') || ':' || bp_lease_digest(bp_test.nonce('n2')) || ':' || bp_test.u('tB'), 'AC-72 txn 2: one context row, for JB_DUE');
COMMIT;
-- the lease of JA_DUE (txn 1) stays n1's, and txn 2's context gave no access to it
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n2'))), 0::bigint, 'AC-72 the nonce of txn 2 does not bind JA_DUE');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-72 and leaves the transaction unbound');
COMMIT;
SELECT bp_test.assert_eq(bp_test.su('SELECT lease_owner FROM publish_jobs WHERE id = ''' || bp_test.u('JA_DUE') || ''''), bp_lease_digest(bp_test.nonce('n1')), 'AC-72 JA_DUE is still leased to n1');

-- the next client of a pooled connection
DISCARD ALL;
BEGIN;
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-72 after DISCARD ALL nothing is bound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-72 after DISCARD ALL nothing is visible');
SELECT bp_test.assert_eq(bp_test.my_ctx(), NULL::text, 'AC-72 after DISCARD ALL there is no context row for the transaction');
COMMIT;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE2'), bp_test.nonce('n3'), 60)), 1::bigint, 'AC-72 the second client claims JA_DUE2');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-72 and is bound to tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tB')), 0::bigint, 'AC-72 with no trace of the first client''s tenant B');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), 1::bigint, 'AC-72 (JA_DUE is a tA row, so it is visible as such)');
COMMIT;

-- a connection that is dropped and made again: a new backend has nothing either
\c - bp_test_worker
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-72 a new connection is unbound');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-72 a new connection sees nothing');

\c - postgres
SELECT bp_test.assert_unchanged('ac72');
SELECT bp_test.pass('AC-72');
