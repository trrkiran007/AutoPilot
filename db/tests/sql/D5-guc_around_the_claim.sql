-- covers: D5-guc
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- D5 adversarial: app.tenant_id set BEFORE the claim, and set to nonsense (SPEC §2.12.3, §2.4: claims do not read it).
-- The claim binds the job's own tenant whatever the GUC says; the GUC then only decides whether guarded writes are
-- refused. Reads are always confined to the bound tenant and never fail because of the GUC.
\c - postgres
SELECT bp_test.snap_take('d5guc', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text, bp_test.u('JB_DUE')::text]);

\c - bp_test_worker
-- (a) GUC = tA, claim a tB job
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n1'), 60)), 1::bigint, 'D5-guc GUC=tA: the claim of a tB job still succeeds (D-5)');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tB'), 'D5-guc and binds tB, not tA');
SELECT bp_test.assert_eq((SELECT min(tenant_id::text) FROM publish_jobs), bp_test.u('tB')::text, 'D5-guc reads are tB only');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE tenant_id = bp_test.u('tA')), 0::bigint, 'D5-guc no tA row is visible');
SELECT bp_test.expect_error(format('SELECT bp_test.e04(%L)', bp_test.u('JB_DUE')), 'BP007', 'D5-guc GUC=tA, bound tB: a guarded write is refused', 'worker_context_violation');
SAVEPOINT s1;
SELECT set_config('app.tenant_id', '', false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JB_DUE')), 1::bigint, 'D5-guc GUC cleared: the write on the bound job works');
ROLLBACK TO s1;
SAVEPOINT s2;
SELECT set_config('app.tenant_id', bp_test.u('tB')::text, false);
SELECT bp_test.assert_eq(bp_test.e04(bp_test.u('JB_DUE')), 1::bigint, 'D5-guc GUC = the bound tenant: the write works');
ROLLBACK TO s2;
ROLLBACK;

-- (b) GUC set to something that is not a uuid: ignored for reads, and a guarded write is refused (BP007), never accepted
SELECT set_config('app.tenant_id', 'not-a-uuid', false);
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n2'), 60)), 1::bigint, 'D5-guc garbage GUC: the claim succeeds');
SELECT bp_test.assert_eq((SELECT count(DISTINCT tenant_id) FROM publish_jobs), 1::bigint, 'D5-guc garbage GUC: reads work and see the bound tenant');
SELECT bp_test.expect_error_any(format('SELECT bp_test.e04(%L)', bp_test.u('JA_DUE')), ARRAY['BP007', '22P02'], 'D5-guc garbage GUC: a guarded write is refused');
ROLLBACK;

-- (c) GUC set when there is no context at all: every guarded write is refused (BP007), reads are empty
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-guc', NULL)$q$, bp_test.pa('JA_FT_PLAIN', 1)), 'BP007', 'D5-guc GUC set, no context: record_late_published', 'worker_context_violation');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'D5-guc GUC set, no context: reads are empty');

\c - postgres
SELECT bp_test.assert_unchanged('d5guc');
SELECT bp_test.pass('D5-guc');
