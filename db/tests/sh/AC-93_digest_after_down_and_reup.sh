#!/usr/bin/env bash
# covers: AC-93
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-93 Context and digest after down and re-up (SPEC §2.14.3, §2.14.4). After an acknowledged down and a new up: the self-check passes,
# a claim writes the digest, and a bind with the nonce returns one row.
bp_newdb x bp_template; T="$BP_LAST_DB"; bp_clear_blockers "$T"
bp_down_ack "$T" >"$BP_OUT/down.out" 2>&1 || { cat "$BP_OUT/down.out" >&2; bp_fail "AC-93 the acknowledged down"; }
bp_assert_eq "$(bp_audit_count "$T")" "1" "AC-93 one record after the down"
bp_up "$T" >"$BP_OUT/up.out" 2>&1 || { cat "$BP_OUT/up.out" >&2; bp_fail "AC-93 up after down"; }
bp_validate "$T" >"$BP_OUT/val.out" 2>&1 || { cat "$BP_OUT/val.out" >&2; bp_fail "AC-93 validate after re-up"; }
bp_psql brandpilot_migrator "$T" -c "SELECT security_self_check()" >/dev/null 2>"$BP_OUT/sc.err" || { cat "$BP_OUT/sc.err" >&2; bp_fail "AC-93 self-check after re-up"; }
cat > "$BP_OUT/s.sql" <<'SQL'
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 600)), 1::bigint, 'AC-93 claim after re-up');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-93 the claim binds');
COMMIT;
\c - postgres
SELECT bp_test.assert_eq((SELECT lease_owner FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), bp_lease_digest(bp_test.nonce('n1')), 'AC-93 the claim wrote the digest');
SELECT bp_test.assert_true((SELECT lease_owner <> bp_test.nonce('n1') FROM publish_jobs WHERE id = bp_test.u('JA_DUE')), 'AC-93 and not the nonce');
\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'))), 1::bigint, 'AC-93 a bind with the nonce returns one row');
SELECT bp_test.assert_eq(bp_bound_tenant(), bp_test.u('tA'), 'AC-93 and binds');
ROLLBACK;
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job(bp_test.u('JA_DUE'), bp_lease_digest(bp_test.nonce('n1')))), 0::bigint, 'AC-93 the digest does not bind');
ROLLBACK;
SELECT 'AC-93 done';
SQL
bp_run_ok s bp_test_worker "$T" < "$BP_OUT/s.sql"
bp_pass AC-93
