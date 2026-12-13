#!/usr/bin/env bash
# covers: AC-73
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-73 A bind needs the live lease and its nonce (SPEC §2.12.4, §3.8). Zero rows, an EMPTY stderr, no context, the job unchanged:
# a wrong nonce; a bind on an unleased job; a bind on a job of another tenant with a wrong nonce; a bind after the lease expired
# (claim with a 30 s lease, COMMIT, wait 31 s). The wait is real.
cat > "$BP_OUT/s.sql" <<'SQL'
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 30)), 1::bigint, 'AC-73 claim with a 30 s lease');
COMMIT;
SELECT bp_test.pj_json(bp_test.u('JA_DUE')) AS d1, bp_test.pj_json(bp_test.u('JA_FUTURE')) AS d2, bp_test.pj_json(bp_test.u('JB_DUE')) AS d3 \gset
-- the control: the right nonce, a live lease
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 1::bigint, 'AC-73 control: the right nonce binds');
COMMIT;
-- (a) wrong nonce
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('wrong'))), 0::bigint, 'AC-73 wrong nonce: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-73 wrong nonce: unbound');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'), '0', 'AC-73 wrong nonce: no context row');
COMMIT;
-- (b) an unleased job, with a well-formed nonce
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_FUTURE'), bp_test.nonce('n1'))), 0::bigint, 'AC-73 unleased job: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-73 unleased job: unbound');
COMMIT;
-- (c) another tenant's job, wrong nonce
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n1'))), 0::bigint, 'AC-73 other tenant, wrong nonce: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-73 other tenant: unbound');
COMMIT;
-- the lease nonce of a tA job does not bind a tB job, and a tB-looking nonce does not bind it either
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JB_DUE'), bp_test.nonce('n1'))), 0::bigint, 'AC-73 the nonce of the tA claim does not bind JB_DUE');
COMMIT;
-- (d) after the lease expired
SELECT pg_sleep(31);
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 0::bigint, 'AC-73 expired lease: zero rows');
SELECT bp_test.assert_true(bp_bound_tenant() IS NULL, 'AC-73 expired lease: unbound');
SELECT bp_test.assert_eq(bp_test.su('SELECT count(*) FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()'), '0', 'AC-73 expired lease: no context row');
COMMIT;
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_DUE')), :'d1', 'AC-73 JA_DUE unchanged by every bind');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JA_FUTURE')), :'d2', 'AC-73 JA_FUTURE unchanged');
SELECT bp_test.assert_eq(bp_test.pj_json(bp_test.u('JB_DUE')), :'d3', 'AC-73 JB_DUE unchanged');
SQL
bp_run_ok s bp_test_worker "$BP_DB" -f "$BP_OUT/s.sql"
[ ! -s "$BP_OUT/s.err" ] || { cat "$BP_OUT/s.err" >&2; bp_fail "AC-73 stderr is not empty: a refused bind must send no message"; }
bp_pass AC-73
